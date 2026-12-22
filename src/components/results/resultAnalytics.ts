import * as XLSX from 'xlsx';
import type { StudentResult, SubjectMark } from '../../context/SchoolContext';
import type { ResultGradingRules } from '../../context/WebsiteContext';
import { DEFAULT_RESULT_GRADING_RULES } from '../../context/WebsiteContext';
import { findMatchingStudent, resolveResultRoll } from '../../lib/utils';

export type ExamBucketId = 'ALL' | 'Unit Test 1' | 'Unit Test 2' | 'Half Yearly Examination' | 'Annual Examination';

export interface GradeBand {
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D' | 'F';
  min: number;
  max: number;
  label: string;
  color: string;
}

export const GRADE_ORDER: GradeBand['grade'][] = ['A+', 'A', 'B+', 'B', 'C', 'D', 'F'];

export function getGradeScale(passPercentage = 40): GradeBand[] {
  const safePass = Math.max(20, Math.min(60, Math.round(passPercentage)));
  return [
    { grade: 'A+', min: 90, max: 100, label: 'Outstanding', color: '#047857' },
    { grade: 'A', min: 80, max: 89.99, label: 'Excellent', color: '#059669' },
    { grade: 'B+', min: 70, max: 79.99, label: 'Very Good', color: '#0f766e' },
    { grade: 'B', min: 60, max: 69.99, label: 'Good', color: '#334155' },
    { grade: 'C', min: 50, max: 59.99, label: 'Average', color: '#b45309' },
    { grade: 'D', min: safePass, max: 49.99, label: 'Pass', color: '#d97706' },
    { grade: 'F', min: 0, max: safePass - 0.01, label: 'Needs Improvement', color: '#be123c' }
  ];
}

export function resolveGradingRules(rules?: Partial<ResultGradingRules> | null): ResultGradingRules {
  return {
    passPercentage:
      typeof rules?.passPercentage === 'number' && !Number.isNaN(rules.passPercentage)
        ? Math.max(20, Math.min(60, Math.round(rules.passPercentage)))
        : DEFAULT_RESULT_GRADING_RULES.passPercentage,
    distinctionPercentage:
      typeof rules?.distinctionPercentage === 'number' && !Number.isNaN(rules.distinctionPercentage)
        ? Math.max(60, Math.min(95, Math.round(rules.distinctionPercentage)))
        : DEFAULT_RESULT_GRADING_RULES.distinctionPercentage,
    requireSubjectPass: Boolean(rules?.requireSubjectPass),
    subjectPassPercentage:
      typeof rules?.subjectPassPercentage === 'number' && !Number.isNaN(rules.subjectPassPercentage)
        ? Math.max(15, Math.min(50, Math.round(rules.subjectPassPercentage)))
        : DEFAULT_RESULT_GRADING_RULES.subjectPassPercentage
  };
}

export function computeGradeFromPercentage(pct: number, rules?: Partial<ResultGradingRules> | null): GradeBand['grade'] {
  const { passPercentage } = resolveGradingRules(rules);
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= passPercentage) return 'D';
  return 'F';
}

export function evaluateSubjectsWithRules(
  subjects: SubjectMark[],
  rules?: Partial<ResultGradingRules> | null
) {
  const cfg = resolveGradingRules(rules);
  let totalMax = 0;
  let totalObtained = 0;
  let failedSubjects = 0;

  const subjectDetails = (subjects || []).map((sub) => {
    const max = Number(sub.maxMarks) || 0;
    const obtained = Number(sub.obtainedMarks) || 0;
    const pct = max > 0 ? (obtained / max) * 100 : 0;
    const minPass = max > 0 ? (max * cfg.subjectPassPercentage) / 100 : 0;
    const isPass = max > 0 ? obtained >= minPass : true;
    totalMax += max;
    totalObtained += obtained;
    if (!isPass && max > 0) failedSubjects += 1;
    return {
      subject: sub.subject || 'Untitled Subject',
      maxMarks: max,
      obtainedMarks: obtained,
      percentage: Number(pct.toFixed(1)),
      minPassMarks: Number(minPass.toFixed(1)),
      passed: isPass
    };
  });

  const percentage = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
  const passedOverall = percentage >= cfg.passPercentage && (!cfg.requireSubjectPass || failedSubjects === 0);
  const grade = passedOverall ? computeGradeFromPercentage(percentage, cfg) : 'F';

  return {
    totalMax,
    totalObtained,
    percentage: Number(percentage.toFixed(2)),
    grade,
    status: (passedOverall ? 'Pass' : 'Fail') as 'Pass' | 'Fail',
    failedSubjects,
    subjectDetails
  };
}

