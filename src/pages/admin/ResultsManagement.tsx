import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSchool, StudentResult, SubjectMark } from '../../context/SchoolContext';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmationContext';
import { useWebsite } from '../../context/WebsiteContext';
import { Search, Plus, Edit2, Trash2, CheckCircle2, XCircle, FileSpreadsheet, ChevronDown, Download, Award, BookOpen, Printer, Sparkles, TrendingUp, ExternalLink, Lock, Unlock, ShieldAlert, ListOrdered, RotateCcw, X, ClipboardList, CheckSquare, Square, FileText, Eye, ArrowUpDown, BarChart3, SlidersHorizontal } from 'lucide-react';
import { SELECTED_DOCS_STORAGE_KEY } from './ResultDocumentsStudio';
import ResultAnalyticsView from '../../components/results/ResultAnalyticsView';
import ResultMeritListView from '../../components/results/ResultMeritListView';
import ResultDetailDrawer from '../../components/results/ResultDetailDrawer';
import ResultPortalRulesView from '../../components/results/ResultPortalRulesView';
import {
  computeScopedRanks,
  evaluateSubjectsWithRules,
  getResultTotals,
  resolveGradingRules,
  exportSelectedResultsExcel
} from '../../components/results/resultAnalytics';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatSerialRoll, findMatchingStudent, resolveResultRoll } from '../../lib/utils';
import html2pdf from 'html2pdf.js';
import * as XLSX from 'xlsx';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

const getGradeForPercentage = (pct: number) => {
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B+';
  if (pct >= 60) return 'B';
  if (pct >= 50) return 'C';
  if (pct >= 40) return 'D';
  return 'F';
};

/**
 * Orders students section-wise and ensures proper serial roll numbers (1, 2, 3, 4, ...)
 * that strictly match students admission register entries while formatting them cleanly into 1, 2, 3... series.
 * If a student has an assigned roll in the admission register (e.g. Roll 56), it is formatted serially as "56".
 */
export function getStudentsInResultSeries<T extends { id: string; name: string; roll?: string; section?: string; class?: string; [key: string]: any }>(
  studentList: T[],
  mode: 'consecutive' | 'preserve_if_numeric' = 'preserve_if_numeric',
  targetSection?: string
): (T & { resultRoll: string; originalRoll?: string; section: string; sectionRollLabel: string })[] {
  let workingList = [...studentList];
  if (targetSection && targetSection !== 'ALL' && targetSection.trim() !== '') {
    const normTarget = targetSection.trim().toLowerCase();
    workingList = workingList.filter(s => (s.section || '').trim().toLowerCase() === normTarget);
  }

  // Group students by section
  const sectionMap = new Map<string, T[]>();
  workingList.forEach(student => {
    const sec = (student.section || '').trim();
    if (!sectionMap.has(sec)) {
      sectionMap.set(sec, []);
    }
    sectionMap.get(sec)!.push(student);
  });

  // Sort section keys alphabetically; place empty / unassigned sections at the end
  const sortedSectionKeys = Array.from(sectionMap.keys()).sort((a, b) => {
    if (a === '' && b !== '') return 1;
    if (a !== '' && b === '') return -1;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  });

  const finalOutput: (T & { resultRoll: string; originalRoll?: string; section: string; sectionRollLabel: string })[] = [];

  for (const secKey of sortedSectionKeys) {
    const studentsInSec = sectionMap.get(secKey) || [];

    // Sort students naturally within this section (by valid numeric roll if present, else by name)
    const sortedInSec = [...studentsInSec].sort((a, b) => {
      const rawA = formatSerialRoll(a.roll);
      const rawB = formatSerialRoll(b.roll);
      const numA = parseInt(rawA, 10);
      const numB = parseInt(rawB, 10);
      
      const validA = !isNaN(numA) && numA > 0;
      const validB = !isNaN(numB) && numB > 0;

      if (validA && validB) {
        if (numA !== numB) return numA - numB;
        return (a.name || '').localeCompare(b.name || '');
      }
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;

      const nameCmp = (a.name || '').localeCompare(b.name || '');
      if (nameCmp !== 0) return nameCmp;
      return (a.id || '').localeCompare(b.id || '');
    });

    // Assign section-wise roll matching student entry in clean 1, 2, 3... series
    sortedInSec.forEach((student) => {
      // Strict rule: Roll number MUST come from student admission register if defined.
      // If student has no roll defined in register, do NOT fabricate or auto-assign a roll number!
      const cleanStudentRoll = formatSerialRoll(student.roll);
      const assignedRoll = cleanStudentRoll || '';

      const secName = (student.section || '').trim();
      const label = assignedRoll 
        ? (secName ? `Sec ${secName} - Roll ${assignedRoll}` : `Roll ${assignedRoll}`)
        : (secName ? `Sec ${secName} - No Roll` : 'No Roll');

      finalOutput.push({
        ...student,
        section: secName,
        resultRoll: assignedRoll,
        originalRoll: student.roll,
        sectionRollLabel: label
      });
    });
  }

  return finalOutput;
}

