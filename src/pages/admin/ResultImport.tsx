import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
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
  Printer,
  ChevronLeft,
  ChevronRight,
  Award,
  Check,
  IdCard,
  CalendarDays
} from 'lucide-react';
import { useSchool, StudentResult, SubjectMark } from '../../context/SchoolContext';
import { useWebsite } from '../../context/WebsiteContext';
import { useConfirm } from '../../context/ConfirmationContext';
import { cn, formatSerialRoll, findMatchingStudent } from '../../lib/utils';
import { getStudentsInResultSeries } from './ResultsManagement';
import MarksheetCard, {
  MARKSHEET_TEMPLATES,
  MarksheetTemplateId,
  MarksheetOptions,
  DEFAULT_MARKSHEET_OPTIONS,
  MarksheetSchoolInfo,
  MarksheetStudentMeta
} from '../../components/results/MarksheetTemplates';
import AdmitCardPairSheet, {
  ADMIT_CARD_TEMPLATES,
  AdmitCardTemplateId,
  AdmitCardOptions,
  DEFAULT_ADMIT_CARD_OPTIONS,
  AdmitScheduleRow,
  DEFAULT_ASSAMESE_SCHEDULE,
  ASSAMESE_DAY_OPTIONS,
  ASSAMESE_SUBJECT_PRESETS,
  AdmitCardFeeSummary,
  AdmitCardStudentData
} from '../../components/results/AdmitCardTemplates';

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
    'Student Name',
    'Admission No',
    'Roll No',
    'Class',
    'Exam Name',
    'Math [100]',
    'Science [100]',
    'English [100]',
    'Remarks'
  ];
  return rows;
};

type DuplicateMode = 'update' | 'skip' | 'keep';
type StudioView = 'grid' | 'preview' | 'paste' | 'marksheets' | 'admitcards';
type PreviewFilter = 'ALL' | 'NEW' | 'DUPLICATE' | 'PASS' | 'FAIL' | 'UNMATCHED';

interface ParsedAuditRow extends StudentResult {
  rowNumber: number;
  totalMax: number;
  isDuplicate: boolean;
  existingId?: string;
  isMatchedStudent: boolean;
  hasOverMax: boolean;
}

