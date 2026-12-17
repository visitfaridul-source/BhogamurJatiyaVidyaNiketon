import React, { useState } from 'react';
import { StudentResult } from '../context/SchoolContext';
import { useWebsite } from '../context/WebsiteContext';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, CheckCircle2, XCircle, Award, Printer, Download, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatSerialRoll } from '../lib/utils';
import { db } from '../firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

export default function ResultPage() {
  const { settings } = useWebsite();
  const [admNo, setAdmNo] = useState('');
  const [fullName, setFullName] = useState('');
  const [searchedResult, setSearchedResult] = useState<StudentResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isPrinting, setIsPrinting] = useState(false);
  const navigate = useNavigate();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasSearched(true);
    setError('');
    setSearchedResult(null);

    if (!admNo.trim() || !fullName.trim()) {
      setError('Please enter both Admission Number and Full Name.');
      return;
    }

    try {
      setIsLoading(true);

      // Perform a direct, secure query looking up the specific admission number
      const resultsRef = collection(db, 'results');
      const q = query(resultsRef, where('studentId', '==', admNo.trim()));
      const querySnapshot = await getDocs(q);

      const matchedResults: StudentResult[] = [];
      querySnapshot.forEach((doc) => {
        matchedResults.push({ id: doc.id, ...doc.data() } as StudentResult);
      });

      // Find by student name in-memory with case-insensitive matching
      const result = matchedResults.find(
        r => r.studentName.trim().toLowerCase() === fullName.trim().toLowerCase()
      );

      if (result) {
        // Check if restricted by admin
        const isRestricted = settings.restrictedResultClasses?.some(
          c => result.className.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(result.className.toLowerCase())
        );
        if (isRestricted) {
          setError(`The results for ${result.className} are currently restricted/locked by the school management. Please contact the administration.`);
          setIsLoading(false);
          return;
        }

        // To calculate rank safely, query peer results for the same exam and class only
        const peerQuery = query(
          resultsRef,
          where('className', '==', result.className),
          where('examName', '==', result.examName)
        );
        const peerSnapshot = await getDocs(peerQuery);
        const peerResults: StudentResult[] = [];
        peerSnapshot.forEach((doc) => {
          peerResults.push({ id: doc.id, ...doc.data() } as StudentResult);
        });

        // Sort peer results by percentage
        peerResults.sort((a, b) => b.percentage - a.percentage);

        let rank = 1;
        for (let i = 0; i < peerResults.length; i++) {
          if (peerResults[i].id === result.id) {
            rank = i + 1;
            break;
          }
        }

        const resultWithRank = { ...result, rank };
        setSearchedResult(resultWithRank as StudentResult & { rank: number });
      } else {
        setError('No matching result found. Please check your credentials.');
      }
    } catch (err) {
      console.error("Failed to query result: ", err);
      setError('An error occurred while fetching the result. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = async () => {
    const marksheetElement = document.getElementById('marksheet-content');
    if (!marksheetElement) return;

    try {
      setIsPrinting(true);
      // Hide the print button temporarily during capture
      const printBtn = document.getElementById('print-action-btn');
      if (printBtn) printBtn.style.display = 'none';

      // Dynamically import libraries to prevent any bundle/react conflict
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import('html-to-image'),
        import('jspdf')
      ]);

      // Capture the element
      const dataUrl = await toPng(marksheetElement, {
        quality: 1.0,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });

      if (printBtn) printBtn.style.display = 'flex';

      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      
      // Calculate total image height based on standard A4 width
      const imgProps = pdf.getImageProperties(dataUrl);
      const imgHeight = (imgProps.height * pdfWidth) / imgProps.width;

      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(dataUrl, 'PNG', 0, position, pdfWidth, imgHeight);
      heightLeft -= pageHeight;

      // Add subsequent pages if content overflows
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`${searchedResult?.studentName?.replace(/\s+/g, '_')}_Marksheet.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate marksheet PDF. Please try again.');
      const printBtn = document.getElementById('print-action-btn');
      if (printBtn) printBtn.style.display = 'flex';
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans selection:bg-blue-500/30 flex flex-col print:bg-white">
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
      {/* Compact Top Bar (Hidden when printing) */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </button>
          <span className="text-sm font-bold text-slate-900 tracking-tight truncate">
            {settings.schoolName}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center px-4 py-6 sm:py-8 w-full print:p-0 print:m-0 print:block">
        <div className="w-full max-w-4xl mx-auto">
          {/* Economical Search Panel */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 mb-5 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">{settings.resultPageTitle}</h1>
                <p className="text-xs sm:text-sm text-slate-500">{settings.resultPageSubtitle}</p>
              </div>
              <Award className="w-6 h-6 text-indigo-600 shrink-0 hidden sm:block" />
            </div>

            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                placeholder="Admission Number (e.g. ADM2023001)"
                value={admNo}
                onChange={(e) => setAdmNo(e.target.value)}
                disabled={isLoading}
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white text-slate-800 font-medium disabled:opacity-60"
              />
              <input
                type="text"
                placeholder="Full Name (e.g. AARAV SHARMA)"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={isLoading}
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white text-slate-800 font-medium disabled:opacity-60"
              />
              <button 
                type="submit"
                disabled={isLoading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-5 rounded-lg text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>{isLoading ? 'Searching...' : 'Find Result'}</span>
              </button>
            </form>

            <AnimatePresence>
              {hasSearched && error && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-3"
                >
                  <div className="px-3.5 py-2.5 bg-rose-50 text-rose-700 rounded-lg text-xs sm:text-sm font-medium border border-rose-200 flex items-center gap-2">
                    <XCircle className="w-4 h-4 shrink-0" /> {error}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Economical Print-Ready Marksheet */}
          <AnimatePresence>
            {searchedResult && (
              <motion.div
                id="marksheet-content"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white p-5 sm:p-7 rounded-xl border border-slate-300 relative overflow-hidden print:shadow-none print:border-none print:p-0"
              >
                {/* Background Watermark */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.03]">
                  {settings.logoUrl ? (
                    <img src={settings.logoUrl} alt="Watermark" className="w-80 h-80 object-contain grayscale" />
                  ) : (
                    <Award className="w-80 h-80 text-slate-900" />
                  )}
                </div>

                {/* Print CTA */}
                <div className="absolute top-4 right-4 print:hidden flex gap-2 z-10" id="print-action-btn">
                  <button
                    onClick={handlePrint}
                    disabled={isPrinting}
                    className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-lg font-semibold text-xs transition-colors disabled:opacity-70 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                     {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} 
                     {isPrinting ? 'Generating PDF...' : 'Download PDF / Print'}
                  </button>
                </div>

                {/* Compact Institutional Header */}
                <div className="text-center border-b border-slate-200 pb-4 mb-4 relative z-10 pt-6 sm:pt-0">
                  <div className="flex flex-col items-center justify-center">
                    {settings.logoUrl ? (
                      <img src={settings.logoUrl} alt="Logo" className="h-14 sm:h-16 mx-auto mb-1.5 object-contain" />
                    ) : (
                      <Award className="w-8 h-8 text-indigo-700 mb-1.5" />
                    )}
                    <h1 className="text-xl sm:text-2xl font-black text-slate-900 uppercase tracking-wide">BHOGAMUR JATIYA VIDYA NIKETON</h1>
                    <p className="text-[11px] text-slate-500 font-semibold">ESTD. 2004 · GORESWAR, ASSAM · Under Shishu Shiksha Samiti, Assam</p>
                    <p className="text-xs font-bold text-indigo-700 uppercase tracking-wider mt-2">
                      {searchedResult.examName} — Statement of Marks
                    </p>
                  </div>
                </div>

                {/* Compact Student Details Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 text-xs relative z-10 bg-slate-50 px-3.5 py-2.5 rounded-lg border border-slate-200">
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase tracking-wider">Student Name</span>
                    <span className="font-bold text-slate-900 uppercase">{searchedResult.studentName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase tracking-wider">Admission No</span>
                    <span className="font-bold text-slate-900 font-mono tabular-nums">{searchedResult.studentId}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase tracking-wider">Class & Roll</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {searchedResult.className} · Roll {formatSerialRoll(searchedResult.roll) || searchedResult.roll || '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px] uppercase tracking-wider">Date of Issue</span>
                    <span className="font-bold text-slate-900 tabular-nums">{new Date().toLocaleDateString('en-GB')}</span>
                  </div>
                </div>

                {/* Dense Tabular Marks Table */}
                <div className="mb-4 relative z-10">
                  <table className="w-full text-left border-collapse border border-slate-300 text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 uppercase text-[11px] font-bold tracking-wider">
                        <th className="border border-slate-300 px-3 py-2">Subject Name</th>
                        <th className="border border-slate-300 px-3 py-2 text-right w-24">Max Marks</th>
                        <th className="border border-slate-300 px-3 py-2 text-right w-28">Obtained</th>
                      </tr>
                    </thead>
                    <tbody className="text-slate-800 font-medium tabular-nums">
                      {searchedResult.subjects.map((sub, idx) => (
                        <tr key={idx} className="even:bg-slate-50/50">
                          <td className="border border-slate-300 px-3 py-2 font-semibold text-slate-800">{sub.subject}</td>
                          <td className="border border-slate-300 px-3 py-2 text-right text-slate-500 font-mono">{sub.maxMarks}</td>
                          <td className="border border-slate-300 px-3 py-2 text-right font-bold text-slate-900 font-mono">{sub.obtainedMarks}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-100 text-slate-900 font-bold tabular-nums">
                      <tr>
                        <td className="border border-slate-300 px-3 py-2 text-right uppercase text-xs tracking-wider">Total</td>
                        <td className="border border-slate-300 px-3 py-2 text-right font-mono">{searchedResult.subjects.reduce((acc, curr) => acc + curr.maxMarks, 0)}</td>
                        <td className="border border-slate-300 px-3 py-2 text-right font-mono text-indigo-800">{searchedResult.totalMarks}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Compact Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 relative z-10 tabular-nums">
                  <div className="border border-slate-200 bg-slate-50 px-3 py-2 rounded-lg text-center">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Percentage</div>
                    <div className="text-base font-bold text-slate-900 font-mono">{searchedResult.percentage}%</div>
                  </div>
                  <div className="border border-slate-200 bg-slate-50 px-3 py-2 rounded-lg text-center">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Grade</div>
                    <div className="text-base font-bold text-slate-900 font-mono">{searchedResult.grade}</div>
                  </div>
                  <div className="border border-slate-200 bg-slate-50 px-3 py-2 rounded-lg text-center">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Class Rank</div>
                    <div className="text-base font-bold text-slate-900 font-mono">#{(searchedResult as any).rank}</div>
                  </div>
                  <div className={cn("border px-3 py-2 rounded-lg text-center", searchedResult.status === 'Pass' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800')}>
                    <div className="text-[10px] font-semibold uppercase tracking-wider">Result Status</div>
                    <div className="text-base font-bold flex items-center justify-center gap-1">
                       {searchedResult.status === 'Pass' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                       {searchedResult.status.toUpperCase()}
                     </div>
                  </div>
                </div>

                {/* Remarks, QR & Signatures */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-200 relative z-10 items-end">
                  <div className="md:col-span-5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Teacher Remarks</p>
                    <p className="text-xs font-medium text-slate-700 bg-slate-50 px-3 py-2 border border-slate-200 rounded-lg leading-relaxed">
                      {searchedResult.remarks || (searchedResult.status === 'Pass' ? 'Promoted to the next class with merit.' : 'Needs continuous support and regular revisions.')}
                    </p>
                  </div>

                  <div className="md:col-span-3 flex flex-col items-center justify-center text-center">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=80x80&color=1e293b&data=STUDENT:${searchedResult.studentId}|NAME:${encodeURIComponent(searchedResult.studentName)}|SCORE:${searchedResult.percentage}%|STATUS:${searchedResult.status}`}
                      alt="Verification Token"
                      className="w-16 h-16 bg-white p-1 rounded border border-slate-200"
                      referrerPolicy="no-referrer"
                    />
                    <span className="text-[9px] font-mono text-slate-400 mt-1">{searchedResult.studentId}</span>
                  </div>

                  <div className="md:col-span-4 flex justify-between sm:justify-end items-end gap-6 pt-6 md:pt-0">
                    <div className="text-center pt-6 border-t border-slate-300 w-24">
                      <span className="text-[11px] font-semibold text-slate-600 uppercase">Teacher</span>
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
                      <span className="text-[11px] font-semibold text-slate-600 uppercase">Principal</span>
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