export default function ResultsManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isStudentOrParent = user?.role === 'Student' || user?.role === 'Parent';
  const { results, setResults, students } = useSchool();
  const { confirm } = useConfirm();
  const { settings, updateSettings } = useWebsite();
  const [showRestrictionModal, setShowRestrictionModal] = useState(false);
  const [isUpdatingRestriction, setIsUpdatingRestriction] = useState(false);
  const [selectedResultIds, setSelectedResultIds] = useState<string[]>([]);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'records' | 'analytics' | 'merit' | 'rules'>('records');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pass' | 'Fail'>('ALL');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'roll' | 'name' | 'score' | 'rank'>('roll');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [inspectedResult, setInspectedResult] = useState<StudentResult | null>(null);
  const toolsMenuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!showToolsMenu) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
        setShowToolsMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowToolsMenu(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showToolsMenu]);

  const toggleClassRestriction = async (className: string) => {
    setIsUpdatingRestriction(true);
    const currentlyRestricted = settings.restrictedResultClasses || [];
    let updated;
    if (currentlyRestricted.includes(className)) {
      updated = currentlyRestricted.filter(c => c !== className);
    } else {
      updated = [...currentlyRestricted, className];
    }
    try {
      await updateSettings({ restrictedResultClasses: updated });
    } catch (err) {
      console.error("Failed to update result restriction settings", err);
    } finally {
      setIsUpdatingRestriction(false);
    }
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('Class 10');
  const [selectedExamFilter, setSelectedExamFilter] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [newSubjectColName, setNewSubjectColName] = useState('English');
  const [newSubjectColMax, setNewSubjectColMax] = useState(100);

  // Flexible exam matcher for individual exam sections (Unit 1, Unit 2, Half Yearly, Annually)
  const isMatchingExam = (examName: string, filter: string) => {
    if (!filter || filter === 'ALL') return true;
    const e = (examName || '').toLowerCase().trim();
    const f = filter.toLowerCase().trim();
    if (e === f) return true;
    if (f === 'unit test 1' && (e.includes('unit test 1') || e.includes('unit 1') || e.includes('ut 1') || e.includes('ut-1') || e === 'ut1')) return true;
    if (f === 'unit test 2' && (e.includes('unit test 2') || e.includes('unit 2') || e.includes('ut 2') || e.includes('ut-2') || e === 'ut2')) return true;
    if (f === 'half yearly examination' && (e.includes('half yearly') || e.includes('half') || e.includes('mid') || e.includes('term 1'))) return true;
    if (f === 'annual examination' && (e.includes('annual') || e.includes('final') || e.includes('yearly') || e.includes('term 2'))) return true;
    return false;
  };

  const [bulkImportClass, setBulkImportClass] = useState('Class 10');
  const [bulkImportSection, setBulkImportSection] = useState('ALL');
  const [bulkImportExam, setBulkImportExam] = useState('Half Yearly Examination');
  const [rollSeriesMode, setRollSeriesMode] = useState<'consecutive' | 'preserve_if_numeric'>('preserve_if_numeric');

  const [showBulkDownloadModal, setShowBulkDownloadModal] = useState(false);
  const [bulkDownloadClass, setBulkDownloadClass] = useState('Class 10');
  const [bulkDownloadSection, setBulkDownloadSection] = useState('ALL');
  const [bulkDownloadType, setBulkDownloadType] = useState<'consolidated' | 'single'>('consolidated');
  const [bulkDownloadExam, setBulkDownloadExam] = useState('Half Yearly Examination');
  const [bulkDownloadWeights, setBulkDownloadWeights] = useState({ ut1: 10, ut2: 10, hy: 30, annual: 50 });
  const [bulkIsGenerating, setBulkIsGenerating] = useState(false);
  const [bulkProgressPercent, setBulkProgressPercent] = useState(0);

  // Consolidated 4-Exam Studio States
  const [showConsolidatedStudio, setShowConsolidatedStudio] = useState(false);
  const [activeStudioTab, setActiveStudioTab] = useState<'dashboard' | 'entry' | 'reportcard'>('dashboard');
  const [consolidatedClass, setConsolidatedClass] = useState('Class 10');
  const [consolidatedSection, setConsolidatedSection] = useState('ALL');
  const [consolidatedSubject, setConsolidatedSubject] = useState('Mathematics');
  const [consolidatedWeights, setConsolidatedWeights] = useState({
    ut1: 10,
    ut2: 10,
    hy: 30,
    annual: 50
  });
  const [selectedConsolStudentId, setSelectedConsolStudentId] = useState<string>('');
  const [entryData, setEntryData] = useState<{
    studentId: string;
    studentName: string;
    roll: string;
    section: string;
    ut1: string;
    ut2: string;
    hy: string;
    annual: string;
  }[]>([]);

  // Export Class Result Sheet in Excel States
  const [showExportExcelModal, setShowExportExcelModal] = useState(false);
  const [exportExcelClass, setExportExcelClass] = useState('Class 10');
  const [exportExcelExam, setExportExcelExam] = useState('Annual Examination');
  const [exportExcelSection, setExportExcelSection] = useState('ALL');
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  // Accurate class matching helper without substring collisions (e.g. Class 10 matching Class 1)
  const isTargetClassMatch = (itemClass: string, targetCls: string) => {
    if (!targetCls || targetCls === 'ALL') return true;
    const baseTarget = targetCls.split('-')[0].trim().toLowerCase();
    const baseItem = (itemClass || '').split('-')[0].trim().toLowerCase();
    return baseItem === baseTarget;
  };

  // Unique sections available per selected class
  const availableBulkSections = React.useMemo(() => {
    const classStudents = (students || []).filter(s => isTargetClassMatch(s.class, bulkImportClass));
    return Array.from(new Set(classStudents.map(s => (s.section || '').trim()).filter(Boolean))).sort();
  }, [students, bulkImportClass]);

  const availableBulkDownloadSections = React.useMemo(() => {
    const classStudents = (students || []).filter(s => isTargetClassMatch(s.class, bulkDownloadClass));
    return Array.from(new Set(classStudents.map(s => (s.section || '').trim()).filter(Boolean))).sort();
  }, [students, bulkDownloadClass]);

  const availableConsolidatedSections = React.useMemo(() => {
    const classStudents = (students || []).filter(s => isTargetClassMatch(s.class, consolidatedClass));
    return Array.from(new Set(classStudents.map(s => (s.section || '').trim()).filter(Boolean))).sort();
  }, [students, consolidatedClass]);

  const availableExamsForExport = React.useMemo(() => {
    const examSet = new Set<string>();
    (results || []).forEach(r => {
      if (exportExcelClass === 'ALL' || isTargetClassMatch(r.className, exportExcelClass)) {
        const e = (r.examName || '').trim();
        if (e) examSet.add(e);
      }
    });
    ['Annual Examination', 'Half Yearly Examination', 'Unit Test 1', 'Unit Test 2'].forEach(e => examSet.add(e));
    return Array.from(examSet).sort();
  }, [results, exportExcelClass]);

  const availableSectionsForExport = React.useMemo(() => {
    if (exportExcelClass === 'ALL') return [];
    const classStudents = (students || []).filter(s => isTargetClassMatch(s.class, exportExcelClass));
    return Array.from(new Set(classStudents.map(s => (s.section || '').trim()).filter(Boolean))).sort();
  }, [students, exportExcelClass]);

  // Strict unique student count preview (Never count duplicate records for same student)
  const exportPreviewMatchingCount = React.useMemo(() => {
    const uniqueStudentKeys = new Set<string>();
    results.forEach(r => {
      const classMatch = exportExcelClass === 'ALL' || isTargetClassMatch(r.className, exportExcelClass);
      const examMatch = exportExcelExam === 'ALL' || exportExcelExam === 'CONSOLIDATED' || (r.examName || '').toLowerCase().trim() === exportExcelExam.toLowerCase().trim();
      if (!classMatch || !examMatch) return;
      if (exportExcelSection !== 'ALL') {
        const student = findMatchingStudent(students, r.studentId, r.studentName, r.className);
        const sec = (student?.section || (r.className?.includes('-') ? r.className.split('-')[1].trim() : '')).trim().toUpperCase();
        if (sec !== exportExcelSection.trim().toUpperCase()) return;
      }
      const stKey = (r.studentId && r.studentId.trim() !== '')
        ? r.studentId.trim().toLowerCase()
        : `${(r.studentName || '').trim().toLowerCase()}_${(r.className || '').trim().toLowerCase()}`;
      uniqueStudentKeys.add(stKey);
    });
    return uniqueStudentKeys.size;
  }, [results, students, exportExcelClass, exportExcelExam, exportExcelSection]);

  const pullEntryData = () => {
    const rawClassSts = (students || []).filter(s => 
      s.class.toLowerCase().trim() === consolidatedClass.toLowerCase().trim() &&
      s.status.toLowerCase() !== 'inactive' &&
      (consolidatedSection === 'ALL' || (s.section || '').trim().toLowerCase() === consolidatedSection.trim().toLowerCase())
    );
    // Sort and format roll numbers matching student entry (Roll 1, Roll 2, Roll 3... serial series)
    const classSts = getStudentsInResultSeries(rawClassSts, 'preserve_if_numeric', consolidatedSection);

    const ut1Exam = 'Unit Test 1';
    const ut2Exam = 'Unit Test 2';
    const hyExam = 'Half Yearly Examination';
    const annualExam = 'Annual Examination';

    const data = classSts.map(st => {
      // Find UT1 mark
      const ut1Res = results.find(r => r.studentId === st.id && r.className === consolidatedClass && r.examName === ut1Exam);
      const ut1Mark = ut1Res?.subjects.find(s => s.subject.toLowerCase() === consolidatedSubject.toLowerCase())?.obtainedMarks;

      // Find UT2 mark
      const ut2Res = results.find(r => r.studentId === st.id && r.className === consolidatedClass && r.examName === ut2Exam);
      const ut2Mark = ut2Res?.subjects.find(s => s.subject.toLowerCase() === consolidatedSubject.toLowerCase())?.obtainedMarks;

      // Find HY mark
      const hyRes = results.find(r => r.studentId === st.id && r.className === consolidatedClass && r.examName === hyExam);
      const hyMark = hyRes?.subjects.find(s => s.subject.toLowerCase() === consolidatedSubject.toLowerCase())?.obtainedMarks;

      // Find Annual mark
      const annualRes = results.find(r => r.studentId === st.id && r.className === consolidatedClass && r.examName === annualExam);
      const annualMark = annualRes?.subjects.find(s => s.subject.toLowerCase() === consolidatedSubject.toLowerCase())?.obtainedMarks;

      const studentRoll = (st.roll && st.roll !== '-') ? st.roll : st.resultRoll;

      return {
        studentId: st.id,
        studentName: st.name,
        roll: studentRoll,
        section: st.section || '',
        ut1: ut1Mark !== undefined ? String(ut1Mark) : '',
        ut2: ut2Mark !== undefined ? String(ut2Mark) : '',
        hy: hyMark !== undefined ? String(hyMark) : '',
        annual: annualMark !== undefined ? String(annualMark) : ''
      };
    });

    setEntryData(data);
  };

  React.useEffect(() => {
    if (showConsolidatedStudio) {
      pullEntryData();
    }
  }, [showConsolidatedStudio, consolidatedClass, consolidatedSection, consolidatedSubject, results, students]);

  const getExamResultForStudent = (studentId: string, type: 'ut1' | 'ut2' | 'hy' | 'annual') => {
    return results.find(r => {
      if (r.studentId !== studentId || r.className?.toLowerCase().trim() !== consolidatedClass.toLowerCase().trim()) return false;
      const name = r.examName?.toLowerCase().trim();
      if (!name) return false;
      if (type === 'ut1') {
        return name.includes('unit test 1') || name.includes('ut 1') || name.includes('ut-1') || name === 'ut1';
      }
      if (type === 'ut2') {
        return name.includes('unit test 2') || name.includes('ut 2') || name.includes('ut-2') || name === 'ut2';
      }
      if (type === 'hy') {
        return name.includes('half yearly') || name.includes('half') || name.includes('mid') || name.includes('term 1');
      }
      if (type === 'annual') {
        return name.includes('annual') || name.includes('final') || name.includes('term 2') || name.includes('board');
      }
      return false;
    });
  };

  const saveSubjectMarksForAll4Exams = (
    maxMarks: number,
    studentMarksList: {
      studentId: string;
      studentName: string;
      roll: string;
      ut1: string;
      ut2: string;
      hy: string;
      annual: string;
    }[]
  ) => {
    let updatedResults = [...results];

    const examNamesMap = {
      ut1: 'Unit Test 1',
      ut2: 'Unit Test 2',
      hy: 'Half Yearly Examination',
      annual: 'Annual Examination'
    };

    studentMarksList.forEach(item => {
      const { studentId, studentName, roll, ut1, ut2, hy, annual } = item;
      const matchedStudent = findMatchingStudent(students, studentId, studentName, consolidatedClass);
      const studentRoll = formatSerialRoll(matchedStudent?.roll) || formatSerialRoll(roll) || '';

      // For each exam, check if we need to update
      const examsToUpdate = [
        { key: 'ut1', value: ut1.trim() !== '' ? Number(ut1) : null, name: examNamesMap.ut1 },
        { key: 'ut2', value: ut2.trim() !== '' ? Number(ut2) : null, name: examNamesMap.ut2 },
        { key: 'hy', value: hy.trim() !== '' ? Number(hy) : null, name: examNamesMap.hy },
        { key: 'annual', value: annual.trim() !== '' ? Number(annual) : null, name: examNamesMap.annual }
      ];

      examsToUpdate.forEach(exam => {
        // Only record/create if value is not null, otherwise skip so we don't pollute the DB with blanks
        if (exam.value === null) return;

        // Find existing result for this student + class + exam
        const existingIdx = updatedResults.findIndex(r => 
          r.studentId === studentId && 
          r.className === consolidatedClass && 
          r.examName === exam.name
        );

        if (existingIdx !== -1) {
          // Result exists, clone and merge
          const existingResult = { ...updatedResults[existingIdx] };
          const subjectsCopy = [...existingResult.subjects];
          
          const subIdx = subjectsCopy.findIndex(s => s.subject.toLowerCase() === consolidatedSubject.toLowerCase());
          if (subIdx !== -1) {
            subjectsCopy[subIdx] = {
              subject: consolidatedSubject,
              maxMarks,
              obtainedMarks: exam.value
            };
          } else {
            subjectsCopy.push({
              subject: consolidatedSubject,
              maxMarks,
              obtainedMarks: exam.value
            });
          }

          const calculated = calculateResults(subjectsCopy);
          existingResult.subjects = subjectsCopy;
          existingResult.roll = studentRoll;
          existingResult.totalMarks = calculated.totalObtained;
          existingResult.percentage = Number(calculated.percentage.toFixed(2));
          existingResult.grade = calculated.grade;
          existingResult.status = calculated.status as 'Pass' | 'Fail';
          
          if (existingResult.percentage >= 90) existingResult.remarks = 'Excellent performance! Outstanding achievement.';
          else if (existingResult.percentage >= 80) existingResult.remarks = 'Very Good! Consistent effort and high quality work.';
          else if (existingResult.percentage >= 70) existingResult.remarks = 'Good job! Active participation and steady progress.';
          else if (existingResult.percentage >= 60) existingResult.remarks = 'Satisfactory. Good progress, keep working hard.';
          else if (existingResult.percentage >= 50) existingResult.remarks = 'Average. Needs more focus and preparation.';
          else if (existingResult.percentage >= 40) existingResult.remarks = 'Pass. Improvement is needed in core subjects.';
          else existingResult.remarks = 'Needs regular guidance and vigorous improvement.';

          updatedResults[existingIdx] = existingResult;
        } else {
          // Create new result entry
          const subjects = [{
            subject: consolidatedSubject,
            maxMarks,
            obtainedMarks: exam.value
          }];
          const calculated = calculateResults(subjects);
          
          let remark = '';
          if (calculated.percentage >= 90) remark = 'Excellent performance! Outstanding achievement.';
          else if (calculated.percentage >= 80) remark = 'Very Good! Consistent effort and high quality work.';
          else if (calculated.percentage >= 70) remark = 'Good job! Active participation and steady progress.';
          else if (calculated.percentage >= 60) remark = 'Satisfactory. Good progress, keep working hard.';
          else if (calculated.percentage >= 50) remark = 'Average. Needs more focus and preparation.';
          else if (calculated.percentage >= 40) remark = 'Pass. Improvement is needed in core subjects.';
          else remark = 'Needs regular guidance and vigorous improvement.';

          const newRes: StudentResult = {
            id: `RES-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            studentId,
            studentName,
            roll: studentRoll,
            className: consolidatedClass,
            examName: exam.name,
            subjects,
            totalMarks: calculated.totalObtained,
            percentage: Number(calculated.percentage.toFixed(2)),
            grade: calculated.grade,
            status: calculated.status as 'Pass' | 'Fail',
            remarks: remark
          };
          updatedResults.push(newRes);
        }
      });
    });

    setResults(updatedResults);
    alert(`Successfully saved ${consolidatedSubject} marks of 4-exams for ${studentMarksList.length} students!`);
  };

  const initialGrid = () => {
    const arr = Array.from({ length: 15 }, () => Array(9).fill(''));
    arr[0] = ['Student Name', 'Admission No', 'Roll No', 'Class', 'Exam Name', 'Math [100]', 'Science [100]', 'English [100]', 'Remarks'];
    return arr;
  };
  const [gridData, setGridData] = useState<string[][]>(initialGrid);

  const handlePopulateClassStudents = () => {
    if (!bulkImportClass) {
      alert('Please select a class first.');
      return;
    }
    const rawClassStudents = (students || []).filter(s => 
      s.class.toLowerCase().trim() === bulkImportClass.toLowerCase().trim() &&
      s.status.toLowerCase() !== 'inactive' &&
      (bulkImportSection === 'ALL' || (s.section || '').trim().toLowerCase() === bulkImportSection.trim().toLowerCase())
    );

    if (rawClassStudents.length === 0) {
      alert(`No active students found in "${bulkImportClass}" ${bulkImportSection !== 'ALL' ? `(Section ${bulkImportSection})` : ''}. Ensure they are added in Students management with this class and section.`);
      return;
    }

    // Sort students and format roll numbers in proper series section-wise specifically for result generation
    const classStudents = getStudentsInResultSeries(rawClassStudents, rollSeriesMode, bulkImportSection);

    // Keep the first row headers from the current grid (e.g. if the user added/removed columns, we keep them!)
    const headers = [...gridData[0]];
    const nameIdx = headers.findIndex(h => h.toLowerCase().includes('name'));
    const idIdx = headers.findIndex(h => h.toLowerCase().includes('admission') || h.toLowerCase().includes('id'));
    const rollIdx = headers.findIndex(h => h.toLowerCase().includes('roll'));
    const classIdx = headers.findIndex(h => h.toLowerCase().includes('class'));
    const examIdx = headers.findIndex(h => h.toLowerCase().includes('exam'));

    if (nameIdx === -1 || idIdx === -1) {
      alert('Grid headers must include "Student Name" and "Admission No" columns.');
      return;
    }

    const newGrid: string[][] = [headers];

    classStudents.forEach(st => {
      const row = Array(headers.length).fill('');
      row[nameIdx] = st.name;
      row[idIdx] = st.id;
      if (rollIdx !== -1) row[rollIdx] = st.resultRoll;
      if (classIdx !== -1) row[classIdx] = st.section ? `${st.class} - ${st.section}` : st.class;
      if (examIdx !== -1) row[examIdx] = bulkImportExam;
      newGrid.push(row);
    });

    // Make sure we have at least 15 rows
    while (newGrid.length < 16) {
      newGrid.push(Array(headers.length).fill(''));
    }

    setGridData(newGrid);
    alert(`Successfully loaded ${classStudents.length} students from ${bulkImportClass} ${bulkImportSection !== 'ALL' ? `(Section ${bulkImportSection})` : '(Section-wise series)'}! Roll numbers are ordered in series 1, 2, 3... per section.`);
  };

  const addSubjectColumn = (subjectName: string, maxMarks: number = 100) => {
    const formattedHeader = `${subjectName} [${maxMarks}]`;
    const remarksIndex = gridData[0].length > 0
      ? gridData[0].findIndex(h => h.toLowerCase().includes('remark'))
      : -1;
    
    let insertIndex = remarksIndex !== -1 ? remarksIndex : gridData[0].length;
    
    const newGrid = gridData.map((row, ri) => {
      const newRow = [...row];
      if (ri === 0) {
        newRow.splice(insertIndex, 0, formattedHeader);
      } else {
        newRow.splice(insertIndex, 0, '');
      }
      return newRow;
    });
    setGridData(newGrid);
  };
  const [editingResult, setEditingResult] = useState<StudentResult | null>(null);

  const initialFormState = {
    studentId: '',
    studentName: '',
    roll: '',
    className: '',
    examName: '',
    subjects: [{ subject: '', maxMarks: 100, obtainedMarks: 0 }] as SubjectMark[],
    remarks: ''
  };

  const [formData, setFormData] = useState(initialFormState);

  const activeGradingRules = React.useMemo(
    () => resolveGradingRules(settings.resultGradingRules),
    [settings.resultGradingRules]
  );

  const calculateResults = (subjects: SubjectMark[]) => {
    const evaluated = evaluateSubjectsWithRules(subjects, activeGradingRules);
    return {
      totalObtained: evaluated.totalObtained,
      percentage: evaluated.percentage,
      grade: evaluated.grade,
      status: evaluated.status
    };
  };

  const classAllResults = React.useMemo(
    () => results.filter(r => selectedClassFilter === '' || isTargetClassMatch(r.className, selectedClassFilter)),
    [results, selectedClassFilter]
  );

  const availableSections = React.useMemo(() => {
    const set = new Set<string>();
    classAllResults.forEach(r => {
      const st = findMatchingStudent(students, r.studentId, r.studentName, r.className);
      const sec = (st?.section || '').trim() || (r.className?.includes('-') ? r.className.split('-')[1].trim() : '');
      if (sec) set.add(sec);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  }, [classAllResults, students]);

  const scopedRankMap = React.useMemo(() => computeScopedRanks(classAllResults), [classAllResults]);

  const classResultCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    results.forEach(r => {
      const base = (r.className || '').split('-')[0].trim();
      if (base) map[base] = (map[base] || 0) + 1;
    });
    return map;
  }, [results]);

  const filteredResults = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return classAllResults
      .filter(r => {
        if (selectedExamFilter !== 'ALL' && !isMatchingExam(r.examName, selectedExamFilter)) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (sectionFilter !== 'ALL') {
          const st = findMatchingStudent(students, r.studentId, r.studentName, r.className);
          const sec = (st?.section || '').trim() || (r.className?.includes('-') ? r.className.split('-')[1].trim() : '');
          if (sec !== sectionFilter) return false;
        }
        if (q) {
          const hit =
            (r.studentName || '').toLowerCase().includes(q) ||
            (r.studentId || '').toLowerCase().includes(q) ||
            (r.examName || '').toLowerCase().includes(q) ||
            (r.roll ? r.roll.toLowerCase().includes(q) : false);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortBy === 'name') {
          return (a.studentName || '').localeCompare(b.studentName || '') * dir;
        }
        if (sortBy === 'score') {
          const diff = (Number(a.percentage) || 0) - (Number(b.percentage) || 0);
          if (Math.abs(diff) > 0.001) return diff * dir;
          return (Number(a.totalMarks) || 0) - (Number(b.totalMarks) || 0);
        }
        if (sortBy === 'rank') {
          const ra = scopedRankMap.get(a.id) ?? 9999;
          const rb = scopedRankMap.get(b.id) ?? 9999;
          if (ra !== rb) return (ra - rb) * dir;
          return (a.studentName || '').localeCompare(b.studentName || '');
        }
        // Default: Exam -> Section -> Serial Roll -> Name
        if (a.examName !== b.examName && selectedExamFilter === 'ALL') {
          return (a.examName || '').localeCompare(b.examName || '');
        }
        const studentA = findMatchingStudent(students, a.studentId, a.studentName, a.className);
        const studentB = findMatchingStudent(students, b.studentId, b.studentName, b.className);
        const secA = (studentA?.section || '').trim() || (a.className?.includes('-') ? a.className.split('-')[1].trim() : '');
        const secB = (studentB?.section || '').trim() || (b.className?.includes('-') ? b.className.split('-')[1].trim() : '');
        if (secA !== secB) {
          return secA.localeCompare(secB, undefined, { numeric: true, sensitivity: 'base' }) * dir;
        }
        const rollA = resolveResultRoll(studentA, a);
        const rollB = resolveResultRoll(studentB, b);
        const numA = parseInt(rollA, 10);
        const numB = parseInt(rollB, 10);
        const hasA = !isNaN(numA) && numA > 0;
        const hasB = !isNaN(numB) && numB > 0;
        if (hasA && hasB) return (numA - numB) * dir;
        if (hasA && !hasB) return -1 * dir;
        if (!hasA && hasB) return 1 * dir;
        return (a.studentName || '').localeCompare(b.studentName || '') * dir;
      });
  }, [classAllResults, selectedExamFilter, statusFilter, sectionFilter, searchTerm, sortBy, sortDir, students, scopedRankMap]);

  // Dynamic counts per individual exam for selected class
  const examCounts = React.useMemo(() => {
    const classResults = results.filter(r => isTargetClassMatch(r.className, selectedClassFilter));
    return {
      ALL: classResults.length,
      ut1: classResults.filter(r => isMatchingExam(r.examName, 'Unit Test 1')).length,
      ut2: classResults.filter(r => isMatchingExam(r.examName, 'Unit Test 2')).length,
      hy: classResults.filter(r => isMatchingExam(r.examName, 'Half Yearly Examination')).length,
      annual: classResults.filter(r => isMatchingExam(r.examName, 'Annual Examination')).length,
    };
  }, [results, selectedClassFilter]);

  // Statistics for active individual exam section
  const currentExamStats = React.useMemo(() => {
    if (selectedExamFilter === 'ALL') return null;
    const classResults = results.filter(r => isTargetClassMatch(r.className, selectedClassFilter));
    const examResults = classResults.filter(r => isMatchingExam(r.examName, selectedExamFilter));
    const totalCount = examResults.length;
    if (totalCount === 0) return null;

    const avgPct = examResults.reduce((acc, curr) => acc + (curr.percentage || 0), 0) / totalCount;
    const passedCount = examResults.filter(r => r.status?.toLowerCase() === 'pass').length;
    const passPct = (passedCount / totalCount) * 100;

    return {
      total: totalCount,
      avgPct: avgPct.toFixed(1),
      passPct: passPct.toFixed(1)
    };
  }, [results, selectedClassFilter, selectedExamFilter]);

  const uniqueClasses = ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];

  const handleOpenModal = (result?: StudentResult) => {
    if (result) {
      const matchedStudent = findMatchingStudent(students, result.studentId, result.studentName, result.className);
      setEditingResult(result);
      setFormData({
        studentId: result.studentId,
        studentName: result.studentName,
        roll: resolveResultRoll(matchedStudent, result),
        className: result.className,
        examName: result.examName,
        subjects: [...result.subjects],
        remarks: result.remarks
      });
    } else {
      setEditingResult(null);
      setFormData({
        ...initialFormState,
        className: selectedClassFilter || 'Class 10',
        examName: selectedExamFilter !== 'ALL' ? selectedExamFilter : 'Annual Examination'
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingResult(null);
    setFormData(initialFormState);
  };

  const handleSubjectChange = (index: number, field: keyof SubjectMark, value: string | number) => {
    const newSubjects = [...formData.subjects];
    newSubjects[index] = { ...newSubjects[index], [field]: value };
    setFormData({ ...formData, subjects: newSubjects });
  };

  const addSubject = () => {
    setFormData({ ...formData, subjects: [...formData.subjects, { subject: '', maxMarks: 100, obtainedMarks: 0 }] });
  };

  const removeSubject = (index: number) => {
    const newSubjects = [...formData.subjects];
    newSubjects.splice(index, 1);
    setFormData({ ...formData, subjects: newSubjects });
  };

  const handleSave = () => {
    const { totalObtained, percentage, grade, status } = calculateResults(formData.subjects);
    const matchedStudent = findMatchingStudent(students, formData.studentId, formData.studentName, formData.className);
    const registerRoll = formatSerialRoll(matchedStudent?.roll);
    const manualRoll = formatSerialRoll(formData.roll);

    // If manual roll is entered, prioritize it. Otherwise use register roll. If neither defined, leave blank!
    const resolvedRoll = manualRoll || registerRoll || '';
    const isManual = Boolean(manualRoll && manualRoll !== registerRoll);

    const newResult: StudentResult = {
      id: editingResult ? editingResult.id : `RES-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ...formData,
      roll: resolvedRoll,
      isManualRoll: isManual,
      totalMarks: totalObtained,
      percentage: Number(percentage.toFixed(2)),
      grade,
      status: status as 'Pass' | 'Fail'
    };

    if (editingResult) {
      setResults(results.map(r => r.id === newResult.id ? newResult : r));
    } else {
      setResults([...results, newResult]);
    }
    handleCloseModal();
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Student Result',
      message: 'Are you sure you want to delete this class results record? This action cannot be undone.',
      variant: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (isConfirmed) {
      setResults(results.filter(r => r.id !== id));
    }
  };

  const [parsedPreview, setParsedPreview] = useState<StudentResult[]>([]);
  const [parseError, setParseError] = useState('');

  // Update parsed preview whenever gridData changes
  React.useEffect(() => {
    const rows = gridData;
    const nonEmptyRows = rows.filter(r => r.some(c => c.trim() !== ''));

    if (nonEmptyRows.length < 2) {
      setParsedPreview([]);
      setParseError('');
      return;
    }

    try {
      const headers = nonEmptyRows[0].map(h => h.trim());
      const studentNameIdx = headers.findIndex(h => h.toLowerCase().includes('name'));
      const studentIdIdx = headers.findIndex(h => h.toLowerCase().includes('admission') || h.toLowerCase().includes('id'));
      const rollIdx = headers.findIndex(h => h.toLowerCase().includes('roll'));
      const classIdx = headers.findIndex(h => h.toLowerCase().includes('class'));
      const examIdx = headers.findIndex(h => h.toLowerCase().includes('exam'));
      const remarksIdx = headers.findIndex(h => h.toLowerCase().includes('remark'));

      if (studentNameIdx === -1 || studentIdIdx === -1 || classIdx === -1 || examIdx === -1) {
        setParseError('Missing required columns: Student Name, Admission No, Class, Exam Name');
        setParsedPreview([]);
        return;
      }

      const subjectColumns: { index: number; name: string; maxMarks: number }[] = [];
      headers.forEach((header, index) => {
        if (
          index === studentNameIdx || 
          index === studentIdIdx || 
          (rollIdx !== -1 && index === rollIdx) || 
          index === classIdx || 
          index === examIdx || 
          (remarksIdx !== -1 && index === remarksIdx)
        ) {
          return;
        }
        
        let name = header;
        let maxMarks = 100;
        const match = header.match(/(.*)\[(\d+)\]/);
        if (match) {
          name = match[1].trim();
          maxMarks = parseInt(match[2], 10);
        }
        
        if (name) {
          subjectColumns.push({ index, name, maxMarks });
        }
      });

      if (subjectColumns.length === 0) {
        setParseError('No subject columns found in headers.');
        setParsedPreview([]);
        return;
      }

      const newResults: StudentResult[] = [];
      for (let i = 1; i < nonEmptyRows.length; i++) {
        const row = nonEmptyRows[i];

        const subjects: SubjectMark[] = subjectColumns.map(col => ({
          subject: col.name,
          maxMarks: col.maxMarks,
          obtainedMarks: parseInt(row[col.index]) || 0,
        }));

        const { totalObtained, percentage, grade, status } = calculateResults(subjects);

        // Only add if we have required fields
        const stName = row[studentNameIdx]?.trim() || '';
        const stId = row[studentIdIdx]?.trim() || '';
        
        if (!stName || !stId) continue;

        // Auto-generate standard remark if left blank
        let autoRemark = (remarksIdx !== -1 ? row[remarksIdx]?.trim() : '') || '';
        if (!autoRemark) {
          if (percentage >= 90) autoRemark = 'Excellent performance! Outstanding achievement.';
          else if (percentage >= 80) autoRemark = 'Very Good! Consistent effort and high quality work.';
          else if (percentage >= 70) autoRemark = 'Good job! Active participation and steady progress.';
          else if (percentage >= 60) autoRemark = 'Satisfactory. Good progress, keep working hard.';
          else if (percentage >= 50) autoRemark = 'Average. Needs more focus and preparation.';
          else if (percentage >= 40) autoRemark = 'Pass. Improvement is needed in core subjects.';
          else autoRemark = 'Needs regular guidance and vigorous improvement.';
        }

        const matchedStudent = findMatchingStudent(students, stId, stName, row[classIdx]?.trim());
        const explicitGridRoll = rollIdx !== -1 ? formatSerialRoll(row[rollIdx]?.trim()) : '';
        const registerRoll = formatSerialRoll(matchedStudent?.roll);
        const resolvedRoll = registerRoll || explicitGridRoll || '';

        newResults.push({
          id: `PREVIEW-${i}`,
          studentId: stId,
          studentName: stName,
          roll: resolvedRoll,
          isManualRoll: Boolean(explicitGridRoll && explicitGridRoll !== registerRoll),
          className: row[classIdx]?.trim() || '',
          examName: row[examIdx]?.trim() || '',
          remarks: autoRemark,
          subjects,
          totalMarks: totalObtained,
          percentage: Number(percentage.toFixed(2)),
          grade,
          status: status as 'Pass' | 'Fail'
        });
      }

      setParseError('');
      setParsedPreview(newResults);
    } catch (err) {
      setParseError('Error parsing grid data.');
      setParsedPreview([]);
    }
  }, [gridData, students]);

  const handleBulkImport = () => {
    if (parsedPreview.length === 0) return;
    
    // Generate actual unique IDs before saving, ensuring roll matches student admission register entry
    const resultsToSave = parsedPreview.map((res, i) => {
      const matchedStudent = findMatchingStudent(students, res.studentId, res.studentName, res.className);
      const registerRoll = formatSerialRoll(matchedStudent?.roll);
      const manualRoll = formatSerialRoll(res.roll);
      return {
        ...res,
        roll: registerRoll || manualRoll || '',
        isManualRoll: Boolean(manualRoll && manualRoll !== registerRoll),
        id: `RES-${Date.now()}-${Math.floor(Math.random() * 1000)}-${i}`
      };
    });

    setResults([...results, ...resultsToSave]);
    setShowBulkModal(false);
    setGridData(initialGrid());
    alert(`Successfully imported ${resultsToSave.length} results!`);
  };

  const handleGridPaste = (e: React.ClipboardEvent, startRow: number, startCol: number) => {
    const clipboardData = e.clipboardData.getData('text');
    if (!clipboardData) return;
    
    if (clipboardData.includes('\t') || clipboardData.includes('\n')) {
      e.preventDefault();
      const pasteRows = clipboardData.split(/\r?\n/).map(r => r.split('\t'));
      
      let newGrid = [...gridData.map(r => [...r])];
      let maxRows = Math.max(newGrid.length, startRow + pasteRows.length);
      let maxCols = newGrid[0].length;
      
      pasteRows.forEach(r => { 
        maxCols = Math.max(maxCols, startCol + r.length);
      });
      
      while(newGrid.length < maxRows) {
        newGrid.push(Array(maxCols).fill(''));
      }
      newGrid.forEach(row => {
        while (row.length < maxCols) row.push('');
      });

      pasteRows.forEach((r, i) => {
        r.forEach((c, j) => {
          const ri = startRow + i;
          const ci = startCol + j;
          if (ri < newGrid.length && ci < newGrid[ri].length) {
            newGrid[ri][ci] = c;
          }
        });
      });
      setGridData(newGrid);
    }
  };

  const updateGridCell = (rIdx: number, cIdx: number, value: string) => {
    const newGrid = [...gridData];
    newGrid[rIdx] = [...newGrid[rIdx]];
    newGrid[rIdx][cIdx] = value;
    setGridData(newGrid);
  };

  const syncAllRollNumbersWithStudents = async () => {
    const isConfirmed = await confirm({
      title: 'Sync Roll Numbers with Student Entry',
      message: 'Do you want to synchronize all result records so their roll numbers match the student admission register entries (1, 2, 3... series)?',
      variant: 'info',
      confirmLabel: 'Sync Roll Numbers',
      cancelLabel: 'Cancel'
    });
    if (!isConfirmed) return;

    let updatedCount = 0;
    const updated = results.map(r => {
      const student = findMatchingStudent(students, r.studentId, r.studentName, r.className);
      if (student) {
        const studentAdmRoll = formatSerialRoll(student.roll);
        if (studentAdmRoll) {
          if (r.roll !== studentAdmRoll) {
            updatedCount++;
            return { ...r, roll: studentAdmRoll };
          }
        } else {
          // If roll is not defined in student register, do not assign roll unless manually set
          if (!r.isManualRoll && r.roll && r.roll !== '' && r.roll !== '-') {
            updatedCount++;
            return { ...r, roll: '' };
          }
        }
      }
      return r;
    });

    if (updatedCount > 0) {
      setResults(updated);
      alert(`Successfully synchronized ${updatedCount} result records with student admission register roll numbers!`);
    } else {
      alert('All result records already match student admission register roll numbers perfectly.');
    }
  };

  // Automatically ensure results roll numbers match students admission register whenever students and results are loaded
  React.useEffect(() => {
    if (!students || students.length === 0 || !results || results.length === 0) return;
    let needsUpdate = false;
    const synced = results.map(r => {
      const student = findMatchingStudent(students, r.studentId, r.studentName, r.className);
      if (student) {
        const expectedRoll = formatSerialRoll(student.roll);
        if (expectedRoll) {
          if (formatSerialRoll(r.roll) !== expectedRoll) {
            needsUpdate = true;
            return { ...r, roll: expectedRoll };
          }
        } else {
          // If roll is not defined in register, do not keep auto-assigned rolls unless manually set
          if (!r.isManualRoll && r.roll && r.roll !== '' && r.roll !== '-') {
            needsUpdate = true;
            return { ...r, roll: '' };
          }
        }
      }
      return r;
    });
    if (needsUpdate) {
      setResults(synced);
    }
  }, [students, results]);

  const handleExportClassExcel = (
    targetClass: string = exportExcelClass,
    targetExam: string = exportExcelExam,
    targetSection: string = exportExcelSection
  ) => {
    try {
      setIsExportingExcel(true);

      const wb = XLSX.utils.book_new();
      const usedSheetNames = new Set<string>();

      // Determine classes to process (never collide Class 10 with Class 1)
      const classesToProcess: string[] = (targetClass && targetClass !== 'ALL')
        ? [targetClass]
        : (Array.from(new Set(results.map(r => r.className?.split('-')[0].trim() || r.className))).filter(Boolean) as string[]).sort();

      let totalSheetsAdded = 0;

      classesToProcess.forEach(cls => {
        // All raw results for this specific class
        let classResults = results.filter(r => isTargetClassMatch(r.className, cls));

        if (targetSection && targetSection !== 'ALL') {
          classResults = classResults.filter(r => {
            const student = findMatchingStudent(students, r.studentId, r.studentName, r.className);
            const sec = (student?.section || (r.className?.includes('-') ? r.className.split('-')[1].trim() : '')).trim().toUpperCase();
            return sec === targetSection.trim().toUpperCase();
          });
        }

        if (classResults.length === 0) return;

        // If targetExam is CONSOLIDATED, create a 4-exam consolidated single-student sheet
        if (targetExam === 'CONSOLIDATED') {
          // Get all students for this class
          const rawClassSts = (students || []).filter(s => 
            isTargetClassMatch(s.class, cls) && 
            s.status?.toLowerCase() !== 'inactive' &&
            (targetSection === 'ALL' || (s.section || '').trim().toLowerCase() === targetSection.trim().toLowerCase())
          );
          
          // Also include any students present in results who might not be in students array
          const studentKeys = new Set(rawClassSts.map(s => s.id));
          classResults.forEach(r => {
            if (r.studentId && !studentKeys.has(r.studentId)) {
              studentKeys.add(r.studentId);
              rawClassSts.push({
                id: r.studentId,
                name: r.studentName,
                roll: r.roll || '',
                class: cls,
                section: r.className?.includes('-') ? r.className.split('-')[1].trim() : 'A',
                status: 'Active'
              } as any);
            }
          });

          // Sort students by section, then roll, then name
          rawClassSts.sort((a, b) => {
            const secA = (a.section || '').trim();
            const secB = (b.section || '').trim();
            if (secA !== secB) return secA.localeCompare(secB, undefined, { numeric: true, sensitivity: 'base' });
            const rollA = formatSerialRoll(a.roll);
            const rollB = formatSerialRoll(b.roll);
            const numA = parseInt(rollA, 10);
            const numB = parseInt(rollB, 10);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            if (!isNaN(numA)) return -1;
            if (!isNaN(numB)) return 1;
            return (a.name || '').localeCompare(b.name || '');
          });

          const consolRows = rawClassSts.map((st, idx) => {
            const displayRoll = formatSerialRoll(st.roll);
            const ut1Res = classResults.find(r => r.studentId === st.id && (r.examName?.toLowerCase().includes('unit test 1') || r.examName?.toLowerCase().includes('ut 1')));
            const ut2Res = classResults.find(r => r.studentId === st.id && (r.examName?.toLowerCase().includes('unit test 2') || r.examName?.toLowerCase().includes('ut 2')));
            const hyRes = classResults.find(r => r.studentId === st.id && (r.examName?.toLowerCase().includes('half yearly') || r.examName?.toLowerCase().includes('half')));
            const annualRes = classResults.find(r => r.studentId === st.id && (r.examName?.toLowerCase().includes('annual') || r.examName?.toLowerCase().includes('final')));

            // Best available score for consolidated calculation
            const availablePcts = [ut1Res?.percentage, ut2Res?.percentage, hyRes?.percentage, annualRes?.percentage].filter((p): p is number => typeof p === 'number');
            const avgPct = availablePcts.length > 0 ? (availablePcts.reduce((a, b) => a + b, 0) / availablePcts.length) : null;
            
            const grade = avgPct !== null 
              ? (avgPct >= 90 ? 'A+' : avgPct >= 80 ? 'A' : avgPct >= 70 ? 'B+' : avgPct >= 60 ? 'B' : avgPct >= 50 ? 'C' : avgPct >= 40 ? 'D' : 'F')
              : '-';

            return {
              'Sl No': idx + 1,
              'Roll No': displayRoll && !isNaN(parseInt(displayRoll, 10)) ? parseInt(displayRoll, 10) : (displayRoll || '-'),
              'Admission ID': st.id,
              'Student Name': st.name,
              'Class': cls,
              'Section': st.section || 'A',
              'Unit Test 1 (%)': ut1Res ? `${ut1Res.percentage}%` : 'N/A',
              'Unit Test 2 (%)': ut2Res ? `${ut2Res.percentage}%` : 'N/A',
              'Half Yearly (%)': hyRes ? `${hyRes.percentage}%` : 'N/A',
              'Annual Exam (%)': annualRes ? `${annualRes.percentage}%` : 'N/A',
              'Consolidated Average (%)': avgPct !== null ? `${avgPct.toFixed(1)}%` : 'N/A',
              'Overall Grade': grade,
              'Result Status': avgPct !== null ? (avgPct >= 40 ? 'Pass' : 'Fail') : '-'
            };
          });

          if (consolRows.length > 0) {
            const ws = XLSX.utils.json_to_sheet(consolRows);
            const colKeys = Object.keys(consolRows[0] || {});
            ws['!cols'] = colKeys.map(k => ({ wch: Math.min(Math.max(k.length + 3, 12), 35) }));
            let sheetName = `${cls} Consolidated`.substring(0, 31);
            let counter = 1;
            while (usedSheetNames.has(sheetName.toUpperCase())) {
              sheetName = `${cls} Consol (${counter})`.substring(0, 31);
              counter++;
            }
            usedSheetNames.add(sheetName.toUpperCase());
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
            totalSheetsAdded++;
          }
          return;
        }

        // Standard Examination Export (Single student per sheet guaranteed)
        // Determine exams for this class
        let examsToExport: string[] = [];
        if (targetExam && targetExam !== 'ALL') {
          examsToExport = [targetExam];
        } else {
          // If 'ALL', extract all distinct exams for this class so EACH exam gets its OWN sheet!
          const distinctExams: string[] = Array.from(new Set(classResults.map(r => (r.examName || '').trim()).filter(Boolean) as string[]));
          examsToExport = distinctExams.length > 0 ? distinctExams : ['Annual Examination'];
        }

        examsToExport.forEach(currentExam => {
          // Filter results for this exam
          const examResults = classResults.filter(r => (r.examName || '').toLowerCase().trim() === currentExam.toLowerCase().trim());
          if (examResults.length === 0) return;

          // Collect all unique subjects across this exam's results
          const subjectNamesMap = new Map<string, number>();
          examResults.forEach(r => {
            (r.subjects || []).forEach(sub => {
              const sName = (sub.subject || '').trim();
              if (sName) {
                const currentMax = subjectNamesMap.get(sName) || 0;
                if (sub.maxMarks && sub.maxMarks > currentMax) {
                  subjectNamesMap.set(sName, sub.maxMarks);
                } else if (!subjectNamesMap.has(sName)) {
                  subjectNamesMap.set(sName, 100);
                }
              }
            });
          });
          const subjectList = Array.from(subjectNamesMap.keys());

          // Sort section-wise, then natural numeric roll, then student name
          examResults.sort((a, b) => {
            const studentA = findMatchingStudent(students, a.studentId, a.studentName, a.className);
            const studentB = findMatchingStudent(students, b.studentId, b.studentName, b.className);
            const secA = (studentA?.section || (a.className?.includes('-') ? a.className.split('-')[1].trim() : '')).trim();
            const secB = (studentB?.section || (b.className?.includes('-') ? b.className.split('-')[1].trim() : '')).trim();
            if (secA !== secB) {
              return secA.localeCompare(secB, undefined, { numeric: true, sensitivity: 'base' });
            }

            const rollA = resolveResultRoll(studentA, a);
            const rollB = resolveResultRoll(studentB, b);
            const numA = parseInt(rollA, 10);
            const numB = parseInt(rollB, 10);
            const hasA = !isNaN(numA) && numA > 0;
            const hasB = !isNaN(numB) && numB > 0;
            if (hasA && hasB) return numA - numB;
            if (hasA && !hasB) return -1;
            if (!hasA && hasB) return 1;
            return (a.studentName || '').localeCompare(b.studentName || '');
          });

          // STRICT SINGLE STUDENT DEDUPLICATION:
          // Guarantee that each student is entered EXACTLY ONCE!
          const seenStudentKeys = new Set<string>();
          const singleStudentResults: typeof examResults = [];

          for (const r of examResults) {
            const key = (r.studentId && r.studentId.trim() !== '')
              ? r.studentId.trim().toLowerCase()
              : `${(r.studentName || '').trim().toLowerCase()}_${(r.className || '').trim().toLowerCase()}`;

            if (!seenStudentKeys.has(key)) {
              seenStudentKeys.add(key);
              singleStudentResults.push(r);
            }
          }

          // Format rows: strictly 1 row per student
          const rows = singleStudentResults.map((r, index) => {
            const student = findMatchingStudent(students, r.studentId, r.studentName, r.className);
            const displayRoll = resolveResultRoll(student, r);
            const sec = (student?.section || (r.className?.includes('-') ? r.className.split('-')[1].trim() : '')).trim();

            const rowObj: Record<string, any> = {
              'Sl No': index + 1,
              'Roll No': displayRoll && !isNaN(parseInt(displayRoll, 10)) ? parseInt(displayRoll, 10) : (displayRoll || '-'),
              'Admission ID': r.studentId,
              'Student Name': r.studentName,
              'Class': cls,
              'Section': sec || 'A',
              'Exam Name': r.examName
            };

            // Subject columns
            let calcMaxTotal = 0;
            subjectList.forEach(subName => {
              const sub = (r.subjects || []).find(s => s.subject?.toLowerCase().trim() === subName.toLowerCase().trim());
              const maxM = subjectNamesMap.get(subName) || 100;
              calcMaxTotal += maxM;
              const colHeader = `${subName} [${maxM}]`;
              rowObj[colHeader] = sub !== undefined ? sub.obtainedMarks : '-';
            });

            rowObj['Total Obtained'] = r.totalMarks;
            rowObj['Total Max'] = (r.subjects || []).reduce((sum, s) => sum + (Number(s.maxMarks) || 100), 0) || calcMaxTotal;
            rowObj['Percentage (%)'] = r.percentage;
            rowObj['Grade'] = r.grade;
            rowObj['Result Status'] = r.status;
            rowObj['Remarks'] = r.remarks || '';

            return rowObj;
          });

          if (rows.length === 0) return;

          const ws = XLSX.utils.json_to_sheet(rows);

          // Auto-adjust column widths
          const colKeys = Object.keys(rows[0] || {});
          ws['!cols'] = colKeys.map(k => {
            const maxLen = Math.max(
              k.length,
              ...rows.map(r => String(r[k] !== undefined ? r[k] : '').length)
            );
            return { wch: Math.min(Math.max(maxLen + 3, 10), 38) };
          });

          // Unique, clean sheet tab name (Excel max 31 characters)
          let baseTabName = '';
          if (classesToProcess.length === 1) {
            baseTabName = currentExam.replace(/Examination/i, 'Exam').substring(0, 31);
          } else {
            baseTabName = `${cls} - ${currentExam.replace(/Examination/i, '').trim()}`.substring(0, 31);
          }
          baseTabName = baseTabName.replace(/[\\/?*[\]]/g, ' ').trim() || 'Result Sheet';

          let finalSheetName = baseTabName;
          let counter = 1;
          while (usedSheetNames.has(finalSheetName.toUpperCase())) {
            const suffix = ` (${counter})`;
            finalSheetName = baseTabName.substring(0, 31 - suffix.length) + suffix;
            counter++;
          }
          usedSheetNames.add(finalSheetName.toUpperCase());

          XLSX.utils.book_append_sheet(wb, ws, finalSheetName);
          totalSheetsAdded++;
        });
      });

      if (totalSheetsAdded === 0) {
        alert(`No results found for ${targetClass !== 'ALL' ? targetClass : 'the selected criteria'}.`);
        setIsExportingExcel(false);
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const classLabel = targetClass && targetClass !== 'ALL' ? targetClass.replace(/\s+/g, '_') : 'All_Classes';
      const examLabel = targetExam === 'CONSOLIDATED' 
        ? '_Consolidated' 
        : (targetExam && targetExam !== 'ALL' ? `_${targetExam.replace(/\s+/g, '_')}` : '_All_Exams');
      const filename = `Bhogamur_Result_Sheet_${classLabel}${examLabel}_${today}.xlsx`;

      XLSX.writeFile(wb, filename);
      setShowExportExcelModal(false);
    } catch (err) {
      console.error('Failed to export results to Excel:', err);
      alert('An error occurred while generating the Excel sheet. Please try again.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const passCount = filteredResults.filter(r => r.status === 'Pass').length;
  const failCount = filteredResults.length - passCount;
  const avgPctDisplay = currentExamStats
    ? currentExamStats.avgPct
    : filteredResults.length > 0
      ? (filteredResults.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0) / filteredResults.length).toFixed(1)
      : '0.0';
  const passPctDisplay = currentExamStats
    ? currentExamStats.passPct
    : filteredResults.length > 0
      ? Math.round((passCount / filteredResults.length) * 100)
      : 0;
  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedExamFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    sectionFilter !== 'ALL';

  const isCurrentClassLocked = Boolean(
    settings.restrictedResultClasses?.includes(selectedClassFilter)
  );

  const activeExamLabel = selectedExamFilter === 'ALL' ? 'All Exams' : selectedExamFilter;

  const selectedResultSet = new Set(selectedResultIds);
  const allFilteredSelected =
    filteredResults.length > 0 && filteredResults.every(r => selectedResultSet.has(r.id));

  const toggleSort = (col: 'roll' | 'name' | 'score' | 'rank') => {
    if (sortBy === col) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'score' ? 'desc' : 'asc');
    }
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const visibleIds = new Set(filteredResults.map(r => r.id));
      setSelectedResultIds(prev => prev.filter(id => !visibleIds.has(id)));
    } else {
      const merged = new Set(selectedResultIds);
      filteredResults.forEach(r => merged.add(r.id));
      setSelectedResultIds(Array.from(merged));
    }
  };

  const toggleSelectResult = (id: string) => {
    setSelectedResultIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleBulkDeleteSelected = async () => {
    if (selectedResultIds.length === 0) return;
    const ok = await confirm({
      title: `Delete ${selectedResultIds.length} Selected Results`,
      message: 'This will permanently remove the selected result records. This action cannot be undone.',
      variant: 'danger',
      confirmLabel: 'Delete Selected',
      cancelLabel: 'Cancel'
    });
    if (ok) {
      const removeSet = new Set(selectedResultIds);
      setResults(results.filter(r => !removeSet.has(r.id)));
      setSelectedResultIds([]);
    }
  };

  const handleExportSelectedExcel = () => {
    const selectedRows = results.filter(r => selectedResultSet.has(r.id));
    if (selectedRows.length === 0) return;
    exportSelectedResultsExcel(
      selectedRows,
      students,
      scopedRankMap,
      `Selected_Results_${selectedClassFilter}`
    );
  };

  const handleOpenDocsStudio = (overrideIds?: string[]) => {
    const targetIds = overrideIds && overrideIds.length > 0
      ? overrideIds
      : selectedResultIds.length > 0
        ? selectedResultIds
        : filteredResults.map(r => r.id);
    try {
      sessionStorage.setItem(SELECTED_DOCS_STORAGE_KEY, JSON.stringify(targetIds));
    } catch {
      // ignore storage errors
    }
    navigate('/admin/results/documents', {
      state: {
        tab: 'marksheets',
        selectedResultIds: targetIds,
        scope: (overrideIds && overrideIds.length > 0) || selectedResultIds.length > 0 ? 'selected' : 'class',
        className: selectedClassFilter || 'Class 10',
        examName: selectedExamFilter !== 'ALL' ? selectedExamFilter : 'ALL'
      }
    });
  };

  const getGradeTextClass = (grade: string) => {
    if (grade === 'A+' || grade === 'A') return 'text-emerald-700';
    if (grade === 'B+' || grade === 'B') return 'text-slate-800';
    if (grade === 'C' || grade === 'D') return 'text-amber-700';
    return 'text-rose-700';
  };

  const resetTableFilters = () => {
    setSearchTerm('');
    setSelectedExamFilter('ALL');
    setStatusFilter('ALL');
    setSectionFilter('ALL');
  };

  return (
    <div className="space-y-4">
      {/* Colorized Institutional Command Header + Workspace Tabs */}
      <div className="rounded-xl border border-indigo-200/80 bg-white shadow-xs print:hidden">
        {/* Top Gradient Header Band */}
        <div className="rounded-t-xl bg-gradient-to-r from-indigo-950 via-indigo-900 to-blue-900 px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold text-white tracking-tight leading-tight">
                Result Management
              </h1>
              {user?.role === 'Super Admin' ? (
                <button
                  type="button"
                  disabled={isUpdatingRestriction}
                  onClick={() => toggleClassRestriction(selectedClassFilter)}
                  className={cn(
                    'h-6 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50',
                    isCurrentClassLocked
                      ? 'bg-rose-500/25 border-rose-400/40 text-rose-100 hover:bg-rose-500/35'
                      : 'bg-emerald-500/20 border-emerald-400/35 text-emerald-100 hover:bg-emerald-500/30'
                  )}
                  title={isCurrentClassLocked ? 'Click to publish this class on the student portal' : 'Click to lock this class from the student portal'}
                >
                  {isCurrentClassLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{selectedClassFilter} {isCurrentClassLocked ? 'Locked' : 'Published'}</span>
                </button>
              ) : (
                <span
                  className={cn(
                    'h-6 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border',
                    isCurrentClassLocked
                      ? 'bg-rose-500/25 border-rose-400/40 text-rose-100'
                      : 'bg-emerald-500/20 border-emerald-400/35 text-emerald-100'
                  )}
                >
                  {isCurrentClassLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  <span>{selectedClassFilter} {isCurrentClassLocked ? 'Locked' : 'Published'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-indigo-200 mt-1 flex flex-wrap items-center gap-1.5">
              <span className="tabular-nums font-medium text-white/90">{examCounts.ALL} records</span>
              <span aria-hidden="true" className="text-indigo-400">·</span>
              <span>{activeExamLabel}</span>
              <span aria-hidden="true" className="text-indigo-400">·</span>
              <span className="tabular-nums">Pass mark {activeGradingRules.passPercentage}%</span>
            </p>
          </div>

          {/* Colorized Action Zone */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:shrink-0">
            <div className="relative" ref={toolsMenuRef}>
              <button
                type="button"
                onClick={() => setShowToolsMenu((prev) => !prev)}
                aria-expanded={showToolsMenu}
                aria-haspopup="menu"
                className="h-9 px-3 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>More Tools</span>
                <ChevronDown className={cn('w-3.5 h-3.5 text-indigo-200 transition-transform duration-150', showToolsMenu && 'rotate-180')} />
              </button>

              {showToolsMenu && (
                <div
                  role="menu"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-[min(16rem,calc(100vw-2.5rem))] sm:w-60 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 z-50"
                >
                  <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                    Documents &amp; Reports
                  </div>
                  {!isStudentOrParent && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowToolsMenu(false);
                        setShowConsolidatedStudio(true);
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>4-Exam Studio</span>
                    </button>
                  )}
                  {user?.role === 'Super Admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowToolsMenu(false);
                        setShowBulkDownloadModal(true);
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Bulk PDF Download</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowToolsMenu(false);
                      navigate('/result');
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>Open Student Portal</span>
                  </button>

                  {!isStudentOrParent && (
                    <>
                      <div className="my-1.5 border-t border-slate-100" />
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                        Data &amp; Import
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowToolsMenu(false);
                          navigate('/admin/results/import');
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Import Results</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowToolsMenu(false);
                          navigate('/admin/results/imported');
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Imported Students</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowToolsMenu(false);
                          setShowExportExcelModal(true);
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Export Excel Options...</span>
                      </button>

                      <div className="my-1.5 border-t border-slate-100" />
                      <div className="px-3 py-1 text-[11px] font-medium text-slate-400">
                        Maintenance
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowToolsMenu(false);
                          syncAllRollNumbersWithStudents();
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                      >
                        <ListOrdered className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>Sync Roll Numbers</span>
                      </button>
                    </>
                  )}

                  {user?.role === 'Super Admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowToolsMenu(false);
                        setActiveWorkspaceTab('rules');
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50/70 flex items-center gap-2.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                      <span>Grading &amp; Portal Locks</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {!isStudentOrParent && (
              <>
                <button
                  type="button"
                  onClick={() => handleOpenDocsStudio()}
                  className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Open Marksheets & Admit Cards Studio"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-100" />
                  <span>
                    Marksheets &amp; Admit{selectedResultIds.length > 0 ? ` (${selectedResultIds.length})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenModal()}
                  className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Result</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Deep Navy Workspace Tab Bar + Class Selector */}
        <div className="rounded-b-xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-t border-white/15 px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="bg-slate-950/80 p-1 rounded-lg border border-white/15 flex items-center gap-1 overflow-x-auto scrollbar-none w-full sm:w-auto">
            {[
              {
                id: 'records' as const,
                label: 'Records',
                icon: ClipboardList,
                activeClass: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-400/50 shadow-sm',
                inactiveClass: 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10',
                iconInactive: 'text-sky-300'
              },
              {
                id: 'analytics' as const,
                label: 'Analytics',
                icon: BarChart3,
                activeClass: 'bg-gradient-to-r from-violet-600 to-purple-600 text-white border-violet-400/50 shadow-sm',
                inactiveClass: 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10',
                iconInactive: 'text-violet-300'
              },
              {
                id: 'merit' as const,
                label: 'Merit List',
                icon: Award,
                activeClass: 'bg-gradient-to-r from-amber-600 to-orange-600 text-white border-amber-400/50 shadow-sm',
                inactiveClass: 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10',
                iconInactive: 'text-amber-300'
              },
              ...(!isStudentOrParent
                ? [
                    {
                      id: 'rules' as const,
                      label: 'Portal & Rules',
                      icon: SlidersHorizontal,
                      activeClass: 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white border-teal-400/50 shadow-sm',
                      inactiveClass: 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10',
                      iconInactive: 'text-teal-300'
                    }
                  ]
                : [])
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeWorkspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveWorkspaceTab(tab.id)}
                  className={cn(
                    'h-8 px-3 rounded-md border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-none',
                    active ? tab.activeClass : tab.inactiveClass
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-white' : tab.iconInactive)} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
            <div className="inline-flex items-center w-full sm:w-auto rounded-lg overflow-hidden border border-cyan-400/50 bg-white shadow-xs">
              <label
                className="h-8 px-3 inline-flex items-center bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider whitespace-nowrap shrink-0"
                htmlFor="global-result-class"
              >
                Class
              </label>
              <select
                id="global-result-class"
                aria-label="Active Class"
                value={selectedClassFilter}
                onChange={(e) => {
                  setSelectedClassFilter(e.target.value);
                  setExportExcelClass(e.target.value);
                  setSectionFilter('ALL');
                  setSelectedResultIds([]);
                }}
                className="h-8 flex-1 sm:flex-none min-w-[110px] px-2.5 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:bg-cyan-50/40 transition-colors cursor-pointer"
              >
                {uniqueClasses.map((className) => (
                  <option key={className} value={className}>
                    {className}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* TAB: ANALYTICS */}
      {activeWorkspaceTab === 'analytics' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto scrollbar-none w-fit max-w-full">
            {[
              { id: 'ALL', label: 'All Exams', count: examCounts.ALL },
              { id: 'Unit Test 1', label: 'Unit 1', count: examCounts.ut1 },
              { id: 'Unit Test 2', label: 'Unit 2', count: examCounts.ut2 },
              { id: 'Half Yearly Examination', label: 'Half Yearly', count: examCounts.hy },
              { id: 'Annual Examination', label: 'Annual', count: examCounts.annual }
            ].map((tab) => {
              const isActive = selectedExamFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedExamFilter(tab.id)}
                  className={cn(
                    'h-7 px-2.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                    isActive ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <ResultAnalyticsView
            className={selectedClassFilter}
            examLabel={activeExamLabel}
            filteredResults={filteredResults}
            classAllResults={classAllResults}
            students={students}
            gradingRules={activeGradingRules}
            isStudentOrParent={isStudentOrParent}
            onInspectResult={(r) => setInspectedResult(r)}
            onEditResult={(r) => handleOpenModal(r)}
          />
        </div>
      )}

      {/* TAB: MERIT LIST */}
      {activeWorkspaceTab === 'merit' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto scrollbar-none w-fit max-w-full print:hidden">
            {[
              { id: 'ALL', label: 'All Exams', count: examCounts.ALL },
              { id: 'Unit Test 1', label: 'Unit 1', count: examCounts.ut1 },
              { id: 'Unit Test 2', label: 'Unit 2', count: examCounts.ut2 },
              { id: 'Half Yearly Examination', label: 'Half Yearly', count: examCounts.hy },
              { id: 'Annual Examination', label: 'Annual', count: examCounts.annual }
            ].map((tab) => {
              const isActive = selectedExamFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedExamFilter(tab.id)}
                  className={cn(
                    'h-7 px-2.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer',
                    isActive ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <ResultMeritListView
            schoolName={settings.schoolName || 'School'}
            className={selectedClassFilter}
            examLabel={activeExamLabel}
            results={filteredResults}
            students={students}
            onInspectResult={(r) => setInspectedResult(r)}
          />
        </div>
      )}

      {/* TAB: PORTAL & RULES */}
      {activeWorkspaceTab === 'rules' && !isStudentOrParent && (
        <ResultPortalRulesView
          classes={uniqueClasses}
          restrictedClasses={settings.restrictedResultClasses || []}
          classResultCounts={classResultCounts}
          gradingRules={activeGradingRules}
          isSuperAdmin={user?.role === 'Super Admin'}
          isUpdatingRestriction={isUpdatingRestriction}
          onToggleClassRestriction={toggleClassRestriction}
          onSaveGradingRules={async (newRules) => {
            await updateSettings({ resultGradingRules: newRules });
          }}
          onOpenImport={() => navigate('/admin/results/import')}
          onOpenImportedStudents={() => navigate('/admin/results/imported')}
          onOpenConsolidatedStudio={() => setShowConsolidatedStudio(true)}
          onOpenDocumentsStudio={() => handleOpenDocsStudio()}
          onOpenStudentPortal={() => navigate('/result')}
        />
      )}

      {/* TAB: RECORDS */}
      {activeWorkspaceTab === 'records' && (
        <div className="space-y-4">
          {/* Colorized 4-Column Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-sky-50/70 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-blue-700 font-semibold">Records Shown</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-blue-950">{filteredResults.length}</span>
                  <span className="text-xs font-medium text-blue-600/80">of {examCounts.ALL}</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-600/10 text-blue-600 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/70 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-emerald-700 font-semibold">Passed</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-emerald-950">{passCount}</span>
                  <span className="text-xs font-semibold text-emerald-700">{passPctDisplay}%</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-600/10 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-gradient-to-br from-rose-50 to-red-50/60 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-rose-700 font-semibold">Failed</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className={cn('text-xl font-bold', failCount > 0 ? 'text-rose-700' : 'text-rose-950')}>
                    {failCount}
                  </span>
                  {failCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setStatusFilter(prev => (prev === 'Fail' ? 'ALL' : 'Fail'))}
                      className="text-xs font-medium text-rose-700 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {statusFilter === 'Fail' ? 'showing failed' : 'review'}
                    </button>
                  )}
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-rose-600/10 text-rose-600 flex items-center justify-center shrink-0">
                <XCircle className="w-4 h-4" />
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/60 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-amber-800 font-semibold">Class Average</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-amber-950">{avgPctDisplay}%</span>
                  <span className="text-xs font-medium text-amber-700/80">{selectedClassFilter}</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Main Results Register Card */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col min-h-[420px] max-h-[calc(100vh-260px)]">
            {/* Structured Two-Row Deep-Accented Filter Toolbar */}
            <div className="px-3 sm:px-4 py-2.5 border-b border-indigo-200/80 bg-gradient-to-r from-slate-100 via-indigo-50/50 to-slate-100 flex flex-col gap-2">
              {/* Row 1: Deep Recessed Segmented Exam Filter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-900 border border-indigo-900/60 rounded-lg overflow-x-auto scrollbar-none w-full sm:w-fit max-w-full shadow-xs">
                  {[
                    { id: 'ALL', label: 'All Exams', count: examCounts.ALL },
                    { id: 'Unit Test 1', label: 'Unit 1', count: examCounts.ut1 },
                    { id: 'Unit Test 2', label: 'Unit 2', count: examCounts.ut2 },
                    { id: 'Half Yearly Examination', label: 'Half Yearly', count: examCounts.hy },
                    { id: 'Annual Examination', label: 'Annual', count: examCounts.annual }
                  ].map((tab) => {
                    const isActive = selectedExamFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setSelectedExamFilter(tab.id);
                          if (tab.id !== 'ALL') {
                            setExportExcelExam(tab.id);
                          }
                        }}
                        className={cn(
                          'h-7 px-2.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border',
                          isActive
                            ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-400/50 shadow-sm'
                            : 'bg-transparent text-slate-200 border-transparent hover:text-white hover:bg-white/10'
                        )}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded font-mono text-[10px] leading-none tabular-nums',
                            isActive ? 'bg-black/25 text-white' : 'bg-white/10 text-slate-200'
                          )}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden xl:flex items-center gap-2 shrink-0">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetTableFilters}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const targetExam = selectedExamFilter !== 'ALL' ? selectedExamFilter : 'ALL';
                      handleExportClassExcel(selectedClassFilter, targetExam, sectionFilter);
                    }}
                    disabled={isExportingExcel}
                    className="h-8 px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    title={`Export ${selectedClassFilter} result sheet to Excel`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Search, Section, Status & Mobile Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1 min-w-0 sm:max-w-xs">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-indigo-500 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search name, ID, or roll"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full h-8 pl-8 pr-7 bg-white border border-indigo-200/90 rounded-lg text-xs font-medium text-slate-900 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-500 transition-colors"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 flex-1 sm:flex-none">
                  {availableSections.length > 0 && (
                    <select
                      aria-label="Filter by Section"
                      value={sectionFilter}
                      onChange={(e) => setSectionFilter(e.target.value)}
                      className="h-8 w-full sm:w-auto px-2.5 bg-white border border-indigo-200/90 rounded-lg text-xs font-bold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-500 transition-colors cursor-pointer"
                    >
                      <option value="ALL">All Sections</option>
                      {availableSections.map((sec) => (
                        <option key={sec} value={sec}>
                          Sec {sec}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    aria-label="Filter by Status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Pass' | 'Fail')}
                    className={cn(
                      'h-8 w-full sm:w-auto px-2.5 bg-white border border-indigo-200/90 rounded-lg text-xs font-bold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/50 focus:border-indigo-500 transition-colors cursor-pointer',
                      availableSections.length === 0 && 'col-span-2'
                    )}
                  >
                    <option value="ALL">All Status</option>
                    <option value="Pass">Passed</option>
                    <option value="Fail">Failed</option>
                  </select>
                </div>

                <div className="flex xl:hidden items-center gap-2 sm:ml-auto">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetTableFilters}
                      className="h-8 flex-1 sm:flex-none justify-center px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const targetExam = selectedExamFilter !== 'ALL' ? selectedExamFilter : 'ALL';
                      handleExportClassExcel(selectedClassFilter, targetExam, sectionFilter);
                    }}
                    disabled={isExportingExcel}
                    className="h-8 flex-1 sm:flex-none justify-center px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                    title={`Export ${selectedClassFilter} result sheet to Excel`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Contextual Selection Bar */}
            {selectedResultIds.length > 0 && !isStudentOrParent && (
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {selectedResultIds.length} selected
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedResultIds([])}
                    className="text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportSelectedExcel}
                    className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Export Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDeleteSelected}
                    className="h-7 px-2.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDocsStudio()}
                    className="h-7 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Marksheets &amp; Admit</span>
                  </button>
                </div>
              </div>
            )}

            {/* Structured Bordered Results Table */}
            <div className="overflow-auto flex-1">
              <table className="w-full text-left text-xs text-slate-700 border-separate border-spacing-0">
                <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="pl-3 pr-2 py-2.5 w-10 text-center border-b border-r border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        className="inline-flex items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
                        title={allFilteredSelected ? 'Deselect visible rows' : 'Select visible rows'}
                        aria-label={allFilteredSelected ? 'Deselect visible rows' : 'Select visible rows'}
                      >
                        {allFilteredSelected ? <CheckSquare className="w-4 h-4 text-slate-900" /> : <Square className="w-4 h-4" />}
                      </button>
                    </th>
                    <th className="px-2 py-2.5 w-16 text-center border-b border-r border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={() => toggleSort('rank')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Rank</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="px-2 py-2.5 w-16 text-center border-b border-r border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={() => toggleSort('roll')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Roll</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 border-b border-r border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Student</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 w-24 border-b border-r border-slate-300 bg-slate-100">Class</th>
                    <th className="px-3 py-2.5 border-b border-r border-slate-300 bg-slate-100">Examination</th>
                    <th className="px-3 py-2.5 text-right w-32 border-b border-r border-slate-300 bg-slate-100">
                      <button
                        type="button"
                        onClick={() => toggleSort('score')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer ml-auto"
                      >
                        <span>Score</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-center w-16 border-b border-r border-slate-300 bg-slate-100">Grade</th>
                    <th className="px-3 py-2.5 text-center w-24 border-b border-r border-slate-300 bg-slate-100">Status</th>
                    <th className="pl-2 pr-3 py-2.5 text-right w-28 border-b border-slate-300 bg-slate-100">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((result) => {
                    const matchedStudent = findMatchingStudent(students, result.studentId, result.studentName, result.className);
                    const displayRoll = resolveResultRoll(matchedStudent, result);
                    const isSelectedRow = selectedResultSet.has(result.id);
                    const rank = scopedRankMap.get(result.id);
                    const totals = getResultTotals(result);
                    const sec = (matchedStudent?.section || '').trim();
                    return (
                      <tr
                        key={result.id}
                        onClick={() => setInspectedResult(result)}
                        className={cn(
                          'transition-colors h-11 cursor-pointer',
                          isSelectedRow ? 'bg-blue-50/50' : 'bg-white hover:bg-slate-50/90'
                        )}
                      >
                        <td className="pl-3 pr-2 py-2 text-center border-b border-r border-slate-200" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelectedRow}
                            onChange={() => toggleSelectResult(result.id)}
                            className="rounded border-slate-300 text-slate-900 focus:ring-slate-400 cursor-pointer"
                            aria-label={`Select ${result.studentName}`}
                          />
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap font-mono font-semibold text-slate-700 tabular-nums border-b border-r border-slate-200">
                          {rank ? `#${rank}` : '-'}
                        </td>
                        <td className="px-2 py-2 text-center whitespace-nowrap font-mono font-medium text-slate-700 tabular-nums border-b border-r border-slate-200">
                          {displayRoll || '-'}
                        </td>
                        <td className="px-3 py-2 border-b border-r border-slate-200">
                          <div className="flex items-baseline justify-between gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">
                              {result.studentName}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                              {result.studentId}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-700 border-b border-r border-slate-200">
                          {result.className}
                          {sec ? <span className="text-slate-400">-{sec}</span> : null}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-600 border-b border-r border-slate-200">
                          <span>{result.examName}</span>
                          {totals.failedSubjectCount > 0 && (
                            <span className="ml-2 text-[11px] text-rose-600 font-medium tabular-nums">
                              · {totals.failedSubjectCount} subj low
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums border-b border-r border-slate-200">
                          <span className="font-semibold text-slate-900 font-mono">
                            {result.percentage}%
                          </span>
                          <span className="text-[11px] text-slate-400 ml-1.5 font-mono">
                            ({totals.obtained}{totals.max > 0 ? `/${totals.max}` : ''})
                          </span>
                        </td>
                        <td className={cn('px-3 py-2 text-center font-mono font-semibold border-b border-r border-slate-200', getGradeTextClass(result.grade))}>
                          {result.grade}
                        </td>
                        <td className="px-3 py-2 text-center whitespace-nowrap border-b border-r border-slate-200">
                          {result.status === 'Pass' ? (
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
                        <td className="pl-2 pr-3 py-2 text-right whitespace-nowrap border-b border-slate-200" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setInspectedResult(result)}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                              title="View / Download Statement"
                              aria-label={`View result for ${result.studentName}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {!isStudentOrParent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenModal(result)}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                                  title="Edit Result"
                                  aria-label={`Edit result for ${result.studentName}`}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(result.id)}
                                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Delete Result"
                                  aria-label={`Delete result for ${result.studentName}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredResults.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-6 py-14 text-center border-b border-slate-200">
                        <div className="max-w-xs mx-auto flex flex-col items-center gap-2">
                          <p className="text-sm font-medium text-slate-800">
                            No results found
                          </p>
                          <p className="text-xs text-slate-500">
                            {hasActiveFilters
                              ? 'Try clearing your search or adjusting the section/status filters.'
                              : `Add a result for ${selectedClassFilter} to get started.`}
                          </p>
                          {hasActiveFilters ? (
                            <button
                              type="button"
                              onClick={resetTableFilters}
                              className="mt-2 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
                            >
                              Reset Filters
                            </button>
                          ) : !isStudentOrParent ? (
                            <button
                              type="button"
                              onClick={() => handleOpenModal()}
                              className="mt-2 h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Result</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Quiet Footer */}
            <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                Showing <strong className="font-medium text-slate-700">{filteredResults.length}</strong> of {examCounts.ALL} records
              </span>
              <span className="flex items-center gap-2">
                <span>Pass rate <strong className="font-medium text-slate-700">{passPctDisplay}%</strong></span>
                <span aria-hidden="true">·</span>
                <span>Average <strong className="font-medium text-slate-700">{avgPctDisplay}%</strong></span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Student Result Inspector Drawer (Safe JSX Preview + PDF Download) */}
      <ResultDetailDrawer
        result={inspectedResult}
        schoolName={settings.schoolName || 'School'}
        schoolLogo={settings.logoUrl}
        schoolAddress={settings.address || ''}
        principalSignatureUrl={settings.principalSignatureUrl}
        students={students}
        classRank={inspectedResult ? scopedRankMap.get(inspectedResult.id) : undefined}
        classAveragePct={Number(avgPctDisplay) || 0}
        gradingRules={activeGradingRules}
        isStudentOrParent={isStudentOrParent}
        onClose={() => setInspectedResult(null)}
        onEdit={(r) => handleOpenModal(r)}
        onDelete={(id) => handleDelete(id)}
        onOpenInStudio={(r) => {
          setInspectedResult(null);
          handleOpenDocsStudio([r.id]);
        }}
      />

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-800">
                {editingResult ? 'Edit Result' : 'Add New Result'}
              </h2>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6">
              {!editingResult && (
                <div className="bg-indigo-50/60 border border-indigo-100 p-3.5 rounded-xl">
                  <label className="block text-xs font-bold text-indigo-950 uppercase tracking-wider mb-1">
                    Quick Select Enrolled Student (Auto-fills Proper Series Roll No.)
                  </label>
                  <select
                    className="w-full px-3 py-2 border border-indigo-200 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800"
                    onChange={(e) => {
                      const stId = e.target.value;
                      if (!stId) return;
                      const st = students.find(s => s.id === stId);
                      if (st) {
                        const classMates = (students || []).filter(s => s.class.toLowerCase().trim() === st.class.toLowerCase().trim() && s.status.toLowerCase() !== 'inactive');
                        const seriesList = getStudentsInResultSeries(classMates);
                        const match = seriesList.find(s => s.id === st.id);
                        setFormData(prev => ({
                          ...prev,
                          studentId: st.id,
                          studentName: st.name,
                          className: st.section ? `${st.class} - ${st.section}` : st.class,
                          roll: formatSerialRoll(st.roll) || ''
                        }));
                      }
                    }}
                    defaultValue=""
                  >
                    <option value="">-- Choose student from directory to auto-fill --</option>
                    {(students || []).map(st => (
                      <option key={st.id} value={st.id}>{st.name} ({st.class} {st.section ? `- ${st.section}` : ''})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Student Name</label>
                  <input
                    type="text"
                    value={formData.studentName}
                    onChange={(e) => setFormData({ ...formData, studentName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                    placeholder="e.g., John Doe"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Admission Number</label>
                  <input
                    type="text"
                    value={formData.studentId}
                    onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                    placeholder="e.g., ADM2023001"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Class & Section</label>
                  <input
                    type="text"
                    value={formData.className}
                    onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                    placeholder="e.g., Grade 10 - A"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={formData.roll}
                    onChange={(e) => setFormData({ ...formData, roll: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                    placeholder="e.g., 21"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Exam Name</label>
                  <input
                    type="text"
                    value={formData.examName}
                    onChange={(e) => setFormData({ ...formData, examName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                    placeholder="e.g., Final Examination 2023"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-semibold text-slate-700">Subjects & Marks</label>
                  <button onClick={addSubject} className="text-xs bg-indigo-50 text-indigo-600 px-2 py-1 rounded hover:bg-indigo-100 font-bold">
                    + Add Subject
                  </button>
                </div>
                <div className="space-y-3">
                  {formData.subjects.map((sub, idx) => (
                    <div key={idx} className="flex items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <div className="flex-1">
                        <input
                          type="text"
                          value={sub.subject}
                          onChange={(e) => handleSubjectChange(idx, 'subject', e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                          placeholder="Subject Name"
                        />
                      </div>
                      <div className="w-24">
                        <input
                          type="number"
                          value={sub.maxMarks}
                          onChange={(e) => handleSubjectChange(idx, 'maxMarks', parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                          placeholder="Max"
                        />
                      </div>
                      <div className="w-24">
                        <input
                          type="number"
                          value={sub.obtainedMarks}
                          onChange={(e) => handleSubjectChange(idx, 'obtainedMarks', parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                          placeholder="Obtained"
                        />
                      </div>
                      <button onClick={() => removeSubject(idx)} className="text-rose-500 hover:text-rose-700">
                        <XCircle className="w-5 h-5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Remarks</label>
                <textarea
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                  placeholder="e.g., Excellent performance"
                  rows={2}
                />
              </div>
            </div>

            <div className="p-6 border-t border-slate-200 flex justify-end gap-3 bg-slate-50">
              <button
                onClick={handleCloseModal}
                className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-6 py-2 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition-colors"
              >
                Save Result
              </button>
            </div>

          </motion.div>
        </div>
      )}

      {/* Export Class Wise Result Sheet Modal */}
      {showExportExcelModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col border border-slate-200"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 tracking-tight">Export Class Result Sheet</h2>
                  <p className="text-xs text-slate-500 font-medium">Download complete Excel tabulator sheet with rolls and subject marks</p>
                </div>
              </div>
              <button
                onClick={() => setShowExportExcelModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Select Target Class
                </label>
                <select
                  value={exportExcelClass}
                  onChange={(e) => {
                    setExportExcelClass(e.target.value);
                    setExportExcelSection('ALL');
                  }}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  <option value="ALL">★ All Classes (Multi-sheet Workbook)</option>
                  {uniqueClasses.map(cls => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Selecting &apos;All Classes&apos; exports an organized workbook with a separate tab for each class.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Select Examination
                  </label>
                  <select
                    value={exportExcelExam}
                    onChange={(e) => setExportExcelExam(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    {availableExamsForExport.map(exam => (
                      <option key={exam} value={exam}>{exam} (Single Student Sheet)</option>
                    ))}
                    <option value="CONSOLIDATED">★ Consolidated 4-Exam Sheet (Single Row per Student)</option>
                    <option value="ALL">★ All Exams (Separate Sheet per Exam - Single Student per Tab)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Section Filter
                  </label>
                  <select
                    value={exportExcelSection}
                    onChange={(e) => setExportExcelSection(e.target.value)}
                    disabled={exportExcelClass === 'ALL' || availableSectionsForExport.length === 0}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:opacity-50"
                  >
                    <option value="ALL">All Sections</option>
                    {availableSectionsForExport.map(sec => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status summary card */}
              <div className="bg-emerald-50/70 border border-emerald-150 rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                    {exportPreviewMatchingCount}
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      {exportPreviewMatchingCount} Unique Students Found
                    </h4>
                    <p className="text-[11px] text-emerald-700">
                      Strict single student entry per sheet — no duplicate student records.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 bg-white border border-emerald-200 text-emerald-800 text-[10px] font-black rounded-lg uppercase tracking-wider">
                  Ready (.xlsx)
                </span>
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowExportExcelModal(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleExportClassExcel(exportExcelClass, exportExcelExam, exportExcelSection)}
                disabled={isExportingExcel || exportPreviewMatchingCount === 0}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExportingExcel ? 'Generating Excel...' : 'Download Excel Sheet'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl shadow-xl w-full max-w-[95vw] overflow-hidden flex flex-col h-[90vh]"
          >
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-800">Bulk Import from Excel</h2>
              <p className="text-sm text-slate-500 mt-1">Paste tabular data directly from Excel or type in the grid.</p>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 flex flex-col">
              {/* Auto Populate Class & Exam controls */}
              <div className="mb-4 bg-slate-50 border border-slate-200 p-4 rounded-2xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      <span className="flex h-2 w-2 rounded-full bg-indigo-600 animate-pulse"></span>
                      Class & Exam Wise Auto-Population Panel
                    </h3>
                    <p className="text-xs text-slate-500">
                      Select a class to automatically load all currently enrolled students (Names, Roll Nos, Admission IDs) directly into the spreadsheet below.
                    </p>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-[140px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Select Class</label>
                      <select
                        value={bulkImportClass}
                        onChange={(e) => {
                          setBulkImportClass(e.target.value);
                          setBulkImportSection('ALL');
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        {['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-[130px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Select Section</label>
                      <select
                        value={bulkImportSection}
                        onChange={(e) => setBulkImportSection(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="ALL">All Sections (Grouped Section-Wise)</option>
                        {availableBulkSections.map(s => (
                          <option key={s} value={s}>Section {s}</option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-[170px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Select Exam</label>
                      <select
                        value={bulkImportExam}
                        onChange={(e) => setBulkImportExam(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        {['Unit Test 1', 'Unit Test 2', 'Unit Test 3', 'Unit Test 4', 'Half Yearly Examination', 'Annual Examination', 'Pre-Board Examination', 'Board Examination'].map(ex => (
                          <option key={ex} value={ex}>{ex}</option>
                        ))}
                      </select>
                    </div>

                    <div className="min-w-[190px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Roll No. Series</label>
                      <select
                        value={rollSeriesMode}
                        onChange={(e) => setRollSeriesMode(e.target.value as any)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value="consecutive">Proper Series (1, 2, 3, 4... Section-wise)</option>
                        <option value="preserve_if_numeric">Keep Registered Roll (if set)</option>
                      </select>
                    </div>

                    <button
                      onClick={handlePopulateClassStudents}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:shadow-md flex items-center gap-1.5 self-end"
                    >
                      <Plus className="w-4 h-4 text-indigo-200" />
                      Auto-Populate Students
                    </button>
                  </div>
                </div>
              </div>

              <div className="mb-4 bg-indigo-50 border border-indigo-100 p-4 rounded-xl text-sm text-indigo-900">
                <strong>Guide:</strong> 
                <ul className="list-disc pl-5 mt-1 space-y-0.5 text-xs text-indigo-800">
                  <li>First Row of the sheet is the Header. Use format <code>Subject [Max]</code> (e.g. <code>Hindi [100]</code>) for subject columns.</li>
                  <li>Required fields: <strong>Student Name</strong>, <strong>Admission No</strong>, <strong>Class</strong> and <strong>Exam Name</strong> (Auto-populate fills these automatically).</li>
                  <li><strong>Remarks Column:</strong> If left empty, a professional school-standard remark (Excellent/Very Good/Satisfactory/Needs improvement) will auto-generate based on overall percentage marks!</li>
                </ul>
              </div>

              <div className="mb-4 border border-slate-300 overflow-auto resize-y min-h-[300px] h-[50vh] relative shadow-inner bg-slate-50 rounded-xl">
                <table className="w-full border-collapse">
                  <thead className="sticky top-0 z-30 shadow-md">
                    <tr>
                      <th className="bg-indigo-100/95 backdrop-blur text-indigo-400 text-xs w-10 text-center border-b border-r border-indigo-200 select-none">
                        #
                      </th>
                      {gridData[0].map((cell, ci) => (
                        <th key={`header-${ci}`} className="bg-indigo-100/95 backdrop-blur border-b border-r border-indigo-200 min-w-[150px] relative group p-0 text-left">
                          <input 
                            className="w-full px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/50 focus:relative focus:z-10 transition-shadow m-0 border-0 font-bold bg-transparent text-indigo-900 pr-14 placeholder-indigo-300 text-xs"
                            value={cell}
                            onChange={(e) => updateGridCell(0, ci, e.target.value)}
                            onPaste={(e) => handleGridPaste(e, 0, ci)}
                            placeholder="Header"
                          />
                          
                          {cell?.toLowerCase().trim() === 'class' && (
                            <div className="absolute right-8 top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-6 bg-indigo-200/50 rounded hover:bg-indigo-300/50 transition-colors cursor-pointer text-indigo-700" title="Set Class for All Rows">
                              <select 
                                className="absolute inset-0 opacity-0 cursor-pointer text-xs"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val) {
                                    const newGrid = [...gridData];
                                    for(let i=1; i<newGrid.length; i++) {
                                      newGrid[i][ci] = val;
                                    }
                                    setGridData(newGrid);
                                  }
                                  e.target.value = '';
                                }}
                              >
                                <option value="">Fill Column...</option>
                                {['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(c => <option key={c} value={c}>{c}</option>)}
                              </select>
                              <ChevronDown className="w-4 h-4 pointer-events-none" />
                            </div>
                          )}
                          
                          {cell?.toLowerCase().trim() === 'exam name' && (
                            <div className="absolute right-8 top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-6 bg-indigo-200/50 rounded hover:bg-indigo-300/50 transition-colors cursor-pointer text-indigo-700" title="Set Exam for All Rows">
                              <select 
                                className="absolute inset-0 opacity-0 cursor-pointer text-xs"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val) {
                                    const newGrid = [...gridData];
                                    for(let i=1; i<newGrid.length; i++) {
                                      newGrid[i][ci] = val;
                                    }
                                    setGridData(newGrid);
                                  }
                                  e.target.value = '';
                                }}
                              >
                                <option value="">Fill Column...</option>
                                {['Unit Test 1', 'Unit Test 2', 'Unit Test 3', 'Unit Test 4', 'Half Yearly Examination', 'Annual Examination', 'Pre-Board Examination', 'Board Examination'].map(ex => <option key={ex} value={ex}>{ex}</option>)}
                              </select>
                              <ChevronDown className="w-4 h-4 pointer-events-none" />
                            </div>
                          )}

                          {gridData[0].length > 1 && (
                            <button
                              onClick={async () => {
                                const isConfirmed = await confirm({
                                  title: 'Delete Column',
                                  message: `Are you sure you want to delete column "${cell || ci + 1}"? This will delete all marks entered in this column.`,
                                  variant: 'danger',
                                  confirmLabel: 'Delete Column',
                                  cancelLabel: 'Cancel'
                                });
                                if (isConfirmed) {
                                  const newGrid = gridData.map(r => {
                                    const newRow = [...r];
                                    newRow.splice(ci, 1);
                                    return newRow;
                                  });
                                  setGridData(newGrid);
                                }
                              }}
                              className="absolute right-1 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center justify-center text-rose-500 bg-white shadow-sm rounded-md p-1 hover:bg-rose-50 z-20"
                              title="Delete Column"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {gridData.slice(1).map((row, riOffset) => {
                      const ri = riOffset + 1;
                      return (
                      <tr key={ri}>
                        <td className={cn(
                          "text-xs w-10 text-center border-b border-r border-slate-300 select-none relative group h-full",
                          ri % 2 === 0 ? "bg-slate-100 text-slate-500" : "bg-slate-50 text-slate-400"
                        )}>
                          <span className="group-hover:opacity-0">{ri}</span>
                          {gridData.length > 2 && (
                            <button
                              onClick={() => {
                                const newGrid = [...gridData];
                                newGrid.splice(ri, 1);
                                setGridData(newGrid);
                              }}
                              className="absolute inset-x-1 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center justify-center text-rose-500 bg-rose-50 rounded p-1 hover:bg-rose-100 mx-auto"
                              title="Delete Row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                        {row.map((cell, ci) => {
                          const h = gridData[0][ci]?.toLowerCase().trim() || '';
                          const isStudentField = h.includes('name') || h.includes('admission') || h.includes('id') || h.includes('roll');
                          return (
                          <td key={`${ri}-${ci}`} className="border-b border-r border-slate-300 min-w-[150px] relative group p-0">
                            {h === 'class' ? (
                              <select
                                 className={cn(
                                   "w-full px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/50 focus:relative focus:z-10 transition-colors m-0 border-0 cursor-pointer appearance-none text-xs",
                                   ri % 2 === 0 ? "bg-slate-50/80 text-slate-705 font-bold" : "bg-white text-slate-705 font-bold"
                                 )}
                                 value={cell}
                                 onChange={(e) => updateGridCell(ri, ci, e.target.value)}
                                 onPaste={(e) => handleGridPaste(e, ri, ci)}
                               >
                                 <option value="" disabled>Select Class</option>
                                 {['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(c => <option key={c} value={c}>{c}</option>)}
                                 {!['', 'Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].includes(cell) && cell && (
                                   <option value={cell}>{cell}</option>
                                 )}
                               </select>
                             ) : h === 'exam name' ? (
                              <select
                                className={cn(
                                  "w-full px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/50 focus:relative focus:z-10 transition-colors m-0 border-0 cursor-pointer appearance-none text-xs",
                                  ri % 2 === 0 ? "bg-slate-50/80 text-slate-705 font-medium" : "bg-white text-slate-705 font-medium"
                                )}
                                value={cell}
                                onChange={(e) => updateGridCell(ri, ci, e.target.value)}
                                onPaste={(e) => handleGridPaste(e, ri, ci)}
                              >
                                <option value="" disabled>Select Exam</option>
                                {['Unit Test 1', 'Unit Test 2', 'Unit Test 3', 'Unit Test 4', 'Half Yearly Examination', 'Annual Examination', 'Pre-Board Examination', 'Board Examination'].map(ex => <option key={ex} value={ex}>{ex}</option>)}
                                {!['', 'Unit Test 1', 'Unit Test 2', 'Unit Test 3', 'Unit Test 4', 'Half Yearly Examination', 'Annual Examination', 'Pre-Board Examination', 'Board Examination'].includes(cell) && cell && (
                                  <option value={cell}>{cell}</option>
                                )}
                              </select>
                             ) : (
                              <input 
                                className={cn(
                                  "w-full px-3 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500/50 focus:relative focus:z-10 transition-colors m-0 border-0 text-xs",
                                  isStudentField 
                                    ? "bg-indigo-50/40 font-semibold text-indigo-950" 
                                    : ri % 2 === 0 ? "bg-slate-50/80 text-slate-700 font-medium" : "bg-white text-slate-700 font-medium"
                                )}
                                value={cell}
                                onChange={(e) => updateGridCell(ri, ci, e.target.value)}
                                onPaste={(e) => handleGridPaste(e, ri, ci)}
                                placeholder={isStudentField ? "Auto-Filled" : ""}
                              />
                            )}
                          </td>
                        );
                        })}
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-4 mb-4 bg-slate-50/50 p-3 rounded-2xl border border-slate-150">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setGridData([...gridData, Array(gridData[0].length).fill('')])}
                    className="px-3 py-1.5 text-xs font-bold border border-slate-200 text-slate-750 rounded-xl bg-white hover:bg-slate-50 shadow-xs"
                  >
                    + Add Row
                  </button>
                  <button
                    onClick={() => setGridData(gridData.map(r => [...r, '']))}
                    className="px-3 py-1.5 text-xs font-bold border border-slate-200 text-slate-750 rounded-xl bg-white hover:bg-slate-50 shadow-xs"
                  >
                    + Add Column
                  </button>
                </div>

                <div className="h-4 w-[1px] bg-slate-300 hidden md:block font-bold"></div>

                <div className="flex flex-wrap items-center gap-1.5 bg-indigo-50/50 border border-indigo-100/80 rounded-xl p-1 shrink-0">
                  <span className="text-xs font-bold text-indigo-900 px-2">Quick Add Subject:</span>
                  <select
                    className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 text-slate-700"
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setNewSubjectColName('');
                      } else if (val) {
                        setNewSubjectColName(val);
                      }
                    }}
                    value={['English', 'Mathematics', 'Science', 'Social Studies', 'Assamese', 'Hindi', 'Computer Sci', 'Sanskrit'].includes(newSubjectColName) ? newSubjectColName : 'custom'}
                  >
                    <option value="English">English</option>
                    <option value="Mathematics">Mathematics</option>
                    <option value="Science">Science</option>
                    <option value="Social Studies">Social Studies</option>
                    <option value="Assamese">Assamese</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Computer Sci">Computer</option>
                    <option value="Sanskrit">Sanskrit</option>
                    <option value="custom">-- Custom Name --</option>
                  </select>
                  
                  <input
                    type="text"
                    placeholder="Subject Name"
                    className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 w-32"
                    value={newSubjectColName}
                    onChange={(e) => setNewSubjectColName(e.target.value)}
                  />

                  <div className="text-xs font-bold text-slate-400 select-none">[</div>
                  <input
                    type="number"
                    placeholder="100"
                    className="px-1 py-1 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/20 w-12 font-bold text-center"
                    value={newSubjectColMax || ''}
                    onChange={(e) => setNewSubjectColMax(Number(e.target.value) || 0)}
                  />
                  <div className="text-xs font-bold text-slate-400 select-none">]</div>

                  <button
                    onClick={() => {
                      const finalName = newSubjectColName.trim();
                      if (!finalName) {
                        alert('Please enter or select a subject name');
                        return;
                      }
                      addSubjectColumn(finalName, newSubjectColMax || 100);
                    }}
                    className="px-3 py-1 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs"
                  >
                    + Add Subject Column
                  </button>
                </div>

                <div className="flex-1"></div>
                <button
                  onClick={async () => {
                    const isConfirmed = await confirm({
                      title: 'Clear Grid Data',
                      message: 'Are you sure you want to clear all rows and columns in the entry grid? You will lose any unsaved data.',
                      variant: 'danger',
                      confirmLabel: 'Clear All',
                      cancelLabel: 'Cancel'
                    });
                    if (isConfirmed) {
                      setGridData(initialGrid());
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors shrink-0"
                >
                  Clear Grid
                </button>
              </div>

              {parseError && (
                <div className="p-4 bg-rose-50 text-rose-600 rounded-xl text-sm font-medium border border-rose-200 mb-4 flex items-center gap-2">
                  <XCircle className="w-5 h-5 flex-shrink-0" /> {parseError}
                </div>
              )}

              {parsedPreview.length > 0 && (
                <div>
                  <h3 className="font-bold text-slate-700 mb-3 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    Preview ({parsedPreview.length} valid records)
                  </h3>
                  <div className="overflow-auto border border-slate-200 rounded-xl max-h-[400px] relative">
                    <table className="w-full text-left text-sm text-slate-600 whitespace-nowrap border-collapse">
                      <thead className="bg-slate-50/95 backdrop-blur text-slate-500 font-semibold border-b border-slate-200 sticky top-0 z-10 shadow-sm">
                        <tr>
                          <th className="px-4 py-3">Student Name</th>
                          <th className="px-4 py-3">Adm No</th>
                          <th className="px-4 py-3">Class & Exam</th>
                          <th className="px-4 py-3">Subjects</th>
                          <th className="px-4 py-3 text-center">Score %</th>
                          <th className="px-4 py-3 text-center">Grade/Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedPreview.map((preview, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-semibold text-slate-800">{preview.studentName}</td>
                            <td className="px-4 py-3 text-xs">{preview.studentId}</td>
                            <td className="px-4 py-3 text-xs">{preview.className}<br/><span className="text-slate-400">{preview.examName}</span></td>
                            <td className="px-4 py-3 text-xs max-w-xs truncate" title={preview.subjects.map(s => `${s.subject}: ${s.obtainedMarks}/${s.maxMarks}`).join(', ')}>
                              {preview.subjects.length} subjects
                            </td>
                            <td className="px-4 py-3 text-center font-bold text-slate-800">{preview.percentage}%</td>
                            <td className="px-4 py-3 text-center">
                              <span className={`px-2 py-0.5 rounded text-xs font-bold ${preview.status === 'Pass' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                                {preview.grade} • {preview.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-slate-200 flex justify-end gap-3 bg-slate-50">
              <button
                onClick={() => { setShowBulkModal(false); setGridData(initialGrid()); }}
                className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleBulkImport}
                disabled={parsedPreview.length === 0}
                className="px-6 py-2 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Import Data
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Public Results Restrictions Modal */}
      {showRestrictionModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col border border-slate-200"
          >
            <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-500" />
                  Public Portal Controls
                </h2>
                <p className="text-xs text-slate-500 mt-1">Restrict or enable public viewing of results class-wise.</p>
              </div>
              <button
                onClick={() => setShowRestrictionModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg p-2 rounded-full hover:bg-slate-100 transition-all outline-none"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
              <div className="text-xs text-slate-600 bg-amber-50 border border-amber-200 p-3 rounded-2xl leading-relaxed flex items-start gap-2.5">
                <span className="text-amber-500 text-sm">⚠️</span>
                <span>
                  <strong>Locked/restricted</strong> classes will be completely hidden from public queries on the public results portal. Use this when exam compilation is in progress or to secure marks.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                {uniqueClasses.map((cl) => {
                  const isRestricted = (settings?.restrictedResultClasses || []).includes(cl);
                  return (
                    <button
                      key={cl}
                      disabled={isUpdatingRestriction}
                      onClick={() => toggleClassRestriction(cl)}
                      className={cn(
                        "flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all relative group select-none cursor-pointer",
                        isRestricted
                          ? "border-rose-200 bg-rose-50/40 text-rose-850 shadow-xs hover:bg-rose-50 hover:border-rose-300"
                          : "border-emerald-200 bg-emerald-50/30 text-emerald-900 shadow-xs hover:bg-emerald-50/60 hover:border-emerald-300"
                      )}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-extrabold uppercase tracking-wide">
                          {cl}
                        </span>
                        <span className={cn(
                          "text-[10px] font-bold tracking-widest uppercase",
                          isRestricted ? "text-rose-600" : "text-emerald-705"
                        )}>
                          {isRestricted ? "LOCKED (PRIVATE)" : "PUBLISHED (PUBLIC)"}
                        </span>
                      </div>
                      <div className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center transition-transform group-hover:scale-105",
                        isRestricted ? "bg-rose-100/80 text-rose-600" : "bg-emerald-100 text-emerald-600"
                      )}>
                        {isRestricted ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              {isUpdatingRestriction ? (
                <span className="text-xs text-indigo-650 font-bold animate-pulse flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></span>
                  Updating settings...
                </span>
              ) : (
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Changes auto-saved instantly
                </span>
              )}
              <button
                onClick={() => setShowRestrictionModal(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm rounded-xl transition-all shadow-sm cursor-pointer"
              >
                Close Controls
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Super Admin Bulk Marksheet Downloader Modal */}
      {showBulkDownloadModal && (() => {
        const rawBulkStudents = (students || []).filter(s =>
          s.class.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
          s.active !== false &&
          (bulkDownloadSection === 'ALL' || (s.section || '').trim().toLowerCase() === bulkDownloadSection.trim().toLowerCase())
        );
        // Ensure bulk downloaded marksheet PDF is ordered and numbered in proper roll series section-wise
        const bulkStudents = getStudentsInResultSeries(rawBulkStudents, 'preserve_if_numeric', bulkDownloadSection);

        const handleBulkDownloadPDF = async () => {
          setBulkIsGenerating(true);
          setBulkProgressPercent(10);
          
          await new Promise(resolve => setTimeout(resolve, 600));
          setBulkProgressPercent(35);

          const element = document.getElementById('bulk-report-cards-printable-area');
          if (!element) {
            setBulkIsGenerating(false);
            alert("Error: Render canvas element was not found in page DOM.");
            return;
          }
          
          setBulkProgressPercent(65);
          await new Promise(resolve => setTimeout(resolve, 400));
          setBulkProgressPercent(85);

          const secPart = bulkDownloadSection !== 'ALL' ? `_Sec_${bulkDownloadSection}` : '_All_Sections';
          const typePart = bulkDownloadType === 'consolidated' ? 'Consolidated_Annual' : `${bulkDownloadExam.replace(/\s+/g, '_')}`;
          const opt = {
            margin:       0.3,
            filename:    `${bulkDownloadClass.replace(/\s+/g, '_')}${secPart}_Bulk_Marksheets_${typePart}.pdf`,
            image:        { type: 'jpeg' as const, quality: 0.98 },
            html2canvas:  { scale: 2, useCORS: true },
            jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' as const }
          };

          try {
            await html2pdf().from(element).set(opt).save();
            setBulkProgressPercent(100);
            setTimeout(() => {
              setBulkIsGenerating(false);
              setShowBulkDownloadModal(false);
            }, 600);
          } catch (err) {
            console.error("Bulk download pdf generation failed", err);
            alert("PDF compiling error occurred. Check browser logs or retry.");
            setBulkIsGenerating(false);
          }
        };

        const totalWeights = bulkDownloadWeights.ut1 + bulkDownloadWeights.ut2 + bulkDownloadWeights.hy + bulkDownloadWeights.annual;

        return (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col border border-slate-200"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-gradient-to-br from-indigo-500 to-indigo-600 text-white rounded-2xl shadow-md">
                    <Download className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-800 tracking-tight">Super Admin Bulk Downloader</h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-medium">Download combined high-fidelity student marksheets in one-click.</p>
                  </div>
                </div>
                <button
                  disabled={bulkIsGenerating}
                  onClick={() => setShowBulkDownloadModal(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold text-lg p-2 rounded-full hover:bg-slate-100 transition-all outline-none disabled:opacity-30"
                >
                  ✕
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                {/* Loader Overlay */}
                {bulkIsGenerating && (
                  <div className="absolute inset-0 bg-white/95 backdrop-blur-md z-50 flex flex-col items-center justify-center p-8 select-none">
                    <div className="w-full max-w-sm space-y-6 text-center animate-pulse">
                      <div className="inline-flex relative items-center justify-center p-5 bg-indigo-50 text-indigo-600 rounded-full mb-2">
                        <div className="absolute inset-0 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                        <FileSpreadsheet className="w-8 h-8" />
                      </div>
                      
                      <div className="space-y-2">
                        <h4 className="text-base font-black text-slate-800">Compiling Report Sheet Data</h4>
                        <p className="text-xs text-slate-500 max-w-xs mx-auto">
                          Processing {bulkStudents.length} candidates, compiling score grids and embedding QR security seals...
                        </p>
                      </div>

                      {/* Cool progress bar */}
                      <div className="space-y-1">
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                            style={{ width: `${bulkProgressPercent}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] font-bold text-slate-450 uppercase tracking-widest pt-1">
                          <span>Progress Status</span>
                          <span>{bulkProgressPercent}%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Form Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Select Class */}
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 tracking-wider uppercase mb-1.5">Selected Cohort Class</label>
                    <select
                      value={bulkDownloadClass}
                      onChange={(e) => {
                        setBulkDownloadClass(e.target.value);
                        setBulkDownloadSection('ALL');
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-slate-850 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                    >
                      {uniqueClasses.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* Select Section */}
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 tracking-wider uppercase mb-1.5">Selected Section</label>
                    <select
                      value={bulkDownloadSection}
                      onChange={(e) => setBulkDownloadSection(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-slate-850 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                    >
                      <option value="ALL">All Sections (Section-Wise Series)</option>
                      {availableBulkDownloadSections.map(s => (
                        <option key={s} value={s}>Section {s}</option>
                      ))}
                    </select>
                  </div>

                  {/* Select Report Card Type */}
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 tracking-wider uppercase mb-1.5">Marksheet Blueprint</label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-150 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setBulkDownloadType('consolidated')}
                        className={cn(
                          "py-2 text-[10px] font-black tracking-wider uppercase rounded-lg transition-all",
                          bulkDownloadType === 'consolidated'
                            ? "bg-white text-indigo-700 shadow-xs border border-slate-200"
                            : "text-slate-500 hover:text-slate-800"
                        )}
                      >
                        Consolidated Annual
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkDownloadType('single')}
                        className={cn(
                          "py-2 text-[10px] font-black tracking-wider uppercase rounded-lg transition-all",
                          bulkDownloadType === 'single'
                            ? "bg-white text-indigo-700 shadow-xs border border-slate-200"
                            : "text-slate-500 hover:text-slate-800"
                        )}
                      >
                        Single Exam Only
                      </button>
                    </div>
                  </div>
                </div>

                {/* Conditional customizer options */}
                {bulkDownloadType === 'single' ? (
                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-1.5">
                    <label className="block text-[10px] font-black text-indigo-600 tracking-wider uppercase">Select Exam Target</label>
                    <select
                      value={bulkDownloadExam}
                      onChange={(e) => setBulkDownloadExam(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                    >
                      {['Unit Test 1', 'Unit Test 2', 'Unit Test 3', 'Unit Test 4', 'Half Yearly Examination', 'Annual Examination', 'Pre-Board Examination', 'Board Examination'].map(ex => (
                        <option key={ex} value={ex}>{ex}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400 font-bold mt-1 leading-relaxed">
                      This compiles independent scores directly as entered by standard school subject rules for this single exam event.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between border-b border-indigo-100/50 pb-2">
                      <span className="text-[10px] font-black text-indigo-700 tracking-wider uppercase">Annual Weight Configurations</span>
                      <span className={cn(
                        "text-[10px] font-bold px-2 py-0.5 rounded",
                        totalWeights === 100 ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800 animate-pulse"
                      )}>
                        Cumulative: {totalWeights}% {totalWeights !== 100 && "(Sum must be 100%)"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-black mb-1">UT-1 (%)</label>
                        <input
                          type="number"
                          value={bulkDownloadWeights.ut1}
                          onChange={(e) => setBulkDownloadWeights({ ...bulkDownloadWeights, ut1: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full py-1.5 bg-white border border-slate-200 text-center rounded-xl text-xs font-bold text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-black mb-1">UT-2 (%)</label>
                        <input
                          type="number"
                          value={bulkDownloadWeights.ut2}
                          onChange={(e) => setBulkDownloadWeights({ ...bulkDownloadWeights, ut2: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full py-1.5 bg-white border border-slate-200 text-center rounded-xl text-xs font-bold text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-black mb-1">Term 1 / HY (%)</label>
                        <input
                          type="number"
                          value={bulkDownloadWeights.hy}
                          onChange={(e) => setBulkDownloadWeights({ ...bulkDownloadWeights, hy: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full py-1.5 bg-white border border-slate-200 text-center rounded-xl text-xs font-bold text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-black mb-1">Term 2 / AE (%)</label>
                        <input
                          type="number"
                          value={bulkDownloadWeights.annual}
                          onChange={(e) => setBulkDownloadWeights({ ...bulkDownloadWeights, annual: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full py-1.5 bg-white border border-slate-200 text-center rounded-xl text-xs font-bold text-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Active Student List Summary */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs text-slate-700 font-bold uppercase tracking-wider">Cohort Information</p>
                    <p className="text-xl font-black text-slate-900 tracking-tight">
                      {bulkStudents.length} Active Candidates
                    </p>
                    <p className="text-[10px] text-slate-400 font-semibold uppercase">
                      Class: <strong className="text-slate-650">{bulkDownloadClass}</strong> • State: Active
                    </p>
                  </div>
                  <div className="flex -space-x-2.5 overflow-hidden">
                    {bulkStudents.slice(0, 5).map((st, i) => (
                      <img
                        key={st.id}
                        className="inline-block h-8 w-8 rounded-full ring-2 ring-white bg-slate-50 border border-slate-200"
                        src={st.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${st.name}`}
                        alt="avatar"
                      />
                    ))}
                    {bulkStudents.length > 5 && (
                      <span className="flex items-center justify-center h-8 w-8 rounded-full ring-2 ring-white bg-indigo-100 text-[10px] font-black text-indigo-700">
                        +{bulkStudents.length - 5}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest">
                  Secure PDF Verification SEAL Included
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setShowBulkDownloadModal(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-100 text-slate-600 font-black text-xs rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={bulkStudents.length === 0 || (bulkDownloadType === 'consolidated' && totalWeights !== 100)}
                    onClick={handleBulkDownloadPDF}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {bulkStudents.length} Marksheets</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        );
      })()}

      {/* HIDDEN OFFSCREEN RENDER CANVAS FOR COMBINED PDF EXPORT */}
      {showBulkDownloadModal && (() => {
        const rawBulkStudents = (students || []).filter(s =>
          s.class.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
          s.active !== false &&
          (bulkDownloadSection === 'ALL' || (s.section || '').trim().toLowerCase() === bulkDownloadSection.trim().toLowerCase())
        );
        const bulkStudents = getStudentsInResultSeries(rawBulkStudents, 'preserve_if_numeric', bulkDownloadSection);

        return (
          <div 
            id="bulk-report-cards-printable-area" 
            className="absolute opacity-0 pointer-events-none" 
            style={{ left: '-9999px', top: '-9999px', width: '794px' }} // Standard paper printable pixel width (A4/Letter width)
          >
            {bulkStudents.map((st, sIdx) => {
              // 1. Calculations inside map
              const u1Res = results.find(r => 
                r.studentId === st.id && 
                r.className?.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
                (r.examName?.toLowerCase().trim().includes('unit test 1') || r.examName?.toLowerCase().trim().includes('ut 1') || r.examName?.toLowerCase().trim().includes('ut-1') || r.examName === 'ut1')
              );
              const u2Res = results.find(r => 
                r.studentId === st.id && 
                r.className?.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
                (r.examName?.toLowerCase().trim().includes('unit test 2') || r.examName?.toLowerCase().trim().includes('ut 2') || r.examName?.toLowerCase().trim().includes('ut-2') || r.examName === 'ut2')
              );
              const hRes = results.find(r => 
                r.studentId === st.id && 
                r.className?.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
                (r.examName?.toLowerCase().trim().includes('half yearly') || r.examName?.toLowerCase().trim().includes('half') || r.examName?.toLowerCase().trim().includes('mid') || r.examName?.toLowerCase().trim().includes('term 1'))
              );
              const aRes = results.find(r => 
                r.studentId === st.id && 
                r.className?.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
                (r.examName?.toLowerCase().trim().includes('annual') || r.examName?.toLowerCase().trim().includes('final') || r.examName?.toLowerCase().trim().includes('term 2') || r.examName?.toLowerCase().trim().includes('board'))
              );

              // Standard single exam result lookup
              const singleRes = results.find(r =>
                r.studentId === st.id &&
                r.className?.toLowerCase().trim() === bulkDownloadClass.toLowerCase().trim() &&
                r.examName?.toLowerCase().trim() === bulkDownloadExam.toLowerCase().trim()
              );

              // Gather unique subjects list
              const subjectSet = new Set<string>();
              if (bulkDownloadType === 'consolidated') {
                [u1Res, u2Res, hRes, aRes].forEach(r => {
                  r?.subjects.forEach(sub => {
                    if (sub.subject.trim()) subjectSet.add(sub.subject.trim());
                  });
                });
              } else {
                singleRes?.subjects.forEach(sub => {
                  if (sub.subject.trim()) subjectSet.add(sub.subject.trim());
                });
              }

              const cardSubs = Array.from(subjectSet);
              if (cardSubs.length === 0) {
                ['English', 'Mathematics', 'Science', 'Social Studies'].forEach(s => subjectSet.add(s));
              }
              const finalSubjects = Array.from(subjectSet);

              // Compile rows & compute percentage
              let scoreSum = 0;
              let activeCount = 0;

              const rows = finalSubjects.map(subName => {
                if (bulkDownloadType === 'consolidated') {
                  const sUt1 = u1Res?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sUt2 = u2Res?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sHy = hRes?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sAnnual = aRes?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());

                  const maxMarks = sAnnual?.maxMarks || sHy?.maxMarks || sUt1?.maxMarks || sUt2?.maxMarks || 100;

                  const pctUt1 = sUt1 ? (sUt1.obtainedMarks / sUt1.maxMarks) * 100 : null;
                  const pctUt2 = sUt2 ? (sUt2.obtainedMarks / sUt2.maxMarks) * 100 : null;
                  const pctHy = sHy ? (sHy.obtainedMarks / sHy.maxMarks) * 100 : null;
                  const pctAnnual = sAnnual ? (sAnnual.obtainedMarks / sAnnual.maxMarks) * 100 : null;

                  let sumW = 0;
                  let valPct = 0;

                  if (pctUt1 !== null) {
                    valPct += pctUt1 * bulkDownloadWeights.ut1;
                    sumW += bulkDownloadWeights.ut1;
                  }
                  if (pctUt2 !== null) {
                    valPct += pctUt2 * bulkDownloadWeights.ut2;
                    sumW += bulkDownloadWeights.ut2;
                  }
                  if (pctHy !== null) {
                    valPct += pctHy * bulkDownloadWeights.hy;
                    sumW += bulkDownloadWeights.hy;
                  }
                  if (pctAnnual !== null) {
                    valPct += pctAnnual * bulkDownloadWeights.annual;
                    sumW += bulkDownloadWeights.annual;
                  }

                  const weightedSubPct = sumW > 0 ? (valPct / sumW) : null;
                  const scoreObtained = weightedSubPct !== null ? Number(((weightedSubPct / 100) * maxMarks).toFixed(1)) : null;

                  if (weightedSubPct !== null) {
                    scoreSum += weightedSubPct;
                    activeCount++;
                  }

                  return {
                    name: subName,
                    maxMarks,
                    ut1: sUt1 ? `${sUt1.obtainedMarks}/${sUt1.maxMarks}` : '—',
                    ut2: sUt2 ? `${sUt2.obtainedMarks}/${sUt2.maxMarks}` : '—',
                    hy: sHy ? `${sHy.obtainedMarks}/${sHy.maxMarks}` : '—',
                    annual: sAnnual ? `${sAnnual.obtainedMarks}/${sAnnual.maxMarks}` : '—',
                    repr: scoreObtained !== null ? `${scoreObtained}/${maxMarks}` : '—',
                    grade: weightedSubPct !== null ? getGradeForPercentage(weightedSubPct) : '—'
                  };
                } else {
                  // Single exam logic
                  const sSub = singleRes?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const maxMarks = sSub?.maxMarks || 100;
                  const earned = sSub ? sSub.obtainedMarks : null;
                  const pct = sSub ? (sSub.obtainedMarks / sSub.maxMarks) * 100 : null;

                  if (pct !== null) {
                    scoreSum += pct;
                    activeCount++;
                  }

                  return {
                    name: subName,
                    maxMarks,
                    repr: earned !== null ? `${earned}/${maxMarks}` : '—',
                    grade: pct !== null ? getGradeForPercentage(pct) : '—'
                  };
                }
              });

              const cPercentage = activeCount > 0 ? Number((scoreSum / activeCount).toFixed(2)) : null;
              const overallGrade = cPercentage !== null ? getGradeForPercentage(cPercentage) : 'N/A';
              const overallStatus = cPercentage !== null ? (cPercentage >= 40 ? 'PASS' : 'FAIL') : 'DRAFT';

              let teacherComment = "Academic results compilation is currently raw/draft.";
              if (cPercentage !== null) {
                if (cPercentage >= 90) teacherComment = "Excellent academic year! Showing extreme brilliance and leading the cohort inside core assemblies.";
                else if (cPercentage >= 80) teacherComment = "Outstanding achievement. Very attentive, consistent with homework submissions and respectful.";
                else if (cPercentage >= 70) teacherComment = "Satisfactory work with steady academic improvements. Extremely creative mind.";
                else if (cPercentage >= 55) teacherComment = "Progress has been steady. Needs supplementary guidance on advanced critical problem solving.";
                else teacherComment = "Candidate needs rigorous, systematic improvement plan and parental engagement meetings.";
              }

              const qrPayload = `ID:${st.id}|NAME:${st.name}|CLASS:${st.class}|TYPE:${bulkDownloadType}|SCORE:${cPercentage?.toFixed(1) || 'N/A'}`;

              return (
                <div 
                  key={st.id} 
                  className="bg-white p-12 border-b border-slate-300"
                  style={{ pageBreakAfter: sIdx < bulkStudents.length - 1 ? 'always' : 'auto' }}
                >
                  {/* School Badge Header */}
                  <div className="text-center border-b border-indigo-200 pb-5 mb-5">
                    <h2 className="text-2xl font-black text-indigo-950 tracking-wider uppercase">BHOGAMUR JATIYA VIDYA NIKETON</h2>
                    <p className="text-[12px] text-slate-500 font-extrabold uppercase tracking-widest mt-0.5 leading-none">ESTD. 2004 • GORESWAR, ASSAM</p>
                    <p className="text-[12px] text-slate-500 font-semibold mt-1">Under Shishu Shiksha Samiti, Assam (Affiliated to Vidya Bharati)</p>
                    <div className="inline-block bg-indigo-50 border border-indigo-150 text-indigo-900 font-black text-[12px] uppercase tracking-widest px-5 py-1.5 rounded-full mt-3.5 shadow-xs">
                      {bulkDownloadType === 'consolidated' ? "Consolidated Annual Report Card" : `${bulkDownloadExam}`}
                    </div>
                  </div>

                  {/* Student bio details */}
                  <div className="grid grid-cols-4 gap-4 text-xs font-semibold py-4 border border-slate-200 rounded-2xl bg-slate-50/50 p-5 mb-6">
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-0.5">Student Name</p>
                      <p className="text-slate-800 font-black uppercase">{st.name}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-0.5">Admission ID</p>
                      <p className="text-slate-800 font-mono">{st.id}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-0.5">Class / Sec</p>
                      <p className="text-slate-800">{st.section ? `${st.class} - ${st.section}` : st.class}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-0.5">Roll No</p>
                      <p className="text-slate-800 font-black">{formatSerialRoll(st.roll) || formatSerialRoll(st.resultRoll) || '-'}</p>
                    </div>
                  </div>

                  {/* Subject table */}
                  {bulkDownloadType === 'consolidated' ? (
                    <table className="w-full text-xs font-semibold border border-slate-300 rounded-xl overflow-hidden mb-6">
                      <thead>
                        <tr className="bg-indigo-950 text-white font-black text-[11px] text-left">
                          <th className="px-3.5 py-3 border border-indigo-800 w-[180px]">Subject Item</th>
                          <th className="px-3 py-3 border border-indigo-800 text-center">UT1 ({bulkDownloadWeights.ut1}%)</th>
                          <th className="px-3 py-3 border border-indigo-800 text-center">UT2 ({bulkDownloadWeights.ut2}%)</th>
                          <th className="px-3 py-3 border border-indigo-800 text-center">HY ({bulkDownloadWeights.hy}%)</th>
                          <th className="px-3 py-3 border border-indigo-800 text-center">Annual ({bulkDownloadWeights.annual}%)</th>
                          <th className="px-3.5 py-3 border border-indigo-900 text-center bg-indigo-900 text-indigo-250">Weighted Total</th>
                          <th className="px-3 py-3 border border-indigo-800 text-center">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {rows.map((row, rIdx) => (
                          <tr key={rIdx} className={cn(rIdx % 2 === 0 ? "bg-white" : "bg-slate-50/50")}>
                            <td className="px-3.5 py-2.5 border border-slate-300 font-bold text-slate-800">{row.name}</td>
                            <td className="px-3 py-2.5 border border-slate-300 text-center text-slate-600">{(row as any).ut1}</td>
                            <td className="px-3 py-2.5 border border-slate-300 text-center text-slate-600">{(row as any).ut2}</td>
                            <td className="px-3 py-2.5 border border-slate-300 text-center text-slate-600">{(row as any).hy}</td>
                            <td className="px-3 py-2.5 border border-slate-300 text-center text-slate-600">{(row as any).annual}</td>
                            <td className="px-3.5 py-2.5 border border-indigo-200 text-center font-extrabold text-indigo-955 bg-indigo-50/30">{row.repr}</td>
                            <td className="px-3 py-2.5 border border-slate-300 text-center font-extrabold text-slate-800">{row.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-xs font-semibold border border-slate-300 rounded-xl overflow-hidden mb-6">
                      <thead>
                        <tr className="bg-indigo-950 text-white font-black text-[11px] text-left">
                          <th className="px-4 py-3 border border-indigo-800">Subject Name</th>
                          <th className="px-4 py-3 border border-indigo-800 text-center">Marks Obtained / Max Marks</th>
                          <th className="px-4 py-3 border border-indigo-800 text-center">Letter Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {rows.map((row, rIdx) => (
                          <tr key={rIdx} className={cn(rIdx % 2 === 0 ? "bg-white" : "bg-slate-50/50")}>
                            <td className="px-4 py-3 border border-slate-300 font-bold text-slate-800">{row.name}</td>
                            <td className="px-4 py-3 border border-slate-300 text-center font-extrabold text-indigo-950">{row.repr}</td>
                            <td className="px-4 py-3 border border-slate-300 text-center font-extrabold text-slate-800">{row.grade}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {/* Summary card grids */}
                  <div className="grid grid-cols-2 gap-5 mb-8">
                    <div className="space-y-2.5 text-xs font-bold font-semibold">
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-450 uppercase uppercase">Weighted Percentage</span>
                        <span className="text-slate-900 font-black">{cPercentage !== null ? `${cPercentage}%` : 'N/A'}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-450 uppercase">Scholastic Grade</span>
                        <span className="text-slate-950 font-black text-indigo-650">{overallGrade}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-slate-450 uppercase">Outcome Status</span>
                        <span className={cn("text-[10px] uppercase font-black px-2 py-0.5 rounded", overallStatus === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}>
                          {overallStatus}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-450 uppercase">Annual Session attendance</span>
                        <span className="text-slate-900">188 / 206 Days (91.2%)</span>
                      </div>
                    </div>

                    <div className="bg-slate-50/80 p-4 border border-slate-200 rounded-2xl flex flex-col justify-between">
                      <div>
                        <h4 className="text-[9px] font-black text-slate-450 uppercase tracking-widest mb-1">Teacher Remarks</h4>
                        <p className="text-xs text-slate-700 italic leading-relaxed">
                          {teacherComment}
                        </p>
                      </div>
                      <p className="text-[9px] text-slate-400 font-bold text-right pt-2 border-t border-slate-100/50 mt-2">Date: {new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    </div>
                  </div>

                  {/* Bottom secure validations & Signatures */}
                  <div className="grid grid-cols-4 gap-4 text-center text-[10px] font-bold text-slate-500 mt-10 pt-6 border-t border-slate-200">
                    <div className="flex flex-col justify-end">
                      <p className="border-t border-slate-300 inline-block px-2 pt-1 text-slate-600 uppercase tracking-wider">Class Teacher</p>
                    </div>
                    <div className="flex flex-col justify-end">
                      <p className="border-t border-slate-300 inline-block px-2 pt-1 text-slate-600 uppercase tracking-wider">Parent / Guardian</p>
                    </div>
                    <div className="flex flex-col items-center justify-center p-2 border border-dashed border-slate-250 bg-slate-50 rounded-xl">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=85x85&color=1e293b&data=${encodeURIComponent(qrPayload)}`}
                        alt="Verification QR"
                        className="w-12 h-12 bg-white p-1 rounded border border-slate-200"
                        referrerPolicy="no-referrer"
                      />
                      <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest mt-1">Verify Digitally</span>
                    </div>
                    <div className="flex flex-col justify-end">
                      <p className="border-t border-slate-300 inline-block px-2 pt-1 text-slate-600 uppercase tracking-wider">Principal Seal</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* NEW: Integrated 4-Exam Consolidated Studio Modal */}
      {showConsolidatedStudio && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-indigo-900 text-white flex items-center justify-between shadow-md">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-800/60 rounded-xl text-indigo-200">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">Consolidated 4-Exam Studio</h2>
                  <p className="text-xs text-indigo-200 font-medium">Class progress compilation, bulk 4-exam entry & dynamic report card generator</p>
                </div>
              </div>
              <button
                onClick={() => setShowConsolidatedStudio(false)}
                className="p-1.5 hover:bg-white/15 rounded-full transition-colors font-bold text-white text-md outline-none"
              >
                ✕
              </button>
            </div>

            {/* Top Controls Bar */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                {/* Select Class */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Class:</span>
                  <select
                    value={consolidatedClass}
                    onChange={(e) => {
                      setConsolidatedClass(e.target.value);
                      setConsolidatedSection('ALL');
                      setSelectedConsolStudentId('');
                    }}
                    className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500/20"
                  >
                    {['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Select Section */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Section:</span>
                  <select
                    value={consolidatedSection}
                    onChange={(e) => {
                      setConsolidatedSection(e.target.value);
                      setSelectedConsolStudentId('');
                    }}
                    className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:ring-1 focus:ring-indigo-500/20"
                  >
                    <option value="ALL">All Sections (Section-Wise Series)</option>
                    {availableConsolidatedSections.map(s => (
                      <option key={s} value={s}>Section {s}</option>
                    ))}
                  </select>
                </div>

                {/* Tab selectors */}
                <div className="h-5 w-[1px] bg-slate-300"></div>

                <div className="flex bg-slate-200/60 p-1 rounded-xl">
                  <button
                    onClick={() => setActiveStudioTab('dashboard')}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      activeStudioTab === 'dashboard' ? "bg-white text-indigo-900 shadow-xs animate-none" : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    🏆 Progress Dashboard
                  </button>
                  <button
                    onClick={() => {
                      setActiveStudioTab('entry');
                      pullEntryData();
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      activeStudioTab === 'entry' ? "bg-white text-indigo-900 shadow-xs animate-none" : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    📝 4-Exam Quick Entry
                  </button>
                  <button
                    onClick={() => {
                      setActiveStudioTab('reportcard');
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      activeStudioTab === 'reportcard' ? "bg-white text-indigo-900 shadow-xs animate-none" : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    🖨️ Consolidated Report Card
                  </button>
                </div>
              </div>

              {/* Configure Weightages */}
              <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-100 px-3 py-1.5 rounded-xl">
                <span className="text-[11px] font-bold text-indigo-955 uppercase tracking-wider">Exam Weights:</span>
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-indigo-500">UT1:</span>
                    <input
                      type="number"
                      className="w-8 py-0.5 bg-white border border-indigo-200 text-center rounded text-xs font-bold"
                      value={consolidatedWeights.ut1}
                      onChange={(e) => setConsolidatedWeights({ ...consolidatedWeights, ut1: Math.max(0, Number(e.target.value) || 0) })}
                    />%
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-indigo-500">UT2:</span>
                    <input
                      type="number"
                      className="w-8 py-0.5 bg-white border border-indigo-200 text-center rounded text-xs font-bold"
                      value={consolidatedWeights.ut2}
                      onChange={(e) => setConsolidatedWeights({ ...consolidatedWeights, ut2: Math.max(0, Number(e.target.value) || 0) })}
                    />%
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-indigo-500">Term-1(HY):</span>
                    <input
                      type="number"
                      className="w-9 py-0.5 bg-white border border-indigo-200 text-center rounded text-xs font-bold"
                      value={consolidatedWeights.hy}
                      onChange={(e) => setConsolidatedWeights({ ...consolidatedWeights, hy: Math.max(0, Number(e.target.value) || 0) })}
                    />%
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-indigo-500">Final(AE):</span>
                    <input
                      type="number"
                      className="w-9 py-0.5 bg-white border border-indigo-200 text-center rounded text-xs font-bold"
                      value={consolidatedWeights.annual}
                      onChange={(e) => setConsolidatedWeights({ ...consolidatedWeights, annual: Math.max(0, Number(e.target.value) || 0) })}
                    />%
                  </div>
                </div>
                {consolidatedWeights.ut1 + consolidatedWeights.ut2 + consolidatedWeights.hy + consolidatedWeights.annual !== 100 && (
                  <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded animate-pulse">
                    Sum ≠ 100%
                  </span>
                )}
              </div>
            </div>

            {/* Modal Body Area */}
            <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
              {/* Tab 1: PROGRESS DASHBOARD */}
              {activeStudioTab === 'dashboard' && (() => {
                const rawClassStudents = (students || []).filter(s => 
                  s.class.toLowerCase().trim() === consolidatedClass.toLowerCase().trim() &&
                  s.status.toLowerCase() !== 'inactive' &&
                  (consolidatedSection === 'ALL' || (s.section || '').trim().toLowerCase() === consolidatedSection.trim().toLowerCase())
                );
                const classStudents = getStudentsInResultSeries(rawClassStudents, 'preserve_if_numeric', consolidatedSection);

                // Compute student stats
                const processedStudents = classStudents.map(st => {
                  const ut1Res = getExamResultForStudent(st.id, 'ut1');
                  const ut2Res = getExamResultForStudent(st.id, 'ut2');
                  const hyRes = getExamResultForStudent(st.id, 'hy');
                  const annualRes = getExamResultForStudent(st.id, 'annual');

                  // Let's compute weighted average of their total percentages
                  let sumWeights = 0;
                  let sumMarks = 0;

                  if (ut1Res) {
                    sumMarks += ut1Res.percentage * consolidatedWeights.ut1;
                    sumWeights += consolidatedWeights.ut1;
                  }
                  if (ut2Res) {
                    sumMarks += ut2Res.percentage * consolidatedWeights.ut2;
                    sumWeights += consolidatedWeights.ut2;
                  }
                  if (hyRes) {
                    sumMarks += hyRes.percentage * consolidatedWeights.hy;
                    sumWeights += consolidatedWeights.hy;
                  }
                  if (annualRes) {
                    sumMarks += annualRes.percentage * consolidatedWeights.annual;
                    sumWeights += consolidatedWeights.annual;
                  }

                  const overallPercentage = sumWeights > 0 ? (sumMarks / sumWeights) : null;
                  const finalPct = overallPercentage !== null ? Number(overallPercentage.toFixed(2)) : 0;
                  
                  let finalGrade = 'F';
                  if (overallPercentage !== null) {
                    if (finalPct >= 90) finalGrade = 'A+';
                    else if (finalPct >= 80) finalGrade = 'A';
                    else if (finalPct >= 70) finalGrade = 'B+';
                    else if (finalPct >= 60) finalGrade = 'B';
                    else if (finalPct >= 50) finalGrade = 'C';
                    else if (finalPct >= 40) finalGrade = 'D';
                  }

                  return {
                    id: st.id,
                    name: st.name,
                    roll: formatSerialRoll(st.roll) || formatSerialRoll(st.resultRoll) || '-',
                    section: st.section || '',
                    ut1: ut1Res ? `${ut1Res.percentage}%` : 'N/A',
                    ut2: ut2Res ? `${ut2Res.percentage}%` : 'N/A',
                    hy: hyRes ? `${hyRes.percentage}%` : 'N/A',
                    annual: annualRes ? `${annualRes.percentage}%` : 'N/A',
                    overallPct: overallPercentage !== null ? finalPct : null,
                    grade: overallPercentage !== null ? finalGrade : 'N/A',
                    status: overallPercentage !== null ? (finalPct >= 40 ? 'Pass' : 'Fail') : 'N/A'
                  };
                });

                // Overall average
                const validOverallPct = processedStudents.filter(s => s.overallPct !== null).map(s => s.overallPct as number);
                const classAverage = validOverallPct.length > 0 ? (validOverallPct.reduce((a, b) => a + b, 0) / validOverallPct.length).toFixed(1) : 'N/A';
                const passPercentage = validOverallPct.length > 0 ? ((validOverallPct.filter(p => p >= 40).length / validOverallPct.length) * 100).toFixed(0) : 'N/A';

                const sortedToppers = [...processedStudents]
                  .filter(s => s.overallPct !== null)
                  .sort((a, b) => (b.overallPct || 0) - (a.overallPct || 0));

                const classTopper = sortedToppers.length > 0 ? `${sortedToppers[0].name} (${sortedToppers[0].overallPct}%)` : 'N/A';

                return (
                  <div className="space-y-6">
                    {/* Bento Box Stats */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                          <BookOpen className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase">Enrolled Students</p>
                          <h4 className="text-xl font-extrabold text-slate-800">{classStudents.length} Students</h4>
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
                          <TrendingUp className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase">Class Avg Score</p>
                          <h4 className="text-xl font-extrabold text-slate-800">{classAverage}{classAverage !== 'N/A' ? '%' : ''}</h4>
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                        <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                          <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase">Est. Pass Rate</p>
                          <h4 className="text-xl font-extrabold text-slate-800">{passPercentage}{passPercentage !== 'N/A' ? '%' : ''}</h4>
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
                        <div className="p-3 bg-amber-50 text-amber-500 rounded-xl">
                          <Sparkles className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase">Class Topper</p>
                          <h4 className="text-sm font-black text-slate-800 truncate max-w-[160px]" title={classTopper}>{classTopper}</h4>
                        </div>
                      </div>
                    </div>

                    {/* Main Class List Sheet */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-250 overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 bg-white">
                        <h3 className="font-extrabold text-slate-800 text-sm">Class Consolidated Progress Index</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600 border-collapse">
                          <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 sticky top-0">
                            <tr>
                              <th className="px-6 py-3">Roll No</th>
                              <th className="px-6 py-3">Section</th>
                              <th className="px-6 py-3">Student Name</th>
                              <th className="px-6 py-3">UT-1 ({consolidatedWeights.ut1}%)</th>
                              <th className="px-6 py-3">UT-2 ({consolidatedWeights.ut2}%)</th>
                              <th className="px-6 py-3">Half Yearly ({consolidatedWeights.hy}%)</th>
                              <th className="px-6 py-3">Annual ({consolidatedWeights.annual}%)</th>
                              <th className="px-6 py-3 font-extrabold text-indigo-950">Grand Combined %</th>
                              <th className="px-6 py-3">Final Grade</th>
                              <th className="px-6 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {processedStudents.length === 0 ? (
                              <tr>
                                <td colSpan={10} className="px-6 py-10 text-center font-medium text-slate-400 text-xs">
                                  No active students found in "{consolidatedClass}" {consolidatedSection !== 'ALL' ? `(Section ${consolidatedSection})` : ''}. Add them in Students menu.
                                </td>
                              </tr>
                            ) : (
                              processedStudents.map((pst, idx) => (
                                <tr key={pst.id} className="hover:bg-indigo-50/10">
                                  <td className="px-6 py-3.5 font-bold text-slate-800">{pst.roll}</td>
                                  <td className="px-6 py-3.5">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                      {pst.section ? `Sec ${pst.section}` : '—'}
                                    </span>
                                  </td>
                                  <td className="px-6 py-3.5 font-bold text-slate-850">
                                    <div>{pst.name}</div>
                                    <div className="text-[10px] text-slate-400 font-medium">{pst.id}</div>
                                  </td>
                                  <td className="px-6 py-3.5 font-semibold text-slate-600">{pst.ut1}</td>
                                  <td className="px-6 py-3.5 font-semibold text-slate-600">{pst.ut2}</td>
                                  <td className="px-6 py-3.5 font-semibold text-slate-600">{pst.hy}</td>
                                  <td className="px-6 py-3.5 font-semibold text-slate-600">{pst.annual}</td>
                                  <td className="px-6 py-3.5">
                                    {pst.overallPct !== null ? (
                                      <span className="font-extrabold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-lg text-xs">
                                        {pst.overallPct}%
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 font-medium animate-pulse">Draft (Incomplete)</span>
                                    )}
                                  </td>
                                  <td className="px-6 py-3.5">
                                    {pst.overallPct !== null ? (
                                      <span className={cn(
                                        "px-2 py-0.5 rounded text-[10px] font-black tracking-wide uppercase",
                                        pst.status === 'Pass' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                      )}>
                                        {pst.grade} • {pst.status}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="px-6 py-3.5 text-right space-x-1 whitespace-nowrap">
                                    <button
                                      onClick={() => {
                                        setSelectedConsolStudentId(pst.id);
                                        setActiveStudioTab('reportcard');
                                      }}
                                      className="px-2.5 py-1 text-[10px] font-bold text-white bg-indigo-600 hover:bg-indigo-750 transition-colors rounded-lg"
                                    >
                                      Report Card
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Tab 2: 4-EXAM QUICK ENTRY GRID */}
              {activeStudioTab === 'entry' && (
                <div className="space-y-4">
                  <div className="bg-white p-4 rounded-2xl border border-slate-205">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wide">
                          <span className="p-1 bg-indigo-100 text-indigo-600 rounded-md">✍️</span>
                          4-Exam Multi-Term Marks Matrix Editor
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Now, you can write or copy-paste subject scores for UT-1, UT-2, Half Yearly, and Annual exams together class-wide, side-by-side!
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="min-w-[130px]">
                          <label className="block text-[10px] font-black text-slate-500 tracking-wider mb-1 uppercase">Select Subject</label>
                          <select
                            value={consolidatedSubject}
                            onChange={(e) => setConsolidatedSubject(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none"
                          >
                            {['Mathematics', 'Science', 'English', 'Social Studies', 'Assamese', 'Hindi', 'Computer Sci', 'Sanskrit'].map(sub => (
                              <option key={sub} value={sub}>{sub}</option>
                            ))}
                          </select>
                        </div>

                        <div className="w-[80px]">
                          <label className="block text-[10px] font-black text-slate-500 tracking-wider mb-1 uppercase">Max Marks</label>
                          <input
                            type="number"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-center text-slate-800 focus:outline-none focus:ring-1 focus:ring-indigo-500/20"
                            value={newSubjectColMax}
                            onChange={(e) => setNewSubjectColMax(Math.max(1, Number(e.target.value) || 100))}
                          />
                        </div>

                        <button
                          onClick={async () => {
                            const isConfirmed = await confirm({
                              title: 'Reset Modifications',
                              message: 'This will wipe all currently unsaved modifications on this screen and restore database records. Do you want to proceed?',
                              variant: 'warning',
                              confirmLabel: 'Reset Grid',
                              cancelLabel: 'Cancel'
                            });
                            if (isConfirmed) {
                              pullEntryData();
                            }
                          }}
                          className="px-3.5 py-2 bg-slate-100/80 hover:bg-slate-200/80 text-slate-700 transition-colors rounded-xl text-xs font-bold flex items-center gap-1.5 self-end"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Excel quick paste assistant */}
                  <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-4 text-xs">
                    <span className="font-bold text-indigo-950">💡 Pro Tip (Excel Integration):</span> You can easily copy and paste numbers directly! Standard spreadsheet headers format (Roll, Name, UT1, UT2, Half Yearly, Annual) can be typed directly into cells for instant grand scoring.
                  </div>

                  {/* Main spreadsheet entry table */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="max-h-[50vh] overflow-y-auto">
                      <table className="w-full text-left font-sans text-xs border-collapse">
                        <thead className="bg-slate-50 text-slate-500 font-bold sticky top-0 border-b border-slate-200 z-10">
                          <tr>
                            <th className="px-6 py-3 w-[80px]">Roll</th>
                            <th className="px-6 py-3 w-[90px]">Section</th>
                            <th className="px-6 py-3 w-[220px]">Student Name</th>
                            <th className="px-6 py-3 w-[140px]">Admission ID</th>
                            <th className="px-6 py-3 text-center bg-indigo-50/30">Unit Test 1 (/{newSubjectColMax})</th>
                            <th className="px-6 py-3 text-center bg-indigo-50/50">Unit Test 2 (/{newSubjectColMax})</th>
                            <th className="px-6 py-3 text-center bg-emerald-50/30">Half Yearly (/{newSubjectColMax})</th>
                            <th className="px-6 py-3 text-center bg-amber-50/30">Annual (/{newSubjectColMax})</th>
                            <th className="px-6 py-3 text-center text-indigo-900 border-l border-slate-200 font-extrabold">Weighted Score %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-755 font-semibold">
                          {entryData.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                                No active students found in "{consolidatedClass}" {consolidatedSection !== 'ALL' ? `(Section ${consolidatedSection})` : ''}. Please enroll students first!
                              </td>
                            </tr>
                          ) : (
                            entryData.map((rowData, idx) => {
                              // Compute temporary live weighted average
                              const u1 = rowData.ut1.trim() !== '' ? Number(rowData.ut1) : null;
                              const u2 = rowData.ut2.trim() !== '' ? Number(rowData.ut2) : null;
                              const hy = rowData.hy.trim() !== '' ? Number(rowData.hy) : null;
                              const an = rowData.annual.trim() !== '' ? Number(rowData.annual) : null;

                              let sumW = 0;
                              let valW = 0;
                              if (u1 !== null) {
                                valW += (u1 / newSubjectColMax) * 100 * consolidatedWeights.ut1;
                                sumW += consolidatedWeights.ut1;
                              }
                              if (u2 !== null) {
                                valW += (u2 / newSubjectColMax) * 100 * consolidatedWeights.ut2;
                                sumW += consolidatedWeights.ut2;
                              }
                              if (hy !== null) {
                                valW += (hy / newSubjectColMax) * 100 * consolidatedWeights.hy;
                                sumW += consolidatedWeights.hy;
                              }
                              if (an !== null) {
                                valW += (an / newSubjectColMax) * 100 * consolidatedWeights.annual;
                                sumW += consolidatedWeights.annual;
                              }

                              const livePct = sumW > 0 ? Number((valW / sumW).toFixed(2)) : null;

                              return (
                                <tr key={rowData.studentId} className="hover:bg-slate-50/50">
                                  <td className="px-6 py-3 font-bold text-slate-800">{rowData.roll}</td>
                                  <td className="px-6 py-3">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                      {rowData.section ? `Sec ${rowData.section}` : '—'}
                                    </span>
                                  </td>
                                  <td className="px-6 py-3 text-slate-900 font-bold">
                                    <div>{rowData.studentName}</div>
                                  </td>
                                  <td className="px-6 py-3 font-mono text-slate-500 text-[10px]">{rowData.studentId}</td>
                                  
                                  {/* UT1 input */}
                                  <td className="px-3 py-1 bg-indigo-50/10">
                                    <input
                                      type="number"
                                      placeholder="—"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-center font-bold outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
                                      value={rowData.ut1}
                                      onChange={(e) => {
                                        const newVal = e.target.value;
                                        const arr = [...entryData];
                                        arr[idx] = { ...arr[idx], ut1: newVal };
                                        setEntryData(arr);
                                      }}
                                    />
                                  </td>

                                  {/* UT2 input */}
                                  <td className="px-3 py-1 bg-indigo-50/20">
                                    <input
                                      type="number"
                                      placeholder="—"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-center font-bold outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
                                      value={rowData.ut2}
                                      onChange={(e) => {
                                        const newVal = e.target.value;
                                        const arr = [...entryData];
                                        arr[idx] = { ...arr[idx], ut2: newVal };
                                        setEntryData(arr);
                                      }}
                                    />
                                  </td>

                                  {/* HY input */}
                                  <td className="px-3 py-1 bg-emerald-50/10">
                                    <input
                                      type="number"
                                      placeholder="—"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-center font-bold outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
                                      value={rowData.hy}
                                      onChange={(e) => {
                                        const newVal = e.target.value;
                                        const arr = [...entryData];
                                        arr[idx] = { ...arr[idx], hy: newVal };
                                        setEntryData(arr);
                                      }}
                                    />
                                  </td>

                                  {/* Annual input */}
                                  <td className="px-3 py-1 bg-amber-50/10">
                                    <input
                                      type="number"
                                      placeholder="—"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-center font-bold outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500"
                                      value={rowData.annual}
                                      onChange={(e) => {
                                        const newVal = e.target.value;
                                        const arr = [...entryData];
                                        arr[idx] = { ...arr[idx], annual: newVal };
                                        setEntryData(arr);
                                      }}
                                    />
                                  </td>

                                  {/* Real-time calculated overall weighted % */}
                                  <td className="px-6 py-2 text-center text-indigo-900 border-l border-slate-205">
                                    {livePct !== null ? (
                                      <div className="flex flex-col items-center">
                                        <span className="font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md text-[11px]">{livePct}%</span>
                                        <span className="text-[9px] font-bold text-slate-400 mt-0.5">Grade: {getGradeForPercentage(livePct)}</span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400 font-medium italic">Empty</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center animate-none">
                      <div className="text-xs text-slate-550">
                        {entryData.length} total students enrolled. Always save changes before switching views or classes.
                      </div>
                      <button
                        onClick={() => saveSubjectMarksForAll4Exams(newSubjectColMax, entryData)}
                        className="px-6 py-2 bg-indigo-600 hover:bg-indigo-750 text-white rounded-xl text-xs font-bold transition-all shadow-md hover:shadow-lg"
                      >
                        ✓ Save {consolidatedSubject} Marks for All 4 Exams
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: CONSOLIDATED REPORT CARD GENERATOR */}
              {activeStudioTab === 'reportcard' && (() => {
                const rawClassStudents = (students || []).filter(s => 
                  s.class.toLowerCase().trim() === consolidatedClass.toLowerCase().trim() &&
                  s.status.toLowerCase() !== 'inactive' &&
                  (consolidatedSection === 'ALL' || (s.section || '').trim().toLowerCase() === consolidatedSection.trim().toLowerCase())
                );
                const classStudents = getStudentsInResultSeries(rawClassStudents, 'preserve_if_numeric', consolidatedSection);

                // Initialize selection if blank
                if (!selectedConsolStudentId && classStudents.length > 0) {
                  setSelectedConsolStudentId(classStudents[0].id);
                }

                const currentStudent = classStudents.find(s => s.id === selectedConsolStudentId);

                // Compile subjects and stats for report card
                const ut1Res = currentStudent ? getExamResultForStudent(currentStudent.id, 'ut1') : null;
                const ut2Res = currentStudent ? getExamResultForStudent(currentStudent.id, 'ut2') : null;
                const hyRes = currentStudent ? getExamResultForStudent(currentStudent.id, 'hy') : null;
                const annualRes = currentStudent ? getExamResultForStudent(currentStudent.id, 'annual') : null;

                // Collect list of all unique subjects for this student
                const studentSubjectsSet = new Set<string>();
                [ut1Res, ut2Res, hyRes, annualRes].forEach(r => {
                  r?.subjects.forEach(s => {
                    if (s.subject.trim()) studentSubjectsSet.add(s.subject.trim());
                  });
                });
                const cardSubjectsList = Array.from(studentSubjectsSet);
                if (cardSubjectsList.length === 0) {
                  ['English', 'Mathematics', 'Science', 'Social Studies'].forEach(s => studentSubjectsSet.add(s));
                }
                const finalCardSubjects = Array.from(studentSubjectsSet);

                // Compile rows
                let combinedScoreSum = 0;
                let activeSubjectsCount = 0;

                const compiledRows = finalCardSubjects.map(subName => {
                  const sUt1 = ut1Res?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sUt2 = ut2Res?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sHy = hyRes?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());
                  const sAnnual = annualRes?.subjects.find(s => s.subject.toLowerCase() === subName.toLowerCase());

                  const maxMarks = sAnnual?.maxMarks || sHy?.maxMarks || sUt1?.maxMarks || sUt2?.maxMarks || 100;

                  // Percentages
                  const pctUt1 = sUt1 ? (sUt1.obtainedMarks / sUt1.maxMarks) * 100 : null;
                  const pctUt2 = sUt2 ? (sUt2.obtainedMarks / sUt2.maxMarks) * 100 : null;
                  const pctHy = sHy ? (sHy.obtainedMarks / sHy.maxMarks) * 100 : null;
                  const pctAnnual = sAnnual ? (sAnnual.obtainedMarks / sAnnual.maxMarks) * 100 : null;

                  // Weighted score for subject
                  let sumWeights = 0;
                  let valPct = 0;

                  if (pctUt1 !== null) {
                    valPct += pctUt1 * consolidatedWeights.ut1;
                    sumWeights += consolidatedWeights.ut1;
                  }
                  if (pctUt2 !== null) {
                    valPct += pctUt2 * consolidatedWeights.ut2;
                    sumWeights += consolidatedWeights.ut2;
                  }
                  if (pctHy !== null) {
                    valPct += pctHy * consolidatedWeights.hy;
                    sumWeights += consolidatedWeights.hy;
                  }
                  if (pctAnnual !== null) {
                    valPct += pctAnnual * consolidatedWeights.annual;
                    sumWeights += consolidatedWeights.annual;
                  }

                  const weightedSubjectPct = sumWeights > 0 ? (valPct / sumWeights) : null;
                  const scoreObtained = weightedSubjectPct !== null ? Number(((weightedSubjectPct / 100) * maxMarks).toFixed(1)) : null;

                  if (weightedSubjectPct !== null) {
                    combinedScoreSum += weightedSubjectPct;
                    activeSubjectsCount++;
                  }

                  return {
                    name: subName,
                    maxMarks,
                    ut1: sUt1 ? `${sUt1.obtainedMarks}/${sUt1.maxMarks}` : '—',
                    ut2: sUt2 ? `${sUt2.obtainedMarks}/${sUt2.maxMarks}` : '—',
                    hy: sHy ? `${sHy.obtainedMarks}/${sHy.maxMarks}` : '—',
                    annual: sAnnual ? `${sAnnual.obtainedMarks}/${sAnnual.maxMarks}` : '—',
                    overallPct: weightedSubjectPct !== null ? Number(weightedSubjectPct.toFixed(1)) : null,
                    scoreObtained: scoreObtained !== null ? `${scoreObtained}/${maxMarks}` : '—',
                    grade: weightedSubjectPct !== null ? getGradeForPercentage(weightedSubjectPct) : '—'
                  };
                });

                const cumulativePercentage = activeSubjectsCount > 0 ? Number((combinedScoreSum / activeSubjectsCount).toFixed(2)) : null;
                const summaryGrade = cumulativePercentage !== null ? getGradeForPercentage(cumulativePercentage) : 'N/A';
                const summaryStatus = cumulativePercentage !== null ? (cumulativePercentage >= 40 ? 'PASS' : 'FAIL') : 'DRAFT';

                // Chart data preparation
                const chartData = [
                  { name: 'UT-1', Accuracy: ut1Res ? ut1Res.percentage : null },
                  { name: 'UT-2', Accuracy: ut2Res ? ut2Res.percentage : null },
                  { name: 'Half Yearly', Accuracy: hyRes ? hyRes.percentage : null },
                  { name: 'Annual Exam', Accuracy: annualRes ? annualRes.percentage : null }
                ].filter(d => d.Accuracy !== null);

                // PDF trigger
                const handleDownloadReportPDF = () => {
                  const element = document.getElementById('report-card-printable-area');
                  if (!element) return;
                  const opt = {
                    margin:       0.3,
                    filename:    `${currentStudent?.name || 'student'}_consolidated_report.pdf`,
                    image:        { type: 'jpeg' as const, quality: 0.98 },
                    html2canvas:  { scale: 2 },
                    jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' as const }
                  };
                  html2pdf().from(element).set(opt).save();
                };

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Student List and Chart Menu Column */}
                    <div className="lg:col-span-4 space-y-6">
                      <div className="bg-white p-5 rounded-2xl border border-slate-205 shadow-xs space-y-4">
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 tracking-wider uppercase mb-1">Select Student</label>
                          <select
                            value={selectedConsolStudentId}
                            onChange={(e) => setSelectedConsolStudentId(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                          >
                            {classStudents.map(st => (
                              <option key={st.id} value={st.id}>
                                {st.section ? `[Sec ${st.section}] ` : ''}Roll {(st.roll && st.roll !== '-') ? st.roll : st.resultRoll} - {st.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {currentStudent && (
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <div className="flex items-center gap-3">
                              <img
                                src={currentStudent.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${currentStudent.name}`}
                                className="w-10 h-10 rounded-full border border-slate-200 bg-white"
                                alt="avatar"
                              />
                              <div>
                                <h4 className="text-xs font-black text-slate-800 uppercase">{currentStudent.name}</h4>
                                <p className="text-[10px] text-slate-400 font-bold">ADM: {currentStudent.id}</p>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <button
                            onClick={handleDownloadReportPDF}
                            disabled={!currentStudent}
                            className="w-full py-2 bg-indigo-600 hover:bg-indigo-755 text-white transition-all rounded-xl text-xs font-bold shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <Download className="w-4 h-4" />
                            Download Progress Report (PDF)
                          </button>
                          
                          <button
                            onClick={() => window.print()}
                            className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors rounded-xl text-xs font-bold flex items-center justify-center gap-2"
                          >
                            <Printer className="w-4 h-4" />
                            Print Report Card
                          </button>
                        </div>
                      </div>

                      {/* Chart Progress curves! */}
                      {chartData.length > 0 && (
                        <div className="bg-white p-4 rounded-2xl border border-slate-205 shadow-xs space-y-2">
                          <h4 className="text-[11px] font-black text-slate-550 uppercase tracking-widest flex items-center gap-1.5 border-b border-slate-100 pb-2">
                            <span className="p-1 bg-amber-100 text-amber-600 rounded">📈</span>
                            Multi-Exam Academic Trend
                          </h4>
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} />
                                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} domain={[0, 100]} />
                                <Tooltip />
                                <Line type="monotone" dataKey="Accuracy" stroke="#4f46e5" strokeWidth={3} activeDot={{ r: 6 }} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Printable Report Card Layout (Official look-and-feel) */}
                    <div className="lg:col-span-8">
                      {!currentStudent ? (
                        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center font-medium text-slate-400 text-xs">
                          Please select a candidate first.
                        </div>
                      ) : (
                        <div className="bg-white border border-slate-300 shadow-sm rounded-2xl p-6 lg:p-8" id="report-card-printable-area">
                          {/* School Crest Logo and Header details with elegant thin lining */}
                          <div className="text-center border-b border-indigo-200 pb-5 mb-5 shadow-none pb-4">
                            <h2 className="text-xl sm:text-2xl font-black text-indigo-950 tracking-wider uppercase">BHOGAMUR JATIYA VIDYA NIKETON</h2>
                            <p className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest mt-0.5 leading-none">ESTD. 2004 • GORESWAR, ASSAM</p>
                            <p className="text-[11px] text-slate-500 font-semibold mt-1">Under Shishu Shiksha Samiti, Assam (Affiliated to Vidya Bharati)</p>
                            <div className="inline-block bg-indigo-50 border border-indigo-150 text-indigo-900 font-black text-[10px] uppercase tracking-widest px-4 py-1 rounded-full mt-3.5 shadow-xs">
                              Consolidated Annual Report Card
                            </div>
                          </div>

                          {/* Student Info Details with Clean Thin Borders */}
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-semibold py-3 border border-slate-200 rounded-xl bg-slate-50/50 p-4 mb-5 shadow-xs">
                            <div>
                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Student Name</p>
                              <p className="text-slate-800 font-black uppercase text-xs">{currentStudent.name}</p>
                            </div>
                            <div>
                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Admission Number</p>
                              <p className="text-slate-800 font-mono text-xs">{currentStudent.id}</p>
                            </div>
                            <div>
                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Class - Section</p>
                              <p className="text-slate-800 text-xs">{currentStudent.section ? `${currentStudent.class} - ${currentStudent.section}` : currentStudent.class}</p>
                            </div>
                            <div>
                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Roll Number</p>
                              <p className="text-slate-800 text-xs font-black">{formatSerialRoll(currentStudent.roll) || formatSerialRoll(currentStudent.resultRoll) || '-'}</p>
                            </div>
                          </div>

                          {/* Marks Sheet Table with Thin Borders */}
                          <table className="w-full text-left text-xs font-semibold border border-slate-300 rounded overflow-hidden class-marks-card-print">
                            <thead>
                              <tr className="bg-indigo-900 text-white font-bold text-[11px]">
                                <th className="px-3 py-2.5 border border-indigo-800 w-[160px]">Subject Title</th>
                                <th className="px-3 py-2.5 border border-indigo-800 text-center">UT-1 ({consolidatedWeights.ut1}%)</th>
                                <th className="px-3 py-2.5 border border-indigo-800 text-center">UT-2 ({consolidatedWeights.ut2}%)</th>
                                <th className="px-3 py-2.5 border border-indigo-800 text-center">Term 1/HY ({consolidatedWeights.hy}%)</th>
                                <th className="px-3 py-2.5 border border-indigo-800 text-center">Term 2/AE ({consolidatedWeights.annual}%)</th>
                                <th className="px-3 py-2.5 border border-indigo-950 text-center bg-indigo-950 text-indigo-300">Weighted Score ({cumulativePercentage?.toFixed(0) || '100'})</th>
                                <th className="px-3 py-2.5 border border-indigo-800 text-center shadow-none">Grade</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 border-b border-slate-300">
                              {compiledRows.map((row, idx) => (
                                <tr key={idx} className={cn(idx % 2 === 0 ? "bg-white animate-none" : "bg-slate-50/50 animate-none")}>
                                  <td className="px-3 py-2 border border-slate-300 font-bold text-slate-820">{row.name}</td>
                                  <td className="px-3 py-2 border border-slate-300 text-center text-slate-600">{row.ut1}</td>
                                  <td className="px-3 py-2 border border-slate-300 text-center text-slate-600">{row.ut2}</td>
                                  <td className="px-3 py-2 border border-slate-300 text-center text-slate-600">{row.hy}</td>
                                  <td className="px-3 py-2 border border-slate-300 text-center text-slate-600">{row.annual}</td>
                                  <td className="px-3 py-2 border border-indigo-200 text-center font-extrabold text-indigo-955 bg-indigo-50/20">{row.scoreObtained}</td>
                                  <td className="px-3 py-2 border border-slate-300 text-center font-bold text-slate-800">{row.grade}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                          {/* Summary & Analytics */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6 pt-4 border-t border-slate-100">
                            {/* Analytics Summary */}
                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between border-b border-slate-100 pb-1.5 font-bold">
                                <span className="text-slate-450 uppercase">Weighted Percentage Score</span>
                                <span className="text-slate-900 font-black">{cumulativePercentage !== null ? `${cumulativePercentage}%` : 'N/A'}</span>
                              </div>
                              <div className="flex justify-between border-b border-slate-100 pb-1.5 font-bold">
                                <span className="text-slate-450 uppercase">Aggregated Alpha Grade</span>
                                <span className="text-slate-900 font-black text-indigo-600">{summaryGrade}</span>
                              </div>
                              <div className="flex justify-between border-b border-slate-100 pb-1.5 font-bold">
                                <span className="text-slate-450 uppercase">Final Scholar Status</span>
                                <span className={cn("font-black text-xs px-2 py-0.5 rounded", summaryStatus === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800')}>
                                  {summaryStatus}
                                </span>
                              </div>
                              <div className="flex justify-between font-bold">
                                <span className="text-slate-450 uppercase">Working Day Attendance</span>
                                <span className="text-slate-950">188 / 206 Days (91.2%)</span>
                              </div>
                            </div>

                            {/* Standard Remarks */}
                            <div className="bg-slate-50/80 p-4 border border-slate-200 rounded-2xl flex flex-col justify-between">
                              <div>
                                <h4 className="text-[10px] font-black text-slate-450 uppercase tracking-widest mb-1.5">Class Teacher Remarks</h4>
                                <p className="text-xs text-slate-700 italic leading-relaxed">
                                  {cumulativePercentage !== null ? (
                                    cumulativePercentage >= 90 ? "Excellent academic year! Showing extreme brilliance and leading the cohort inside core assemblies." :
                                    cumulativePercentage >= 80 ? "Outstanding achievement. Very attentive, consistent with homework submissions and respectful." :
                                    cumulativePercentage >= 70 ? "Satisfactory work with steady academic improvements. Extremely creative mind." :
                                    cumulativePercentage >= 55 ? "Progress has been steady. Needs supplementary guidance on advanced critical problem solving." :
                                    "Candidate needs rigorous, systematic improvement plan and parental engagement meetings."
                                  ) : (
                                    "Academic results compilation is currently raw/draft. Re-verify entered standard subject items."
                                  )}
                                </p>
                              </div>
                              <p className="text-[10px] text-slate-400 font-bold text-right mt-3">Date: {new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                            </div>
                          </div>

                          {/* Bottom Secure QR Code & Signatures Area with Clean Thin borders */}
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-center text-[10px] font-bold text-slate-500 mt-12 pt-6 border-t border-slate-200">
                            <div className="flex flex-col justify-end">
                              <div className="h-6 whitespace-nowrap"></div>
                              <p className="border-t border-slate-300 inline-block px-3 pt-1 text-slate-600 uppercase tracking-wide">Class Teacher Signature</p>
                            </div>
                            <div className="flex flex-col justify-end">
                              <div className="h-6 whitespace-nowrap"></div>
                              <p className="border-t border-slate-300 inline-block px-3 pt-1 text-slate-600 uppercase tracking-wide">Parent / Guardian Signature</p>
                            </div>
                            <div className="flex flex-col items-center justify-center p-2 border border-dashed border-slate-250 bg-slate-50/40 rounded-xl">
                              <img
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=90x90&color=1e293b&data=ID:${encodeURIComponent(currentStudent.id)}|NAME:${encodeURIComponent(currentStudent.name)}|CLASS:${encodeURIComponent(currentStudent.class)}|PERCENT:${cumulativePercentage?.toFixed(1) || 'N/A'}`}
                                alt="Verification Token"
                                className="w-14 h-14 bg-white p-1 rounded border border-slate-200 shadow-xs"
                                referrerPolicy="no-referrer"
                              />
                              <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest mt-1">Verify Digitally</span>
                            </div>
                            <div className="flex flex-col justify-end">
                              <div className="h-6 whitespace-nowrap"></div>
                              <p className="border-t border-slate-300 inline-block px-3 pt-1 text-slate-600 uppercase tracking-wide">Principal / Authorized Seal</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowConsolidatedStudio(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
              >
                ✓ Dismiss Studio Workspace
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