export function getResultTotals(result: StudentResult): { obtained: number; max: number; failedSubjectCount: number } {
  const subs = result.subjects || [];
  let max = 0;
  let obtained = 0;
  let failedSubjectCount = 0;
  subs.forEach((s) => {
    const sMax = Number(s.maxMarks) || 0;
    const sObt = Number(s.obtainedMarks) || 0;
    max += sMax;
    obtained += sObt;
    if (sMax > 0 && (sObt / sMax) * 100 < 33) {
      failedSubjectCount += 1;
    }
  });
  if (obtained === 0 && Number(result.totalMarks) > 0) {
    obtained = Number(result.totalMarks) || 0;
  }
  return { obtained, max, failedSubjectCount };
}

export function normalizeExamBucket(examName: string): ExamBucketId | 'OTHER' {
  const e = (examName || '').toLowerCase().trim();
  if (e.includes('unit test 1') || e.includes('unit 1') || e.includes('ut 1') || e.includes('ut-1') || e === 'ut1') {
    return 'Unit Test 1';
  }
  if (e.includes('unit test 2') || e.includes('unit 2') || e.includes('ut 2') || e.includes('ut-2') || e === 'ut2') {
    return 'Unit Test 2';
  }
  if (e.includes('half yearly') || e.includes('half') || e.includes('mid') || e.includes('term 1')) {
    return 'Half Yearly Examination';
  }
  if (e.includes('annual') || e.includes('final') || e.includes('yearly') || e.includes('term 2')) {
    return 'Annual Examination';
  }
  return 'OTHER';
}

/**
 * Computes tie-aware standard competition ranking (1, 2, 2, 4...)
 * scoped strictly within each (baseClass + examName) group.
 */
