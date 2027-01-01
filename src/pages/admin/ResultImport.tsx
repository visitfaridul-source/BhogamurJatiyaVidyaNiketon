import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  ArrowLeft,
  FileSpreadsheet,
  Upload,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ClipboardPaste,
  Table2,
  Eye,
  Sparkles,
  Users,
  ChevronDown,
  X,
  RotateCcw,
  FileUp,
  ClipboardList,
  Copy,
  ArrowUpDown
} from 'lucide-react';
import { useSchool, StudentResult, SubjectMark } from '../../context/SchoolContext';
import { useWebsite } from '../../context/WebsiteContext';
import { useConfirm } from '../../context/ConfirmationContext';
import {
  cn,
  formatSerialRoll,
  findMatchingStudent,
  getResultUniqueKey,
  buildUniqueResultDocId,
  deduplicateStudentResults
} from '../../lib/utils';
import { getStudentsInResultSeries } from './ResultsManagement';
import { LATEST_IMPORT_STORAGE_KEY } from './ResultDocumentsStudio';

const CLASSES = [
  'Nursery', 'LKG', 'UKG',
  'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6',
  'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'
];

const EXAMS = [
  'Unit Test 1',
  'Unit Test 2',
  'Unit Test 3',
  'Unit Test 4',
  'Half Yearly Examination',
  'Annual Examination',
  'Pre-Board Examination',
  'Board Examination'
];

const SUBJECT_PRESETS = [
  'English', 'Mathematics', 'Science', 'Social Studies',
  'Assamese', 'Hindi', 'Computer Sci', 'Sanskrit', 'Physics', 'Chemistry', 'Biology'
];

const calculateMarks = (subjects: SubjectMark[]) => {
  let totalMax = 0;
  let totalObtained = 0;
  subjects.forEach((sub) => {
    totalMax += Number(sub.maxMarks) || 0;
    totalObtained += Number(sub.obtainedMarks) || 0;
  });
  const percentage = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
  let grade = 'F';
  if (percentage >= 90) grade = 'A+';
  else if (percentage >= 80) grade = 'A';
  else if (percentage >= 70) grade = 'B+';
  else if (percentage >= 60) grade = 'B';
  else if (percentage >= 50) grade = 'C';
  else if (percentage >= 40) grade = 'D';
  const status: 'Pass' | 'Fail' = percentage >= 40 ? 'Pass' : 'Fail';
  return { totalMax, totalObtained, percentage, grade, status };
};

const getAutoRemark = (percentage: number) => {
  if (percentage >= 90) return 'Excellent performance! Outstanding achievement.';
  if (percentage >= 80) return 'Very Good! Consistent effort and high quality work.';
  if (percentage >= 70) return 'Good job! Active participation and steady progress.';
  if (percentage >= 60) return 'Satisfactory. Good progress, keep working hard.';
  if (percentage >= 50) return 'Average. Needs more focus and preparation.';
  if (percentage >= 40) return 'Pass. Improvement is needed in core subjects.';
  return 'Needs regular guidance and vigorous improvement.';
};

const buildInitialGrid = (): string[][] => {
  const rows = Array.from({ length: 14 }, () => Array(9).fill(''));
  rows[0] = [
    'Roll No',
    'Student Name',
    'Admission No',
    'Class',
    'Exam Name',
    'Math',
    'Science',
    'English',
    'Remarks'
  ];
  return rows;
};

const getEconomicalColClass = (headerRaw: string): string => {
  const h = (headerRaw || '').toLowerCase().trim();
  if (h.includes('roll')) return 'w-[68px] min-w-[62px]';
  if (h.includes('admission') || h === 'adm no' || h.includes('id')) return 'w-[106px] min-w-[96px]';
  if (h === 'class') return 'w-[96px] min-w-[86px]';
  if (h.includes('exam')) return 'w-[152px] min-w-[132px]';
  if (h.includes('name')) return 'min-w-[155px] w-[188px]';
  if (h.includes('remark')) return 'min-w-[138px] w-[178px]';
  const len = h.length;
  if (len <= 8) return 'w-[74px] min-w-[66px]';
  if (len <= 11) return 'w-[86px] min-w-[78px]';
  if (len <= 14) return 'w-[104px] min-w-[94px]';
  if (len <= 18) return 'w-[122px] min-w-[110px]';
  return 'w-[140px] min-w-[126px]';
};

const colNumToLetter = (num: number): string => {
  let letter = '';
  let n = num;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
};

const isSummaryHeaderLabel = (label: string): boolean => {
  const l = (label || '').toLowerCase().trim();
  return (
    l === 'total' ||
    l === '%' ||
    l === 'percentage' ||
    l === 'percent' ||
    l === 'grade' ||
    l === 'status' ||
    l === 'result'
  );
};

const getClassRank = (className?: string): number => {
  const base = String(className || '').split('-')[0].trim().toLowerCase();
  const idx = CLASSES.findIndex((c) => c.toLowerCase() === base);
  return idx !== -1 ? idx : 999;
};