export default function ResultImport() {
  const navigate = useNavigate();
  const { results, setResults, students, feesTransactions } = useSchool();
  const { settings } = useWebsite();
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

  const [notice, setNotice] = useState<{ type: 'success' | 'warning' | 'error' | 'info'; message: string } | null>(null);
  const [parseError, setParseError] = useState('');
  const [auditRows, setAuditRows] = useState<ParsedAuditRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  // Marksheet Studio state
  const [selectedTemplate, setSelectedTemplate] = useState<MarksheetTemplateId>('heritage-gold');
  const [marksheetSource, setMarksheetSource] = useState<'import' | 'saved'>('import');
  const [savedScopeAll, setSavedScopeAll] = useState(true);
  const [marksheetIdx, setMarksheetIdx] = useState(0);
  const [marksheetZoom, setMarksheetZoom] = useState<number>(0.78);
  const [marksheetOptions, setMarksheetOptions] = useState<MarksheetOptions>(DEFAULT_MARKSHEET_OPTIONS);
  const [printAllMode, setPrintAllMode] = useState(false);

  // Admit Card Studio state (2 per A4 page, Assamese exam schedule, mini fee column)
  const [admitTemplate, setAdmitTemplate] = useState<AdmitCardTemplateId>('royal-pass');
  const [admitSource, setAdmitSource] = useState<'students' | 'import' | 'saved'>('students');
  const [admitAllClasses, setAdmitAllClasses] = useState(false);
  const [admitPageIdx, setAdmitPageIdx] = useState(0);
  const [admitZoom, setAdmitZoom] = useState<number>(0.78);
  const [admitSchedule, setAdmitSchedule] = useState<AdmitScheduleRow[]>(DEFAULT_ASSAMESE_SCHEDULE);
  const [admitOptions, setAdmitOptions] = useState<AdmitCardOptions>(DEFAULT_ADMIT_CARD_OPTIONS);
  const [admitPrintAll, setAdmitPrintAll] = useState(false);
  const [printKind, setPrintKind] = useState<'marksheet' | 'admitcard'>('marksheet');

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
        (remarksIdx !== -1 && index === remarksIdx)
      ) {
        return;
      }
      if (!header) return;
      let name = header;
      let maxMarks = 100;
      const match = header.match(/(.*)\[(\d+)\]/);
      if (match) {
        name = match[1].trim();
        maxMarks = parseInt(match[2], 10) || 100;
      }
      if (name) subjectCols.push({ index, name, maxMarks });
    });

    return { headers, nameIdx, idIdx, rollIdx, classIdx, examIdx, remarksIdx, subjectCols };
  }, [gridData]);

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
      setParseError('Add at least one subject column (e.g. Math [100]).');
      setAuditRows([]);
      return;
    }

    const parsed: ParsedAuditRow[] = [];

    bodyRows.forEach((row, idx) => {
      const stName = (row[nameIdx] || '').trim();
      const stId = (row[idIdx] || '').trim();
      if (!stName || !stId) return;

      const rowClass = (row[classIdx] || '').trim() || selectedClass;
      const rowExam = (row[examIdx] || '').trim() || selectedExam;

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

      const existing = (results || []).find(
        (r) =>
          (r.studentId || '').trim().toLowerCase() === stId.toLowerCase() &&
          (r.examName || '').trim().toLowerCase() === rowExam.toLowerCase() &&
          isTargetClassMatch(r.className, rowClass)
      );

      parsed.push({
        id: `AUDIT-${idx + 1}`,
        rowNumber: idx + 1,
        studentId: stId,
        studentName: stName,
        roll: registerRoll || explicitRoll || '',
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
        isDuplicate: Boolean(existing),
        existingId: existing?.id,
        isMatchedStudent: Boolean(matchedStudent),
        hasOverMax
      });
    });

    setParseError('');
    setAuditRows(parsed);
  }, [gridData, headerMeta, students, results, selectedClass, selectedExam]);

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

  const schoolInfo: MarksheetSchoolInfo = useMemo(() => ({
    schoolName: settings?.schoolName || 'School Management System',
    address: settings?.address || '',
    phone: settings?.phone || '',
    email: settings?.email || '',
    logoUrl: settings?.logoUrl || null,
    principalName: settings?.principalName || '',
    principalSignatureUrl: settings?.principalSignatureUrl || '',
    sessionLabel: `Session ${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`
  }), [settings]);

  const savedScopedResults = useMemo(() => {
    if (savedScopeAll) return results;
    return results.filter(
      (r) =>
        isTargetClassMatch(r.className, selectedClass) &&
        (!selectedExam || (r.examName || '').toLowerCase() === selectedExam.toLowerCase())
    );
  }, [results, savedScopeAll, selectedClass, selectedExam]);

  const marksheetRecords: StudentResult[] = useMemo(() => {
    return marksheetSource === 'import' ? auditRows : savedScopedResults;
  }, [marksheetSource, auditRows, savedScopedResults]);

  useEffect(() => {
    setMarksheetIdx((prev) => {
      if (marksheetRecords.length === 0) return 0;
      return Math.min(prev, marksheetRecords.length - 1);
    });
  }, [marksheetRecords.length]);

  const activeMarksheet = marksheetRecords[marksheetIdx] || null;

  const getStudentMetaForResult = (res: StudentResult): MarksheetStudentMeta => {
    const matched = findMatchingStudent(students, res.studentId, res.studentName, res.className);
    if (!matched) return {};
    const rawPhoto = matched.photoUrl || (matched.avatar && !matched.avatar.includes('dicebear.com') ? matched.avatar : '');
    return {
      fatherName: matched.parentName && matched.parentName !== '-' ? matched.parentName : '',
      motherName: matched.motherName || '',
      dob: matched.dob || '',
      section: matched.section || '',
      photoUrl: rawPhoto || ''
    };
  };

  const handleOpenMarksheetsTab = () => {
    if (auditRows.length === 0 && results.length > 0) {
      setMarksheetSource('saved');
    } else if (auditRows.length > 0) {
      setMarksheetSource('import');
    }
    setView('marksheets');
  };

  const handlePrintMarksheets = (all: boolean) => {
    if (marksheetRecords.length === 0) return;
    setPrintKind('marksheet');
    setPrintAllMode(all);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const printTargets = useMemo(() => {
    if (printAllMode) return marksheetRecords;
    return activeMarksheet ? [activeMarksheet] : [];
  }, [printAllMode, marksheetRecords, activeMarksheet]);

  const toggleMarksheetOption = (key: keyof MarksheetOptions) => {
    setMarksheetOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Compute real student fee summary from feesTransactions
  const getStudentFeeSummary = (studentId: string, studentName: string): AdmitCardFeeSummary => {
    const idNorm = (studentId || '').trim().toLowerCase();
    const nameNorm = (studentName || '').trim().toLowerCase();
    let paidAmount = 0;
    let dueAmount = 0;
    let txCount = 0;
    let hasOverdue = false;
    let lastType = '';

    (feesTransactions || []).forEach((tx: any) => {
      const txId = String(tx?.studentId || '').trim().toLowerCase();
      const txName = String(tx?.studentName || tx?.student || '').trim().toLowerCase();
      const matches = (idNorm && txId && txId === idNorm) || (nameNorm && txName && txName === nameNorm);
      if (!matches) return;
      txCount += 1;
      const amt = Number(tx?.amount) || 0;
      const st = String(tx?.status || '').trim();
      if (st === 'Paid') paidAmount += amt;
      else if (st === 'Overdue') {
        dueAmount += amt;
        hasOverdue = true;
      } else if (st === 'Pending') {
        dueAmount += amt;
      }
      if (tx?.type) lastType = String(tx.type);
    });

    let status: AdmitCardFeeSummary['status'] = 'No Record';
    if (txCount > 0) {
      if (dueAmount > 0 && hasOverdue) status = 'Overdue';
      else if (dueAmount > 0) status = 'Due';
      else status = 'Clear';
    }
    return { status, paidAmount, dueAmount, txCount, lastType };
  };

  const admitCardStudents: AdmitCardStudentData[] = useMemo(() => {
    if (admitSource === 'students') {
      const pool = admitAllClasses
        ? (students || [])
        : (students || []).filter(
            (s) =>
              isTargetClassMatch(s.class, selectedClass) &&
              (selectedSection === 'ALL' || (s.section || '').trim().toUpperCase() === selectedSection.trim().toUpperCase())
          );
      return [...pool]
        .sort((a, b) => {
          const clsCmp = (a.class || '').localeCompare(b.class || '');
          if (clsCmp !== 0 && admitAllClasses) return clsCmp;
          const rA = parseInt(String(a.roll || ''), 10);
          const rB = parseInt(String(b.roll || ''), 10);
          if (!Number.isNaN(rA) && !Number.isNaN(rB)) return rA - rB;
          return (a.name || '').localeCompare(b.name || '');
        })
        .map((s) => {
          const rawPhoto = s.photoUrl || (s.avatar && !s.avatar.includes('dicebear.com') ? s.avatar : '');
          return {
            id: s.id,
            studentId: s.id,
            name: s.name || '',
            fatherName: s.parentName && s.parentName !== '-' ? s.parentName : '',
            motherName: s.motherName || '',
            className: s.class || selectedClass,
            section: s.section || '',
            roll: formatSerialRoll(s.roll) || s.roll || '',
            dob: s.dob || '',
            photoUrl: rawPhoto || '',
            examName: selectedExam,
            fee: getStudentFeeSummary(s.id, s.name)
          };
        });
    }

    const srcResults = admitSource === 'import' ? auditRows : results;
    return srcResults.map((res) => {
      const matched = findMatchingStudent(students, res.studentId, res.studentName, res.className);
      const rawPhoto = matched?.photoUrl || (matched?.avatar && !matched.avatar.includes('dicebear.com') ? matched.avatar : '');
      return {
        id: res.id,
        studentId: res.studentId || matched?.id || '',
        name: res.studentName || matched?.name || '',
        fatherName: matched?.parentName && matched.parentName !== '-' ? matched.parentName : '',
        motherName: matched?.motherName || '',
        className: res.className || matched?.class || selectedClass,
        section: matched?.section || '',
        roll: formatSerialRoll(res.roll || matched?.roll) || res.roll || '',
        dob: matched?.dob || '',
        photoUrl: rawPhoto || '',
        examName: res.examName || selectedExam,
        fee: getStudentFeeSummary(res.studentId || matched?.id || '', res.studentName || matched?.name || '')
      };
    });
  }, [admitSource, admitAllClasses, students, selectedClass, selectedSection, selectedExam, auditRows, results, feesTransactions]);

  // Pair students into groups of 2 per A4 portrait page
  const admitPages = useMemo(() => {
    const pages: AdmitCardStudentData[][] = [];
    for (let i = 0; i < admitCardStudents.length; i += 2) {
      pages.push(admitCardStudents.slice(i, i + 2));
    }
    return pages;
  }, [admitCardStudents]);

  useEffect(() => {
    setAdmitPageIdx((prev) => {
      if (admitPages.length === 0) return 0;
      return Math.min(prev, admitPages.length - 1);
    });
  }, [admitPages.length]);

  const activeAdmitPage = admitPages[admitPageIdx] || [];

  const admitPrintPages = useMemo(() => {
    if (admitPrintAll) return admitPages;
    return activeAdmitPage.length > 0 ? [activeAdmitPage] : [];
  }, [admitPrintAll, admitPages, activeAdmitPage]);

  const handleOpenAdmitCardsTab = () => {
    if (view !== 'admitcards') {
      if ((students || []).length > 0) setAdmitSource('students');
      else if (auditRows.length > 0) setAdmitSource('import');
      else if (results.length > 0) setAdmitSource('saved');
      setView('admitcards');
    }
  };

  const handlePrintAdmitCards = (all: boolean) => {
    if (admitPages.length === 0) return;
    setPrintKind('admitcard');
    setAdmitPrintAll(all);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const updateScheduleRow = (idx: number, field: keyof AdmitScheduleRow, value: string) => {
    setAdmitSchedule((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const addScheduleRow = () => {
    setAdmitSchedule((prev) => [
      ...prev,
      { id: `sch-${Date.now()}`, date: '', day: 'সোমবাৰ', subject: 'নতুন বিষয়', time: '09:00 - 12:00', room: '101' }
    ]);
  };

  const removeScheduleRow = (idx: number) => {
    setAdmitSchedule((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleAdmitOption = (key: keyof Pick<AdmitCardOptions, 'showFeeColumn' | 'showPhoto' | 'showRoomColumn' | 'showInstructions' | 'showSignatures' | 'showWatermark' | 'showCutLine'>) => {
    setAdmitOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
    ordered.forEach((st) => {
      const row = Array(headers.length).fill('');
      row[nameIdx] = st.name || '';
      row[idIdx] = st.id || '';
      if (rollIdx !== -1) row[rollIdx] = st.resultRoll || '';
      if (classIdx !== -1) row[classIdx] = st.section ? `${st.class} - ${st.section}` : st.class;
      if (examIdx !== -1) row[examIdx] = selectedExam;
      nextGrid.push(row);
    });
    while (nextGrid.length < 12) nextGrid.push(Array(headers.length).fill(''));

    setGridData(nextGrid);
    setView('grid');
    showNotice('success', `Loaded ${ordered.length} students from ${selectedClass}${selectedSection !== 'ALL' ? ` · Sec ${selectedSection}` : ''}.`);
  };

  const handleAddSubjectColumn = () => {
    const cleanName = newSubjectName.trim();
    if (!cleanName) {
      showNotice('warning', 'Enter or select a subject name first.');
      return;
    }
    const headerText = `${cleanName} [${Math.max(1, Number(newSubjectMax) || 100)}]`;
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

  const handleDownloadTemplate = () => {
    const headers = [...gridData[0]];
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

    const sheetRows: string[][] = [headers];
    if (ordered.length > 0) {
      ordered.forEach((st) => {
        const row = Array(headers.length).fill('');
        if (nameIdx !== -1) row[nameIdx] = st.name || '';
        if (idIdx !== -1) row[idIdx] = st.id || '';
        if (rollIdx !== -1) row[rollIdx] = st.resultRoll || '';
        if (classIdx !== -1) row[classIdx] = st.section ? `${st.class} - ${st.section}` : st.class;
        if (examIdx !== -1) row[examIdx] = selectedExam;
        sheetRows.push(row);
      });
    } else {
      const sample = Array(headers.length).fill('');
      if (nameIdx !== -1) sample[nameIdx] = 'Student Full Name';
      if (idIdx !== -1) sample[idIdx] = 'ADM-1001';
      if (rollIdx !== -1) sample[rollIdx] = '1';
      if (classIdx !== -1) sample[classIdx] = selectedClass;
      if (examIdx !== -1) sample[examIdx] = selectedExam;
      sheetRows.push(sample);
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Result Template');
    const safeClass = selectedClass.replace(/\s+/g, '_');
    const safeExam = selectedExam.replace(/\s+/g, '_');
    XLSX.writeFile(wb, `Result_Template_${safeClass}_${safeExam}.xlsx`);
    showNotice('success', `Template downloaded (${ordered.length || 1} row${ordered.length === 1 ? '' : 's'}).`);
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
        const cleaned = aoa
          .filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''))
          .map((r) => r.map((cell) => String(cell ?? '').trim()));

        if (cleaned.length < 1) {
          showNotice('error', 'The uploaded file appears to be empty.');
          return;
        }
        const maxCols = cleaned.reduce((m, r) => Math.max(m, r.length), cleaned[0].length);
        const normalized = cleaned.map((r) => {
          const copy = [...r];
          while (copy.length < maxCols) copy.push('');
          return copy;
        });
        while (normalized.length < 10) normalized.push(Array(maxCols).fill(''));
        setGridData(normalized);
        setView('preview');
        showNotice('success', `Loaded "${file.name}" (${cleaned.length - 1} data rows). Review and click Import.`);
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
    const looksLikeHeader = firstRowJoined.includes('name') || firstRowJoined.includes('admission') || firstRowJoined.includes('exam');

    if (looksLikeHeader) {
      const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), matrix[0].length);
      const normalized = matrix.map((r) => {
        const copy = [...r];
        while (copy.length < maxCols) copy.push('');
        return copy;
      });
      while (normalized.length < 10) normalized.push(Array(maxCols).fill(''));
      setGridData(normalized);
    } else {
      applyPasteMatrix(matrix, 1, 0);
    }
    setView('preview');
    showNotice('success', `Parsed ${looksLikeHeader ? matrix.length - 1 : matrix.length} row(s) successfully.`);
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
      showNotice('warning', 'No valid records ready to import.');
      return;
    }
    setIsImporting(true);
    try {
      let updatedList = [...results];
      let addedCount = 0;
      let replacedCount = 0;
      let skippedCount = 0;

      auditRows.forEach((row, i) => {
        if (row.isDuplicate && duplicateMode === 'skip') {
          skippedCount += 1;
          return;
        }
        const matchedStudent = findMatchingStudent(students, row.studentId, row.studentName, row.className);
        const registerRoll = formatSerialRoll(matchedStudent?.roll);
        const manualRoll = formatSerialRoll(row.roll);
        const cleanRecord: StudentResult = {
          id:
            row.isDuplicate && duplicateMode === 'update' && row.existingId
              ? row.existingId
              : `RES-${Date.now()}-${Math.floor(Math.random() * 1000)}-${i}`,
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

        if (row.isDuplicate && duplicateMode === 'update' && row.existingId) {
          updatedList = updatedList.map((item) => (item.id === row.existingId ? cleanRecord : item));
          replacedCount += 1;
        } else {
          updatedList.push(cleanRecord);
          addedCount += 1;
        }
      });

      setResults(updatedList);
      setGridData(buildInitialGrid());
      setRawPasteText('');
      showNotice(
        'success',
        `Import complete: ${addedCount} added${replacedCount ? `, ${replacedCount} updated` : ''}${skippedCount ? `, ${skippedCount} skipped` : ''}.`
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
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: ${printKind === 'admitcard' ? '0mm' : '5mm'};
          }
          body * {
            visibility: hidden !important;
          }
          #${printKind === 'admitcard' ? 'admitcard-print-zone' : 'marksheet-print-zone'},
          #${printKind === 'admitcard' ? 'admitcard-print-zone' : 'marksheet-print-zone'} * {
            visibility: visible !important;
          }
          #${printKind === 'admitcard' ? 'admitcard-print-zone' : 'marksheet-print-zone'} {
            display: block !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: #ffffff !important;
            z-index: 99999 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .studio-print-page {
            page-break-after: always;
            break-after: page;
            margin: 0 auto;
          }
          #marksheet-print-zone .studio-print-page {
            width: 200mm;
          }
          #admitcard-print-zone .studio-print-page {
            width: 794px;
            height: 1122px;
          }
          .studio-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>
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
              className="h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all"
              title="Back to Results"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Results</span>
            </button>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 flex items-center justify-center shadow-sm shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-sm font-black text-white tracking-tight leading-none whitespace-nowrap">
              Result Import Studio
            </h1>
          </div>

          {/* Inline Live Audit KPIs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Valid</span>
              <span className="text-xs font-black text-white font-mono tabular-nums">{stats.valid}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Pass</span>
              <span className="text-xs font-black text-emerald-100 font-mono tabular-nums">{stats.pass}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-200">Fail</span>
              <span className="text-xs font-black text-rose-100 font-mono tabular-nums">{stats.fail}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200">Avg</span>
              <span className="text-xs font-black text-amber-100 font-mono tabular-nums">{stats.avg}%</span>
            </div>
            {stats.duplicates > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPreviewFilter('DUPLICATE');
                  setView('preview');
                }}
                className="px-2 py-1 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/55 hover:bg-fuchsia-500/35 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-200">Duplicates</span>
                <span className="text-xs font-black text-white font-mono tabular-nums">{stats.duplicates}</span>
              </button>
            )}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="Download Excel template pre-filled with class students"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={isImporting || stats.actionable === 0}
              className="h-7 px-3 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[11px] font-black flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isImporting ? 'Importing...' : `Import (${stats.actionable})`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={cn(
            'px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold',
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
        {/* Band 2: Single-Row Smart Setup + Mode Switcher */}
        <div className="px-2 py-1.5 border-b border-indigo-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-cyan-50/50 flex flex-wrap items-center justify-between gap-1.5">
          {/* Class / Section / Exam / Roll / Duplicate Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setSelectedSection('ALL');
              }}
              className="h-7 px-2 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-800 outline-none focus:border-indigo-500 cursor-pointer"
              title="Class"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="h-7 px-2 rounded-lg bg-white border border-teal-200 text-[11px] font-bold text-teal-800 outline-none focus:border-teal-500 cursor-pointer"
              title="Section"
            >
              <option value="ALL">All Sections</option>
              {availableSections.map((s) => (
                <option key={s} value={s}>Sec {s}</option>
              ))}
            </select>

            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              className="h-7 px-2 rounded-lg bg-white border border-violet-200 text-[11px] font-bold text-violet-800 outline-none focus:border-violet-500 cursor-pointer"
              title="Exam"
            >
              {EXAMS.map((ex) => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>

            <select
              value={rollSeriesMode}
              onChange={(e) => setRollSeriesMode(e.target.value as 'consecutive' | 'preserve_if_numeric')}
              className="h-7 px-2 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-amber-800 outline-none focus:border-amber-500 cursor-pointer"
              title="Roll numbering mode"
            >
              <option value="preserve_if_numeric">Keep Reg. Roll</option>
              <option value="consecutive">Series 1,2,3...</option>
            </select>

            <select
              value={duplicateMode}
              onChange={(e) => setDuplicateMode(e.target.value as DuplicateMode)}
              className="h-7 px-2 rounded-lg bg-white border border-fuchsia-200 text-[11px] font-bold text-fuchsia-800 outline-none focus:border-fuchsia-500 cursor-pointer"
              title="Duplicate handling mode"
            >
              <option value="update">Duplicates: Update</option>
              <option value="skip">Duplicates: Skip</option>
              <option value="keep">Duplicates: Add New</option>
            </select>

            <button
              type="button"
              onClick={handlePopulateStudents}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3 h-3" />
              <span>Load Students</span>
            </button>
          </div>

          {/* 3-Mode Workspace Switcher */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setView('grid')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                view === 'grid'
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
              )}
            >
              <Table2 className="w-3 h-3" />
              <span>Entry Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setView('preview')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                view === 'preview'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
              )}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">{stats.valid}</span>
            </button>
            <button
              type="button"
              onClick={() => setView('paste')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                view === 'paste'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500 shadow-sm'
                  : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
              )}
            >
              <ClipboardPaste className="w-3 h-3" />
              <span>Paste / Drop</span>
            </button>
            <button
              type="button"
              onClick={handleOpenMarksheetsTab}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                view === 'marksheets'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-700 text-white border-purple-700 shadow-sm'
                  : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
              )}
            >
              <Award className="w-3 h-3" />
              <span>Marksheets</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">6</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdmitCardsTab}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                view === 'admitcards'
                  ? 'bg-gradient-to-r from-teal-600 to-cyan-700 text-white border-teal-700 shadow-sm'
                  : 'bg-white text-teal-800 border-teal-200 hover:bg-teal-50'
              )}
            >
              <IdCard className="w-3 h-3" />
              <span>Admit Cards</span>
              <span className="font-mono text-[10px] tabular-nums opacity-85">2/pg</span>
            </button>
          </div>
        </div>

        {/* Parse Error Strip */}
        {parseError && (
          <div className="px-3 py-1.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* VIEW 1: LIVE EXCEL ENTRY GRID */}
        {view === 'grid' && (
          <>
            {/* Compact Grid Sub-Toolbar */}
            <div className="px-2 py-1 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGridData((prev) => [...prev, Array(prev[0].length).fill('')])}
                  className="h-6 px-2 rounded-md bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-slate-800 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  + Row
                </button>
                <button
                  type="button"
                  onClick={() => setGridData((prev) => prev.map((r) => [...r, '']))}
                  className="h-6 px-2 rounded-md bg-white border border-slate-300 hover:bg-indigo-50 hover:border-indigo-300 text-slate-800 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  + Column
                </button>

                <div className="h-4 w-px bg-slate-300 mx-0.5 hidden sm:block" />

                {/* Quick Add Subject */}
                <div className="flex flex-wrap items-center gap-1 bg-indigo-50/80 border border-indigo-200/80 rounded-lg p-0.5">
                  <select
                    value={SUBJECT_PRESETS.includes(newSubjectName) ? newSubjectName : 'custom'}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewSubjectName(val === 'custom' ? '' : val);
                    }}
                    className="h-5 px-1.5 bg-white border border-indigo-200 rounded text-[11px] font-bold text-indigo-800 outline-none cursor-pointer"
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
                    className="h-5 w-24 px-1.5 bg-white border border-indigo-200 rounded text-[11px] font-semibold outline-none focus:border-indigo-500"
                  />
                  <input
                    type="number"
                    value={newSubjectMax || ''}
                    onChange={(e) => setNewSubjectMax(Number(e.target.value) || 0)}
                    placeholder="Max"
                    title="Max Marks"
                    className="h-5 w-12 px-1 bg-white border border-indigo-200 rounded text-[11px] font-mono font-bold text-center outline-none focus:border-indigo-500 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubjectColumn}
                    className="h-5 px-2 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded text-[10px] font-bold cursor-pointer whitespace-nowrap flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" /> Subject
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {stats.overMax > 0 && (
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {stats.overMax} row(s) exceed max marks
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleClearGrid}
                  className="h-6 px-2 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Grid</span>
                </button>
              </div>
            </div>

            {/* Excel-Style Spreadsheet Table with Live Calculated Columns */}
            <div className="overflow-auto flex-1">
              <table className="w-full border-collapse text-[11px] border border-slate-300 [&_th]:border [&_th]:border-slate-300/70 [&_td]:border [&_td]:border-slate-300">
                <thead className="sticky top-0 z-20 bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white">
                  <tr>
                    <th className="w-9 px-1 py-1 text-center text-[10px] font-bold select-none">#</th>
                    {(gridData[0] || []).map((cell, ci) => {
                      const lower = (cell || '').toLowerCase().trim();
                      return (
                        <th key={`hdr-${ci}`} className="min-w-[115px] p-0 relative group text-left">
                          <input
                            value={cell}
                            onChange={(e) => updateCell(0, ci, e.target.value)}
                            onPaste={(e) => handleGridPaste(e, 0, ci)}
                            placeholder="Header"
                            className="w-full h-8 px-2 pr-10 bg-transparent text-white placeholder-white/50 font-bold text-[10px] uppercase tracking-wider outline-none focus:bg-white/15"
                          />

                          {(lower === 'class' || lower === 'exam name') && (
                            <div
                              className="absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 rounded bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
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
                    <th className="w-16 px-1.5 py-1 text-right text-[10px] font-bold uppercase tracking-wider bg-slate-900/60">Total</th>
                    <th className="w-14 px-1.5 py-1 text-right text-[10px] font-bold uppercase tracking-wider bg-slate-900/60">%</th>
                    <th className="w-14 px-1.5 py-1 text-center text-[10px] font-bold uppercase tracking-wider bg-slate-900/60">Grade</th>
                    <th className="w-16 px-1.5 py-1 text-center text-[10px] font-bold uppercase tracking-wider bg-slate-900/60">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {gridData.slice(1).map((row, rOffset) => {
                    const ri = rOffset + 1;
                    const audit = auditByRowNumber.get(ri);
                    return (
                      <tr key={`row-${ri}`} className={ri % 2 === 0 ? 'bg-slate-50/55' : 'bg-white'}>
                        <td className="text-center font-mono text-[10px] font-bold text-slate-500 bg-slate-100/80 relative group select-none p-0 h-7">
                          <span className="group-hover:hidden">{ri}</span>
                          {gridData.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setGridData((prev) => prev.filter((_, idx) => idx !== ri))}
                              className="hidden group-hover:flex w-full h-full items-center justify-center text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                        {row.map((cell, ci) => {
                          const headerRaw = (gridData[0][ci] || '').trim();
                          const h = headerRaw.toLowerCase();
                          const isIdentity = h.includes('name') || h.includes('admission') || h.includes('id') || h.includes('roll');
                          const subjectInfo = headerMeta.subjectCols.find((s) => s.index === ci);

                          if (h === 'class') {
                            return (
                              <td key={`${ri}-${ci}`} className="p-0 bg-teal-50/30">
                                <select
                                  value={cell}
                                  onChange={(e) => updateCell(ri, ci, e.target.value)}
                                  className="w-full h-7 px-1.5 bg-transparent text-teal-900 font-bold text-[11px] outline-none focus:bg-teal-100/60 cursor-pointer"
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
                                  className="w-full h-7 px-1.5 bg-transparent text-violet-900 font-semibold text-[11px] outline-none focus:bg-violet-100/60 cursor-pointer"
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
                                  'w-full h-7 px-2 bg-transparent outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 text-[11px]',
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
                          {!audit ? '—' : audit.isDuplicate ? 'DUP' : audit.status}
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
                      'h-6 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap',
                      previewFilter === chip.id ? chip.active : chip.idle
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="font-mono text-[10px] tabular-nums opacity-85">{chip.count}</span>
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-slate-600">
                Action on Duplicates:{' '}
                <strong className="text-fuchsia-700 uppercase">{duplicateMode}</strong>
              </span>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-left text-[11px] border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300/60 [&_td]:border [&_td]:border-slate-300">
                <thead className="sticky top-0 z-10 bg-gradient-to-r from-emerald-900 via-teal-800 to-cyan-800 text-white uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-2 py-1.5 w-12 text-center">Roll</th>
                    <th className="px-2.5 py-1.5">Student Name</th>
                    <th className="px-2 py-1.5 w-28">Adm No</th>
                    <th className="px-2 py-1.5">Class &amp; Exam</th>
                    <th className="px-2 py-1.5 text-center w-20">Subjects</th>
                    <th className="px-2 py-1.5 text-right w-28">Total / %</th>
                    <th className="px-2 py-1.5 text-center w-20">Grade</th>
                    <th className="px-2 py-1.5 text-center w-24">Import Mode</th>
                    <th className="px-2.5 py-1.5">Auto-Remark</th>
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
                      <td className="px-2 py-1 text-center font-mono font-bold text-indigo-800 bg-indigo-50/35 tabular-nums">
                        {row.roll || '-'}
                      </td>
                      <td className="px-2.5 py-1 font-bold text-slate-900">
                        {row.studentName}
                        {!row.isMatchedStudent && (
                          <span className="ml-1.5 text-[10px] font-bold text-amber-700" title="Admission ID not found in active students list">
                            (Unmatched)
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1 font-mono font-semibold text-slate-700 tabular-nums">{row.studentId}</td>
                      <td className="px-2 py-1 whitespace-nowrap">
                        <span className="font-bold text-teal-800">{row.className}</span>
                        <span className="mx-1 text-slate-300">·</span>
                        <span className="text-violet-700 font-semibold">{row.examName}</span>
                      </td>
                      <td
                        className="px-2 py-1 text-center font-mono font-bold text-slate-700"
                        title={row.subjects.map((s) => `${s.subject}: ${s.obtainedMarks}/${s.maxMarks}`).join(', ')}
                      >
                        {row.subjects.length}
                      </td>
                      <td className="px-2 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-600">{row.totalMarks}/{row.totalMax}</span>
                        <span className="ml-1.5 font-black text-slate-900">{row.percentage}%</span>
                      </td>
                      <td className={cn(
                        'px-2 py-1 text-center font-black font-mono whitespace-nowrap',
                        row.status === 'Pass' ? 'bg-emerald-50/85 text-emerald-800' : 'bg-rose-50/85 text-rose-700'
                      )}>
                        {row.grade} · {row.status}
                      </td>
                      <td className={cn(
                        'px-2 py-1 text-center font-black text-[10px] uppercase tracking-wider',
                        !row.isDuplicate
                          ? 'bg-cyan-50 text-cyan-800'
                          : duplicateMode === 'skip'
                            ? 'bg-slate-100 text-slate-500'
                            : duplicateMode === 'update'
                              ? 'bg-fuchsia-50 text-fuchsia-800'
                              : 'bg-amber-50 text-amber-800'
                      )}>
                        {!row.isDuplicate ? 'NEW' : duplicateMode === 'skip' ? 'SKIP' : duplicateMode === 'update' ? 'UPDATE' : 'ADD NEW'}
                      </td>
                      <td className="px-2.5 py-1 text-slate-600 max-w-xs truncate" title={row.remarks}>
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
                'lg:col-span-4 rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all',
                isDraggingFile
                  ? 'border-indigo-500 bg-indigo-50/80'
                  : 'border-indigo-300/80 bg-gradient-to-br from-indigo-50/50 via-white to-cyan-50/60 hover:border-indigo-500'
              )}
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md mb-3">
                <FileUp className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-black text-slate-900">Drop Excel / CSV File</h3>
              <p className="text-xs text-slate-600 mt-1 mb-3">
                Supports <span className="font-mono font-bold">.xlsx</span>, <span className="font-mono font-bold">.xls</span>, and <span className="font-mono font-bold">.csv</span>
              </p>
              <span className="h-8 px-4 rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm">
                <Upload className="w-3.5 h-3.5" /> Browse File
              </span>
              <p className="text-[10px] text-slate-500 mt-4 leading-relaxed">
                Format subject headers like <strong className="font-mono text-indigo-700">Math [100]</strong> or <strong className="font-mono text-indigo-700">Science [80]</strong>. Leave Remarks blank for auto-remarks.
              </p>
            </div>

            {/* Raw Paste Textarea */}
            <div className="lg:col-span-8 bg-white rounded-xl border border-indigo-200/80 shadow-xs flex flex-col overflow-hidden">
              <div className="px-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ClipboardPaste className="w-4 h-4" />
                  <h3 className="text-xs font-black uppercase tracking-wider">Quick Paste from Excel / Google Sheets</h3>
                </div>
                <button
                  type="button"
                  onClick={handleParseRawText}
                  disabled={!rawPasteText.trim()}
                  className="h-6 px-3 rounded-md bg-white text-amber-800 hover:bg-amber-50 disabled:opacity-50 text-[11px] font-black cursor-pointer whitespace-nowrap"
                >
                  Parse into Preview
                </button>
              </div>
              <textarea
                value={rawPasteText}
                onChange={(e) => setRawPasteText(e.target.value)}
                placeholder={`Paste tab-separated (Excel/Sheets) or comma-separated (CSV) rows here...\n\nExample:\nStudent Name\tAdmission No\tRoll No\tClass\tExam Name\tMath [100]\tScience [100]\tEnglish [100]\nAarav Sharma\tADM-101\t1\tClass 10\tHalf Yearly Examination\t92\t88\t95`}
                className="flex-1 min-h-[260px] p-3 font-mono text-[11px] text-slate-800 outline-none resize-none bg-slate-50/40"
              />
            </div>
          </div>
        )}

        {/* VIEW 4: MARKSHEET TEMPLATES STUDIO */}
        {view === 'marksheets' && (
          <div className="p-2.5 flex-1 overflow-auto grid lg:grid-cols-12 gap-2.5 bg-slate-100/75 min-h-[540px]">
            {/* Left Compact Template & Options Sidebar */}
            <div className="lg:col-span-3 space-y-2.5 flex flex-col">
              {/* 6 Design Templates Selector */}
              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-xs overflow-hidden">
                <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Award className="w-3 h-3 text-amber-300" />
                    Templates ({MARKSHEET_TEMPLATES.length})
                  </span>
                  <span className="text-[10px] font-bold text-cyan-200">A4 Print</span>
                </div>
                <div className="p-2 grid grid-cols-1 gap-1.5">
                  {MARKSHEET_TEMPLATES.map((tpl) => {
                    const active = selectedTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplate(tpl.id)}
                        className={cn(
                          'w-full text-left rounded-lg border p-1.5 transition-all cursor-pointer flex items-center gap-2',
                          active
                            ? `${tpl.border} bg-slate-50 ring-2 ring-indigo-500/20 shadow-xs`
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        )}
                      >
                        <div className={cn('w-8 h-10 rounded-md bg-gradient-to-br shrink-0 shadow-xs relative overflow-hidden flex items-center justify-center', tpl.swatch)}>
                          <div className="w-5 h-6 bg-white/90 rounded-[2px] border border-black/10" />
                          {active && (
                            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-black text-slate-900 truncate">{tpl.name}</span>
                          </div>
                          <div className={cn('text-[10px] font-bold truncate', tpl.accent)}>{tpl.tag}</div>
                          <div className="text-[9px] text-slate-500 truncate">{tpl.bestFor}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Record Source Switcher */}
              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-xs p-2.5 space-y-2">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Data Source
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMarksheetSource('import');
                      setMarksheetIdx(0);
                    }}
                    className={cn(
                      'h-7 px-2 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap transition-all',
                      marksheetSource === 'import'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    )}
                  >
                    Grid ({auditRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMarksheetSource('saved');
                      setMarksheetIdx(0);
                    }}
                    className={cn(
                      'h-7 px-2 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap transition-all',
                      marksheetSource === 'saved'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                    )}
                  >
                    Saved ({results.length})
                  </button>
                </div>
                {marksheetSource === 'saved' && (
                  <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={!savedScopeAll}
                      onChange={(e) => {
                        setSavedScopeAll(!e.target.checked);
                        setMarksheetIdx(0);
                      }}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Filter by {selectedClass} · {selectedExam.split(' ')[0]}</span>
                  </label>
                )}
              </div>

              {/* Marksheet Display Toggles */}
              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-xs p-2.5 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Show / Hide Sections
                </div>
                {(
                  [
                    ['showGradingScale', 'Grading Scale'],
                    ['showPassMarks', 'Pass Marks Column'],
                    ['showRemarks', 'Teacher Remarks'],
                    ['showSignatures', 'Signatures Block'],
                    ['showWatermark', 'Background Watermark']
                  ] as [keyof MarksheetOptions, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none py-0.5"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={marksheetOptions[key]}
                      onChange={() => toggleMarksheetOption(key)}
                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Right Live A4 Preview Stage */}
            <div className="lg:col-span-9 rounded-xl border border-slate-300 bg-white shadow-xs flex flex-col overflow-hidden min-h-[540px]">
              {/* Preview Toolbar */}
              <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={marksheetRecords.length === 0 || marksheetIdx <= 0}
                    onClick={() => setMarksheetIdx((i) => Math.max(0, i - 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                    title="Previous student"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={marksheetIdx}
                    disabled={marksheetRecords.length === 0}
                    onChange={(e) => setMarksheetIdx(Number(e.target.value))}
                    className="h-7 max-w-[220px] rounded-md bg-white/10 border border-white/20 px-2 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-45"
                  >
                    {marksheetRecords.length === 0 ? (
                      <option value={0} className="text-slate-900">No records loaded</option>
                    ) : (
                      marksheetRecords.map((rec, i) => (
                        <option key={`${rec.id}-${i}`} value={i} className="text-slate-900">
                          {rec.roll ? `#${rec.roll} · ` : ''}{rec.studentName} ({Number(rec.percentage || 0).toFixed(1)}%)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={marksheetRecords.length === 0 || marksheetIdx >= marksheetRecords.length - 1}
                    onClick={() => setMarksheetIdx((i) => Math.min(marksheetRecords.length - 1, i + 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                    title="Next student"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-[10px] font-mono tabular-nums text-cyan-200 font-bold px-1 whitespace-nowrap">
                    {marksheetRecords.length > 0 ? `${marksheetIdx + 1} / ${marksheetRecords.length}` : '0 / 0'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-white/20 overflow-hidden">
                    {[
                      { label: '65%', val: 0.65 },
                      { label: '78%', val: 0.78 },
                      { label: '100%', val: 1 }
                    ].map((z) => (
                      <button
                        key={z.label}
                        type="button"
                        onClick={() => setMarksheetZoom(z.val)}
                        className={cn(
                          'h-6 px-2 text-[10px] font-bold cursor-pointer whitespace-nowrap',
                          marksheetZoom === z.val ? 'bg-white text-slate-900' : 'bg-transparent text-slate-200 hover:bg-white/10'
                        )}
                      >
                        {z.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={!activeMarksheet}
                    onClick={() => handlePrintMarksheets(false)}
                    className="h-7 px-2.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Current</span>
                  </button>
                  <button
                    type="button"
                    disabled={marksheetRecords.length === 0}
                    onClick={() => handlePrintMarksheets(true)}
                    className="h-7 px-2.5 rounded-md bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print All ({marksheetRecords.length})</span>
                  </button>
                </div>
              </div>

              {/* A4 Sheet Canvas */}
              <div className="flex-1 overflow-auto p-4 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-200/70">
                {activeMarksheet ? (
                  <div className="flex justify-center min-w-fit">
                    <div
                      style={{
                        width: '794px',
                        transform: `scale(${marksheetZoom})`,
                        transformOrigin: 'top center',
                        marginBottom: `${Math.round((marksheetZoom - 1) * 1122)}px`
                      }}
                      className="shadow-2xl bg-white"
                    >
                      <MarksheetCard
                        template={selectedTemplate}
                        result={activeMarksheet}
                        school={schoolInfo}
                        studentMeta={getStudentMetaForResult(activeMarksheet)}
                        options={marksheetOptions}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white flex items-center justify-center shadow-md mb-3">
                      <Award className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-black text-slate-900">
                      {marksheetSource === 'import'
                        ? 'No marks loaded in Entry Grid yet'
                        : 'No saved results match this filter'}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm">
                      Load students into the Entry Grid, enter marks, or switch to Saved Results to preview and print all 6 unique A4 marksheet designs.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={() => {
                          handlePopulateStudents();
                          setView('grid');
                        }}
                        className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Load Students</span>
                      </button>
                      {results.length > 0 && marksheetSource === 'import' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMarksheetSource('saved');
                            setSavedScopeAll(true);
                            setMarksheetIdx(0);
                          }}
                          className="h-8 px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Use Saved Results ({results.length})</span>
                        </button>
                      )}
                      {marksheetSource === 'saved' && !savedScopeAll && (
                        <button
                          type="button"
                          onClick={() => {
                            setSavedScopeAll(true);
                            setMarksheetIdx(0);
                          }}
                          className="h-8 px-3 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          Show All Saved ({results.length})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 5: ADMIT CARDS STUDIO (2 PER A4 PAGE · ASSAMESE SCHEDULE · MINI FEE COLUMN) */}
        {view === 'admitcards' && (
          <div className="p-2.5 flex-1 overflow-auto grid lg:grid-cols-12 gap-2.5 bg-slate-100/75 min-h-[560px]">
            {/* Left Sidebar: 6 Templates + Source + Assamese Schedule Editor + Options */}
            <div className="lg:col-span-4 space-y-2.5 flex flex-col max-h-[820px] lg:overflow-y-auto pr-0.5">
              {/* Template Picker */}
              <div className="bg-white rounded-xl border border-teal-200/80 shadow-xs overflow-hidden shrink-0">
                <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-teal-950 to-cyan-950 text-white flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <IdCard className="w-3 h-3 text-cyan-300" />
                    Admit Card Designs ({ADMIT_CARD_TEMPLATES.length})
                  </span>
                  <span className="text-[10px] font-bold text-amber-200">2 / A4 Page</span>
                </div>
                <div className="p-2 grid grid-cols-2 gap-1.5">
                  {ADMIT_CARD_TEMPLATES.map((tpl) => {
                    const active = admitTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setAdmitTemplate(tpl.id)}
                        className={cn(
                          'w-full text-left rounded-lg border p-1.5 transition-all cursor-pointer flex items-center gap-1.5',
                          active
                            ? `${tpl.border} bg-teal-50/40 ring-2 ring-teal-500/20 shadow-xs`
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        )}
                      >
                        <div className={cn('w-6 h-8 rounded-[3px] bg-gradient-to-br shrink-0 relative flex flex-col items-center justify-center gap-0.5 p-0.5', tpl.swatch)}>
                          <div className="w-full h-2.5 bg-white/90 rounded-[1px]" />
                          <div className="w-full h-2.5 bg-white/90 rounded-[1px]" />
                          {active && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-teal-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10.5px] font-black text-slate-900 truncate">{tpl.name}</div>
                          <div className={cn('text-[9px] font-bold truncate', tpl.accent)}>{tpl.tag}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Data Source */}
              <div className="bg-white rounded-xl border border-teal-200/80 shadow-xs p-2.5 space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Students Source
                  </span>
                  <span className="text-[10px] font-bold text-teal-700 font-mono tabular-nums">
                    {admitCardStudents.length} student(s) · {admitPages.length} page(s)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAdmitSource('students');
                      setAdmitPageIdx(0);
                    }}
                    className={cn(
                      'h-7 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap transition-all',
                      admitSource === 'students'
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50'
                    )}
                  >
                    Class ({students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdmitSource('import');
                      setAdmitPageIdx(0);
                    }}
                    className={cn(
                      'h-7 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap transition-all',
                      admitSource === 'import'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    )}
                  >
                    Grid ({auditRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdmitSource('saved');
                      setAdmitPageIdx(0);
                    }}
                    className={cn(
                      'h-7 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer whitespace-nowrap transition-all',
                      admitSource === 'saved'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                    )}
                  >
                    Results ({results.length})
                  </button>
                </div>
                {admitSource === 'students' && (
                  <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={admitAllClasses}
                      onChange={(e) => {
                        setAdmitAllClasses(e.target.checked);
                        setAdmitPageIdx(0);
                      }}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Show all classes (unchecked = {selectedClass}{selectedSection !== 'ALL' ? ` · Sec ${selectedSection}` : ''})</span>
                  </label>
                )}
              </div>

              {/* Editable Assamese Exam Schedule */}
              <div className="bg-white rounded-xl border border-teal-200/80 shadow-xs overflow-hidden shrink-0">
                <div className="px-2.5 py-1.5 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between gap-2">
                  <span
                    style={{ fontFamily: "'Noto Sans Bengali', sans-serif" }}
                    className="text-[11px] font-extrabold flex items-center gap-1"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    পৰীক্ষাৰ সময়সূচী (Schedule)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAdmitSchedule(DEFAULT_ASSAMESE_SCHEDULE)}
                      className="h-5 px-1.5 rounded bg-white/20 hover:bg-white/30 text-[9.5px] font-bold cursor-pointer whitespace-nowrap"
                      title="Reset default Assamese schedule"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={addScheduleRow}
                      className="h-5 px-1.5 rounded bg-white text-amber-800 hover:bg-amber-50 text-[9.5px] font-black cursor-pointer whitespace-nowrap flex items-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" /> Add
                    </button>
                  </div>
                </div>
                <datalist id="assamese-subjects-list">
                  {ASSAMESE_SUBJECT_PRESETS.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
                <div className="p-2 space-y-1.5" style={{ fontFamily: "'Noto Sans Bengali', sans-serif" }}>
                  <div className="grid grid-cols-12 gap-1 text-[9px] font-bold text-slate-500 px-0.5">
                    <span className="col-span-3">তাৰিখ</span>
                    <span className="col-span-2">বাৰ</span>
                    <span className="col-span-3">বিষয়</span>
                    <span className="col-span-2">সময়</span>
                    <span className="col-span-1 text-center">কোঠা</span>
                    <span className="col-span-1" />
                  </div>
                  {admitSchedule.map((row, idx) => (
                    <div key={row.id || idx} className="grid grid-cols-12 gap-1 items-center">
                      <input
                        type="text"
                        value={row.date}
                        onChange={(e) => updateScheduleRow(idx, 'date', e.target.value)}
                        placeholder="DD/MM"
                        className="col-span-3 h-6 px-1 rounded border border-slate-300 text-[9.5px] font-mono text-slate-900 outline-none focus:border-teal-500"
                      />
                      <select
                        value={row.day}
                        onChange={(e) => updateScheduleRow(idx, 'day', e.target.value)}
                        className="col-span-2 h-6 px-0.5 rounded border border-slate-300 text-[9.5px] text-slate-900 bg-white outline-none focus:border-teal-500"
                      >
                        {ASSAMESE_DAY_OPTIONS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        list="assamese-subjects-list"
                        value={row.subject}
                        onChange={(e) => updateScheduleRow(idx, 'subject', e.target.value)}
                        placeholder="বিষয়"
                        className="col-span-3 h-6 px-1 rounded border border-slate-300 text-[9.5px] text-slate-900 font-semibold outline-none focus:border-teal-500"
                      />
                      <input
                        type="text"
                        value={row.time}
                        onChange={(e) => updateScheduleRow(idx, 'time', e.target.value)}
                        placeholder="9-12"
                        className="col-span-2 h-6 px-1 rounded border border-slate-300 text-[9px] font-mono text-slate-900 outline-none focus:border-teal-500"
                      />
                      <input
                        type="text"
                        value={row.room}
                        onChange={(e) => updateScheduleRow(idx, 'room', e.target.value)}
                        placeholder="101"
                        className="col-span-1 h-6 px-0.5 rounded border border-slate-300 text-[9px] font-mono text-center text-slate-900 outline-none focus:border-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => removeScheduleRow(idx)}
                        className="col-span-1 h-6 flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {admitSchedule.length > 8 && (
                    <p className="text-[9.5px] text-amber-700 font-semibold">
                      Note: First 8 subjects fit cleanly on the 2-per-page A4 admit card.
                    </p>
                  )}
                </div>
              </div>

              {/* Extra Fee Note, Center & Display Toggles */}
              <div className="bg-white rounded-xl border border-teal-200/80 shadow-xs p-2.5 space-y-2 shrink-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Options & Fee Label
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <input
                    type="text"
                    value={admitOptions.examFeeNote}
                    onChange={(e) => setAdmitOptions((prev) => ({ ...prev, examFeeNote: e.target.value }))}
                    placeholder="Mini fee note (e.g. Exam Fee: ₹300)"
                    style={{ fontFamily: "'Noto Sans Bengali', sans-serif" }}
                    className="h-7 px-2 rounded-md border border-slate-300 text-[10.5px] text-slate-900 outline-none focus:border-teal-500"
                  />
                  <input
                    type="text"
                    value={admitOptions.examCenter || ''}
                    onChange={(e) => setAdmitOptions((prev) => ({ ...prev, examCenter: e.target.value }))}
                    placeholder="Optional Exam Center"
                    className="h-7 px-2 rounded-md border border-slate-300 text-[10.5px] text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
                  {(
                    [
                      ['showFeeColumn', 'Fee Status Col'],
                      ['showPhoto', 'Student Photo'],
                      ['showRoomColumn', 'Room Col'],
                      ['showInstructions', 'Instructions'],
                      ['showSignatures', 'Signatures'],
                      ['showWatermark', 'Watermark'],
                      ['showCutLine', 'Cut Line']
                    ] as [
                      'showFeeColumn' | 'showPhoto' | 'showRoomColumn' | 'showInstructions' | 'showSignatures' | 'showWatermark' | 'showCutLine',
                      string
                    ][]
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-slate-700 cursor-pointer select-none"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={admitOptions[key]}
                        onChange={() => toggleAdmitOption(key)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Live 2-Per-Page A4 Preview Stage */}
            <div className="lg:col-span-8 rounded-xl border border-slate-300 bg-white shadow-xs flex flex-col overflow-hidden min-h-[560px]">
              {/* Toolbar */}
              <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-teal-950 to-cyan-950 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={admitPages.length === 0 || admitPageIdx <= 0}
                    onClick={() => setAdmitPageIdx((i) => Math.max(0, i - 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                    title="Previous A4 page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={admitPageIdx}
                    disabled={admitPages.length === 0}
                    onChange={(e) => setAdmitPageIdx(Number(e.target.value))}
                    className="h-7 max-w-[230px] rounded-md bg-white/10 border border-white/20 px-2 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-45"
                  >
                    {admitPages.length === 0 ? (
                      <option value={0} className="text-slate-900">No students loaded</option>
                    ) : (
                      admitPages.map((pair, i) => (
                        <option key={`pair-${i}`} value={i} className="text-slate-900">
                          Pg {i + 1}: {pair.map((s) => s.name.split(' ')[0]).join(' + ')}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={admitPages.length === 0 || admitPageIdx >= admitPages.length - 1}
                    onClick={() => setAdmitPageIdx((i) => Math.min(admitPages.length - 1, i + 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                    title="Next A4 page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-[10px] font-mono tabular-nums text-cyan-200 font-bold px-1 whitespace-nowrap">
                    {admitPages.length > 0 ? `Pg ${admitPageIdx + 1}/${admitPages.length}` : '0/0'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-white/20 overflow-hidden">
                    {[
                      { label: '65%', val: 0.65 },
                      { label: '78%', val: 0.78 },
                      { label: '100%', val: 1 }
                    ].map((z) => (
                      <button
                        key={z.label}
                        type="button"
                        onClick={() => setAdmitZoom(z.val)}
                        className={cn(
                          'h-6 px-2 text-[10px] font-bold cursor-pointer whitespace-nowrap',
                          admitZoom === z.val ? 'bg-white text-slate-900' : 'bg-transparent text-slate-200 hover:bg-white/10'
                        )}
                      >
                        {z.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={activeAdmitPage.length === 0}
                    onClick={() => handlePrintAdmitCards(false)}
                    className="h-7 px-2.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Page</span>
                  </button>
                  <button
                    type="button"
                    disabled={admitPages.length === 0}
                    onClick={() => handlePrintAdmitCards(true)}
                    className="h-7 px-2.5 rounded-md bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print All ({admitPages.length} pgs)</span>
                  </button>
                </div>
              </div>

              {/* A4 Sheet Canvas */}
              <div className="flex-1 overflow-auto p-4 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-200/70">
                {activeAdmitPage.length > 0 ? (
                  <div className="flex justify-center min-w-fit">
                    <div
                      style={{
                        width: '794px',
                        transform: `scale(${admitZoom})`,
                        transformOrigin: 'top center',
                        marginBottom: `${Math.round((admitZoom - 1) * 1122)}px`
                      }}
                      className="shadow-2xl bg-white"
                    >
                      <AdmitCardPairSheet
                        template={admitTemplate}
                        students={activeAdmitPage}
                        school={schoolInfo}
                        schedule={admitSchedule}
                        options={admitOptions}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white flex items-center justify-center shadow-md mb-3">
                      <IdCard className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-black text-slate-900">
                      No students found for this class / source
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm">
                      Switch to all classes to preview every enrolled student&apos;s two-per-page Assamese admit card with live fee status.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      {students.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdmitSource('students');
                            setAdmitAllClasses(true);
                            setAdmitPageIdx(0);
                          }}
                          className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Show All Students ({students.length})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Compact Summary Footer */}
        <div className="px-3 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 border-t border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span>Rows: <strong className="text-slate-900">{gridData.length - 1}</strong></span>
            <span>Subjects: <strong className="text-indigo-700">{headerMeta.subjectCols.length}</strong></span>
            <span>Valid: <strong className="text-emerald-700">{stats.valid}</strong></span>
            {stats.duplicates > 0 && (
              <span className="text-fuchsia-700">Duplicates: <strong>{stats.duplicates}</strong> ({duplicateMode})</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-slate-500">Ready to import <strong className="text-emerald-700">{stats.actionable}</strong> record(s)</span>
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={isImporting || stats.actionable === 0}
              className="h-6 px-3 rounded-md bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-45 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {isImporting ? 'Importing...' : `Confirm Import (${stats.actionable})`}
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Vector A4 Print Container — Marksheets */}
      <div id="marksheet-print-zone" className="hidden">
        {printKind === 'marksheet' &&
          printTargets.map((rec, idx) => (
            <div key={`print-${rec.id}-${idx}`} className="studio-print-page">
              <MarksheetCard
                template={selectedTemplate}
                result={rec}
                school={schoolInfo}
                studentMeta={getStudentMetaForResult(rec)}
                options={marksheetOptions}
              />
            </div>
          ))}
      </div>

      {/* Dedicated Vector A4 Print Container — Admit Cards (2 per page) */}
      <div id="admitcard-print-zone" className="hidden">
        {printKind === 'admitcard' &&
          admitPrintPages.map((pair, idx) => (
            <div key={`admit-page-${idx}`} className="studio-print-page">
              <AdmitCardPairSheet
                template={admitTemplate}
                students={pair}
                school={schoolInfo}
                schedule={admitSchedule}
                options={admitOptions}
              />
            </div>
          ))}
      </div>
    </div>
  );
}
