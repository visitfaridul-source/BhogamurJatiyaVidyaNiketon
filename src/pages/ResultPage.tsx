import React, { useMemo, useState } from 'react';
import { StudentResult } from '../context/SchoolContext';
import { useWebsite } from '../context/WebsiteContext';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, CheckCircle2, XCircle, Award, Download, Loader2, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatSerialRoll } from '../lib/utils';
import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import {
  evaluateSubjectsWithRules,
  resolveGradingRules,
  getGradeTextColor
} from '../components/results/resultAnalytics';

type RankedResult = StudentResult & { rank: number; peerCount: number; classAvgPct: number };

export default function ResultPage() {
  const { settings } = useWebsite();
  const [admNo, setAdmNo] = useState('');
  const [fullName, setFullName] = useState('');
  const [allStudentResults, setAllStudentResults] = useState<RankedResult[]>([]);
  const [activeResultId, setActiveResultId] = useState<string>('');
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPrinting, setIsPrinting] = useState(false);
  const navigate = useNavigate();

  const gradingRules = useMemo(
    () => resolveGradingRules(settings.resultGradingRules),
    [settings.resultGradingRules]
  );

  const activeResult = useMemo(
    () => allStudentResults.find((r) => r.id === activeResultId) || allStudentResults[0] || null,
    [allStudentResults, activeResultId]
  );

  const evaluation = useMemo(
    () => (activeResult ? evaluateSubjectsWithRules(activeResult.subjects || [], gradingRules) : null),
    [activeResult, gradingRules]
  );

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSearched(true);
    setError('');
    setAllStudentResults([]);
    setActiveResultId('');

    if (!admNo.trim() || !fullName.trim()) {
      setError('Please enter both Admission Number and Full Name.');
      return;
    }

    try {
      setIsLoading(true);
      const resultsRef = collection(db, 'results');
      const q = query(resultsRef, where('studentId', '==', admNo.trim()));
      const querySnapshot = await getDocs(q);

      const matchedResults: StudentResult[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<StudentResult, 'id'>;
        if ((data.studentName || '').trim().toLowerCase() === fullName.trim().toLowerCase()) {
          matchedResults.push({ id: docSnap.id, ...data });
        }
      });

      if (matchedResults.length === 0) {
        setError('No matching result found. Please verify your Admission Number and Full Name.');
        return;
      }

      // Exclude classes currently locked/restricted by school administration
      const restrictedList = settings.restrictedResultClasses || [];
      const unlockedResults = matchedResults.filter(
        (res) =>
          !restrictedList.some(
            (c) =>
              res.className.toLowerCase().includes(c.toLowerCase()) ||
              c.toLowerCase().includes(res.className.toLowerCase())
          )
      );

      if (unlockedResults.length === 0) {
        setError(
          `The results for ${matchedResults[0].className} are currently locked by school administration. Please check back once published.`
        );
        return;
      }

      // Compute tie-aware rank and class average per (className, examName)
      const rankedList: RankedResult[] = await Promise.all(
        unlockedResults.map(async (res) => {
          try {
            const peerQuery = query(
              resultsRef,
              where('className', '==', res.className),
              where('examName', '==', res.examName)
            );
            const peerSnapshot = await getDocs(peerQuery);
            const peers: StudentResult[] = [];
            peerSnapshot.forEach((d) => {
              peers.push({ id: d.id, ...d.data() } as StudentResult);
            });
            peers.sort((a, b) => {
              const pctDiff = (Number(b.percentage) || 0) - (Number(a.percentage) || 0);
              if (Math.abs(pctDiff) > 0.001) return pctDiff;
              return (Number(b.totalMarks) || 0) - (Number(a.totalMarks) || 0);
            });

            let rank = 1;
            for (let i = 0; i < peers.length; i++) {
              if (i > 0) {
                const samePct = Math.abs((Number(peers[i].percentage) || 0) - (Number(peers[i - 1].percentage) || 0)) <= 0.001;
                const sameTotal = (Number(peers[i].totalMarks) || 0) === (Number(peers[i - 1].totalMarks) || 0);
                if (!samePct || !sameTotal) rank = i + 1;
              }
              if (peers[i].id === res.id) break;
            }

            const avg =
              peers.length > 0
                ? peers.reduce((acc, p) => acc + (Number(p.percentage) || 0), 0) / peers.length
                : Number(res.percentage) || 0;

            return {
              ...res,
              rank,
              peerCount: peers.length,
              classAvgPct: Number(avg.toFixed(1))
            };
          } catch {
            return {
              ...res,
              rank: 0,
              peerCount: 0,
              classAvgPct: Number(res.percentage) || 0
            };
          }
        })
      );

      // Show Annual/final exams first for quick access
      const examPriority = (name: string) => {
        const lower = (name || '').toLowerCase();
        if (lower.includes('annual') || lower.includes('final')) return 1;
        if (lower.includes('half')) return 2;
        if (lower.includes('unit') && lower.includes('2')) return 3;
        if (lower.includes('unit') && lower.includes('1')) return 4;
        return 5;
      };
      rankedList.sort((a, b) => examPriority(a.examName) - examPriority(b.examName));

      setAllStudentResults(rankedList);
      setActiveResultId(rankedList[0].id);
    } catch (err) {
      console.error('Failed to query result:', err);
      setError('An error occurred while fetching the result. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = async () => {
    const marksheetElement = document.getElementById('marksheet-content');
    if (!marksheetElement || !activeResult) return;

    try {
      setIsPrinting(true);
      const printBtn = document.getElementById('print-action-btn');
      if (printBtn) printBtn.style.display = 'none';

      const [{ toPng }, { jsPDF }] = await Promise.all([
        import('html-to-image'),
        import('jspdf')
      ]);

      const dataUrl = await toPng(marksheetElement, {
        quality: 1.0,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      if (printBtn) printBtn.style.display = 'flex';

      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const margin = 10;
      const drawWidth = pdfWidth - margin * 2;
      const imgProps = pdf.getImageProperties(dataUrl);
      const drawHeight = (imgProps.height * drawWidth) / imgProps.width;

      pdf.addImage(dataUrl, 'PNG', margin, margin, drawWidth, drawHeight);
      const safeName = (activeResult.studentName || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const safeExam = (activeResult.examName || 'Exam').replace(/[^a-zA-Z0-9_-]+/g, '_');
      pdf.save(`${safeName}_${safeExam}_Marksheet.pdf`);
    } catch (err) {
      console.error('Error generating PDF:', err);
      const printBtn = document.getElementById('print-action-btn');
      if (printBtn) printBtn.style.display = 'flex';
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col print:bg-white">
      <style>
        {`
          @media print {
            @page { margin: 1cm; }
            body {
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
              background-color: white !important;
            }
          }
        `}
      </style>

      {/* Clean Single-Row Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
          <span className="text-sm font-semibold text-slate-900 tracking-tight truncate">
            {settings.schoolName || 'School Result Portal'}
          </span>
        </div>
      </header>

      <main className="flex-1 px-4 py-6 sm:py-8 w-full print:p-0">
        <div className="w-full max-w-4xl mx-auto space-y-5">
          {/* Focused Lookup Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 print:hidden">
            <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
              <div>
                <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                  {settings.resultPageTitle || 'Check Student Result'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {settings.resultPageSubtitle || 'Enter your Admission Number and Full Name to view published examination marksheets.'}
                </p>
              </div>
              <Award className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
            </div>

            <form onSubmit={handleSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                placeholder="Admission Number (e.g. ADM2023001)"
                value={admNo}
                onChange={(e) => setAdmNo(e.target.value)}
                disabled={isLoading}
                className="sm:col-span-4 h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-500 disabled:opacity-60"
              />
              <input
                type="text"
                placeholder="Student Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={isLoading}
                className="sm:col-span-5 h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-500 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="sm:col-span-3 h-10 bg-slate-900 hover:bg-slate-800 text-white font-medium px-4 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{isLoading ? 'Searching...' : 'View Result'}</span>
              </button>
            </form>

            <AnimatePresence>
              {hasSearched && error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 bg-rose-50 text-rose-700 rounded-lg text-xs font-medium border border-rose-200 flex items-center gap-2">
                    {error.toLowerCase().includes('locked') ? (
                      <Lock className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{error}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Exam Switcher when student has multiple published exams */}
          {allStudentResults.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="text-xs text-slate-500">
                <span className="font-medium text-slate-800 tabular-nums">{allStudentResults.length}</span> published examinations found
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                {allStudentResults.map((res) => {
                  const active = activeResult?.id === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => setActiveResultId(res.id)}
                      className={cn(
                        'h-7 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                        active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      {res.examName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Official Statement of Marks */}
          <AnimatePresence mode="wait">
            {activeResult && evaluation && (
              <motion.div
                key={activeResult.id}
                id="marksheet-content"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="bg-white p-6 sm:p-8 rounded-xl border border-slate-200 relative overflow-hidden print:border-none print:p-0"
              >
                {/* Print Action */}
                <div className="flex justify-end mb-3 print:hidden" id="print-action-btn">
                  <button
                    type="button"
                    onClick={handlePrint}
                    disabled={isPrinting}
                    className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-70 cursor-pointer whitespace-nowrap"
                  >
                    {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{isPrinting ? 'Generating PDF...' : 'Download Marksheet PDF'}</span>
                  </button>
                </div>

                {/* Institutional Header */}
                <div className="text-center border-b border-slate-200 pb-4 mb-5">
                  {settings.logoUrl ? (
                    <img
                      src={settings.logoUrl}
                      alt={settings.schoolName || 'School Logo'}
                      className="h-14 mx-auto mb-2 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Award className="w-8 h-8 text-slate-700 mx-auto mb-1.5" />
                  )}
                  <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                    {settings.schoolName || 'School Examination Board'}
                  </h2>
                  {settings.address && (
                    <p className="text-xs text-slate-500 mt-0.5">{settings.address}</p>
                  )}
                  <p className="text-xs font-semibold text-slate-800 mt-2">
                    Statement of Marks · {activeResult.examName}
                  </p>
                </div>

                {/* Student Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5 pb-4 border-b border-slate-100 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Student Name</span>
                    <span className="font-semibold text-slate-900 mt-0.5 block">{activeResult.studentName}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Admission No</span>
                    <span className="font-mono font-semibold text-slate-900 mt-0.5 block tabular-nums">{activeResult.studentId}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Class &amp; Roll</span>
                    <span className="font-semibold text-slate-900 mt-0.5 block tabular-nums">
                      {activeResult.className}
                      {formatSerialRoll(activeResult.roll) ? ` · Roll ${formatSerialRoll(activeResult.roll)}` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Date of Issue</span>
                    <span className="font-mono text-slate-700 mt-0.5 block tabular-nums">
                      {new Date().toLocaleDateString('en-GB')}
                    </span>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-lg overflow-hidden mb-5 tabular-nums">
                  <div className="px-4 py-3 text-center">
                    <div className="text-[11px] text-slate-500">Percentage</div>
                    <div className="text-lg font-semibold font-mono text-slate-900 mt-0.5">
                      {activeResult.percentage}%
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Class avg {activeResult.classAvgPct}%
                    </div>
                  </div>
                  <div className="px-4 py-3 text-center">
                    <div className="text-[11px] text-slate-500">Grade</div>
                    <div className={cn('text-lg font-semibold font-mono mt-0.5', getGradeTextColor(activeResult.grade))}>
                      {activeResult.grade}
                    </div>
                  </div>
                  <div className="px-4 py-3 text-center">
                    <div className="text-[11px] text-slate-500">Class Rank</div>
                    <div className="text-lg font-semibold font-mono text-slate-900 mt-0.5">
                      {activeResult.rank > 0 ? `#${activeResult.rank}` : '-'}
                    </div>
                    {activeResult.peerCount > 0 && (
                      <div className="text-[11px] text-slate-400">of {activeResult.peerCount}</div>
                    )}
                  </div>
                  <div className="px-4 py-3 text-center">
                    <div className="text-[11px] text-slate-500">Result Status</div>
                    <div
                      className={cn(
                        'text-lg font-semibold mt-0.5 inline-flex items-center justify-center gap-1.5',
                        activeResult.status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                      )}
                    >
                      {activeResult.status === 'Pass' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      <span>{activeResult.status}</span>
                    </div>
                  </div>
                </div>

                {/* Subject Marks Table */}
                <div className="border border-slate-200 rounded-lg overflow-hidden mb-5">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-xs font-medium border-b border-slate-200">
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-3 py-2.5 text-right w-24">Max Marks</th>
                        <th className="px-3 py-2.5 text-right w-28">Obtained</th>
                        <th className="px-3 py-2.5 text-right w-20">%</th>
                        <th className="px-4 py-2.5 text-center w-24">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {evaluation.subjectDetails.map((sub, idx) => (
                        <tr key={`${sub.subject}-${idx}`} className="h-10">
                          <td className="px-4 py-2 font-medium text-slate-900">{sub.subject}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-500">{sub.maxMarks}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                            {sub.obtainedMarks}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-600">{sub.percentage}%</td>
                          <td
                            className={cn(
                              'px-4 py-2 text-center font-medium text-xs',
                              sub.passed ? 'text-emerald-700' : 'text-rose-700'
                            )}
                          >
                            {sub.passed ? 'Pass' : 'Fail'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-900">
                      <tr>
                        <td className="px-4 py-2.5 text-xs">Grand Total</td>
                        <td className="px-3 py-2.5 text-right font-mono">{evaluation.totalMax}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{evaluation.totalObtained}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{activeResult.percentage}%</td>
                        <td
                          className={cn(
                            'px-4 py-2.5 text-center text-xs',
                            activeResult.status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                          )}
                        >
                          {activeResult.status}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Remarks, Verification QR & Signatures */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-4 border-t border-slate-200 items-end">
                  <div className="md:col-span-5">
                    <div className="text-[11px] font-medium text-slate-400 mb-1">Teacher Remarks</div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {activeResult.remarks ||
                        (activeResult.status === 'Pass'
                          ? 'Promoted / satisfactory performance in the evaluated examination.'
                          : 'Needs regular revision and additional academic support.')}
                    </p>
                  </div>

                  <div className="md:col-span-3 flex flex-col items-center justify-center text-center">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=80x80&color=0f172a&data=STUDENT:${encodeURIComponent(activeResult.studentId)}|EXAM:${encodeURIComponent(activeResult.examName)}|SCORE:${activeResult.percentage}%|STATUS:${activeResult.status}`}
                      alt="Result verification QR code"
                      className="w-16 h-16 bg-white p-1 rounded border border-slate-200"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-[10px] font-mono text-slate-400 mt-1">{activeResult.studentId}</span>
                  </div>

                  <div className="md:col-span-4 flex justify-between sm:justify-end items-end gap-6 pt-6 md:pt-0">
                    <div className="text-center pt-6 border-t border-slate-300 w-24">
                      <span className="text-[11px] font-medium text-slate-600">Class Teacher</span>
                    </div>
                    <div className="text-center pt-6 border-t border-slate-300 w-24 relative">
                      {settings.principalSignatureUrl && (
                        <img
                          src={settings.principalSignatureUrl}
                          alt="Principal Signature"
                          className="absolute bottom-5 left-1/2 -translate-x-1/2 h-9 object-contain mix-blend-multiply"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <span className="text-[11px] font-medium text-slate-600">Principal</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