export function computeScopedRanks(results: StudentResult[]): Map<string, number> {
  const groups = new Map<string, StudentResult[]>();

  results.forEach((r) => {
    const baseClass = (r.className || '').split('-')[0].trim().toLowerCase();
    const examKey = (r.examName || '').trim().toLowerCase();
    const key = `${baseClass}__${examKey}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  });

  const rankMap = new Map<string, number>();

  groups.forEach((list) => {
    const sorted = [...list].sort((a, b) => {
      const pctDiff = (Number(b.percentage) || 0) - (Number(a.percentage) || 0);
      if (Math.abs(pctDiff) > 0.001) return pctDiff;
      return (Number(b.totalMarks) || 0) - (Number(a.totalMarks) || 0);
    });

    let currentRank = 1;
    sorted.forEach((item, idx) => {
      if (idx > 0) {
        const prev = sorted[idx - 1];
        const samePct = Math.abs((Number(item.percentage) || 0) - (Number(prev.percentage) || 0)) <= 0.001;
        const sameTotal = (Number(item.totalMarks) || 0) === (Number(prev.totalMarks) || 0);
        if (!samePct || !sameTotal) {
          currentRank = idx + 1;
        }
      }
      rankMap.set(item.id, currentRank);
    });
  });

  return rankMap;
}

export interface GradeDistributionItem {
  grade: GradeBand['grade'];
  count: number;
  share: number;
  color: string;
  label: string;
}

export function computeGradeDistribution(
  results: StudentResult[],
  rules?: Partial<ResultGradingRules> | null
): GradeDistributionItem[] {
  const scale = getGradeScale(resolveGradingRules(rules).passPercentage);
  const counts = new Map<string, number>();
  GRADE_ORDER.forEach((g) => counts.set(g, 0));

  results.forEach((r) => {
    const normalized = GRADE_ORDER.includes(r.grade as GradeBand['grade'])
      ? (r.grade as GradeBand['grade'])
      : computeGradeFromPercentage(Number(r.percentage) || 0, rules);
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  });

  const total = results.length;
  return scale.map((band) => {
    const count = counts.get(band.grade) || 0;
    return {
      grade: band.grade,
      count,
      share: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
      color: band.color,
      label: band.label
    };
  });
}

export interface SubjectStatItem {
  subject: string;
  appeared: number;
  averagePct: number;
  passRate: number;
  highest: number;
  lowest: number;
  maxMarks: number;
  failCount: number;
}

export function computeSubjectStats(
  results: StudentResult[],
  rules?: Partial<ResultGradingRules> | null
): SubjectStatItem[] {
  const cfg = resolveGradingRules(rules);
  const map = new Map<
    string,
    { label: string; pctSum: number; appeared: number; passCount: number; highest: number; lowest: number; maxMarks: number }
  >();

  results.forEach((r) => {
    (r.subjects || []).forEach((s) => {
      const label = (s.subject || '').trim();
      const max = Number(s.maxMarks) || 0;
      if (!label || max <= 0) return;
      const obtained = Number(s.obtainedMarks) || 0;
      const pct = (obtained / max) * 100;
      const key = label.toLowerCase();

      if (!map.has(key)) {
        map.set(key, {
          label,
          pctSum: 0,
          appeared: 0,
          passCount: 0,
          highest: obtained,
          lowest: obtained,
          maxMarks: max
        });
      }

      const entry = map.get(key)!;
      entry.pctSum += pct;
      entry.appeared += 1;
      if (pct >= cfg.subjectPassPercentage) entry.passCount += 1;
      if (obtained > entry.highest) entry.highest = obtained;
      if (obtained < entry.lowest) entry.lowest = obtained;
      if (max > entry.maxMarks) entry.maxMarks = max;
    });
  });

  return Array.from(map.values())
    .map((e) => ({
      subject: e.label,
      appeared: e.appeared,
      averagePct: e.appeared > 0 ? Number((e.pctSum / e.appeared).toFixed(1)) : 0,
      passRate: e.appeared > 0 ? Number(((e.passCount / e.appeared) * 100).toFixed(1)) : 0,
      highest: e.highest,
      lowest: e.lowest,
      maxMarks: e.maxMarks,
      failCount: e.appeared - e.passCount
    }))
    .sort((a, b) => b.averagePct - a.averagePct);
}

export interface ExamTrendPoint {
  exam: string;
  averagePct: number;
  passRate: number;
  count: number;
}

export function computeExamTrend(classResults: StudentResult[]): ExamTrendPoint[] {
  const ordered: { id: ExamBucketId; label: string }[] = [
    { id: 'Unit Test 1', label: 'Unit 1' },
    { id: 'Unit Test 2', label: 'Unit 2' },
    { id: 'Half Yearly Examination', label: 'Half Yearly' },
    { id: 'Annual Examination', label: 'Annual' }
  ];

  const points: ExamTrendPoint[] = [];

  ordered.forEach((slot) => {
    const matched = classResults.filter((r) => normalizeExamBucket(r.examName) === slot.id);
    if (matched.length === 0) return;
    const avg = matched.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0) / matched.length;
    const passed = matched.filter((r) => r.status === 'Pass').length;
    points.push({
      exam: slot.label,
      averagePct: Number(avg.toFixed(1)),
      passRate: Number(((passed / matched.length) * 100).toFixed(1)),
      count: matched.length
    });
  });

  return points;
}

export function getGradeTextColor(grade: string): string {
  if (grade === 'A+' || grade === 'A') return 'text-emerald-700';
  if (grade === 'B+' || grade === 'B') return 'text-slate-800';
  if (grade === 'C' || grade === 'D') return 'text-amber-700';
  return 'text-rose-700';
}

export function exportSelectedResultsExcel(
  rows: StudentResult[],
  students: any[],
  rankMap: Map<string, number>,
  filenameLabel: string
) {
  const subjectSet = new Set<string>();
  rows.forEach((r) => {
    (r.subjects || []).forEach((s) => {
      if (s.subject?.trim()) subjectSet.add(s.subject.trim());
    });
  });
  const subjects = Array.from(subjectSet);

  const sheetData = rows.map((r) => {
    const matched = findMatchingStudent(students, r.studentId, r.studentName, r.className);
    const roll = resolveResultRoll(matched, r);
    const totals = getResultTotals(r);
    const rowObj: Record<string, string | number> = {
      Rank: rankMap.get(r.id) ?? '',
      Roll: roll,
      'Admission No': r.studentId,
      'Student Name': r.studentName,
      Class: r.className,
      Section: matched?.section || '',
      Examination: r.examName
    };
    subjects.forEach((subName) => {
      const found = (r.subjects || []).find((s) => (s.subject || '').trim().toLowerCase() === subName.toLowerCase());
      rowObj[subName] = found ? Number(found.obtainedMarks) : '';
    });
    rowObj['Obtained Total'] = totals.obtained;
    rowObj['Max Total'] = totals.max;
    rowObj['Percentage (%)'] = Number(r.percentage) || 0;
    rowObj['Grade'] = r.grade;
    rowObj['Status'] = r.status;
    rowObj['Remarks'] = r.remarks || '';
    return rowObj;
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sheetData);
  XLSX.utils.book_append_sheet(wb, ws, 'Results');
  const today = new Date().toISOString().slice(0, 10);
  const safeName = filenameLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  XLSX.writeFile(wb, `${safeName}_${today}.xlsx`);
}
