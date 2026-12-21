import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  IdCard,
  Printer,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Users,
  CalendarDays,
  Plus,
  Trash2,
  ClipboardList,
  SlidersHorizontal,
  Filter,
  Search,
  X
} from 'lucide-react';
import { useSchool, StudentResult } from '../../context/SchoolContext';
import { useWebsite } from '../../context/WebsiteContext';
import {
  cn,
  formatSerialRoll,
  findMatchingStudent,
  resolveResultRoll,
  deduplicateStudentResults,
  getResultUniqueKey
} from '../../lib/utils';
import MarksheetCard, {
  MARKSHEET_TEMPLATES,
  MarksheetTemplateId,
  MarksheetOptions,
  DEFAULT_MARKSHEET_OPTIONS,
  MarksheetSchoolInfo,
  MarksheetStudentMeta
} from '../../components/results/MarksheetTemplates';
import AdmitCardQuadSheet, {
  ADMIT_CARD_TEMPLATES,
  AdmitCardTemplateId,
  AdmitCardOptions,
  AdmitCardToggleKey,
  AdmitCardDuplexFlip,
  AdmitCardPrintSide,
  DEFAULT_ADMIT_CARD_OPTIONS,
  AdmitScheduleRow,
  DEFAULT_ASSAMESE_SCHEDULE,
  ASSAMESE_DAY_OPTIONS,
  ASSAMESE_SUBJECT_PRESETS,
  AdmitCardFeeSummary,
  AdmitCardStudentData
} from '../../components/results/AdmitCardTemplates';

export const LATEST_IMPORT_STORAGE_KEY = 'bjvn_latest_import_ids';
export const SELECTED_DOCS_STORAGE_KEY = 'bjvn_selected_doc_result_ids';

type DocTab = 'marksheets' | 'admitcards';
type StudentScope = 'selected' | 'imported' | 'class' | 'all';

interface DocumentsLocationState {
  tab?: DocTab;
  selectedResultIds?: string[];
  className?: string;
  examName?: string;
  scope?: StudentScope;
}

