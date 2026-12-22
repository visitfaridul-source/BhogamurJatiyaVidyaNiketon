import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Download,
  Edit2,
  Trash2,
  FileText,
  CheckCircle2,
  XCircle,
  Loader2,
  Award
} from 'lucide-react';
import type { StudentResult } from '../../context/SchoolContext';
import type { ResultGradingRules } from '../../context/WebsiteContext';
import { evaluateSubjectsWithRules, getGradeTextColor, resolveGradingRules } from './resultAnalytics';
import { cn, findMatchingStudent, resolveResultRoll } from '../../lib/utils';

interface ResultDetailDrawerProps {
  result: StudentResult | null;
  schoolName: string;
  schoolLogo?: string | null;
  schoolAddress?: string;
  principalSignatureUrl?: string;
  students: any[];
  classRank?: number;
  classAveragePct: number;
  gradingRules?: Partial<ResultGradingRules>;
  isStudentOrParent: boolean;
  onClose: () => void;
  onEdit: (result: StudentResult) => void;
  onDelete: (id: string) => void;
  onOpenInStudio: (result: StudentResult) => void;
}

export default function ResultDetailDrawer({
  result,
  schoolName,
  schoolLogo,
  schoolAddress,
  principalSignatureUrl,
  students,
  classRank,
  classAveragePct,
  gradingRules,
  isStudentOrParent,
  onClose,
  onEdit,
  onDelete,
  onOpenInStudio
}: ResultDetailDrawerProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [result, onClose]);

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || !result) return;
    try {
      setIsExporting(true);
      const [{ toPng }, { jsPDF }] = await Promise.all([
        import('html-to-image'),
        import('jspdf')
      ]);
      const dataUrl = await toPng(sheetRef.current, {
        quality: 1.0,
        pixelRatio: 2,
        backgroundColor: '#ffffff'
      });
      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const margin = 12;
      const drawWidth = pdfWidth - margin * 2;
      const imgProps = pdf.getImageProperties(dataUrl);
      const drawHeight = (imgProps.height * drawWidth) / imgProps.width;
      pdf.addImage(dataUrl, 'PNG', margin, margin, drawWidth, drawHeight);
      const safeStudent = (result.studentName || 'Student').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const safeExam = (result.examName || 'Exam').replace(/[^a-zA-Z0-9_-]+/g, '_');
      pdf.save(`${safeStudent}_${safeExam}_Result.pdf`);
    } catch (err) {
      console.error('Failed to export result PDF:', err);
    } finally {
      setIsExporting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {result && (() => {
        const rules = resolveGradingRules(gradingRules);
        const evaluation = evaluateSubjectsWithRules(result.subjects || [], rules);
        const matched = findMatchingStudent(students, result.studentId, result.studentName, result.className);
        const displayRoll = resolveResultRoll(matched, result);
        const deltaFromAvg = Number(((Number(result.percentage) || 0) - classAveragePct).toFixed(1));

        return (
          <div className="fixed inset-0 z-[120] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label={`Result details for ${result.studentName || 'Student'}`}
              className="relative z-10 w-full max-w-2xl bg-slate-50 h-full shadow-2xl border-l border-slate-200 flex flex-col"
            >
              {/* Top Bar */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    {result.studentName || 'Unnamed Student'}
                  </h2>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                    <span className="font-mono">{result.studentId || '-'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{result.className || '-'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{result.examName || '-'}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
                  aria-label="Close result details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Action Strip */}
              <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isExporting}
                  className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{isExporting ? 'Generating...' : 'Download PDF'}</span>
                </button>
                {!isStudentOrParent && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenInStudio(result)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>Open in Studio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onEdit(result);
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>Edit Marks</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onDelete(result.id);
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-600 hover:text-rose-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ml-auto whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>

              {/* Scrollable Statement Preview */}
              <div className="flex-1 overflow-y-auto p-5">
                <div
                  ref={sheetRef}
                  className="bg-white rounded-xl border border-slate-200 p-6 space-y-5"
                >
                  {/* School Header */}
                  <div className="text-center border-b border-slate-200 pb-4">
                    {schoolLogo ? (
                      <img
                        src={schoolLogo}
                        alt={schoolName || 'School Logo'}
                        className="h-12 w-auto mx-auto mb-2 object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Award className="w-7 h-7 text-slate-700 mx-auto mb-1.5" />
                    )}
                    <h3 className="text-base font-semibold text-slate-900 tracking-tight">
                      {schoolName || 'School Name'}
                    </h3>
                    {schoolAddress && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{schoolAddress}</p>
                    )}
                    <p className="text-xs font-medium text-slate-700 mt-2">
                      Statement of Marks · {result.examName || ''}
                    </p>
                  </div>

                  {/* Student Metadata Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-100 pb-4">
                    <div>
                      <div className="text-[11px] text-slate-400">Student Name</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{result.studentName || '-'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Admission No</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">{result.studentId || '-'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Class &amp; Roll</div>
                      <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                        {result.className || '-'}
                        {matched?.section ? `-${matched.section}` : ''}
                        {displayRoll ? ` · Roll ${displayRoll}` : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Issued</div>
                      <div className="font-mono text-slate-700 mt-0.5">{new Date().toLocaleDateString('en-GB')}</div>
                    </div>
                  </div>

                  {/* Summary Hairline Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-lg overflow-hidden tabular-nums">
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[11px] text-slate-500">Total</div>
                      <div className="text-sm font-semibold font-mono text-slate-900 mt-0.5">
                        {evaluation.totalObtained}/{evaluation.totalMax}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[11px] text-slate-500">Percentage</div>
                      <div className="text-sm font-semibold font-mono text-slate-900 mt-0.5">
                        {result.percentage}%
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[11px] text-slate-500">Grade / Rank</div>
                      <div className="text-sm font-semibold font-mono mt-0.5">
                        <span className={getGradeTextColor(result.grade)}>{result.grade}</span>
                        {classRank ? <span className="text-slate-400 font-normal"> · #{classRank}</span> : null}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-center">
                      <div className="text-[11px] text-slate-500">Status</div>
                      <div
                        className={cn(
                          'text-sm font-semibold mt-0.5 inline-flex items-center justify-center gap-1',
                          result.status === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                        )}
                      >
                        {result.status === 'Pass' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{result.status}</span>
                      </div>
                    </div>
                  </div>

                  {/* Subject Breakdown Table */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-semibold text-slate-900">Subject Breakdown</h4>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {deltaFromAvg >= 0 ? `+${deltaFromAvg}%` : `${deltaFromAvg}%`} vs class avg ({classAveragePct}%)
                      </span>
                    </div>
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse tabular-nums">
                        <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2">Subject</th>
                            <th className="px-2 py-2 text-right w-20">Max</th>
                            <th className="px-2 py-2 text-right w-24">Obtained</th>
                            <th className="px-3 py-2 w-28">Performance</th>
                            <th className="px-3 py-2 text-center w-20">Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {evaluation.subjectDetails.map((sub, idx) => (
                            <tr key={`${sub.subject}-${idx}`} className="h-9">
                              <td className="px-3 py-1.5 font-medium text-slate-800">{sub.subject}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-slate-500">{sub.maxMarks}</td>
                              <td className="px-2 py-1.5 text-right font-mono font-semibold text-slate-900">
                                {sub.obtainedMarks}
                              </td>
                              <td className="px-3 py-1.5">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className={cn(
                                        'h-full rounded-full',
                                        sub.passed ? 'bg-slate-800' : 'bg-rose-600'
                                      )}
                                      style={{ width: `${Math.min(100, Math.max(0, sub.percentage))}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] font-mono text-slate-500 w-9 text-right">
                                    {Math.round(sub.percentage)}%
                                  </span>
                                </div>
                              </td>
                              <td
                                className={cn(
                                  'px-3 py-1.5 text-center font-medium',
                                  sub.passed ? 'text-emerald-700' : 'text-rose-700'
                                )}
                              >
                                {sub.passed ? 'Pass' : 'Fail'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-slate-50 border-t border-slate-200 font-semibold">
                          <tr>
                            <td className="px-3 py-2 text-slate-700">Grand Total</td>
                            <td className="px-2 py-2 text-right font-mono text-slate-700">{evaluation.totalMax}</td>
                            <td className="px-2 py-2 text-right font-mono text-slate-900">{evaluation.totalObtained}</td>
                            <td className="px-3 py-2 text-right font-mono text-slate-700">{result.percentage}%</td>
                            <td className={cn('px-3 py-2 text-center', result.status === 'Pass' ? 'text-emerald-700' : 'text-rose-700')}>
                              {result.status}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Remarks & Signature Footer */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                    <div className="flex-1">
                      <div className="text-[11px] text-slate-400 mb-1">Teacher Remarks</div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {result.remarks ||
                          (result.status === 'Pass'
                            ? 'Satisfactory performance across evaluated subjects.'
                            : 'Additional revision and academic support recommended.')}
                      </p>
                    </div>
                    <div className="text-center w-32 shrink-0 pt-6 border-t border-slate-300 relative">
                      {principalSignatureUrl && (
                        <img
                          src={principalSignatureUrl}
                          alt="Principal signature"
                          className="h-8 object-contain absolute bottom-5 left-1/2 -translate-x-1/2 mix-blend-multiply"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <span className="text-[11px] font-medium text-slate-600">Principal</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        );
      })()}
    </AnimatePresence>,
    document.body
  );
}
