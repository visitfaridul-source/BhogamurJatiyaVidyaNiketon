import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  LineChart,
  Line
} from 'recharts';
import { CheckCircle2, XCircle, Eye, Edit2 } from 'lucide-react';
import type { StudentResult } from '../../context/SchoolContext';
import type { ResultGradingRules } from '../../context/WebsiteContext';
import {
  computeGradeDistribution,
  computeSubjectStats,
  computeExamTrend,
  getResultTotals,
  resolveGradingRules,
  getGradeTextColor
} from './resultAnalytics';
import { cn, findMatchingStudent, resolveResultRoll } from '../../lib/utils';

interface ResultAnalyticsViewProps {
  className: string;
  examLabel: string;
  filteredResults: StudentResult[];
  classAllResults: StudentResult[];
  students: any[];
  gradingRules?: Partial<ResultGradingRules>;
  isStudentOrParent: boolean;
  onInspectResult: (result: StudentResult) => void;
  onEditResult: (result: StudentResult) => void;
}

export default function ResultAnalyticsView({
  className,
  examLabel,
  filteredResults,
  classAllResults,
  students,
  gradingRules,
  isStudentOrParent,
  onInspectResult,
  onEditResult
}: ResultAnalyticsViewProps) {
  const rules = useMemo(() => resolveGradingRules(gradingRules), [gradingRules]);

  const metrics = useMemo(() => {
    const total = filteredResults.length;
    if (total === 0) {
      return {
        total: 0,
        passed: 0,
        failed: 0,
        passRate: 0,
        avgPct: 0,
        highestPct: 0,
        lowestPct: 0,
        distinctionCount: 0,
        topStudentName: ''
      };
    }
    const sorted = [...filteredResults].sort((a, b) => (Number(b.percentage) || 0) - (Number(a.percentage) || 0));
    const passed = filteredResults.filter((r) => r.status === 'Pass').length;
    const sum = filteredResults.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0);
    const distinctionCount = filteredResults.filter((r) => (Number(r.percentage) || 0) >= rules.distinctionPercentage).length;

    return {
      total,
      passed,
      failed: total - passed,
      passRate: Number(((passed / total) * 100).toFixed(1)),
      avgPct: Number((sum / total).toFixed(1)),
      highestPct: Number((Number(sorted[0]?.percentage) || 0).toFixed(1)),
      lowestPct: Number((Number(sorted[sorted.length - 1]?.percentage) || 0).toFixed(1)),
      distinctionCount,
      topStudentName: sorted[0]?.studentName || ''
    };
  }, [filteredResults, rules.distinctionPercentage]);

  const gradeDistribution = useMemo(
    () => computeGradeDistribution(filteredResults, rules),
    [filteredResults, rules]
  );

  const subjectStats = useMemo(
    () => computeSubjectStats(filteredResults, rules),
    [filteredResults, rules]
  );

  const examTrend = useMemo(
    () => computeExamTrend(classAllResults),
    [classAllResults]
  );

  const attentionList = useMemo(() => {
    return [...filteredResults]
      .filter((r) => r.status === 'Fail' || (Number(r.percentage) || 0) < rules.passPercentage + 10)
      .sort((a, b) => (Number(a.percentage) || 0) - (Number(b.percentage) || 0))
      .slice(0, 12);
  }, [filteredResults, rules.passPercentage]);

  if (filteredResults.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-800">No analytics data available</p>
        <p className="text-xs text-slate-500 mt-1">
          Add or import results for {className} ({examLabel}) to view grade distribution, subject averages, and exam trends.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Institutional Metrics Strip */}
      <div className="bg-white rounded-xl border border-slate-200 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-hidden">
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Evaluated</div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">{metrics.total}</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Pass Rate</div>
          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-lg font-semibold text-emerald-700">{metrics.passRate}%</span>
            <span className="text-xs text-slate-400">{metrics.passed}/{metrics.total}</span>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Class Mean</div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">{metrics.avgPct}%</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Highest</div>
          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-lg font-semibold text-slate-900">{metrics.highestPct}%</span>
            <span className="text-xs text-slate-400 truncate max-w-[90px]" title={metrics.topStudentName}>
              {metrics.topStudentName}
            </span>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Lowest</div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">{metrics.lowestPct}%</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-xs text-slate-500 font-medium">Distinction (≥{rules.distinctionPercentage}%)</div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">{metrics.distinctionCount}</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Grade Distribution */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Grade Distribution</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {className} · {examLabel}
              </p>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">Pass ≥{rules.passPercentage}%</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeDistribution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="grade" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                    fontSize: 12
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { share?: number; label?: string } }) => [
                    `${value} students (${props?.payload?.share ?? 0}%)`,
                    props?.payload?.label || 'Count'
                  ]}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {gradeDistribution.map((entry) => (
                    <Cell key={entry.grade} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-7 gap-1 text-center tabular-nums">
            {gradeDistribution.map((g) => (
              <div key={g.grade}>
                <div className="text-[11px] font-medium text-slate-500">{g.grade}</div>
                <div className="text-xs font-semibold text-slate-900 font-mono">{g.count}</div>
                <div className="text-[11px] text-slate-400">{g.share}%</div>
              </div>
            ))}
          </div>
        </div>

        {/* Exam Trend Across Academic Cycle */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Examination Progression</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Average score &amp; pass rate across exams in {className}
              </p>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">{examTrend.length} exam cycles</span>
          </div>
          {examTrend.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={examTrend} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="exam" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                      fontSize: 12
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      `${value}%`,
                      name === 'averagePct' ? 'Class Average' : 'Pass Rate'
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="averagePct"
                    stroke="#0f172a"
                    strokeWidth={2}
                    dot={{ r: 4, fill: '#0f172a' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="passRate"
                    stroke="#059669"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3.5, fill: '#059669' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              Add records from Unit 1, Unit 2, Half Yearly, or Annual exams to compare trends.
            </div>
          )}
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-slate-900 inline-block" />
                Class Average
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block" />
                Pass Rate
              </span>
            </div>
            <span className="text-slate-400 tabular-nums">
              {classAllResults.length} total class records
            </span>
          </div>
        </div>
      </div>

      {/* Subject-wise Performance Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Subject-wise Performance</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean score, pass rate (≥{rules.subjectPassPercentage}%), and score spread per subject
            </p>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">{subjectStats.length} subjects</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">Subject</th>
                <th className="px-3 py-2.5 text-right w-20">Appeared</th>
                <th className="px-3 py-2.5 w-48">Average Score</th>
                <th className="px-3 py-2.5 text-right w-24">Pass Rate</th>
                <th className="px-3 py-2.5 text-right w-24">Highest</th>
                <th className="px-3 py-2.5 text-right w-24">Lowest</th>
                <th className="px-4 py-2.5 text-right w-24">Below Pass</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {subjectStats.map((sub) => (
                <tr key={sub.subject} className="h-11 hover:bg-slate-50/75 transition-colors">
                  <td className="px-4 py-2 font-semibold text-slate-900">{sub.subject}</td>
                  <td className="px-3 py-2 text-right font-mono text-slate-600">{sub.appeared}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            sub.averagePct >= 75 ? 'bg-emerald-600' : sub.averagePct >= 50 ? 'bg-slate-700' : 'bg-amber-600'
                          )}
                          style={{ width: `${Math.min(100, Math.max(0, sub.averagePct))}%` }}
                        />
                      </div>
                      <span className="font-mono font-semibold text-slate-900 w-11 text-right">
                        {sub.averagePct}%
                      </span>
                    </div>
                  </td>
                  <td className={cn('px-3 py-2 text-right font-mono font-medium', sub.passRate >= 80 ? 'text-emerald-700' : sub.passRate >= 60 ? 'text-amber-700' : 'text-rose-700')}>
                    {sub.passRate}%
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-700">
                    {sub.highest}/{sub.maxMarks}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-500">
                    {sub.lowest}/{sub.maxMarks}
                  </td>
                  <td className={cn('px-4 py-2 text-right font-mono font-medium', sub.failCount > 0 ? 'text-rose-700' : 'text-slate-400')}>
                    {sub.failCount}
                  </td>
                </tr>
              ))}
              {subjectStats.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    No subject marks recorded in the selected scope.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Students Needing Attention */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Students Needing Attention</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Failed records and borderline scores below {rules.passPercentage + 10}%
            </p>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">{attentionList.length} shown</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 w-16 text-center">Roll</th>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Examination</th>
                <th className="px-3 py-2.5 text-right w-28">Marks</th>
                <th className="px-3 py-2.5 text-center w-16">Grade</th>
                <th className="px-3 py-2.5 text-center w-24">Status</th>
                <th className="px-4 py-2.5 text-right w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {attentionList.map((r) => {
                const matched = findMatchingStudent(students, r.studentId, r.studentName, r.className);
                const roll = resolveResultRoll(matched, r);
                const totals = getResultTotals(r);
                return (
                  <tr key={r.id} className="h-11 hover:bg-slate-50/75 transition-colors">
                    <td className="px-4 py-2 text-center font-mono text-slate-600">{roll || '-'}</td>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-900">{r.studentName}</span>
                      <span className="text-[11px] font-mono text-slate-400 ml-2">{r.studentId}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{r.examName}</td>
                    <td className="px-3 py-2 text-right font-mono">
                      <span className="font-semibold text-slate-900">{r.percentage}%</span>
                      <span className="text-[11px] text-slate-400 ml-1">
                        ({totals.obtained}{totals.max > 0 ? `/${totals.max}` : ''})
                      </span>
                    </td>
                    <td className={cn('px-3 py-2 text-center font-mono font-semibold', getGradeTextColor(r.grade))}>
                      {r.grade}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {r.status === 'Pass' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Borderline</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Fail</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectResult(r)}
                          className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          title="Inspect result"
                          aria-label={`Inspect result for ${r.studentName}`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!isStudentOrParent && (
                          <button
                            type="button"
                            onClick={() => onEditResult(r)}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            title="Edit marks"
                            aria-label={`Edit result for ${r.studentName}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {attentionList.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-emerald-700 font-medium">
                    All students in this selection are scoring comfortably above {rules.passPercentage + 10}%.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