const readStoredIds = (key: string): string[] => {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const getClassBase = (cls: string) => (cls || '').split('-')[0].trim();

const getClassRank = (cls: string): number => {
  const norm = getClassBase(cls).toLowerCase();
  if (!norm) return 999;
  if (norm.includes('nursery')) return 1;
  if (norm.includes('lkg')) return 2;
  if (norm.includes('ukg')) return 3;
  const numMatch = norm.match(/\d+/);
  if (numMatch) return 10 + parseInt(numMatch[0], 10);
  return 500;
};

const compareClassNames = (a: string, b: string) => {
  const ra = getClassRank(a);
  const rb = getClassRank(b);
  if (ra !== rb) return ra - rb;
  return (a || '').localeCompare(b || '', undefined, { numeric: true, sensitivity: 'base' });
};

const compareRollAndName = (
  a: { roll?: string; name?: string },
  b: { roll?: string; name?: string }
) => {
  const numA = parseInt(String(a.roll || '').replace(/\D+/g, ''), 10);
  const numB = parseInt(String(b.roll || '').replace(/\D+/g, ''), 10);
  const hasA = !Number.isNaN(numA);
  const hasB = !Number.isNaN(numB);
  if (hasA && hasB && numA !== numB) return numA - numB;
  if (hasA !== hasB) return hasA ? -1 : 1;
  return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' });
};

const isTargetClassMatch = (itemClass: string, targetCls: string) => {
  if (!targetCls || targetCls === 'ALL') return true;
  const baseTarget = getClassBase(targetCls).toLowerCase();
  const baseItem = getClassBase(itemClass).toLowerCase();
  return baseItem === baseTarget;
};

export default function ResultDocumentsStudio() {
  const navigate = useNavigate();
  const location = useLocation();
  const { results, students, feesTransactions, savedResultBatches } = useSchool();
  const { settings } = useWebsite();

  const navState = (location.state || {}) as DocumentsLocationState;

  const [latestImportIds] = useState<string[]>(() => readStoredIds(LATEST_IMPORT_STORAGE_KEY));
  const [selectedIds] = useState<string[]>(() => {
    if (Array.isArray(navState.selectedResultIds) && navState.selectedResultIds.length > 0) {
      try {
        sessionStorage.setItem(SELECTED_DOCS_STORAGE_KEY, JSON.stringify(navState.selectedResultIds));
      } catch {
        // ignore storage errors
      }
      return navState.selectedResultIds;
    }
    return readStoredIds(SELECTED_DOCS_STORAGE_KEY);
  });

  const [activeTab, setActiveTab] = useState<DocTab>(navState.tab === 'admitcards' ? 'admitcards' : 'marksheets');

  const initialScope: StudentScope = (() => {
    if (navState.scope) return navState.scope;
    if (selectedIds.length > 0) return 'selected';
    if (latestImportIds.length > 0) return 'imported';
    return 'class';
  })();

  const [scope, setScope] = useState<string>(initialScope);
  const [selectedClass, setSelectedClass] = useState<string>(() => {
    if (navState.className) return navState.className;
    if (initialScope === 'selected' || initialScope === 'imported') return 'ALL';
    return 'ALL';
  });
  const [selectedExam, setSelectedExam] = useState<string>(navState.examName || 'ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Popover dropdown states (replaces sidebar completely)
  const [openPopover, setOpenPopover] = useState<'none' | 'options' | 'schedule'>('none');
  const popoverAreaRef = useRef<HTMLDivElement | null>(null);

  // Marksheet state
  const [msTemplate, setMsTemplate] = useState<MarksheetTemplateId>('heritage-gold');
  const [msIdx, setMsIdx] = useState(0);
  const [msZoom, setMsZoom] = useState<number>(0.85);
  const [msOptions, setMsOptions] = useState<MarksheetOptions>(DEFAULT_MARKSHEET_OPTIONS);
  const [msPrintAll, setMsPrintAll] = useState(false);

  // Admit Card state
  const [acTemplate, setAcTemplate] = useState<AdmitCardTemplateId>('royal-pass');
  const [acPageIdx, setAcPageIdx] = useState(0);
  const [acZoom, setAcZoom] = useState<number>(0.75);
  const [acSchedule, setAcSchedule] = useState<AdmitScheduleRow[]>(DEFAULT_ASSAMESE_SCHEDULE);
  const [acOptions, setAcOptions] = useState<AdmitCardOptions>(() => {
    try {
      const saved = localStorage.getItem('admit_card_options_v2');
      if (saved) {
        return { ...DEFAULT_ADMIT_CARD_OPTIONS, ...JSON.parse(saved) };
      }
    } catch {
      // Fallback to defaults
    }
    return DEFAULT_ADMIT_CARD_OPTIONS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('admit_card_options_v2', JSON.stringify(acOptions));
    } catch {
      // Ignore storage quota errors
    }
  }, [acOptions]);

  const [acPreviewSide, setAcPreviewSide] = useState<AdmitCardPrintSide>('front');
  const [acPrintAll, setAcPrintAll] = useState(false);
  const [printKind, setPrintKind] = useState<DocTab>('marksheets');

  // Close floating dropdowns on outside click or Escape
  useEffect(() => {
    if (openPopover === 'none') return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverAreaRef.current && !popoverAreaRef.current.contains(e.target as Node)) {
        setOpenPopover('none');
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover('none');
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openPopover]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const importedIdSet = useMemo(() => new Set(latestImportIds), [latestImportIds]);

  const allResultsSafe = useMemo(
    () => deduplicateStudentResults<StudentResult>(results || []).unique,
    [results]
  );

  const selectedResults = useMemo(
    () => allResultsSafe.filter((r) => selectedIdSet.has(r.id)),
    [allResultsSafe, selectedIdSet]
  );

  const importedResults = useMemo(
    () => allResultsSafe.filter((r) => importedIdSet.has(r.id)),
    [allResultsSafe, importedIdSet]
  );

  const activeSavedBatch = useMemo(() => {
    if (!scope.startsWith('BATCH:')) return null;
    const id = scope.slice(6);
    return savedResultBatches.find((b) => b.id === id) || null;
  }, [scope, savedResultBatches]);

  // Base pool driven by Source Scope dropdown (supports Selected / Imported / Saved Batch / Class Roster / All Saved)
  const scopeBaseResults: StudentResult[] = useMemo(() => {
    if (scope === 'selected') return selectedResults;
    if (scope === 'imported') return importedResults;
    if (activeSavedBatch) {
      const idSet = new Set(activeSavedBatch.resultIds || []);
      const keySet = new Set(activeSavedBatch.studentKeys || []);
      return allResultsSafe.filter(
        (r) => idSet.has(r.id) || keySet.has(getResultUniqueKey(r.className, r.studentId, r.studentName))
      );
    }
    return allResultsSafe;
  }, [scope, selectedResults, importedResults, activeSavedBatch, allResultsSafe]);

  // All unique classes sorted naturally (Nursery → LKG → UKG → Class 1..12)
  const uniqueClasses = useMemo(() => {
    const map = new Map<string, string>();
    scopeBaseResults.forEach((r) => {
      const base = getClassBase(r.className);
      if (base && !map.has(base.toLowerCase())) map.set(base.toLowerCase(), base);
    });
    if (scope === 'class' || scope === 'all') {
      (students || []).forEach((s) => {
        const base = getClassBase(s.class);
        if (base && !map.has(base.toLowerCase())) map.set(base.toLowerCase(), base);
      });
    }
    return Array.from(map.values()).sort(compareClassNames);
  }, [scopeBaseResults, students, scope]);

  // Per-class counts in the current scope (for crisp dropdown labels)
  const classCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    scopeBaseResults.forEach((r) => {
      const base = getClassBase(r.className).toLowerCase();
      if (!base) return;
      counts[base] = (counts[base] || 0) + 1;
    });
    return counts;
  }, [scopeBaseResults]);

  const uniqueExams = useMemo(() => {
    const set = new Set<string>();
    scopeBaseResults.forEach((r) => {
      if (r.examName && isTargetClassMatch(r.className, selectedClass)) {
        set.add(r.examName);
      }
    });
    return Array.from(set).sort();
  }, [scopeBaseResults, selectedClass]);

  // Keep selectedClass valid when switching scope
  useEffect(() => {
    if (selectedClass === 'ALL') return;
    const stillExists = uniqueClasses.some((c) => isTargetClassMatch(c, selectedClass));
    if (!stillExists) setSelectedClass('ALL');
  }, [uniqueClasses, selectedClass]);

  const matchesSearch = (item: {
    name?: string;
    studentId?: string;
    roll?: string;
    className?: string;
    examName?: string;
  }) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const qCompact = q.replace(/[\s-]+/g, '');
    const idRaw = (item.studentId || '').toLowerCase();
    const idCompact = idRaw.replace(/[\s-]+/g, '');
    const rollRaw = (item.roll || '').toLowerCase();
    return (
      (item.name || '').toLowerCase().includes(q) ||
      idRaw.includes(q) ||
      (qCompact.length > 0 && idCompact.includes(qCompact)) ||
      rollRaw.includes(q) ||
      (item.className || '').toLowerCase().includes(q) ||
      (item.examName || '').toLowerCase().includes(q)
    );
  };

  // Always filter by Class, Exam & Search, and always sort Classwise → Roll → Name
  const activeResults: StudentResult[] = useMemo(() => {
    return scopeBaseResults
      .filter(
        (r) =>
          isTargetClassMatch(r.className, selectedClass) &&
          (selectedExam === 'ALL' || (r.examName || '').toLowerCase() === selectedExam.toLowerCase()) &&
          matchesSearch({
            name: r.studentName,
            studentId: r.studentId,
            roll: r.roll,
            className: r.className,
            examName: r.examName
          })
      )
      .sort((a, b) => {
        const cmpCls = compareClassNames(a.className || '', b.className || '');
        if (cmpCls !== 0) return cmpCls;
        return compareRollAndName(
          { roll: a.roll, name: a.studentName },
          { roll: b.roll, name: b.studentName }
        );
      });
  }, [scopeBaseResults, selectedClass, selectedExam, searchQuery]);

  // Jump cleanly to first result/page whenever search text changes
  useEffect(() => {
    setMsIdx(0);
    setAcPageIdx(0);
  }, [searchQuery]);

  // Grouped classwise for Marksheet student dropdown (<optgroup>)
  const marksheetGroups = useMemo(() => {
    const map = new Map<string, { idx: number; rec: StudentResult }[]>();
    activeResults.forEach((rec, idx) => {
      const clsLabel = getClassBase(rec.className) || 'Unassigned';
      if (!map.has(clsLabel)) map.set(clsLabel, []);
      map.get(clsLabel)!.push({ idx, rec });
    });
    return Array.from(map.entries()).sort((a, b) => compareClassNames(a[0], b[0]));
  }, [activeResults]);

  const schoolInfo: MarksheetSchoolInfo = useMemo(
    () => ({
      schoolName: settings?.schoolName || 'School Management System',
      address: settings?.address || '',
      phone: settings?.phone || '',
      email: settings?.email || '',
      logoUrl: settings?.logoUrl || null,
      principalName: settings?.principalName || '',
      principalSignatureUrl: settings?.principalSignatureUrl || '',
      sessionLabel: `Session ${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`
    }),
    [settings]
  );

  const getStudentMetaForResult = (res: StudentResult): MarksheetStudentMeta => {
    const matched = findMatchingStudent(students, res.studentId, res.studentName, res.className);
    if (!matched) return {};
    const rawPhoto =
      matched.photoUrl || (matched.avatar && !matched.avatar.includes('dicebear.com') ? matched.avatar : '');
    return {
      fatherName: matched.parentName && matched.parentName !== '-' ? matched.parentName : '',
      motherName: matched.motherName || '',
      dob: matched.dob || '',
      section: matched.section || '',
      photoUrl: rawPhoto || ''
    };
  };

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

  // Admit Card list ALWAYS sorted classwise → roll → name
  const admitStudents: AdmitCardStudentData[] = useMemo(() => {
    if (activeResults.length > 0) {
      return activeResults.map((res) => {
        const matched = findMatchingStudent(students, res.studentId, res.studentName, res.className);
        const rawPhoto =
          matched?.photoUrl || (matched?.avatar && !matched?.avatar.includes('dicebear.com') ? matched.avatar : '');
        const resolvedRoll = resolveResultRoll(matched, res);
        return {
          id: res.id,
          studentId: res.studentId || matched?.id || '',
          name: res.studentName || matched?.name || '',
          fatherName: matched?.parentName && matched.parentName !== '-' ? matched.parentName : '',
          motherName: matched?.motherName || '',
          className: res.className || matched?.class || '',
          section: matched?.section || '',
          roll: resolvedRoll || formatSerialRoll(res.roll || matched?.roll) || '',
          dob: matched?.dob || '',
          photoUrl: rawPhoto || '',
          examName: res.examName || (selectedExam !== 'ALL' ? selectedExam : uniqueExams[0] || ''),
          fee: getStudentFeeSummary(res.studentId || matched?.id || '', res.studentName || matched?.name || '')
        };
      });
    }

    if (scope === 'class' || scope === 'all') {
      return (students || [])
        .filter(
          (s) =>
            isTargetClassMatch(s.class, selectedClass) &&
            matchesSearch({
              name: s.name,
              studentId: s.id,
              roll: s.roll,
              className: s.class,
              examName: selectedExam !== 'ALL' ? selectedExam : ''
            })
        )
        .sort((a, b) => {
          const cmpCls = compareClassNames(a.class || '', b.class || '');
          if (cmpCls !== 0) return cmpCls;
          return compareRollAndName({ roll: a.roll, name: a.name }, { roll: b.roll, name: b.name });
        })
        .map((s) => {
          const rawPhoto = s.photoUrl || (s.avatar && !s.avatar.includes('dicebear.com') ? s.avatar : '');
          return {
            id: s.id,
            studentId: s.id,
            name: s.name || '',
            fatherName: s.parentName && s.parentName !== '-' ? s.parentName : '',
            motherName: s.motherName || '',
            className: s.class || '',
            section: s.section || '',
            roll: formatSerialRoll(s.roll) || s.roll || '',
            dob: s.dob || '',
            photoUrl: rawPhoto || '',
            examName: selectedExam !== 'ALL' ? selectedExam : uniqueExams[0] || '',
            fee: getStudentFeeSummary(s.id, s.name)
          };
        });
    }

    return [];
  }, [activeResults, scope, students, selectedClass, selectedExam, uniqueExams, searchQuery, feesTransactions]);

  // 4-per-A4 Landscape sheet (2×2 duplex grid, keeps classes neatly grouped in order)
  const admitPages = useMemo(() => {
    const pages: AdmitCardStudentData[][] = [];
    for (let i = 0; i < admitStudents.length; i += 4) {
      pages.push(admitStudents.slice(i, i + 4));
    }
    return pages;
  }, [admitStudents]);

  const admitPageGroups = useMemo(() => {
    const map = new Map<string, { idx: number; pair: AdmitCardStudentData[] }[]>();
    admitPages.forEach((pair, idx) => {
      const clsLabel = getClassBase(pair[0]?.className || '') || 'Unassigned';
      if (!map.has(clsLabel)) map.set(clsLabel, []);
      map.get(clsLabel)!.push({ idx, pair });
    });
    return Array.from(map.entries()).sort((a, b) => compareClassNames(a[0], b[0]));
  }, [admitPages]);

  useEffect(() => {
    setMsIdx((prev) => (activeResults.length === 0 ? 0 : Math.min(prev, activeResults.length - 1)));
  }, [activeResults.length]);

  useEffect(() => {
    setAcPageIdx((prev) => (admitPages.length === 0 ? 0 : Math.min(prev, admitPages.length - 1)));
  }, [admitPages.length]);

  const activeMarksheet = activeResults[msIdx] || null;
  const activeAdmitPage = admitPages[acPageIdx] || [];

  const msPrintTargets = useMemo(() => {
    if (msPrintAll) return activeResults;
    return activeMarksheet ? [activeMarksheet] : [];
  }, [msPrintAll, activeResults, activeMarksheet]);

  const acPrintTargets = useMemo(() => {
    if (acPrintAll) return admitPages;
    return activeAdmitPage.length > 0 ? [activeAdmitPage] : [];
  }, [acPrintAll, admitPages, activeAdmitPage]);

  const handlePrintMarksheets = (all: boolean) => {
    if (activeResults.length === 0) return;
    setOpenPopover('none');
    setPrintKind('marksheets');
    setMsPrintAll(all);
    setTimeout(() => window.print(), 100);
  };

  const handlePrintAdmitCards = (all: boolean) => {
    if (admitPages.length === 0) return;
    setOpenPopover('none');
    setPrintKind('admitcards');
    setAcPrintAll(all);
    setTimeout(() => window.print(), 120);
  };

  const updateScheduleRow = (idx: number, field: keyof AdmitScheduleRow, value: string) => {
    setAcSchedule((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const addScheduleRow = () => {
    setAcSchedule((prev) => [
      ...prev,
      { id: `sch-${Date.now()}`, date: '', day: 'সোমবাৰ', subject: 'নতুন বিষয়', time: '09:00 - 12:00', room: '101' }
    ]);
  };

  const removeScheduleRow = (idx: number) => {
    setAcSchedule((prev) => prev.filter((_, i) => i !== idx));
  };

  const toggleMsOption = (key: keyof MarksheetOptions) => {
    setMsOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAcOption = (key: AdmitCardToggleKey) => {
    setAcOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyAcPreset = (preset: 'minimal' | 'standard' | 'all') => {
    setAcOptions((prev) => {
      if (preset === 'minimal') {
        return {
          ...prev,
          showSchoolSub: false,
          showExamSession: true,
          showFatherName: false,
          showMotherName: false,
          showClassRoll: true,
          showIdDob: false,
          showPhoto: true,
          showQrCode: true,
          showScheduleOnFront: false,
          showFeeColumn: false,
          showSignatures: true,
          showWatermark: false,
          showBackHeaderStudent: true,
          showDayColumn: false,
          showTimeColumn: true,
          showRoomColumn: false,
          showInstructions: false,
          showBackFeeStrip: false,
          showBackQr: false,
          showInvigilatorSign: true,
          showCutLine: true
        };
      }
      if (preset === 'standard') {
        return {
          ...prev,
          ...DEFAULT_ADMIT_CARD_OPTIONS,
          customExamName: prev.customExamName,
          examFeeNote: prev.examFeeNote,
          examCenter: prev.examCenter,
          duplexFlip: prev.duplexFlip,
          printSide: prev.printSide,
          showMotherName: false
        };
      }
      return {
        ...prev,
        ...DEFAULT_ADMIT_CARD_OPTIONS,
        customExamName: prev.customExamName,
        examFeeNote: prev.examFeeNote,
        examCenter: prev.examCenter,
        duplexFlip: prev.duplexFlip,
        printSide: prev.printSide
      };
    });
  };

  const activeZoom = activeTab === 'marksheets' ? msZoom : acZoom;
  const setActiveZoom = (val: number) => {
    if (activeTab === 'marksheets') setMsZoom(val);
    else setAcZoom(val);
  };

  const isMs = activeTab === 'marksheets';

  return (
    <div className="space-y-2">
      <style>{`
        @media print {
          @page {
            size: ${printKind === 'admitcards' ? 'A4 landscape' : 'A4 portrait'};
            margin: ${printKind === 'admitcards' ? '0mm' : '5mm'};
          }
          body * {
            visibility: hidden !important;
          }
          #${printKind === 'admitcards' ? 'docs-admit-print-zone' : 'docs-marksheet-print-zone'},
          #${printKind === 'admitcards' ? 'docs-admit-print-zone' : 'docs-marksheet-print-zone'} * {
            visibility: visible !important;
          }
          #${printKind === 'admitcards' ? 'docs-admit-print-zone' : 'docs-marksheet-print-zone'} {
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
          .docs-print-page {
            page-break-after: always;
            break-after: page;
            margin: 0 auto;
          }
          #docs-marksheet-print-zone .docs-print-page {
            width: 200mm;
          }
          #docs-admit-print-zone .docs-print-page {
            width: 1122px;
            height: 794px;
            overflow: hidden;
          }
          .docs-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* UNIFIED COMPACT TOP BAR (ZERO SIDEBAR) */}
      <div
        ref={popoverAreaRef}
        className="relative z-30 rounded-xl border border-indigo-200/90 bg-white shadow-sm overflow-visible"
      >
        <div className="h-[2px] w-full rounded-t-xl bg-gradient-to-r from-fuchsia-400 via-cyan-400 to-emerald-400" />

        {/* Row 1: Dark Command Bar — Back, Title, Doc Switcher, Imported, Print */}
        <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/results')}
              className="h-7 px-2 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Results</span>
            </button>
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-fuchsia-500 via-purple-500 to-cyan-500 flex items-center justify-center shrink-0">
              {isMs ? <Award className="w-3.5 h-3.5 text-white" /> : <IdCard className="w-3.5 h-3.5 text-white" />}
            </div>
            <h1 className="text-[13px] font-black text-white tracking-tight whitespace-nowrap hidden md:block">
              Marksheets &amp; Admit
            </h1>
            <div className="h-4 w-px bg-white/20 mx-0.5 hidden md:block" />
            <div className="flex items-center rounded-md bg-white/10 p-0.5 border border-white/15">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('marksheets');
                  setOpenPopover('none');
                }}
                className={cn(
                  'h-6 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  isMs
                    ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-xs'
                    : 'text-purple-100 hover:bg-white/10'
                )}
              >
                <Award className="w-3 h-3" />
                <span>Marksheets</span>
                <span className="font-mono text-[10px] opacity-90">6</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('admitcards');
                  setOpenPopover('none');
                }}
                className={cn(
                  'h-6 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  !isMs
                    ? 'bg-gradient-to-r from-teal-500 to-cyan-600 text-white shadow-xs'
                    : 'text-cyan-100 hover:bg-white/10'
                )}
              >
                <IdCard className="w-3 h-3" />
                <span>Admit</span>
                <span className="font-mono text-[10px] opacity-90">4/pg</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate('/admin/results/imported')}
              className="h-7 px-2 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-3 h-3" />
              <span className="hidden sm:inline">Imported</span>
            </button>
            <select
              aria-label="Preview Zoom"
              value={activeZoom}
              onChange={(e) => setActiveZoom(Number(e.target.value))}
              className="h-7 px-1.5 rounded-md bg-white/10 border border-white/20 text-[11px] font-bold font-mono text-white outline-none cursor-pointer shrink-0"
            >
              <option value={0.65} className="text-slate-900">65%</option>
              <option value={0.75} className="text-slate-900">75%</option>
              <option value={0.85} className="text-slate-900">85%</option>
              <option value={0.95} className="text-slate-900">95%</option>
              <option value={1} className="text-slate-900">100%</option>
            </select>
            <button
              type="button"
              disabled={isMs ? !activeMarksheet : activeAdmitPage.length === 0}
              onClick={() => (isMs ? handlePrintMarksheets(false) : handlePrintAdmitCards(false))}
              className="h-7 px-2.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3 h-3" />
              <span>{isMs ? 'Print' : 'Print Pg'}</span>
            </button>
            <button
              type="button"
              disabled={isMs ? activeResults.length === 0 : admitPages.length === 0}
              onClick={() => (isMs ? handlePrintMarksheets(true) : handlePrintAdmitCards(true))}
              className="h-7 px-2.5 rounded-md bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3 h-3" />
              <span className="font-mono tabular-nums">
                {isMs ? `All (${activeResults.length})` : `All (${admitPages.length}p)`}
              </span>
            </button>
          </div>
        </div>

        {/* Row 2: Economical Dropdown Controls — Source, Classwise Filter, Exam, Template, Student/Page, Options, Schedule */}
        <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-teal-50/40 border-t border-indigo-100 flex flex-wrap items-center justify-between gap-1.5">
          {/* Left Group: Economical Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <label className="flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border border-purple-200 bg-white text-[10px] font-black uppercase text-purple-700 shrink-0">
              <span>Src</span>
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value);
                  setSelectedExam('ALL');
                }}
                className="h-6 bg-transparent text-[11px] font-bold text-slate-900 outline-none cursor-pointer normal-case max-w-[200px]"
              >
                <option value="selected">Selected ({selectedResults.length})</option>
                <option value="imported">Imported ({importedResults.length})</option>
                <option value="class">Class Roster ({(students || []).length})</option>
                <option value="all">All Saved ({allResultsSafe.length})</option>
                {savedResultBatches.length > 0 && (
                  <optgroup label={`Saved Batches (${savedResultBatches.length})`}>
                    {savedResultBatches.map((b) => (
                      <option key={b.id} value={`BATCH:${b.id}`}>
                        {b.name} ({b.recordCount})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            {/* ALWAYS-ON Classwise Filter Dropdown */}
            <label className="flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border border-indigo-300 bg-indigo-50/70 text-[10px] font-black uppercase text-indigo-800 shrink-0">
              <Filter className="w-3 h-3" />
              <span>Class</span>
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setSelectedExam('ALL');
                }}
                className="h-6 bg-transparent text-[11px] font-extrabold text-indigo-950 outline-none cursor-pointer normal-case"
              >
                <option value="ALL">All Classes ({scopeBaseResults.length})</option>
                {uniqueClasses.map((c) => {
                  const cnt = classCounts[getClassBase(c).toLowerCase()] || 0;
                  return (
                    <option key={c} value={c}>
                      {c} ({cnt})
                    </option>
                  );
                })}
              </select>
            </label>

            {/* Exam Filter Dropdown */}
            <select
              aria-label="Exam Filter"
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              className="h-7 px-2 max-w-[150px] rounded-md border border-slate-300 bg-white text-[11px] font-bold text-slate-800 outline-none cursor-pointer"
            >
              <option value="ALL">All Exams</option>
              {uniqueExams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>

            {/* Compact Search by Student Name / ID / Admission No / Roll */}
            <div className="relative flex items-center shrink-0">
              <Search className="w-3 h-3 text-indigo-600 absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name / ID / roll..."
                aria-label="Search student name or ID card number"
                className="h-7 w-[165px] sm:w-[185px] pl-6 pr-6 rounded-md border border-indigo-300 bg-white text-[11px] font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-500/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Template Dropdown (replaces giant sidebar template list) */}
            {isMs ? (
              <label className="flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border border-fuchsia-300 bg-fuchsia-50/60 text-[10px] font-black uppercase text-fuchsia-800 shrink-0">
                <Award className="w-3 h-3" />
                <select
                  aria-label="Marksheet Template"
                  value={msTemplate}
                  onChange={(e) => setMsTemplate(e.target.value as MarksheetTemplateId)}
                  className="h-6 bg-transparent text-[11px] font-bold text-slate-900 outline-none cursor-pointer normal-case"
                >
                  {MARKSHEET_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} · {tpl.tag}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border border-teal-300 bg-teal-50/60 text-[10px] font-black uppercase text-teal-800 shrink-0">
                <IdCard className="w-3 h-3" />
                <select
                  aria-label="Admit Card Template"
                  value={acTemplate}
                  onChange={(e) => setAcTemplate(e.target.value as AdmitCardTemplateId)}
                  className="h-6 bg-transparent text-[11px] font-bold text-slate-900 outline-none cursor-pointer normal-case"
                >
                  {ADMIT_CARD_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} · {tpl.tag}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Options Dropdown Button */}
            <button
              type="button"
              onClick={() => setOpenPopover((p) => (p === 'options' ? 'none' : 'options'))}
              className={cn(
                'h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                openPopover === 'options'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
              )}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Options</span>
              <ChevronDown className={cn('w-3 h-3 transition-transform', openPopover === 'options' && 'rotate-180')} />
            </button>

            {/* Admit Card Assamese Schedule Dropdown Button */}
            {!isMs && (
              <button
                type="button"
                onClick={() => setOpenPopover((p) => (p === 'schedule' ? 'none' : 'schedule'))}
                className={cn(
                  'h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                  openPopover === 'schedule'
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                )}
              >
                <CalendarDays className="w-3 h-3" />
                <span>Schedule ({acSchedule.length})</span>
                <ChevronDown className={cn('w-3 h-3 transition-transform', openPopover === 'schedule' && 'rotate-180')} />
              </button>
            )}
          </div>

          {/* Right Group: Classwise Student / Page Dropdown Switcher */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={isMs ? activeResults.length === 0 || msIdx <= 0 : admitPages.length === 0 || acPageIdx <= 0}
              onClick={() => (isMs ? setMsIdx((i) => Math.max(0, i - 1)) : setAcPageIdx((i) => Math.max(0, i - 1)))}
              className="h-7 w-7 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer shrink-0"
              aria-label="Previous"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {isMs ? (
              <select
                aria-label="Select Student"
                value={msIdx}
                disabled={activeResults.length === 0}
                onChange={(e) => setMsIdx(Number(e.target.value))}
                className="h-7 max-w-[230px] rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-900 outline-none cursor-pointer disabled:opacity-45"
              >
                {activeResults.length === 0 ? (
                  <option value={0}>No students</option>
                ) : (
                  marksheetGroups.map(([clsLabel, items]) => (
                    <optgroup key={clsLabel} label={`${clsLabel} (${items.length})`}>
                      {items.map(({ idx, rec }) => (
                        <option key={`${rec.id}-${idx}`} value={idx}>
                          {rec.roll ? `#${rec.roll} · ` : ''}
                          {rec.studentName} ({Number(rec.percentage || 0).toFixed(1)}%)
                        </option>
                      ))}
                    </optgroup>
                  ))
                )}
              </select>
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                <div className="flex items-center rounded-md border border-teal-300 bg-white overflow-hidden shrink-0">
                  {(
                    [
                      { id: 'front', label: 'Front' },
                      { id: 'back', label: 'Back' },
                      { id: 'both', label: 'Both' }
                    ] as { id: AdmitCardPrintSide; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setAcPreviewSide(s.id)}
                      className={cn(
                        'h-7 px-1.5 text-[10px] font-bold cursor-pointer whitespace-nowrap transition-colors',
                        acPreviewSide === s.id
                          ? 'bg-teal-600 text-white'
                          : 'text-teal-900 hover:bg-teal-50'
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Select Admit Card Sheet"
                  value={acPageIdx}
                  disabled={admitPages.length === 0}
                  onChange={(e) => setAcPageIdx(Number(e.target.value))}
                  className="h-7 max-w-[205px] rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-900 outline-none cursor-pointer disabled:opacity-45"
                >
                  {admitPages.length === 0 ? (
                    <option value={0}>No students</option>
                  ) : (
                    admitPageGroups.map(([clsLabel, items]) => (
                      <optgroup key={clsLabel} label={`${clsLabel} (${items.length} sht)`}>
                        {items.map(({ idx, pair }) => (
                          <option key={`ac-quad-${idx}`} value={idx}>
                            Sheet {idx + 1}: {pair.map((s) => s.name.split(' ')[0]).join(', ')}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  )}
                </select>
              </div>
            )}

            <button
              type="button"
              disabled={
                isMs
                  ? activeResults.length === 0 || msIdx >= activeResults.length - 1
                  : admitPages.length === 0 || acPageIdx >= admitPages.length - 1
              }
              onClick={() =>
                isMs
                  ? setMsIdx((i) => Math.min(activeResults.length - 1, i + 1))
                  : setAcPageIdx((i) => Math.min(admitPages.length - 1, i + 1))
              }
              className="h-7 w-7 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center text-slate-800 cursor-pointer shrink-0"
              aria-label="Next"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] font-mono font-bold tabular-nums text-slate-700 pl-1 whitespace-nowrap">
              {isMs
                ? activeResults.length > 0
                  ? `${msIdx + 1}/${activeResults.length}`
                  : '0/0'
                : admitPages.length > 0
                ? `${acPageIdx + 1}/${admitPages.length}`
                : '0/0'}
            </span>
          </div>
        </div>

        {/* Floating Dropdown Panel: Options (Show/Hide Sections & Fee Note) */}
        {openPopover === 'options' && (
          <div className="absolute left-2.5 right-2.5 sm:right-auto sm:w-[400px] max-h-[80vh] overflow-y-auto top-[calc(100%+4px)] rounded-xl border border-slate-300 bg-white shadow-2xl p-3 z-50 space-y-2.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                {isMs ? 'Marksheet Display Options' : 'Admit Card Selective Texts & Print'}
              </span>
              <button
                type="button"
                onClick={() => setOpenPopover('none')}
                className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>

            {isMs ? (
              <div className="grid grid-cols-1 gap-1.5">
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
                    className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-slate-800 cursor-pointer select-none py-0.5 hover:bg-slate-50 px-1.5 rounded"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={msOptions[key]}
                      onChange={() => toggleMsOption(key)}
                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-1.5">
                  <div>
                    <input
                      type="text"
                      list="admit-exam-name-presets"
                      value={acOptions.customExamName || ''}
                      onChange={(e) => setAcOptions((prev) => ({ ...prev, customExamName: e.target.value }))}
                      placeholder="Exam Name (e.g. Annual Examination)"
                      style={{ fontFamily: "'Tiro Bangla', 'Noto Sans Bengali', Georgia, serif" }}
                      className="w-full h-7 px-2 rounded-md border border-indigo-300 bg-indigo-50/30 text-[11px] font-bold text-slate-900 outline-none focus:border-indigo-600"
                    />
                    <datalist id="admit-exam-name-presets">
                      {Array.from(
                        new Set([
                          ...uniqueExams,
                          'Annual Examination',
                          'Half-Yearly Examination',
                          'Unit Test - I',
                          'Unit Test - II',
                          'Pre-Final Examination',
                          'বাৰ্ষিক পৰীক্ষা',
                          'অৰ্ধ-বাৰ্ষিক পৰীক্ষা',
                          'প্ৰথম একক পৰীক্ষা'
                        ])
                      ).map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>
                  <input
                    type="text"
                    value={acOptions.examFeeNote}
                    onChange={(e) => setAcOptions((prev) => ({ ...prev, examFeeNote: e.target.value }))}
                    placeholder="Mini fee note (e.g. Exam Fee: ₹300)"
                    style={{ fontFamily: "'Tiro Bangla', 'Noto Sans Bengali', Georgia, serif" }}
                    className="h-7 px-2 rounded-md border border-slate-300 text-[11px] text-slate-900 outline-none focus:border-teal-500"
                  />
                  <input
                    type="text"
                    value={acOptions.examCenter || ''}
                    onChange={(e) => setAcOptions((prev) => ({ ...prev, examCenter: e.target.value }))}
                    placeholder="Optional Exam Center"
                    className="h-7 px-2 rounded-md border border-slate-300 text-[11px] text-slate-900 outline-none focus:border-teal-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 pb-1.5 border-b border-slate-100">
                  <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-600">
                    <span>Duplex Flip Align</span>
                    <select
                      value={acOptions.duplexFlip}
                      onChange={(e) =>
                        setAcOptions((prev) => ({
                          ...prev,
                          duplexFlip: e.target.value as AdmitCardDuplexFlip
                        }))
                      }
                      className="h-7 px-1.5 rounded-md border border-teal-300 bg-teal-50/40 text-[10.5px] font-bold text-slate-900 outline-none cursor-pointer"
                    >
                      <option value="short-edge">Short Edge (L↔R)</option>
                      <option value="long-edge">Long Edge (T↔B)</option>
                      <option value="none">No Mirror</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] font-bold text-slate-600">
                    <span>Print Sides</span>
                    <select
                      value={acOptions.printSide}
                      onChange={(e) =>
                        setAcOptions((prev) => ({
                          ...prev,
                          printSide: e.target.value as AdmitCardPrintSide
                        }))
                      }
                      className="h-7 px-1.5 rounded-md border border-indigo-300 bg-indigo-50/40 text-[10.5px] font-bold text-slate-900 outline-none cursor-pointer"
                    >
                      <option value="both">Front + Back</option>
                      <option value="front">Front Only</option>
                      <option value="back">Back Only</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2 pt-0.5">
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => applyAcPreset('minimal')}
                      className="h-6 rounded-md bg-slate-100 hover:bg-teal-100 text-slate-700 hover:text-teal-900 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Minimal
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAcPreset('standard')}
                      className="h-6 rounded-md bg-slate-100 hover:bg-teal-100 text-slate-700 hover:text-teal-900 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      Standard
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAcPreset('all')}
                      className="h-6 rounded-md bg-slate-100 hover:bg-teal-100 text-slate-700 hover:text-teal-900 border border-slate-200 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      All
                    </button>
                  </div>

                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Front Page Texts
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                      {(
                        [
                          ['showSchoolSub', 'School Addr/Ph'],
                          ['showExamSession', 'Exam & Session'],
                          ['showFatherName', 'Father Name'],
                          ['showMotherName', 'Mother Name'],
                          ['showClassRoll', 'Class & Roll'],
                          ['showIdDob', 'ID & DOB'],
                          ['showPhoto', 'Student Photo'],
                          ['showQrCode', 'Front QR Code'],
                          ['showScheduleOnFront', 'Exam Schedule'],
                          ['showFeeColumn', 'Fee Status Strip'],
                          ['showSignatures', 'Teacher/Principal'],
                          ['showWatermark', 'Watermark']
                        ] as [AdmitCardToggleKey, string][]
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-800 cursor-pointer select-none hover:bg-slate-50 px-1 py-0.5 rounded"
                        >
                          <span className="truncate">{label}</span>
                          <input
                            type="checkbox"
                            checked={acOptions[key]}
                            onChange={() => toggleAcOption(key)}
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-slate-100">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      Back Page &amp; Sheet
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                      {(
                        [
                          ['showBackHeaderStudent', 'Student Header'],
                          ['showDayColumn', 'Day Col (বাৰ)'],
                          ['showTimeColumn', 'Time Col (সময়)'],
                          ['showRoomColumn', 'Room Col (কোঠা)'],
                          ['showInstructions', 'Instructions'],
                          ['showBackFeeStrip', 'Fee & Cashier'],
                          ['showBackQr', 'Back QR Code'],
                          ['showInvigilatorSign', 'Invigilator Sign'],
                          ['showCutLine', 'Cut Lines']
                        ] as [AdmitCardToggleKey, string][]
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-800 cursor-pointer select-none hover:bg-slate-50 px-1 py-0.5 rounded"
                        >
                          <span className="truncate">{label}</span>
                          <input
                            type="checkbox"
                            checked={acOptions[key]}
                            onChange={() => toggleAcOption(key)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Floating Dropdown Panel: Assamese Exam Schedule (Admit Cards) */}
        {!isMs && openPopover === 'schedule' && (
          <div className="absolute left-2.5 right-2.5 sm:max-w-[620px] top-[calc(100%+4px)] rounded-xl border border-amber-300 bg-white shadow-2xl overflow-hidden z-50">
            <div className="px-3 py-1.5 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between gap-2">
              <span
                style={{ fontFamily: "'Tiro Bangla', 'Noto Sans Bengali', Georgia, serif" }}
                className="text-[11.5px] font-extrabold flex items-center gap-1.5"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                পৰীক্ষাৰ সময়সূচী (Exam Schedule)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAcSchedule(DEFAULT_ASSAMESE_SCHEDULE)}
                  className="h-6 px-2 rounded bg-white/20 hover:bg-white/30 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={addScheduleRow}
                  className="h-6 px-2 rounded bg-white text-amber-800 hover:bg-amber-50 text-[10px] font-black cursor-pointer whitespace-nowrap flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
                <button
                  type="button"
                  onClick={() => setOpenPopover('none')}
                  className="h-6 px-2 rounded bg-slate-900/30 hover:bg-slate-900/50 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
            <datalist id="docs-assamese-subjects">
              {ASSAMESE_SUBJECT_PRESETS.map((sub) => (
                <option key={sub} value={sub} />
              ))}
            </datalist>
            <div className="p-2.5 max-h-[320px] overflow-y-auto space-y-1.5" style={{ fontFamily: "'Tiro Bangla', 'Noto Sans Bengali', Georgia, serif" }}>
              <div className="grid grid-cols-12 gap-1 text-[10px] font-bold text-slate-600 px-0.5">
                <span className="col-span-3">তাৰিখ</span>
                <span className="col-span-2">বাৰ</span>
                <span className="col-span-3">বিষয়</span>
                <span className="col-span-2">সময়</span>
                <span className="col-span-1 text-center">কোঠা</span>
                <span className="col-span-1" />
              </div>
              {acSchedule.map((row, idx) => (
                <div key={row.id || idx} className="grid grid-cols-12 gap-1 items-center">
                  <input
                    type="text"
                    value={row.date}
                    onChange={(e) => updateScheduleRow(idx, 'date', e.target.value)}
                    placeholder="DD/MM"
                    className="col-span-3 h-7 px-1.5 rounded border border-slate-300 text-[10.5px] font-mono text-slate-900 outline-none focus:border-teal-500"
                  />
                  <select
                    value={row.day}
                    onChange={(e) => updateScheduleRow(idx, 'day', e.target.value)}
                    className="col-span-2 h-7 px-1 rounded border border-slate-300 text-[10px] text-slate-900 bg-white outline-none focus:border-teal-500"
                  >
                    {ASSAMESE_DAY_OPTIONS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    list="docs-assamese-subjects"
                    value={row.subject}
                    onChange={(e) => updateScheduleRow(idx, 'subject', e.target.value)}
                    placeholder="বিষয়"
                    className="col-span-3 h-7 px-1.5 rounded border border-slate-300 text-[10.5px] text-slate-900 font-semibold outline-none focus:border-teal-500"
                  />
                  <input
                    type="text"
                    value={row.time}
                    onChange={(e) => updateScheduleRow(idx, 'time', e.target.value)}
                    placeholder="9-12"
                    className="col-span-2 h-7 px-1.5 rounded border border-slate-300 text-[10px] font-mono text-slate-900 outline-none focus:border-teal-500"
                  />
                  <input
                    type="text"
                    value={row.room}
                    onChange={(e) => updateScheduleRow(idx, 'room', e.target.value)}
                    placeholder="101"
                    className="col-span-1 h-7 px-0.5 rounded border border-slate-300 text-[10px] font-mono text-center text-slate-900 outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => removeScheduleRow(idx)}
                    className="col-span-1 h-7 flex items-center justify-center text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* FULL-WIDTH LIVE A4 PREVIEW STAGE (NO SIDEBAR) */}
      <div className="rounded-xl border border-slate-300 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-200/75 shadow-inner overflow-auto min-h-[620px] p-4">
        {isMs ? (
          activeMarksheet ? (
            <div className="flex justify-center min-w-fit">
              <div
                style={{
                  width: '794px',
                  zoom: msZoom,
                  WebkitFontSmoothing: 'antialiased',
                  textRendering: 'geometricPrecision'
                } as React.CSSProperties}
                className="shadow-2xl bg-white"
              >
                <MarksheetCard
                  template={msTemplate}
                  result={activeMarksheet}
                  school={schoolInfo}
                  studentMeta={getStudentMetaForResult(activeMarksheet)}
                  options={msOptions}
                />
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center p-6">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white flex items-center justify-center shadow-md mb-3">
                <Award className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-black text-slate-900">No students match this filter</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-sm">
                Change the Source or Class dropdown above, or select students on the Results / Imported Students page.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {searchQuery.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear Search</span>
                  </button>
                )}
                {selectedClass !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedClass('ALL')}
                    className="h-8 px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>Show All Classes</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/admin/results/imported')}
                  className="h-8 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Open Imported Students</span>
                </button>
                {allResultsSafe.length > 0 && scope !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setScope('all');
                      setSelectedClass('ALL');
                    }}
                    className="h-8 px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Use All Saved ({allResultsSafe.length})</span>
                  </button>
                )}
              </div>
            </div>
          )
        ) : activeAdmitPage.length > 0 ? (
          <div className="flex flex-col items-center gap-5 min-w-fit">
            {(acPreviewSide === 'front' || acPreviewSide === 'both') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-700">
                  <span>
                    Sheet {acPageIdx + 1} · FRONT (A4 Landscape · 4 Admit Cards{acOptions.showScheduleOnFront ? ' + Schedule' : ' with QR'})
                  </span>
                  <span className="font-mono text-[10px] text-teal-700">{activeAdmitPage.length} / 4 slots</span>
                </div>
                <div
                  style={{
                    width: '1122px',
                    zoom: acZoom,
                    WebkitFontSmoothing: 'antialiased',
                    textRendering: 'geometricPrecision'
                  } as React.CSSProperties}
                  className="shadow-2xl bg-white"
                >
                  <AdmitCardQuadSheet
                    template={acTemplate}
                    students={activeAdmitPage}
                    school={schoolInfo}
                    schedule={acSchedule}
                    options={acOptions}
                    side="front"
                    sheetNumber={acPageIdx + 1}
                  />
                </div>
              </div>
            )}

            {(acPreviewSide === 'back' || acPreviewSide === 'both') && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-700">
                  <span>
                    Sheet {acPageIdx + 1} · BACK (Mirrored {acOptions.duplexFlip === 'short-edge' ? 'L↔R Short Edge' : acOptions.duplexFlip === 'long-edge' ? 'T↔B Long Edge' : 'No Mirror'} · Exam Schedule)
                  </span>
                  <span className="font-mono text-[10px] text-amber-700">Duplex Back Page</span>
                </div>
                <div
                  style={{
                    width: '1122px',
                    zoom: acZoom,
                    WebkitFontSmoothing: 'antialiased',
                    textRendering: 'geometricPrecision'
                  } as React.CSSProperties}
                  className="shadow-2xl bg-white"
                >
                  <AdmitCardQuadSheet
                    template={acTemplate}
                    students={activeAdmitPage}
                    school={schoolInfo}
                    schedule={acSchedule}
                    options={acOptions}
                    side="back"
                    sheetNumber={acPageIdx + 1}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center p-6">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white flex items-center justify-center shadow-md mb-3">
              <IdCard className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-900">No students match this filter</h3>
            <p className="text-xs text-slate-600 mt-1 max-w-sm">
              Adjust the Source or Class dropdown above to generate 4-up A4 landscape duplex admit cards.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              {searchQuery.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear Search</span>
                </button>
              )}
              {selectedClass !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedClass('ALL')}
                  className="h-8 px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>Show All Classes</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setScope('class');
                  setSelectedClass('ALL');
                }}
                className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Use Classwise Roster</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Vector A4 Print Containers */}
      <div id="docs-marksheet-print-zone" className="hidden">
        {printKind === 'marksheets' &&
          msPrintTargets.map((rec, idx) => (
            <div key={`docs-ms-${rec.id}-${idx}`} className="docs-print-page">
              <MarksheetCard
                template={msTemplate}
                result={rec}
                school={schoolInfo}
                studentMeta={getStudentMetaForResult(rec)}
                options={msOptions}
              />
            </div>
          ))}
      </div>

      <div id="docs-admit-print-zone" className="hidden">
        {printKind === 'admitcards' &&
          acPrintTargets.map((quad, idx) => (
            <React.Fragment key={`docs-ac-sheet-${idx}`}>
              {(acOptions.printSide === 'both' || acOptions.printSide === 'front') && (
                <div className="docs-print-page">
                  <AdmitCardQuadSheet
                    template={acTemplate}
                    students={quad}
                    school={schoolInfo}
                    schedule={acSchedule}
                    options={acOptions}
                    side="front"
                  />
                </div>
              )}
              {(acOptions.printSide === 'both' || acOptions.printSide === 'back') && (
                <div className="docs-print-page">
                  <AdmitCardQuadSheet
                    template={acTemplate}
                    students={quad}
                    school={schoolInfo}
                    schedule={acSchedule}
                    options={acOptions}
                    side="back"
                  />
                </div>
              )}
            </React.Fragment>
          ))}
      </div>
    </div>
  );
}
