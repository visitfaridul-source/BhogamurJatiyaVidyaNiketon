import React, { useMemo, useState } from 'react';
import { Award, Download, Printer, CheckCircle2, XCircle, Eye } from 'lucide-react';
import type { StudentResult } from '../../context/SchoolContext';
import {
  computeScopedRanks,
  getResultTotals,
  getGradeTextColor,
  exportSelectedResultsExcel
} from './resultAnalytics';
import { cn, findMatchingStudent, resolveResultRoll } from '../../lib/utils';

interface ResultMeritListViewProps {
  schoolName: string;
  className: string;
  examLabel: string;
  results: StudentResult[];
  students: any[];
  onInspectResult: (result: StudentResult) => void;
}

export default function ResultMeritListView({
  schoolName,
  className,
  examLabel,
  results,
  students,
  onInspectResult
}: ResultMeritListViewProps) {
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [onlyPassed, setOnlyPassed] = useState(false);

  const sections = useMemo(() => {
    const set = new Set<string>();
    results.forEach((r) => {
      const matched = findMatchingStudent(students, r.studentId, r.studentName, r.className);
      const sec = (matched?.section || '').trim();
      if (sec) set.add(sec);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [results, students]);

  const rankedRows = useMemo(() => {
    const baseFiltered = results.filter((r) => {
      if (onlyPassed && r.status !== 'Pass') return false;
      if (sectionFilter !== 'ALL') {
        const matched = findMatchingStudent(students, r.studentId, r.studentName, r.className);
        if ((matched?.section || '').trim() !== sectionFilter) return false;
      }
      return true;
    });

    const rankMap = computeScopedRanks(baseFiltered);

    const sorted = [...baseFiltered].sort((a, b) => {
      const rankA = rankMap.get(a.id) ?? 9999;
      const rankB = rankMap.get(b.id) ?? 9999;
      if (rankA !== rankB) return rankA - rankB;
      return (a.studentName || '').localeCompare(b.studentName || '');
    });

    return { sorted, rankMap };
  }, [results, students, sectionFilter, onlyPassed]);

  const topThree = rankedRows.sorted.slice(0, 3);

  const handleExport = () => {
    exportSelectedResultsExcel(
      rankedRows.sorted,
      students,
      rankedRows.rankMap,
      `Merit_List_${className}_${examLabel}`
    );
  };

  if (results.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-800">No merit records available</p>
        <p className="text-xs text-slate-500 mt-1">
          Select an examination with recorded marks to generate the official ranked merit list.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Class Merit List</h3>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
            <span>{className}</span>
            <span aria-hidden="true">·</span>
            <span>{examLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{rankedRows.sorted.length} ranked</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sections.length > 0 && (
            <select
              aria-label="Filter merit list by section"
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-400 cursor-pointer"
            >
              <option value="ALL">All Sections</option>
              {sections.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          )}
          <label className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyPassed}
              onChange={(e) => setOnlyPassed(e.target.checked)}
              className="rounded border-slate-300 text-slate-900 focus:ring-slate-400"
            />
            <span>Passed only</span>
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Top 3 Institutional Highlights */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 print:grid-cols-3">
          {topThree.map((item) => {
            const rank = rankedRows.rankMap.get(item.id) ?? 1;
            const matched = findMatchingStudent(students, item.studentId, item.studentName, item.className);
            const roll = resolveResultRoll(matched, item);
            const totals = getResultTotals(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onInspectResult(item)}
                className="text-left bg-white rounded-xl border border-slate-200 hover:border-slate-300 p-4 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <Award className={cn('w-3.5 h-3.5', rank === 1 ? 'text-amber-600' : 'text-slate-400')} />
                      <span className="tabular-nums">Rank #{rank}</span>
                      {roll && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Roll {roll}</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                      {item.studentName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">{item.studentId}</div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-lg font-semibold font-mono text-slate-900">{item.percentage}%</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {totals.obtained}{totals.max > 0 ? `/${totals.max}` : ''}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Printable Ranked Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden print:border-slate-400">
        <div className="hidden print:block px-6 pt-5 pb-3 border-b border-slate-300 text-center">
          <div className="text-lg font-semibold text-slate-900">{schoolName}</div>
          <div className="text-xs text-slate-600 mt-0.5">
            Official Merit List · {className} · {examLabel}
            {sectionFilter !== 'ALL' ? ` · Section ${sectionFilter}` : ''}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 w-16 text-center">Rank</th>
                <th className="px-2 py-2.5 w-16 text-center">Roll</th>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5 w-24">Section</th>
                <th className="px-3 py-2.5">Examination</th>
                <th className="px-3 py-2.5 text-right w-28">Marks</th>
                <th className="px-3 py-2.5 text-right w-20">%</th>
                <th className="px-3 py-2.5 text-center w-16">Grade</th>
                <th className="px-3 py-2.5 text-center w-24">Status</th>
                <th className="px-4 py-2.5 text-right w-16 print:hidden">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {rankedRows.sorted.map((item) => {
                const rank = rankedRows.rankMap.get(item.id) ?? 1;
                const matched = findMatchingStudent(students, item.studentId, item.studentName, item.className);
                const roll = resolveResultRoll(matched, item);
                const totals = getResultTotals(item);
                const sec = (matched?.section || '').trim();
                return (
                  <tr
                    key={item.id}
                    onClick={() => onInspectResult(item)}
                    className="h-11 hover:bg-slate-50/75 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-2 text-center font-mono font-semibold text-slate-900">
                      #{rank}
                    </td>
                    <td className="px-2 py-2 text-center font-mono text-slate-600">{roll || '-'}</td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900">{item.studentName}</span>
                      <span className="text-[11px] font-mono text-slate-400 ml-2">{item.studentId}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{sec ? `Sec ${sec}` : '-'}</td>
                    <td className="px-3 py-2 text-slate-600">{item.examName}</td>
                    <td className="px-3 py-2 text-right font-mono text-slate-700">
                      {totals.obtained}{totals.max > 0 ? ` / ${totals.max}` : ''}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                      {item.percentage}%
                    </td>
                    <td className={cn('px-3 py-2 text-center font-mono font-semibold', getGradeTextColor(item.grade))}>
                      {item.grade}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {item.status === 'Pass' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pass</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Fail</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right print:hidden">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectResult(item);
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        aria-label={`View result for ${item.studentName}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