const compareByClassRollName = (
  a: { className?: string; roll?: string | number; studentName?: string; studentId?: string },
  b: { className?: string; roll?: string | number; studentName?: string; studentId?: string }
): number => {
  const rankA = getClassRank(a.className);
  const rankB = getClassRank(b.className);
  if (rankA !== rankB) return rankA - rankB;

  const clsCmp = String(a.className || '').localeCompare(String(b.className || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
  if (clsCmp !== 0) return clsCmp;

  const rollStrA = formatSerialRoll(a.roll);
  const rollStrB = formatSerialRoll(b.roll);
  const numA = parseInt(rollStrA, 10);
  const numB = parseInt(rollStrB, 10);
  const validA = !Number.isNaN(numA) && numA > 0;
  const validB = !Number.isNaN(numB) && numB > 0;

  if (validA && validB && numA !== numB) return numA - numB;
  if (validA !== validB) return validA ? -1 : 1;

  const nameCmp = String(a.studentName || '').localeCompare(String(b.studentName || ''), undefined, {
    sensitivity: 'base'
  });
  if (nameCmp !== 0) return nameCmp;

  return String(a.studentId || '').localeCompare(String(b.studentId || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
};

type DuplicateMode = 'update' | 'skip';
type StudioView = 'grid' | 'preview' | 'paste';
type PreviewFilter = 'ALL' | 'NEW' | 'DUPLICATE' | 'PASS' | 'FAIL' | 'UNMATCHED';

interface ParsedAuditRow extends StudentResult {
  rowNumber: number;
  totalMax: number;
  isDuplicate: boolean;
  duplicateReason?: 'saved' | 'batch';
  uniqueKey: string;
  existingId?: string;
  isMatchedStudent: boolean;
  hasOverMax: boolean;
  rollMismatch?: boolean;
  sheetRoll?: string;
}

export default function ResultImport() {
  const navigate = useNavigate();
  const { results, setResults, students, saveLoadedBatch } = useSchool();
  const { settings: websiteSettings } = useWebsite();
  const { confirm } = useConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [view, setView] = useState<StudioView>('grid');
  const [selectedClass, setSelectedClass] = useState('Class 10');
  const [selectedSection, setSelectedSection] = useState('ALL');
  const [selectedExam, setSelectedExam] = useState('Half Yearly Examination');
  const [rollSeriesMode, setRollSeriesMode] = useState<'consecutive' | 'preserve_if_numeric'>('preserve_if_numeric');
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('update');
  const [previewFilter, setPreviewFilter] = useState<PreviewFilter>('ALL');

  const [gridData, setGridData] = useState<string[][]>(buildInitialGrid);
  const [newSubjectName, setNewSubjectName] = useState('Hindi');
  const [newSubjectMax, setNewSubjectMax] = useState(100);
  const [rawPasteText, setRawPasteText] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [batchName, setBatchName] = useState('');

  const [notice, setNotice] = useState<{ type: 'success' | 'warning' | 'error' | 'info'; message: string } | null>(null);
  const [parseError, setParseError] = useState('');
  const [auditRows, setAuditRows] = useState<ParsedAuditRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const showNotice = (type: 'success' | 'warning' | 'error' | 'info', message: string) => {
    setNotice({ type, message });
  };

  const isTargetClassMatch = (itemClass: string, targetCls: string) => {
    if (!targetCls || targetCls === 'ALL') return true;
    const baseTarget = targetCls.split('-')[0].trim().toLowerCase();
    const baseItem = (itemClass || '').split('-')[0].trim().toLowerCase();
    return baseItem === baseTarget;
  };

  const availableSections = useMemo(() => {
    const clsStudents = (students || []).filter((s) => isTargetClassMatch(s.class, selectedClass));
    return Array.from(new Set(clsStudents.map((s) => (s.section || '').trim()).filter(Boolean))).sort();
  }, [students, selectedClass]);

  const headerMeta = useMemo(() => {
    const headers = (gridData[0] || []).map((h) => (h || '').trim());
    const nameIdx = headers.findIndex((h) => h.toLowerCase().includes('name'));
    const idIdx = headers.findIndex((h) => h.toLowerCase().includes('admission') || h.toLowerCase().includes('id'));
    const rollIdx = headers.findIndex((h) => h.toLowerCase().includes('roll'));
    const classIdx = headers.findIndex((h) => h.toLowerCase().includes('class'));
    const examIdx = headers.findIndex((h) => h.toLowerCase().includes('exam'));
    const remarksIdx = headers.findIndex((h) => h.toLowerCase().includes('remark'));

    const subjectCols: { index: number; name: string; maxMarks: number }[] = [];
    headers.forEach((header, index) => {
      if (
        index === nameIdx ||
        index === idIdx ||
        (rollIdx !== -1 && index === rollIdx) ||
        index === classIdx ||
        index === examIdx ||
        (remarksIdx !== -1 && index === remarksIdx) ||
        isSummaryHeaderLabel(header)
      ) {
        return;
      }
      if (!header) return;
      let name = header;
      let maxMarks = Math.max(1, Number(newSubjectMax) || 100);
      const match = header.match(/(.*)\[(\d+)\]/);
      if (match) {
        name = match[1].trim();
        maxMarks = parseInt(match[2], 10) || maxMarks;
      }
      if (name) subjectCols.push({ index, name, maxMarks });
    });

    return { headers, nameIdx, idIdx, rollIdx, classIdx, examIdx, remarksIdx, subjectCols };
  }, [gridData, newSubjectMax]);

  // Dynamic Excel paste format matched directly to the active grid headers
  const excelFormatSample = useMemo(() => {
    const activeHeaders = (gridData[0] || [])
      .map((h) => (h || '').trim())
      .filter(Boolean);
    const headers =
      activeHeaders.length > 0
        ? activeHeaders
        : ['Roll No', 'Student Name', 'Admission No', 'Class', 'Exam Name', 'Math', 'Science', 'English', 'Remarks'];

    const defaultMax = Math.max(1, Number(newSubjectMax) || 100);
    const sampleRow = headers.map((header) => {
      const h = header.toLowerCase();
      if (h.includes('roll')) return '1';
      if (h.includes('admission') || h === 'adm no' || h.includes('id')) return 'ADM-101';
      if (h.includes('name')) return 'Aarav Sharma';
      if (h === 'class') return selectedClass || 'Class 10';
      if (h.includes('exam')) return selectedExam || 'Half Yearly Examination';
      if (h.includes('remark')) return '';
      const match = header.match(/\[(\d+)\]/);
      const max = match ? Math.max(1, parseInt(match[1], 10) || defaultMax) : defaultMax;
      return String(Math.round(max * 0.86));
    });

    const headerTsv = headers.join('\t');
    const fullTsv = `${headerTsv}\n${sampleRow.join('\t')}`;
    return { headers, sampleRow, headerTsv, fullTsv };
  }, [gridData, selectedClass, selectedExam, newSubjectMax]);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.className = 'fixed opacity-0 pointer-events-none';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      showNotice('success', `${label} copied! Paste directly into Excel or Google Sheets.`);
    } catch {
      showNotice('warning', `Could not copy automatically. Use "Fill Box" instead.`);
    }
  };

  // Live parse & duplicate audit whenever gridData, students, or results change
  useEffect(() => {
    const { nameIdx, idIdx, rollIdx, classIdx, examIdx, remarksIdx, subjectCols } = headerMeta;
    const bodyRows = gridData.slice(1);
    const hasAnyData = bodyRows.some((r) => r.some((c) => (c || '').trim() !== ''));

    if (!hasAnyData) {
      setAuditRows([]);
      setParseError('');
      return;
    }

    if (nameIdx === -1 || idIdx === -1 || classIdx === -1 || examIdx === -1) {
      setParseError('Required headers missing: Student Name, Admission No, Class, Exam Name.');
      setAuditRows([]);
      return;
    }

    if (subjectCols.length === 0) {
      setParseError('Add at least one subject column (e.g. Math, Science, English).');
      setAuditRows([]);
      return;
    }

    const parsed: ParsedAuditRow[] = [];
    const seenBatchKeys = new Set<string>();
    const existingByUniqueKey = new Map<string, StudentResult>();
    (results || []).forEach((r) => {
      existingByUniqueKey.set(getResultUniqueKey(r.className, r.studentId, r.studentName), r);
    });

    bodyRows.forEach((row, idx) => {
      const stName = (row[nameIdx] || '').trim();
      const stId = (row[idIdx] || '').trim();
      if (!stName || !stId) return;

      const rowClass = (row[classIdx] || '').trim() || selectedClass;
      const rowExam = (row[examIdx] || '').trim() || selectedExam;
      const uniqueKey = getResultUniqueKey(rowClass, stId, stName);

      let hasOverMax = false;
      const subjects: SubjectMark[] = subjectCols.map((col) => {
        const obtained = Math.max(0, Number(row[col.index]) || 0);
        if (obtained > col.maxMarks) hasOverMax = true;
        return {
          subject: col.name,
          maxMarks: col.maxMarks,
          obtainedMarks: obtained
        };
      });

      const { totalMax, totalObtained, percentage, grade, status } = calculateMarks(subjects);
      const rawRemark = remarksIdx !== -1 ? (row[remarksIdx] || '').trim() : '';
      const matchedStudent = findMatchingStudent(students, stId, stName, rowClass);
      const explicitRoll = rollIdx !== -1 ? formatSerialRoll((row[rollIdx] || '').trim()) : '';
      const registerRoll = formatSerialRoll(matchedStudent?.roll);
      const finalRoll = registerRoll || explicitRoll || '';
      const rollMismatch = Boolean(registerRoll && explicitRoll && explicitRoll !== registerRoll);

      // Strict uniqueness: same class + same student ID / Admission No
      const isBatchDup = seenBatchKeys.has(uniqueKey);
      const existing = existingByUniqueKey.get(uniqueKey);
      seenBatchKeys.add(uniqueKey);

      parsed.push({
        id: `AUDIT-${idx + 1}`,
        rowNumber: idx + 1,
        studentId: stId,
        studentName: stName,
        roll: finalRoll,
        isManualRoll: Boolean(explicitRoll && explicitRoll !== registerRoll),
        className: rowClass,
        examName: rowExam,
        remarks: rawRemark || getAutoRemark(percentage),
        subjects,
        totalMarks: totalObtained,
        totalMax,
        percentage: Number(percentage.toFixed(2)),
        grade,
        status,
        isDuplicate: Boolean(isBatchDup || existing),
        duplicateReason: isBatchDup ? 'batch' : existing ? 'saved' : undefined,
        uniqueKey,
        existingId: existing?.id,
        isMatchedStudent: Boolean(matchedStudent),
        hasOverMax,
        rollMismatch,
        sheetRoll: explicitRoll || undefined
      });
    });

    // Always display Preview strictly ordered by Class -> numeric Roll No -> Name
    parsed.sort(compareByClassRollName);

    setParseError('');
    setAuditRows(parsed);
  }, [gridData, headerMeta, students, results, selectedClass, selectedExam]);

  const sortGridRowsByRoll = (rows: string[][]): { sorted: string[][]; dataCount: number; syncedCount: number } => {
    if (!rows || rows.length <= 1) return { sorted: rows, dataCount: 0, syncedCount: 0 };
    const header = rows[0] || [];
    const nameIdx = header.findIndex((h) => (h || '').toLowerCase().includes('name'));
    const idIdx = header.findIndex((h) => (h || '').toLowerCase().includes('admission') || (h || '').toLowerCase().includes('id'));
    const rollIdx = header.findIndex((h) => (h || '').toLowerCase().includes('roll'));
    const classIdx = header.findIndex((h) => (h || '').toLowerCase().includes('class'));

    let syncedCount = 0;
    const populated: {
      row: string[];
      className: string;
      roll: string;
      studentName: string;
      studentId: string;
    }[] = [];
    const blank: string[][] = [];

    rows.slice(1).forEach((rawRow) => {
      const row = [...rawRow];
      const hasContent = row.some((c) => String(c ?? '').trim() !== '');
      if (!hasContent) {
        blank.push(row);
        return;
      }

      const stName = nameIdx !== -1 ? (row[nameIdx] || '').trim() : '';
      const stId = idIdx !== -1 ? (row[idIdx] || '').trim() : '';
      const rowClass = (classIdx !== -1 ? (row[classIdx] || '').trim() : '') || selectedClass;
      const sheetRoll = rollIdx !== -1 ? formatSerialRoll(row[rollIdx]) : '';
      const matched = findMatchingStudent(students, stId, stName, rowClass);
      const registerRoll = formatSerialRoll(matched?.roll);
      const resolvedRoll = registerRoll || sheetRoll || '';

      if (rollIdx !== -1 && registerRoll && registerRoll !== sheetRoll) {
        row[rollIdx] = registerRoll;
        syncedCount += 1;
      }

      populated.push({
        row,
        className: rowClass,
        roll: resolvedRoll,
        studentName: stName,
        studentId: stId
      });
    });

    populated.sort(compareByClassRollName);
    return {
      sorted: [header, ...populated.map((p) => p.row), ...blank],
      dataCount: populated.length,
      syncedCount
    };
  };

  const handleSortGridByRoll = () => {
    const { sorted, dataCount, syncedCount } = sortGridRowsByRoll(gridData);
    if (dataCount === 0) {
      showNotice('info', 'No student rows to sort yet.');
      return;
    }
    setGridData(sorted);
    showNotice(
      'success',
      `Sorted ${dataCount} row(s) in Roll No series${syncedCount > 0 ? ` (${syncedCount} roll no. matched from register)` : ''}.`
    );
  };

  const stats = useMemo(() => {
    const valid = auditRows.length;
    const pass = auditRows.filter((r) => r.status === 'Pass').length;
    const fail = valid - pass;
    const duplicates = auditRows.filter((r) => r.isDuplicate).length;
    const unmatched = auditRows.filter((r) => !r.isMatchedStudent).length;
    const overMax = auditRows.filter((r) => r.hasOverMax).length;
    const avg = valid > 0 ? (auditRows.reduce((s, r) => s + r.percentage, 0) / valid).toFixed(1) : '0.0';
    const newCount = valid - duplicates;
    const actionable = duplicateMode === 'skip' ? newCount : valid;
    return { valid, pass, fail, duplicates, unmatched, overMax, avg, newCount, actionable };
  }, [auditRows, duplicateMode]);

  const filteredAuditRows = useMemo(() => {
    return auditRows.filter((row) => {
      if (previewFilter === 'NEW') return !row.isDuplicate;
      if (previewFilter === 'DUPLICATE') return row.isDuplicate;
      if (previewFilter === 'PASS') return row.status === 'Pass';
      if (previewFilter === 'FAIL') return row.status === 'Fail';
      if (previewFilter === 'UNMATCHED') return !row.isMatchedStudent;
      return true;
    });
  }, [auditRows, previewFilter]);

  // Row quick preview map for live trailing Total/%/Grade/Status columns in Grid view
  const auditByRowNumber = useMemo(() => {
    const map = new Map<number, ParsedAuditRow>();
    auditRows.forEach((r) => map.set(r.rowNumber, r));
    return map;
  }, [auditRows]);

  const updateCell = (rIdx: number, cIdx: number, value: string) => {
    setGridData((prev) => {
      const next = [...prev];
      next[rIdx] = [...next[rIdx]];
      next[rIdx][cIdx] = value;
      return next;
    });
  };

  const applyPasteMatrix = (matrix: string[][], startRow: number, startCol: number) => {
    if (matrix.length === 0) return;
    setGridData((prev) => {
      const next = prev.map((r) => [...r]);
      let maxRows = Math.max(next.length, startRow + matrix.length);
      let maxCols = next[0]?.length || 1;
      matrix.forEach((r) => {
        maxCols = Math.max(maxCols, startCol + r.length);
      });
      while (next.length < maxRows) next.push(Array(maxCols).fill(''));
      next.forEach((row) => {
        while (row.length < maxCols) row.push('');
      });
      matrix.forEach((r, i) => {
        r.forEach((val, j) => {
          const ri = startRow + i;
          const ci = startCol + j;
          if (ri < next.length && ci < next[ri].length) {
            next[ri][ci] = String(val ?? '').trim();
          }
        });
      });
      return next;
    });
  };

  const handleGridPaste = (e: React.ClipboardEvent, startRow: number, startCol: number) => {
    const text = e.clipboardData.getData('text');
    if (!text) return;
    if (text.includes('\t') || text.includes('\n')) {
      e.preventDefault();
      const rows = text
        .replace(/\r/g, '')
        .split('\n')
        .filter((line) => line.length > 0)
        .map((line) => line.split('\t'));
      applyPasteMatrix(rows, startRow, startCol);
      showNotice('info', `Pasted ${rows.length} row(s) into the grid.`);
    }
  };

  const handlePopulateStudents = () => {
    if (!selectedClass) {
      showNotice('warning', 'Please select a class first.');
      return;
    }
    const rawStudents = (students || []).filter(
      (s) =>
        (s.class || '').toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
        (s.status || '').toLowerCase() !== 'inactive' &&
        (selectedSection === 'ALL' || (s.section || '').trim().toLowerCase() === selectedSection.trim().toLowerCase())
    );

    if (rawStudents.length === 0) {
      showNotice('warning', `No active students found in ${selectedClass}${selectedSection !== 'ALL' ? ` (Sec ${selectedSection})` : ''}.`);
      return;
    }

    const ordered = getStudentsInResultSeries(rawStudents, rollSeriesMode, selectedSection);
    const headers = [...gridData[0]];
    const nameIdx = headers.findIndex((h) => h.toLowerCase().includes('name'));
    const idIdx = headers.findIndex((h) => h.toLowerCase().includes('admission') || h.toLowerCase().includes('id'));
    const rollIdx = headers.findIndex((h) => h.toLowerCase().includes('roll'));
    const classIdx = headers.findIndex((h) => h.toLowerCase().includes('class'));
    const examIdx = headers.findIndex((h) => h.toLowerCase().includes('exam'));

    if (nameIdx === -1 || idIdx === -1) {
      showNotice('error', 'Headers must include "Student Name" and "Admission No".');
      return;
    }

    const nextGrid: string[][] = [headers];
    const seenKeys = new Set<string>();
    let skippedDup = 0;
    ordered.forEach((st) => {
      const clsStr = st.section ? `${st.class} - ${st.section}` : st.class;
      const uKey = getResultUniqueKey(clsStr, st.id, st.name);
      if (seenKeys.has(uKey)) {
        skippedDup += 1;
        return;
      }
      seenKeys.add(uKey);
      const row = Array(headers.length).fill('');
      row[nameIdx] = st.name || '';
      row[idIdx] = st.id || '';
      if (rollIdx !== -1) row[rollIdx] = st.resultRoll || '';
      if (classIdx !== -1) row[classIdx] = clsStr;
      if (examIdx !== -1) row[examIdx] = selectedExam;
      nextGrid.push(row);
    });
    while (nextGrid.length < 12) nextGrid.push(Array(headers.length).fill(''));

    setGridData(nextGrid);
    setView('grid');
    showNotice(
      'success',
      `Loaded ${seenKeys.size} unique student(s) from ${selectedClass}${selectedSection !== 'ALL' ? ` · Sec ${selectedSection}` : ''}${skippedDup > 0 ? ` (${skippedDup} duplicate blocked)` : ''}.`
    );
  };

  const handleAddSubjectColumn = () => {
    const cleanName = newSubjectName.trim();
    if (!cleanName) {
      showNotice('warning', 'Enter or select a subject name first.');
      return;
    }
    const headerText = cleanName;
    const remarksIdx = gridData[0].findIndex((h) => (h || '').toLowerCase().includes('remark'));
    const insertIdx = remarksIdx !== -1 ? remarksIdx : gridData[0].length;
    setGridData((prev) =>
      prev.map((row, ri) => {
        const copy = [...row];
        copy.splice(insertIdx, 0, ri === 0 ? headerText : '');
        return copy;
      })
    );
    showNotice('info', `Added subject column "${headerText}".`);
  };

  const handleRemoveColumn = async (ci: number) => {
    const label = gridData[0][ci] || `Column ${ci + 1}`;
    const ok = await confirm({
      title: 'Delete Column',
      message: `Remove "${label}" and all marks in this column?`,
      variant: 'danger',
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    setGridData((prev) =>
      prev.map((row) => {
        const copy = [...row];
        copy.splice(ci, 1);
        return copy;
      })
    );
  };

  const handleDownloadTemplate = async () => {
    try {
      const baseHeaders = (gridData[0] || [])
        .map((h) => (h || '').trim())
        .filter((h) => h && !isSummaryHeaderLabel(h));
      const headers =
        baseHeaders.length > 0
          ? baseHeaders
          : ['Roll No', 'Student Name', 'Admission No', 'Class', 'Exam Name', 'Math', 'Science', 'English', 'Remarks'];

      const rawStudents = (students || []).filter(
        (s) =>
          (s.class || '').toLowerCase().trim() === selectedClass.toLowerCase().trim() &&
          (s.status || '').toLowerCase() !== 'inactive' &&
          (selectedSection === 'ALL' || (s.section || '').trim().toLowerCase() === selectedSection.trim().toLowerCase())
      );
      const ordered = getStudentsInResultSeries(rawStudents, rollSeriesMode, selectedSection);

      const nameIdx = headers.findIndex((h) => h.toLowerCase().includes('name'));
      const idIdx = headers.findIndex((h) => h.toLowerCase().includes('admission') || h.toLowerCase().includes('id'));
      const rollIdx = headers.findIndex((h) => h.toLowerCase().includes('roll'));
      const classIdx = headers.findIndex((h) => h.toLowerCase().includes('class'));
      const examIdx = headers.findIndex((h) => h.toLowerCase().includes('exam'));
      const remarksIdx = headers.findIndex((h) => h.toLowerCase().includes('remark'));

      const defaultMax = Math.max(1, Number(newSubjectMax) || 100);
      const isSubjectColIndex = (idx: number) =>
        idx !== nameIdx &&
        idx !== idIdx &&
        idx !== rollIdx &&
        idx !== classIdx &&
        idx !== examIdx &&
        idx !== remarksIdx;

      const subjectIndices = headers
        .map((h, idx) => {
          if (!isSubjectColIndex(idx)) return null;
          const m = h.match(/\[(\d+)\]/);
          const max = m ? Math.max(1, parseInt(m[1], 10) || defaultMax) : defaultMax;
          return { idx, max, label: h };
        })
        .filter((x): x is { idx: number; max: number; label: string } => Boolean(x));

      const totalPossibleMax = subjectIndices.reduce((s, c) => s + c.max, 0);

      // Build final Excel headers including live formula summary columns
      const excelHeaders = [...headers, 'Total', '%', 'Grade', 'Status'];
      const totalCols = excelHeaders.length;
      const lastColLetter = colNumToLetter(totalCols);

      const workbook = new ExcelJS.Workbook();
      const schoolTitle = (websiteSettings?.schoolName || 'Bhogamur Jatiya Vidya Niketon').trim();
      const schoolAddress = (websiteSettings?.address || 'School Examination Cell').trim();
      workbook.creator = schoolTitle;
      workbook.created = new Date();

      const ws = workbook.addWorksheet('Result Entry Sheet', {
        views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
        properties: { defaultRowHeight: 16.5 },
        pageSetup: {
          orientation: 'landscape',
          paperSize: 9, // A4
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          horizontalCentered: true,
          printTitlesRow: '1:4',
          margins: { left: 0.2, right: 0.2, top: 0.25, bottom: 0.25, header: 0.12, footer: 0.12 }
        }
      });

      const thinBorder = (color = 'CBD5E1'): Partial<ExcelJS.Border> => ({
        style: 'thin',
        color: { argb: `FF${color}` }
      });
      const medBorder = (color = '1E1B4B'): Partial<ExcelJS.Border> => ({
        style: 'medium',
        color: { argb: `FF${color}` }
      });

      // Row 1: Compact Branded School Header Banner
      ws.mergeCells(`A1:${lastColLetter}1`);
      const r1 = ws.getCell('A1');
      r1.value = schoolTitle.toUpperCase();
      r1.font = { name: 'Calibri', size: 13.5, bold: true, color: { argb: 'FFFFFFFF' } };
      r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E1B4B' } };
      r1.alignment = { vertical: 'middle', horizontal: 'center' };
      r1.border = { top: medBorder('1E1B4B'), left: medBorder('1E1B4B'), right: medBorder('1E1B4B'), bottom: medBorder('F59E0B') };
      ws.getRow(1).height = 24;

      // Row 2: Sheet Subtitle Bar
      const sectionLabel = selectedSection !== 'ALL' ? ` (Sec ${selectedSection})` : '';
      ws.mergeCells(`A2:${lastColLetter}2`);
      const r2 = ws.getCell('A2');
      r2.value = `RESULT ENTRY SHEET  |  ${selectedClass}${sectionLabel}  •  ${selectedExam}  •  Max: ${defaultMax}`;
      r2.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      r2.alignment = { vertical: 'middle', horizontal: 'center' };
      r2.border = { left: medBorder('1E1B4B'), right: medBorder('1E1B4B'), bottom: thinBorder('0D9488') };
      ws.getRow(2).height = 17;

      // Row 3: Quick Metadata & Instruction Strip
      const generatedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      ws.mergeCells(`A3:${lastColLetter}3`);
      const r3 = ws.getCell('A3');
      r3.value = `${schoolAddress}  |  ${generatedOn}  |  Fill yellow cells only (Total, %, Grade & Status auto-calculate)  |  Blank Remarks = Auto`;
      r3.font = { name: 'Calibri', size: 8, italic: true, color: { argb: 'FF1E3A8A' } };
      r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      r3.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      r3.border = { left: medBorder('1E1B4B'), right: medBorder('1E1B4B'), bottom: medBorder('1E1B4B') };
      ws.getRow(3).height = 14;

      // Row 4: Economical Color-Coded Column Headers
      const headerRow = ws.getRow(4);
      headerRow.height = 22;
      excelHeaders.forEach((hdr, i) => {
        const colNum = i + 1;
        const cell = headerRow.getCell(colNum);
        cell.value = hdr.toUpperCase();

        let fillArgb = 'FF1E3A8A'; // Identity columns (Navy Indigo)
        if (i >= headers.length) fillArgb = 'FF1F2937'; // Auto summary columns (Charcoal)
        else if (i === remarksIdx) fillArgb = 'FF4C1D95'; // Remarks (Royal Violet)
        else if (isSubjectColIndex(i)) fillArgb = 'FF047857'; // Subject mark columns (Emerald)

        cell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } };
        cell.alignment = { vertical: 'middle', horizontal: i === nameIdx || i === remarksIdx ? 'left' : 'center', wrapText: true };
        cell.border = {
          top: medBorder('1E1B4B'),
          bottom: medBorder('1E1B4B'),
          left: colNum === 1 ? medBorder('1E1B4B') : thinBorder('93C5FD'),
          right: colNum === totalCols ? medBorder('1E1B4B') : thinBorder('93C5FD')
        };
      });

      ws.autoFilter = `A4:${lastColLetter}4`;

      // Prepare data rows (prefill active class students, or 1 sample + 14 entry rows)
      const dataRecords: string[][] = [];
      if (ordered.length > 0) {
        ordered.forEach((st) => {
          const row = Array(headers.length).fill('');
          if (rollIdx !== -1) row[rollIdx] = st.resultRoll || '';
          if (nameIdx !== -1) row[nameIdx] = st.name || '';
          if (idIdx !== -1) row[idIdx] = st.id || '';
          if (classIdx !== -1) row[classIdx] = st.section ? `${st.class} - ${st.section}` : st.class;
          if (examIdx !== -1) row[examIdx] = selectedExam;
          dataRecords.push(row);
        });
      } else {
        const sample = Array(headers.length).fill('');
        if (rollIdx !== -1) sample[rollIdx] = '1';
        if (nameIdx !== -1) sample[nameIdx] = 'Aarav Sharma';
        if (idIdx !== -1) sample[idIdx] = 'ADM-101';
        if (classIdx !== -1) sample[classIdx] = selectedClass;
        if (examIdx !== -1) sample[examIdx] = selectedExam;
        dataRecords.push(sample);
        for (let b = 0; b < 14; b += 1) {
          dataRecords.push(Array(headers.length).fill(''));
        }
      }

      const startDataRow = 5;
      const totalColIdx = headers.length + 1;
      const pctColIdx = headers.length + 2;
      const gradeColIdx = headers.length + 3;
      const statusColIdx = headers.length + 4;
      const totalColL = colNumToLetter(totalColIdx);
      const pctColL = colNumToLetter(pctColIdx);
      const statusColL = colNumToLetter(statusColIdx);

      dataRecords.forEach((rec, rOffset) => {
        const excelRowNum = startDataRow + rOffset;
        const row = ws.getRow(excelRowNum);
        row.height = 16.5;
        const isEven = rOffset % 2 === 1;
        const baseBg = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

        // Input / Identity / Subject / Remarks cells
        for (let i = 0; i < headers.length; i += 1) {
          const colNum = i + 1;
          const cell = row.getCell(colNum);
          const rawVal = rec[i];
          const isSubject = isSubjectColIndex(i);

          if (i === rollIdx && rawVal !== '' && !Number.isNaN(Number(rawVal))) {
            cell.value = Number(rawVal);
          } else {
            cell.value = rawVal || null;
          }

          let cellBg = baseBg;
          let fontColor = 'FF0F172A';
          let isBold = false;
          let hAlign: ExcelJS.Alignment['horizontal'] = 'left';

          if (i === rollIdx) {
            cellBg = isEven ? 'FFE0E7FF' : 'FFEEF2FF';
            fontColor = 'FF1E1B4B';
            isBold = true;
            hAlign = 'center';
          } else if (i === nameIdx) {
            isBold = true;
            hAlign = 'left';
          } else if (i === idIdx) {
            fontColor = 'FF334155';
            hAlign = 'center';
          } else if (i === classIdx) {
            fontColor = 'FF0F766E';
            isBold = true;
            hAlign = 'center';
          } else if (i === examIdx) {
            fontColor = 'FF5B21B6';
            hAlign = 'center';
          } else if (isSubject) {
            cellBg = isEven ? 'FFFEF9C3' : 'FFFFFBEB'; // Clear visual cue for mark entry
            fontColor = 'FF0F172A';
            isBold = true;
            hAlign = 'center';
            cell.numFmt = '0';
            const subjMeta = subjectIndices.find((s) => s.idx === i);
            const maxVal = subjMeta ? subjMeta.max : defaultMax;
            cell.dataValidation = {
              type: 'whole',
              operator: 'between',
              allowBlank: true,
              showInputMessage: false,
              showErrorMessage: true,
              errorTitle: 'Invalid Marks',
              error: `Please enter marks between 0 and ${maxVal}.`,
              formulae: [0, maxVal]
            };
          } else if (i === remarksIdx) {
            fontColor = 'FF475569';
            hAlign = 'left';
          }

          cell.font = { name: 'Calibri', size: 9, bold: isBold, color: { argb: fontColor } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cellBg } };
          cell.alignment = {
            vertical: 'middle',
            horizontal: hAlign,
            indent: hAlign === 'left' ? 0 : 0,
            wrapText: i === nameIdx || i === examIdx || i === remarksIdx
          };
          cell.border = {
            top: thinBorder('CBD5E1'),
            bottom: thinBorder('CBD5E1'),
            left: colNum === 1 ? medBorder('1E1B4B') : thinBorder('CBD5E1'),
            right: thinBorder('CBD5E1')
          };
        }

        // Live Formula Summary Cells (Total, %, Grade, Status)
        const subjRefs = subjectIndices.map((s) => `${colNumToLetter(s.idx + 1)}${excelRowNum}`);
        const hasSubjects = subjRefs.length > 0 && totalPossibleMax > 0;
        const countExpr = hasSubjects ? `COUNT(${subjRefs.join(',')})` : '0';
        const sumExpr = hasSubjects ? `SUM(${subjRefs.join(',')})` : '0';

        const totalCell = row.getCell(totalColIdx);
        totalCell.value = hasSubjects ? { formula: `IF(${countExpr}=0,"",${sumExpr})` } : null;
        totalCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
        totalCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isEven ? 'FFE2E8F0' : 'FFF1F5F9' } };
        totalCell.alignment = { vertical: 'middle', horizontal: 'center' };
        totalCell.numFmt = '0';
        totalCell.border = { top: thinBorder('CBD5E1'), bottom: thinBorder('CBD5E1'), left: thinBorder('94A3B8'), right: thinBorder('CBD5E1') };

        const pctCell = row.getCell(pctColIdx);
        pctCell.value = hasSubjects
          ? { formula: `IF(${totalColL}${excelRowNum}="","",ROUND(${totalColL}${excelRowNum}/${totalPossibleMax}*100,1))` }
          : null;
        pctCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF3730A3' } };
        pctCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isEven ? 'FFE0E7FF' : 'FFEEF2FF' } };
        pctCell.alignment = { vertical: 'middle', horizontal: 'center' };
        pctCell.numFmt = '0.0"%"';
        pctCell.border = { top: thinBorder('CBD5E1'), bottom: thinBorder('CBD5E1'), left: thinBorder('CBD5E1'), right: thinBorder('CBD5E1') };

        const gradeCell = row.getCell(gradeColIdx);
        gradeCell.value = hasSubjects
          ? {
              formula: `IF(${pctColL}${excelRowNum}="","",IF(${pctColL}${excelRowNum}>=90,"A+",IF(${pctColL}${excelRowNum}>=80,"A",IF(${pctColL}${excelRowNum}>=70,"B+",IF(${pctColL}${excelRowNum}>=60,"B",IF(${pctColL}${excelRowNum}>=50,"C",IF(${pctColL}${excelRowNum}>=40,"D","F")))))))`
            }
          : null;
        gradeCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF065F46' } };
        gradeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isEven ? 'FFD1FAE5' : 'FFECFDF5' } };
        gradeCell.alignment = { vertical: 'middle', horizontal: 'center' };
        gradeCell.border = { top: thinBorder('CBD5E1'), bottom: thinBorder('CBD5E1'), left: thinBorder('CBD5E1'), right: thinBorder('CBD5E1') };

        const statusCell = row.getCell(statusColIdx);
        statusCell.value = hasSubjects
          ? { formula: `IF(${pctColL}${excelRowNum}="","",IF(${pctColL}${excelRowNum}>=40,"Pass","Fail"))` }
          : null;
        statusCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF1E293B' } };
        statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
        statusCell.alignment = { vertical: 'middle', horizontal: 'center' };
        statusCell.border = { top: thinBorder('CBD5E1'), bottom: thinBorder('CBD5E1'), left: thinBorder('CBD5E1'), right: medBorder('1E1B4B') };
      });

      const endDataRow = startDataRow + dataRecords.length - 1;

      // Summary Row directly below data table
      const sumRowNum = endDataRow + 1;
      const sumRow = ws.getRow(sumRowNum);
      sumRow.height = 19;
      const firstSubjCol = subjectIndices.length > 0 ? subjectIndices[0].idx + 1 : headers.length + 1;
      if (firstSubjCol > 2) {
        ws.mergeCells(`A${sumRowNum}:${colNumToLetter(firstSubjCol - 1)}${sumRowNum}`);
      }
      const sumLabelCell = sumRow.getCell(1);
      sumLabelCell.value = `CLASS SUMMARY  •  AVG  (Students: ${dataRecords.length})`;
      sumLabelCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF1E3A8A' } };
      sumLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      sumLabelCell.alignment = { vertical: 'middle', horizontal: 'right' };
      for (let c = 1; c < firstSubjCol; c += 1) {
        sumRow.getCell(c).border = {
          top: medBorder('1E3A8A'),
          bottom: medBorder('1E1B4B'),
          left: c === 1 ? medBorder('1E1B4B') : undefined,
          right: thinBorder('93C5FD')
        };
        sumRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      }

      for (let i = firstSubjCol - 1; i < totalCols; i += 1) {
        const colNum = i + 1;
        const colL = colNumToLetter(colNum);
        const cell = sumRow.getCell(colNum);
        if (i < headers.length && isSubjectColIndex(i)) {
          cell.value = { formula: `IFERROR(ROUND(AVERAGE(${colL}${startDataRow}:${colL}${endDataRow}),1),"-")` };
        } else if (colNum === totalColIdx || colNum === pctColIdx) {
          cell.value = { formula: `IFERROR(ROUND(AVERAGE(${colL}${startDataRow}:${colL}${endDataRow}),1),"-")` };
          if (colNum === pctColIdx) cell.numFmt = '0.0"%"';
        } else if (colNum === gradeColIdx) {
          cell.value = { formula: `COUNTIF(${statusColL}${startDataRow}:${statusColL}${endDataRow},"Pass")&" P"` };
        } else if (colNum === statusColIdx) {
          cell.value = { formula: `COUNTIF(${statusColL}${startDataRow}:${statusColL}${endDataRow},"Fail")&" F"` };
        } else {
          cell.value = '';
        }
        cell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF1E3A8A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: medBorder('1E3A8A'),
          bottom: medBorder('1E1B4B'),
          left: thinBorder('93C5FD'),
          right: colNum === totalCols ? medBorder('1E1B4B') : thinBorder('93C5FD')
        };
      }

      // Compact Signature Footer Strip (print-ready)
      const sigRowNum = sumRowNum + 2;
      const sigRow = ws.getRow(sigRowNum);
      sigRow.height = 24;
      ws.mergeCells(`A${sigRowNum}:C${sigRowNum}`);
      const tSig = ws.getCell(`A${sigRowNum}`);
      tSig.value = '________________________\nClass Teacher Signature';
      tSig.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF334155' } };
      tSig.alignment = { vertical: 'bottom', horizontal: 'center', wrapText: true };

      const pStartCol = Math.max(4, totalCols - 2);
      ws.mergeCells(`${colNumToLetter(pStartCol)}${sigRowNum}:${lastColLetter}${sigRowNum}`);
      const pSig = ws.getCell(`${colNumToLetter(pStartCol)}${sigRowNum}`);
      pSig.value = '________________________\nPrincipal / Headmaster Signature';
      pSig.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FF334155' } };
      pSig.alignment = { vertical: 'bottom', horizontal: 'center', wrapText: true };

      // Economical A4 Landscape column widths (~125-135 total chars fits comfortably at ~100% scale)
      excelHeaders.forEach((hdr, i) => {
        const col = ws.getColumn(i + 1);
        if (i === rollIdx) col.width = 6;
        else if (i === nameIdx) col.width = 20;
        else if (i === idIdx) col.width = 11.5;
        else if (i === classIdx) col.width = 9;
        else if (i === examIdx) col.width = 16;
        else if (i === remarksIdx) col.width = 17;
        else if (i >= headers.length) {
          col.width = hdr === 'Total' ? 7 : hdr === '%' ? 6.5 : hdr === 'Grade' ? 6 : 7;
        } else {
          col.width = Math.max(7.2, Math.min(12, hdr.length + 2.2));
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const safeClass = selectedClass.replace(/\s+/g, '_');
      const safeExam = selectedExam.replace(/\s+/g, '_');
      saveAs(blob, `Result_Sheet_${safeClass}_${safeExam}.xlsx`);
      showNotice(
        'success',
        `Styled Excel sheet downloaded (${ordered.length > 0 ? `${ordered.length} students` : 'sample + blank rows'}) with borders, formulas & print layout.`
      );
    } catch {
      showNotice('error', 'Could not generate styled Excel file. Please try again.');
    }
  };

  const handleFileUpload = (file: File | null | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const aoa: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        const cleanedRaw = aoa
          .filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''))
          .map((r) => r.map((cell) => String(cell ?? '').trim()));

        if (cleanedRaw.length < 1) {
          showNotice('error', 'The uploaded file appears to be empty.');
          return;
        }

        // Smart header detection: skip banner/title rows from styled Excel templates
        let headerRowIdx = 0;
        for (let i = 0; i < Math.min(cleanedRaw.length, 10); i += 1) {
          const joined = cleanedRaw[i].join(' ').toLowerCase();
          const score =
            (joined.includes('roll') ? 1 : 0) +
            (joined.includes('name') ? 1 : 0) +
            (joined.includes('admission') || joined.includes('adm') ? 1 : 0) +
            (joined.includes('exam') ? 1 : 0) +
            (joined.includes('class') ? 1 : 0);
          if (score >= 2) {
            headerRowIdx = i;
            break;
          }
        }

        const headerRowFull = cleanedRaw[headerRowIdx];
        // Drop trailing summary formula columns (Total, %, Grade, Status) if present
        const keepIndices = headerRowFull
          .map((h, idx) => ({ h, idx }))
          .filter(({ h }) => h !== '' && !isSummaryHeaderLabel(h))
          .map(({ idx }) => idx);

        const filteredRows = cleanedRaw
          .slice(headerRowIdx)
          .filter((row, ri) => {
            if (ri === 0) return true;
            const joined = row.join(' ').toLowerCase();
            if (
              joined.includes('class summary') ||
              joined.includes('class teacher signature') ||
              joined.includes('principal signature') ||
              joined.includes('________________')
            ) {
              return false;
            }
            return true;
          })
          .map((row) => keepIndices.map((ci) => row[ci] ?? ''));

        const maxCols = keepIndices.length || headerRowFull.length;
        const normalized = filteredRows.map((r) => {
          const copy = [...r];
          while (copy.length < maxCols) copy.push('');
          return copy;
        });
        while (normalized.length < 10) normalized.push(Array(maxCols).fill(''));
        const { sorted: sortedRows, dataCount } = sortGridRowsByRoll(normalized);
        setGridData(sortedRows);
        setView('preview');
        showNotice('success', `Loaded "${file.name}" (${dataCount || Math.max(0, filteredRows.length - 1)} rows) sorted by Roll No.`);
      } catch {
        showNotice('error', 'Could not read that file. Use a valid .xlsx, .xls, or .csv sheet.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleParseRawText = () => {
    const text = rawPasteText.trim();
    if (!text) {
      showNotice('warning', 'Paste tabular rows from Excel, Google Sheets, or CSV first.');
      return;
    }
    const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim().length > 0);
    const delimiter = lines[0].includes('\t') ? '\t' : ',';
    const matrix = lines.map((line) => line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, '')));

    const firstRowJoined = matrix[0].join(' ').toLowerCase();
    const looksLikeHeader =
      firstRowJoined.includes('roll') ||
      firstRowJoined.includes('name') ||
      firstRowJoined.includes('admission') ||
      firstRowJoined.includes('exam');

    if (looksLikeHeader) {
      const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), matrix[0].length);
      const normalized = matrix.map((r) => {
        const copy = [...r];
        while (copy.length < maxCols) copy.push('');
        return copy;
      });
      while (normalized.length < 10) normalized.push(Array(maxCols).fill(''));
      const { sorted: sortedRows } = sortGridRowsByRoll(normalized);
      setGridData(sortedRows);
    } else {
      setGridData((prev) => {
        const next = prev.map((r) => [...r]);
        const maxRows = Math.max(next.length, 1 + matrix.length);
        let maxCols = next[0]?.length || 1;
        matrix.forEach((r) => {
          maxCols = Math.max(maxCols, r.length);
        });
        while (next.length < maxRows) next.push(Array(maxCols).fill(''));
        next.forEach((row) => {
          while (row.length < maxCols) row.push('');
        });
        matrix.forEach((r, i) => {
          r.forEach((val, j) => {
            next[1 + i][j] = String(val ?? '').trim();
          });
        });
        return sortGridRowsByRoll(next).sorted;
      });
    }
    setView('preview');
    showNotice('success', `Parsed ${looksLikeHeader ? matrix.length - 1 : matrix.length} row(s) sorted in Roll No series.`);
  };

  const handleClearGrid = async () => {
    const ok = await confirm({
      title: 'Clear Import Grid',
      message: 'Remove all rows and reset columns to default?',
      variant: 'danger',
      confirmLabel: 'Clear Grid',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    setGridData(buildInitialGrid());
    setRawPasteText('');
    showNotice('info', 'Import grid reset.');
  };

  const handleExecuteImport = async () => {
    if (stats.actionable === 0) {
      showNotice('warning', 'No valid unique records ready to import.');
      return;
    }
    setIsImporting(true);
    try {
      // Seed map with existing unique results keyed strictly by (classBase + studentId/admNo)
      const { unique: existingUnique } = deduplicateStudentResults<StudentResult>(results || []);
      const resultMap = new Map<string, StudentResult>();
      existingUnique.forEach((item) => {
        resultMap.set(getResultUniqueKey(item.className, item.studentId, item.studentName), item);
      });

      let addedCount = 0;
      let replacedCount = 0;
      let skippedCount = 0;
      const importedRecords: StudentResult[] = [];
      const seenThisRun = new Set<string>();

      auditRows.forEach((row) => {
        const key = row.uniqueKey || getResultUniqueKey(row.className, row.studentId, row.studentName);
        const alreadyInRun = seenThisRun.has(key);
        const existing = resultMap.get(key);

        if (alreadyInRun || existing) {
          if (duplicateMode === 'skip') {
            skippedCount += 1;
            return;
          }
        }

        const matchedStudent = findMatchingStudent(students, row.studentId, row.studentName, row.className);
        const registerRoll = formatSerialRoll(matchedStudent?.roll);
        const manualRoll = formatSerialRoll(row.roll);
        const cleanRecord: StudentResult = {
          id: existing?.id || buildUniqueResultDocId(row.className, row.studentId || row.studentName),
          studentId: row.studentId,
          studentName: row.studentName,
          roll: registerRoll || manualRoll || '',
          isManualRoll: Boolean(manualRoll && manualRoll !== registerRoll),
          className: row.className,
          examName: row.examName,
          remarks: row.remarks,
          subjects: row.subjects,
          totalMarks: row.totalMarks,
          percentage: row.percentage,
          grade: row.grade,
          status: row.status
        };

        if (existing) {
          if (!alreadyInRun) replacedCount += 1;
          else skippedCount += 1;
        } else {
          addedCount += 1;
        }

        seenThisRun.add(key);
        resultMap.set(key, cleanRecord);

        const prevIdx = importedRecords.findIndex(
          (r) => getResultUniqueKey(r.className, r.studentId, r.studentName) === key
        );
        if (prevIdx !== -1) importedRecords[prevIdx] = cleanRecord;
        else importedRecords.push(cleanRecord);
      });

      const updatedList = Array.from(resultMap.values()).sort(compareByClassRollName);
      importedRecords.sort(compareByClassRollName);
      const importedIds = importedRecords.map((r) => r.id);

      await setResults(updatedList);

      // Persist the unique loaded batch to Firestore so it survives refreshes & devices
      if (importedRecords.length > 0) {
        const distinctClasses = Array.from(new Set(importedRecords.map((r) => r.className.split('-')[0].trim())));
        const distinctExams = Array.from(new Set(importedRecords.map((r) => r.examName.trim())));
        const dateStamp = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        const autoName =
          batchName.trim() ||
          `${distinctClasses.length === 1 ? distinctClasses[0] : 'Multi-Class'} · ${distinctExams.length === 1 ? distinctExams[0] : 'Exams'} · ${dateStamp}`;
        await saveLoadedBatch({
          name: autoName,
          className: distinctClasses.length === 1 ? distinctClasses[0] : 'Mixed Classes',
          examName: distinctExams.length === 1 ? distinctExams[0] : 'Mixed Exams',
          records: importedRecords
        });
      }

      try {
        sessionStorage.setItem(LATEST_IMPORT_STORAGE_KEY, JSON.stringify(importedIds));
      } catch {
        // ignore storage errors
      }
      setGridData(buildInitialGrid());
      setRawPasteText('');
      setBatchName('');
      showNotice(
        'success',
        `Saved uniquely: ${addedCount} added${replacedCount ? `, ${replacedCount} updated` : ''}${skippedCount ? `, ${skippedCount} duplicate(s) skipped` : ''}. Batch saved in Imported Students.`
      );
    } finally {
      setIsImporting(false);
    }
  };

  const getScoreCellTone = (valStr: string, maxMarks: number) => {
    if (!valStr || valStr.trim() === '') return 'bg-white text-slate-800';
    const num = Number(valStr);
    if (Number.isNaN(num)) return 'bg-rose-50 text-rose-700';
    if (num > maxMarks || num < 0) return 'bg-rose-100 text-rose-800 font-black ring-1 ring-inset ring-rose-500';
    const pct = (num / maxMarks) * 100;
    if (pct >= 80) return 'bg-emerald-50/75 text-emerald-900 font-bold';
    if (pct >= 60) return 'bg-sky-50/70 text-sky-900 font-semibold';
    if (pct >= 40) return 'bg-amber-50/70 text-amber-900 font-semibold';
    return 'bg-rose-50/75 text-rose-800 font-bold';
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Band 1: Unified Dark Gradient Command Header + Live Audit KPIs + Primary Actions */}
      <div className="rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 shadow-md overflow-hidden border border-indigo-900/60">
        <div className="h-[2px] w-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-500" />
        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          {/* Back + Title */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/results')}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all"
              title="Back to Results"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Results</span>
            </button>
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 flex items-center justify-center shadow-sm shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-black text-white tracking-tight leading-none whitespace-nowrap">
              Result Import Studio
            </h1>
          </div>

          {/* Inline Live Audit KPIs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">Valid</span>
              <span className="text-sm font-black text-white font-mono tabular-nums">{stats.valid}</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">Pass</span>
              <span className="text-sm font-black text-emerald-100 font-mono tabular-nums">{stats.pass}</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-200">Fail</span>
              <span className="text-sm font-black text-rose-100 font-mono tabular-nums">{stats.fail}</span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">Avg</span>
              <span className="text-sm font-black text-amber-100 font-mono tabular-nums">{stats.avg}%</span>
            </div>
            {stats.duplicates > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPreviewFilter('DUPLICATE');
                  setView('preview');
                }}
                className="px-2.5 py-1 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/55 hover:bg-fuchsia-500/35 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-200">Duplicates</span>
                <span className="text-sm font-black text-white font-mono tabular-nums">{stats.duplicates}</span>
              </button>
            )}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/results/imported')}
              className="h-8 px-3 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="Open Imported & Loaded Students View"
            >
              <ClipboardList className="w-4 h-4" />
              <span>Imported</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="h-8 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="Download Excel template pre-filled with class students"
            >
              <Download className="w-4 h-4" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={isImporting || stats.actionable === 0}
              className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isImporting ? 'Importing...' : `Import (${stats.actionable})`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={cn(
            'px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[13px] font-semibold',
            notice.type === 'success' && 'bg-emerald-50 border-emerald-200 text-emerald-800',
            notice.type === 'warning' && 'bg-amber-50 border-amber-200 text-amber-800',
            notice.type === 'error' && 'bg-rose-50 border-rose-200 text-rose-800',
            notice.type === 'info' && 'bg-sky-50 border-sky-200 text-sky-800'
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
            {notice.type === 'warning' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
            {notice.type === 'error' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
            {notice.type === 'info' && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate">{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer shrink-0"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Unified Economical Workspace */}
      <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-140px)]">
        {/* Band 2: Deep Structured Setup Grid + Workflow Actions & Mode Switcher */}
        <div className="px-3 py-2.5 border-b-2 border-indigo-500/40 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 space-y-2.5">
          {/* Row A: Uniform Labeled Setup Fields */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Class
              </span>
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setSelectedSection('ALL');
                }}
                className="h-8 w-full px-2 rounded-lg bg-white text-slate-900 border border-indigo-300/80 text-xs font-bold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 cursor-pointer"
                title="Class"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Section
              </span>
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="h-8 w-full px-2 rounded-lg bg-white text-slate-900 border border-indigo-300/80 text-xs font-bold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 cursor-pointer"
                title="Section"
              >
                <option value="ALL">All Sections</option>
                {availableSections.map((s) => (
                  <option key={s} value={s}>Sec {s}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Exam
              </span>
              <select
                value={selectedExam}
                onChange={(e) => setSelectedExam(e.target.value)}
                className="h-8 w-full px-2 rounded-lg bg-white text-slate-900 border border-indigo-300/80 text-xs font-bold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 cursor-pointer"
                title="Exam"
              >
                {EXAMS.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Roll Series
              </span>
              <select
                value={rollSeriesMode}
                onChange={(e) => setRollSeriesMode(e.target.value as 'consecutive' | 'preserve_if_numeric')}
                className="h-8 w-full px-2 rounded-lg bg-white text-slate-900 border border-indigo-300/80 text-xs font-bold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 cursor-pointer"
                title="Roll numbering mode"
              >
                <option value="preserve_if_numeric">Keep Reg. Roll</option>
                <option value="consecutive">Series 1,2,3...</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Duplicate Rule
              </span>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as DuplicateMode)}
                className="h-8 w-full px-2 rounded-lg bg-white text-slate-900 border border-indigo-300/80 text-xs font-bold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 cursor-pointer"
                title="Strict unique mode: same class + same ID/Adm No never duplicates"
              >
                <option value="update">Unique: Update Existing</option>
                <option value="skip">Unique: Skip Duplicate</option>
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 leading-none truncate">
                Batch Name
              </span>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="Optional save name"
                className="h-8 w-full px-2.5 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 placeholder:font-medium border border-indigo-300/80 text-xs font-semibold shadow-xs outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400"
                title="Name to save this loaded batch persistently"
              />
            </label>
          </div>

          {/* Row B: Primary Workflow Actions + Recessed 3-Mode Workspace Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePopulateStudents}
                className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 border border-indigo-300/45 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0 transition-all"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Load Students</span>
              </button>

              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={isImporting || stats.actionable === 0}
                className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 border border-emerald-300/45 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0 transition-all"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isImporting ? 'Importing...' : `Confirm Import (${stats.actionable})`}</span>
              </button>
            </div>

            {/* 3-Mode Segmented Workspace Switcher */}
            <div className="bg-slate-950/80 p-1 rounded-lg border border-white/15 flex items-center gap-1 w-full sm:w-auto overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setView('grid')}
                className={cn(
                  'h-7 flex-1 sm:flex-none justify-center px-3 rounded-md border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  view === 'grid'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-400/50 shadow-sm'
                    : 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10'
                )}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Entry Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setView('preview')}
                className={cn(
                  'h-7 flex-1 sm:flex-none justify-center px-3 rounded-md border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  view === 'preview'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-400/50 shadow-sm'
                    : 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10'
                )}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
                <span className="px-1.5 py-0.5 rounded bg-black/25 font-mono text-[10px] leading-none tabular-nums text-white">
                  {stats.valid}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setView('paste')}
                className={cn(
                  'h-7 flex-1 sm:flex-none justify-center px-3 rounded-md border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  view === 'paste'
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white border-amber-400/50 shadow-sm'
                    : 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10'
                )}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Paste / Drop</span>
              </button>
            </div>
          </div>
        </div>

        {/* Parse Error Strip */}
        {parseError && (
          <div className="px-3 py-1.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* VIEW 1: LIVE EXCEL ENTRY GRID */}
        {view === 'grid' && (
          <>
            {/* Compact Grid Sub-Toolbar */}
            <div className="px-2 py-1.5 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGridData((prev) => [...prev, Array(prev[0].length).fill('')])}
                  className="h-7 px-2.5 rounded-md bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-slate-800 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + Row
                </button>
                <button
                  type="button"
                  onClick={() => setGridData((prev) => prev.map((r) => [...r, '']))}
                  className="h-7 px-2.5 rounded-md bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-slate-800 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  + Column
                </button>
                <button
                  type="button"
                  onClick={handleSortGridByRoll}
                  className="h-7 px-2.5 rounded-md bg-indigo-50 border border-indigo-300 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-1"
                  title="Sort all rows strictly by Roll No series (matched with student name & register)"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Sort by Roll</span>
                </button>

                <div className="h-5 w-px bg-slate-300 mx-0.5 hidden sm:block" />

                {/* Quick Add Subject */}
                <div className="flex flex-wrap items-center gap-1 bg-indigo-50/80 border border-indigo-200/80 rounded-lg p-0.5">
                  <select
                    value={SUBJECT_PRESETS.includes(newSubjectName) ? newSubjectName : 'custom'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSubjectName(val === 'custom' ? '' : val);
                    }}
                    className="h-6 px-2 bg-white border border-indigo-200 rounded text-xs font-bold text-indigo-800 outline-none cursor-pointer"
                  >
                    {SUBJECT_PRESETS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                    <option value="custom">Custom...</option>
                  </select>
                  <input
                    type="text"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder="Subject"
                    className="h-6 w-28 px-2 bg-white border border-indigo-200 rounded text-xs font-semibold outline-none focus:border-indigo-500"
                  />
                  <input
                    type="number"
                    value={newSubjectMax || ''}
                    onChange={(e) => setNewSubjectMax(Number(e.target.value) || 0)}
                    placeholder="Max"
                    title="Max Marks"
                    className="h-6 w-14 px-1.5 bg-white border border-indigo-200 rounded text-xs font-mono font-bold text-center outline-none focus:border-indigo-500 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubjectColumn}
                    className="h-6 px-2.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded text-xs font-bold cursor-pointer whitespace-nowrap flex items-center gap-0.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Subject
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {stats.overMax > 0 && (
                  <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> {stats.overMax} row(s) exceed max marks
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleClearGrid}
                  className="h-7 px-2.5 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Grid</span>
                </button>
              </div>
            </div>

            {/* Excel-Style Spreadsheet Table with Live Calculated Columns */}
            <div className="overflow-auto flex-1">
              <table className="w-full table-auto border-collapse text-[13px] border border-slate-300 [&_th]:border [&_th]:border-slate-300/70 [&_td]:border [&_td]:border-slate-300">
                <thead className="sticky top-0 z-20 bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white">
                  <tr>
                    <th className="w-8 min-w-[32px] px-1 py-1 text-center text-[11px] font-bold select-none">#</th>
                    {(gridData[0] || []).map((cell, ci) => {
                      const lower = (cell || '').toLowerCase().trim();
                      const isRollCol = lower.includes('roll');
                      const hasFillMenu = lower === 'class' || lower === 'exam name';
                      return (
                        <th
                          key={`hdr-${ci}`}
                          className={cn(
                            'p-0 relative group text-left whitespace-nowrap',
                            getEconomicalColClass(cell)
                          )}
                        >
                          <input
                            value={cell}
                            onChange={(e) => updateCell(0, ci, e.target.value)}
                            onPaste={(e) => handleGridPaste(e, 0, ci)}
                            placeholder="Header"
                            className={cn(
                              'w-full h-8 bg-transparent text-white placeholder-white/50 font-bold text-[11px] uppercase tracking-wide outline-none focus:bg-white/15',
                              isRollCol
                                ? 'px-1 text-center'
                                : hasFillMenu
                                  ? 'px-1.5 pr-5 group-hover:pr-9'
                                  : 'px-1.5 pr-1 group-hover:pr-5'
                            )}
                          />

                          {hasFillMenu && (
                            <div
                              className="absolute right-0.5 group-hover:right-5 top-1/2 -translate-y-1/2 w-4 h-4 rounded bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer transition-all"
                              title={`Fill entire ${lower} column`}
                            >
                              <select
                                className="absolute inset-0 opacity-0 cursor-pointer text-slate-900"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val) {
                                    setGridData((prev) =>
                                      prev.map((r, ri) => {
                                        if (ri === 0) return r;
                                        const copy = [...r];
                                        copy[ci] = val;
                                        return copy;
                                      })
                                    );
                                  }
                                  e.target.value = '';
                                }}
                              >
                                <option value="">Fill All...</option>
                                {(lower === 'class' ? CLASSES : EXAMS).map((opt) => (
                                  <option key={opt} value={opt}>{opt}</option>
                                ))}
                              </select>
                              <ChevronDown className="w-3 h-3 text-white pointer-events-none" />
                            </div>
                          )}

                          {gridData[0].length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveColumn(ci)}
                              className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 hidden group-hover:flex items-center justify-center rounded bg-rose-500 text-white cursor-pointer"
                              title="Delete column"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </th>
                      );
                    })}
                    <th className="w-px whitespace-nowrap px-2 py-1 text-right text-[11px] font-bold uppercase tracking-wide bg-slate-900/60">Total</th>
                    <th className="w-px whitespace-nowrap px-2 py-1 text-right text-[11px] font-bold uppercase tracking-wide bg-slate-900/60">%</th>
                    <th className="w-px whitespace-nowrap px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wide bg-slate-900/60">Grade</th>
                    <th className="w-px whitespace-nowrap px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wide bg-slate-900/60">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {gridData.slice(1).map((row, rOffset) => {
                    const ri = rOffset + 1;
                    const audit = auditByRowNumber.get(ri);
                    return (
                      <tr key={`row-${ri}`} className={ri % 2 === 0 ? 'bg-slate-50/55' : 'bg-white'}>
                        <td className="text-center font-mono text-xs font-bold text-slate-500 bg-slate-100/80 relative group select-none p-0 h-8">
                          <span className="group-hover:hidden">{ri}</span>
                          {gridData.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setGridData((prev) => prev.filter((_, idx) => idx !== ri))}
                              className="hidden group-hover:flex w-full h-full items-center justify-center text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                        {row.map((cell, ci) => {
                          const headerRaw = (gridData[0][ci] || '').trim();
                          const h = headerRaw.toLowerCase();
                          const isRollCol = h.includes('roll');
                          const isIdentity = h.includes('name') || h.includes('admission') || h.includes('id') || isRollCol;
                          const subjectInfo = headerMeta.subjectCols.find((s) => s.index === ci);

                          if (h === 'class') {
                            return (
                              <td key={`${ri}-${ci}`} className="p-0 bg-teal-50/30">
                                <select
                                  value={cell}
                                  onChange={(e) => updateCell(ri, ci, e.target.value)}
                                  className="w-full h-8 px-1.5 bg-transparent text-teal-900 font-bold text-[13px] outline-none focus:bg-teal-100/60 cursor-pointer"
                                >
                                  <option value="">Class</option>
                                  {CLASSES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                  {cell && !CLASSES.includes(cell) && <option value={cell}>{cell}</option>}
                                </select>
                              </td>
                            );
                          }

                          if (h === 'exam name') {
                            return (
                              <td key={`${ri}-${ci}`} className="p-0 bg-violet-50/30">
                                <select
                                  value={cell}
                                  onChange={(e) => updateCell(ri, ci, e.target.value)}
                                  className="w-full h-8 px-1.5 bg-transparent text-violet-900 font-semibold text-[13px] outline-none focus:bg-violet-100/60 cursor-pointer"
                                >
                                  <option value="">Exam</option>
                                  {EXAMS.map((ex) => (
                                    <option key={ex} value={ex}>{ex}</option>
                                  ))}
                                  {cell && !EXAMS.includes(cell) && <option value={cell}>{cell}</option>}
                                </select>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={`${ri}-${ci}`}
                              className={cn(
                                'p-0',
                                isIdentity
                                  ? 'bg-indigo-50/40'
                                  : subjectInfo
                                    ? getScoreCellTone(cell, subjectInfo.maxMarks)
                                    : ''
                              )}
                            >
                              <input
                                value={cell}
                                onChange={(e) => updateCell(ri, ci, e.target.value)}
                                onPaste={(e) => handleGridPaste(e, ri, ci)}
                                placeholder={subjectInfo ? `0-${subjectInfo.maxMarks}` : ''}
                                className={cn(
                                  'w-full h-8 bg-transparent outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 text-[13px]',
                                  isRollCol ? 'px-1 text-center font-mono tabular-nums' : 'px-1.5',
                                  isIdentity && 'font-bold text-indigo-950',
                                  subjectInfo && 'text-right font-mono tabular-nums'
                                )}
                              />
                            </td>
                          );
                        })}

                        {/* Auto-Calculated Live Summary Columns */}
                        <td className="px-1.5 py-0.5 text-right font-mono font-bold text-slate-800 bg-slate-100/70 tabular-nums">
                          {audit ? `${audit.totalMarks}/${audit.totalMax}` : '—'}
                        </td>
                        <td className="px-1.5 py-0.5 text-right font-mono font-black text-indigo-800 bg-slate-100/70 tabular-nums">
                          {audit ? `${audit.percentage}%` : '—'}
                        </td>
                        <td className={cn(
                          'px-1.5 py-0.5 text-center font-mono font-black',
                          !audit
                            ? 'bg-slate-100/70 text-slate-400'
                            : audit.grade === 'A+' || audit.grade === 'A'
                              ? 'bg-emerald-50/90 text-emerald-800'
                              : audit.grade === 'F'
                                ? 'bg-rose-50/90 text-rose-700'
                                : 'bg-sky-50/90 text-sky-800'
                        )}>
                          {audit ? audit.grade : '—'}
                        </td>
                        <td className={cn(
                          'px-1.5 py-0.5 text-center font-bold whitespace-nowrap',
                          !audit
                            ? 'bg-slate-100/70 text-slate-400'
                            : audit.isDuplicate
                              ? 'bg-fuchsia-50/90 text-fuchsia-800'
                              : audit.status === 'Pass'
                                ? 'bg-emerald-50/90 text-emerald-700'
                                : 'bg-rose-50/90 text-rose-700'
                        )}>
                          {!audit ? '—' : audit.isDuplicate ? (audit.duplicateReason === 'batch' ? 'DUP SHEET' : 'DUP SAVED') : audit.status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* VIEW 2: PRE-FLIGHT PREVIEW & AUDIT */}
        {view === 'preview' && (
          <>
            <div className="px-2 py-1.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: 'ALL' as const, label: 'All Valid', count: stats.valid, active: 'bg-indigo-600 text-white border-indigo-600', idle: 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50' },
                  { id: 'NEW' as const, label: 'New', count: stats.newCount, active: 'bg-cyan-600 text-white border-cyan-600', idle: 'bg-white text-cyan-700 border-cyan-200 hover:bg-cyan-50' },
                  { id: 'DUPLICATE' as const, label: 'Duplicates', count: stats.duplicates, active: 'bg-fuchsia-600 text-white border-fuchsia-600', idle: 'bg-white text-fuchsia-700 border-fuchsia-200 hover:bg-fuchsia-50' },
                  { id: 'PASS' as const, label: 'Pass', count: stats.pass, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50' },
                  { id: 'FAIL' as const, label: 'Fail', count: stats.fail, active: 'bg-rose-600 text-white border-rose-600', idle: 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50' },
                  { id: 'UNMATCHED' as const, label: 'Unmatched ID', count: stats.unmatched, active: 'bg-amber-500 text-white border-amber-500', idle: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50' },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setPreviewFilter(chip.id)}
                    className={cn(
                      'h-7 px-2.5 rounded-md border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap',
                      previewFilter === chip.id ? chip.active : chip.idle
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-85">{chip.count}</span>
                  </button>
                ))}
              </div>
              <span className="text-xs font-bold text-slate-600">
                Action on Duplicates:{' '}
                <strong className="text-fuchsia-700 uppercase">{duplicateMode}</strong>
              </span>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-left text-[13px] border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300/60 [&_td]:border [&_td]:border-slate-300">
                <thead className="sticky top-0 z-10 bg-gradient-to-r from-emerald-900 via-teal-800 to-cyan-800 text-white uppercase tracking-wide text-[11px]">
                  <tr>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap text-center">Roll No</th>
                    <th className="px-2.5 py-1.5 whitespace-nowrap">Student Name</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap">Adm No</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap">Class &amp; Exam</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap text-center">Subj.</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap text-right">Total / %</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap text-center">Grade</th>
                    <th className="px-2 py-1.5 w-px whitespace-nowrap text-center">Mode</th>
                    <th className="px-2.5 py-1.5 whitespace-nowrap">Auto-Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className={cn(
                        'hover:bg-indigo-50/70',
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                      )}
                    >
                      <td
                        className={cn(
                          'px-2 py-1.5 text-center font-mono font-bold tabular-nums whitespace-nowrap',
                          row.rollMismatch
                            ? 'bg-amber-50 text-amber-800'
                            : 'text-indigo-800 bg-indigo-50/35'
                        )}
                        title={
                          row.rollMismatch
                            ? `Sheet had Roll ${row.sheetRoll}, matched student register Roll ${row.roll}`
                            : undefined
                        }
                      >
                        {row.roll || '-'}
                        {row.rollMismatch && row.sheetRoll && (
                          <span className="ml-1 text-[10px] font-semibold text-amber-700">
                            (was {row.sheetRoll})
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 font-bold text-slate-900 whitespace-nowrap">
                        {row.studentName}
                        {!row.isMatchedStudent && (
                          <span className="ml-1.5 text-[11px] font-bold text-amber-700" title="Admission ID not found in active students list">
                            (Unmatched)
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">{row.studentId}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <span className="font-bold text-teal-800">{row.className}</span>
                        <span className="mx-1 text-slate-300">·</span>
                        <span className="text-violet-700 font-semibold">{row.examName}</span>
                      </td>
                      <td
                        className="px-2 py-1.5 text-center font-mono font-bold text-slate-700 whitespace-nowrap"
                        title={row.subjects.map((s) => `${s.subject}: ${s.obtainedMarks}/${s.maxMarks}`).join(', ')}
                      >
                        {row.subjects.length}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-600">{row.totalMarks}/{row.totalMax}</span>
                        <span className="ml-1.5 font-black text-slate-900">{row.percentage}%</span>
                      </td>
                      <td className={cn(
                        'px-2 py-1.5 text-center font-black font-mono whitespace-nowrap',
                        row.status === 'Pass' ? 'bg-emerald-50/85 text-emerald-800' : 'bg-rose-50/85 text-rose-700'
                      )}>
                        {row.grade} · {row.status}
                      </td>
                      <td className={cn(
                        'px-2 py-1.5 text-center font-black text-[11px] uppercase tracking-wide whitespace-nowrap',
                        !row.isDuplicate
                          ? 'bg-cyan-50 text-cyan-800'
                          : duplicateMode === 'skip'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-fuchsia-50 text-fuchsia-800'
                      )}>
                        {!row.isDuplicate
                          ? 'NEW'
                          : duplicateMode === 'skip'
                            ? 'SKIP DUP'
                            : row.duplicateReason === 'batch'
                              ? 'MERGE DUP'
                              : 'UPDATE'}
                      </td>
                      <td className="px-2 py-1 text-slate-600 max-w-xs truncate" title={row.remarks}>
                        {row.remarks}
                      </td>
                    </tr>
                  ))}
                  {filteredAuditRows.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-500 font-medium bg-slate-50/40">
                        No records match this preview filter. Load students, paste Excel rows, or upload a sheet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* VIEW 3: DRAG-DROP FILE OR RAW EXCEL/CSV PASTE */}
        {view === 'paste' && (
          <div className="p-3 flex-1 overflow-auto grid lg:grid-cols-12 gap-3 bg-slate-50/50">
            {/* Drag & Drop File Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                handleFileUpload(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'lg:col-span-3 rounded-xl border-2 border-dashed p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all',
                isDraggingFile
                  ? 'border-indigo-500 bg-indigo-50/80'
                  : 'border-indigo-300/80 bg-gradient-to-br from-indigo-50/50 via-white to-cyan-50/60 hover:border-indigo-500'
              )}
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md mb-2.5">
                <FileUp className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black text-slate-900">Drop Excel / CSV</h3>
              <p className="text-xs text-slate-600 mt-1 mb-2.5">
                <span className="font-mono font-bold">.xlsx</span> · <span className="font-mono font-bold">.xls</span> · <span className="font-mono font-bold">.csv</span>
              </p>
              <span className="h-8 px-3.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">
                <Upload className="w-3.5 h-3.5" /> Browse File
              </span>
              <p className="text-[11px] text-slate-500 mt-3 leading-snug">
                Clean headers: <strong className="font-mono text-indigo-700">Math</strong>, <strong className="font-mono text-indigo-700">Science</strong> (uses <strong className="text-slate-700">Max</strong> above). Blank Remarks = auto.
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownloadTemplate();
                }}
                className="mt-3 h-8 px-3 rounded-lg bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> A4 Landscape Format
              </button>
            </div>

            {/* Raw Paste Textarea + Live Header Format Guide */}
            <div className="lg:col-span-9 bg-white rounded-xl border border-indigo-200/80 shadow-xs flex flex-col overflow-hidden">
              <div className="px-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ClipboardPaste className="w-4 h-4" />
                  <h3 className="text-sm font-black uppercase tracking-wide">Quick Paste from Excel / Google Sheets</h3>
                </div>
                <button
                  type="button"
                  onClick={handleParseRawText}
                  disabled={!rawPasteText.trim()}
                  className="h-7 px-3 rounded-md bg-white text-amber-800 hover:bg-amber-50 disabled:opacity-50 text-xs font-black cursor-pointer whitespace-nowrap"
                >
                  Parse into Preview
                </button>
              </div>

              {/* Dynamic Economical Excel Format Strip (A4 Landscape Fit) */}
              <div className="border-b border-indigo-200/80 bg-indigo-50/50 px-2.5 py-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-black uppercase tracking-wide text-indigo-900">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Excel Format ({excelFormatSample.headers.length} Cols)</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-bold tracking-normal">
                      A4 Landscape Fit
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(excelFormatSample.headerTsv, 'Excel headers')}
                      className="h-6 px-2.5 rounded bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      title="Copy tab-separated header row to paste into Excel Row 1"
                    >
                      <Copy className="w-3 h-3" /> Copy Headers
                    </button>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(excelFormatSample.fullTsv, 'Excel header + sample row')}
                      className="h-6 px-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      title="Copy header + sample row for Excel / Sheets"
                    >
                      <Copy className="w-3 h-3" /> Copy Format
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRawPasteText(excelFormatSample.fullTsv);
                        showNotice('info', 'Header + sample row inserted below. Edit or paste your Excel rows underneath.');
                      }}
                      className="h-6 px-2.5 rounded bg-amber-500 hover:bg-amber-400 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      title="Insert this format directly into the paste box below"
                    >
                      <ClipboardPaste className="w-3 h-3" /> Fill Box
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded border border-indigo-200/80 bg-white">
                  <table className="w-full table-auto border-collapse text-[11px] [&_th]:border [&_th]:border-slate-300/70 [&_td]:border [&_td]:border-slate-200">
                    <thead className="bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white">
                      <tr>
                        {excelFormatSample.headers.map((hdr, idx) => (
                          <th
                            key={`fmt-h-${idx}`}
                            className="px-1.5 py-1 w-px whitespace-nowrap font-bold uppercase tracking-tight text-left"
                          >
                            {hdr}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-slate-50/70 text-slate-700 font-mono">
                        {excelFormatSample.sampleRow.map((val, idx) => (
                          <td
                            key={`fmt-v-${idx}`}
                            className="px-1.5 py-1 w-px whitespace-nowrap"
                          >
                            {val || <span className="text-slate-400 italic">auto</span>}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <textarea
                value={rawPasteText}
                onChange={(e) => setRawPasteText(e.target.value)}
                placeholder={`Paste tab-separated (Excel/Sheets) or comma-separated (CSV) rows matching the header format above...\n\nExample:\n${excelFormatSample.fullTsv}`}
                className="flex-1 min-h-[210px] p-3 font-mono text-[13px] text-slate-800 outline-none resize-none bg-slate-50/40"
              />
            </div>
          </div>
        )}

        {/* Compact Summary Footer */}
        <div className="px-3 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 border-t border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span>Rows: <strong className="text-slate-900">{gridData.length - 1}</strong></span>
            <span>Subjects: <strong className="text-indigo-700">{headerMeta.subjectCols.length}</strong></span>
            <span>Valid: <strong className="text-emerald-700">{stats.valid}</strong></span>
            {stats.duplicates > 0 && (
              <span className="text-fuchsia-700">Duplicates: <strong>{stats.duplicates}</strong> ({duplicateMode})</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Ready to import <strong className="text-emerald-700">{stats.actionable}</strong> record(s)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
