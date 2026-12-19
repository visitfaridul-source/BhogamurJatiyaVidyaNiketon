import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  IdCard,
  Printer,
  ChevronLeft,
  ChevronRight,
  Check,
  Users,
  CalendarDays,
  Plus,
  Trash2,
  ClipboardList
} from 'lucide-react';
import { useSchool, StudentResult } from '../../context/SchoolContext';
import { useWebsite } from '../../context/WebsiteContext';
import { cn, formatSerialRoll, findMatchingStudent, resolveResultRoll } from '../../lib/utils';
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

export default function ResultDocumentsStudio() {
  const navigate = useNavigate();
  const location = useLocation();
  const { results, students, feesTransactions } = useSchool();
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

  const [scope, setScope] = useState<StudentScope>(initialScope);
  const [selectedClass, setSelectedClass] = useState<string>(navState.className || 'Class 10');
  const [selectedExam, setSelectedExam] = useState<string>(navState.examName || 'ALL');

  // Marksheet state
  const [msTemplate, setMsTemplate] = useState<MarksheetTemplateId>('heritage-gold');
  const [msIdx, setMsIdx] = useState(0);
  const [msZoom, setMsZoom] = useState<number>(0.82);
  const [msOptions, setMsOptions] = useState<MarksheetOptions>(DEFAULT_MARKSHEET_OPTIONS);
  const [msPrintAll, setMsPrintAll] = useState(false);

  // Admit Card state
  const [acTemplate, setAcTemplate] = useState<AdmitCardTemplateId>('royal-pass');
  const [acPageIdx, setAcPageIdx] = useState(0);
  const [acZoom, setAcZoom] = useState<number>(0.82);
  const [acSchedule, setAcSchedule] = useState<AdmitScheduleRow[]>(DEFAULT_ASSAMESE_SCHEDULE);
  const [acOptions, setAcOptions] = useState<AdmitCardOptions>(DEFAULT_ADMIT_CARD_OPTIONS);
  const [acPrintAll, setAcPrintAll] = useState(false);
  const [printKind, setPrintKind] = useState<DocTab>('marksheets');

  const isTargetClassMatch = (itemClass: string, targetCls: string) => {
    if (!targetCls || targetCls === 'ALL') return true;
    const baseTarget = targetCls.split('-')[0].trim().toLowerCase();
    const baseItem = (itemClass || '').split('-')[0].trim().toLowerCase();
    return baseItem === baseTarget;
  };

  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    (results || []).forEach((r) => {
      if (r.className) set.add(r.className);
    });
    (students || []).forEach((s) => {
      if (s.class) set.add(s.class);
    });
    return Array.from(set).sort();
  }, [results, students]);

  const uniqueExams = useMemo(() => {
    const set = new Set<string>();
    (results || []).forEach((r) => {
      if (r.examName) set.add(r.examName);
    });
    return Array.from(set).sort();
  }, [results]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const importedIdSet = useMemo(() => new Set(latestImportIds), [latestImportIds]);

  const selectedResults = useMemo(
    () => (results || []).filter((r) => selectedIdSet.has(r.id)),
    [results, selectedIdSet]
  );

  const importedResults = useMemo(
    () => (results || []).filter((r) => importedIdSet.has(r.id)),
    [results, importedIdSet]
  );

  const classScopedResults = useMemo(
    () =>
      (results || []).filter(
        (r) =>
          isTargetClassMatch(r.className, selectedClass) &&
          (selectedExam === 'ALL' || (r.examName || '').toLowerCase() === selectedExam.toLowerCase())
      ),
    [results, selectedClass, selectedExam]
  );

  // Active Result records driven by Selected / Imported / Class / All
  const activeResults: StudentResult[] = useMemo(() => {
    if (scope === 'selected') return selectedResults;
    if (scope === 'imported') return importedResults;
    if (scope === 'class') return classScopedResults;
    return results || [];
  }, [scope, selectedResults, importedResults, classScopedResults, results]);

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

  // Admit Card list strictly follows selected / imported / class results (fallback to class roster when class has students & no results)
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
          className: res.className || matched?.class || selectedClass,
          section: matched?.section || '',
          roll: resolvedRoll || formatSerialRoll(res.roll || matched?.roll) || '',
          dob: matched?.dob || '',
          photoUrl: rawPhoto || '',
          examName: res.examName || (selectedExam !== 'ALL' ? selectedExam : 'Examination'),
          fee: getStudentFeeSummary(res.studentId || matched?.id || '', res.studentName || matched?.name || '')
        };
      });
    }

    if (scope === 'class') {
      return (students || [])
        .filter((s) => isTargetClassMatch(s.class, selectedClass))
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
            examName: selectedExam !== 'ALL' ? selectedExam : 'Examination',
            fee: getStudentFeeSummary(s.id, s.name)
          };
        });
    }

    return [];
  }, [activeResults, scope, students, selectedClass, selectedExam, feesTransactions]);

  const admitPages = useMemo(() => {
    const pages: AdmitCardStudentData[][] = [];
    for (let i = 0; i < admitStudents.length; i += 2) {
      pages.push(admitStudents.slice(i, i + 2));
    }
    return pages;
  }, [admitStudents]);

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
    setPrintKind('marksheets');
    setMsPrintAll(all);
    setTimeout(() => window.print(), 100);
  };

  const handlePrintAdmitCards = (all: boolean) => {
    if (admitPages.length === 0) return;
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

  const toggleAcOption = (
    key: keyof Pick<
      AdmitCardOptions,
      'showFeeColumn' | 'showPhoto' | 'showRoomColumn' | 'showInstructions' | 'showSignatures' | 'showWatermark' | 'showCutLine'
    >
  ) => {
    setAcOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-2">
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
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
            width: 794px;
            height: 1122px;
          }
          .docs-print-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Band 1: Unified Dark Command Header + Marksheets / Admit Cards Toggle */}
      <div className="rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 shadow-md overflow-hidden border border-indigo-900/60">
        <div className="h-[2px] w-full bg-gradient-to-r from-fuchsia-400 via-cyan-400 to-emerald-400" />
        <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/admin/results')}
              className="h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-cyan-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Results</span>
            </button>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-500 via-purple-500 to-cyan-500 flex items-center justify-center shadow-sm shrink-0">
              {activeTab === 'marksheets' ? <Award className="w-4 h-4 text-white" /> : <IdCard className="w-4 h-4 text-white" />}
            </div>
            <h1 className="text-sm font-black text-white tracking-tight whitespace-nowrap">
              Marksheets &amp; Admit Studio
            </h1>
          </div>

          {/* Primary Document Switcher inside Studio */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('marksheets')}
              className={cn(
                'h-8 px-3 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                activeTab === 'marksheets'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-fuchsia-400 shadow-sm'
                  : 'bg-white/10 text-purple-100 border-white/15 hover:bg-white/20'
              )}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Marksheets</span>
              <span className="font-mono text-[10px] tabular-nums opacity-90">6</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admitcards')}
              className={cn(
                'h-8 px-3 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-all',
                activeTab === 'admitcards'
                  ? 'bg-gradient-to-r from-teal-500 to-cyan-600 text-white border-cyan-300 shadow-sm'
                  : 'bg-white/10 text-cyan-100 border-white/15 hover:bg-white/20'
              )}
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Admit Cards</span>
              <span className="font-mono text-[10px] tabular-nums opacity-90">2/pg</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/results/imported')}
              className="h-8 px-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Imported</span>
            </button>
          </div>
        </div>
      </div>

      {/* Band 2: Student Scope Bar (Selected / Imported / Class / All) */}
      <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col">
        <div className="px-2.5 py-1.5 border-b border-indigo-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-teal-50/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 mr-1">
              Generate For:
            </span>
            <button
              type="button"
              onClick={() => setScope('selected')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all',
                scope === 'selected'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-purple-600 shadow-xs'
                  : 'bg-white text-purple-800 border-purple-200 hover:bg-purple-50'
              )}
            >
              Selected ({selectedResults.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('imported')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all',
                scope === 'imported'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500 shadow-xs'
                  : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
              )}
            >
              Imported ({importedResults.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('class')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all',
                scope === 'class'
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-50'
              )}
            >
              Class Filter ({classScopedResults.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={cn(
                'h-7 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all',
                scope === 'all'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
              )}
            >
              All Saved ({results.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {scope === 'class' && (
              <>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-indigo-200 bg-white text-[11px] font-bold text-indigo-900 outline-none cursor-pointer"
                >
                  {uniqueClasses.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={selectedExam}
                  onChange={(e) => setSelectedExam(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-indigo-200 bg-white text-[11px] font-bold text-indigo-900 outline-none cursor-pointer"
                >
                  <option value="ALL">All Exams</option>
                  {uniqueExams.map((ex) => (
                    <option key={ex} value={ex}>{ex}</option>
                  ))}
                </select>
              </>
            )}
            <span className="text-[11px] font-bold text-slate-700 font-mono tabular-nums px-1.5 whitespace-nowrap">
              {activeTab === 'marksheets'
                ? `${activeResults.length} marksheet(s)`
                : `${admitStudents.length} card(s) · ${admitPages.length} pg`}
            </span>
          </div>
        </div>

        {/* MARKSHEETS STUDIO TAB */}
        {activeTab === 'marksheets' && (
          <div className="p-2.5 grid lg:grid-cols-12 gap-2.5 bg-slate-100/75 min-h-[580px]">
            {/* Left Sidebar */}
            <div className="lg:col-span-3 space-y-2.5 flex flex-col">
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
                    const active = msTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setMsTemplate(tpl.id)}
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
                          <div className="text-[11px] font-black text-slate-900 truncate">{tpl.name}</div>
                          <div className={cn('text-[10px] font-bold truncate', tpl.accent)}>{tpl.tag}</div>
                          <div className="text-[9px] text-slate-600 truncate">{tpl.bestFor}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-indigo-200/80 shadow-xs p-2.5 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-700">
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
                    className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-800 cursor-pointer select-none py-0.5"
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
            </div>

            {/* Right Live Preview Stage */}
            <div className="lg:col-span-9 rounded-xl border border-slate-300 bg-white shadow-xs flex flex-col overflow-hidden min-h-[580px]">
              <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={activeResults.length === 0 || msIdx <= 0}
                    onClick={() => setMsIdx((i) => Math.max(0, i - 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={msIdx}
                    disabled={activeResults.length === 0}
                    onChange={(e) => setMsIdx(Number(e.target.value))}
                    className="h-7 max-w-[240px] rounded-md bg-white/10 border border-white/20 px-2 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-45"
                  >
                    {activeResults.length === 0 ? (
                      <option value={0} className="text-slate-900">No students in this scope</option>
                    ) : (
                      activeResults.map((rec, i) => (
                        <option key={`${rec.id}-${i}`} value={i} className="text-slate-900">
                          {rec.roll ? `#${rec.roll} · ` : ''}{rec.studentName} ({Number(rec.percentage || 0).toFixed(1)}%)
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={activeResults.length === 0 || msIdx >= activeResults.length - 1}
                    onClick={() => setMsIdx((i) => Math.min(activeResults.length - 1, i + 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-[10px] font-mono tabular-nums text-cyan-200 font-bold px-1 whitespace-nowrap">
                    {activeResults.length > 0 ? `${msIdx + 1} / ${activeResults.length}` : '0 / 0'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-white/20 overflow-hidden">
                    {[
                      { label: '70%', val: 0.7 },
                      { label: '82%', val: 0.82 },
                      { label: '100%', val: 1 }
                    ].map((z) => (
                      <button
                        key={z.label}
                        type="button"
                        onClick={() => setMsZoom(z.val)}
                        className={cn(
                          'h-6 px-2 text-[10px] font-bold cursor-pointer whitespace-nowrap',
                          msZoom === z.val ? 'bg-white text-slate-900' : 'bg-transparent text-slate-200 hover:bg-white/10'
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
                    disabled={activeResults.length === 0}
                    onClick={() => handlePrintMarksheets(true)}
                    className="h-7 px-2.5 rounded-md bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print All ({activeResults.length})</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-4 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-200/70">
                {activeMarksheet ? (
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
                  <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white flex items-center justify-center shadow-md mb-3">
                      <Award className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-black text-slate-900">
                      No students in the selected scope
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm">
                      Select students on the Results or Imported Students page, or switch to All Saved to generate marksheets.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={() => navigate('/admin/results/imported')}
                        className="h-8 px-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>Open Imported Students</span>
                      </button>
                      {results.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setScope('all')}
                          className="h-8 px-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Use All Saved ({results.length})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ADMIT CARDS STUDIO TAB (2 PER A4 PAGE · ASSAMESE SCHEDULE · MINI FEE COLUMN) */}
        {activeTab === 'admitcards' && (
          <div className="p-2.5 grid lg:grid-cols-12 gap-2.5 bg-slate-100/75 min-h-[580px]">
            {/* Left Controls */}
            <div className="lg:col-span-4 space-y-2.5 flex flex-col max-h-[820px] lg:overflow-y-auto pr-0.5">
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
                    const active = acTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setAcTemplate(tpl.id)}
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
                      onClick={() => setAcSchedule(DEFAULT_ASSAMESE_SCHEDULE)}
                      className="h-5 px-1.5 rounded bg-white/20 hover:bg-white/30 text-[9.5px] font-bold cursor-pointer whitespace-nowrap"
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
                <datalist id="docs-assamese-subjects">
                  {ASSAMESE_SUBJECT_PRESETS.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
                <div className="p-2 space-y-1.5" style={{ fontFamily: "'Noto Sans Bengali', sans-serif" }}>
                  <div className="grid grid-cols-12 gap-1 text-[9px] font-bold text-slate-600 px-0.5">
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
                        list="docs-assamese-subjects"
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
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-teal-200/80 shadow-xs p-2.5 space-y-2 shrink-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                  Options &amp; Fee Label
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <input
                    type="text"
                    value={acOptions.examFeeNote}
                    onChange={(e) => setAcOptions((prev) => ({ ...prev, examFeeNote: e.target.value }))}
                    placeholder="Mini fee note (e.g. Exam Fee: ₹300)"
                    style={{ fontFamily: "'Noto Sans Bengali', sans-serif" }}
                    className="h-7 px-2 rounded-md border border-slate-300 text-[10.5px] text-slate-900 outline-none focus:border-teal-500"
                  />
                  <input
                    type="text"
                    value={acOptions.examCenter || ''}
                    onChange={(e) => setAcOptions((prev) => ({ ...prev, examCenter: e.target.value }))}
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
                      className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-slate-800 cursor-pointer select-none"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={acOptions[key]}
                        onChange={() => toggleAcOption(key)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Live 2-Per-Page Preview Stage */}
            <div className="lg:col-span-8 rounded-xl border border-slate-300 bg-white shadow-xs flex flex-col overflow-hidden min-h-[580px]">
              <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-900 via-teal-950 to-cyan-950 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={admitPages.length === 0 || acPageIdx <= 0}
                    onClick={() => setAcPageIdx((i) => Math.max(0, i - 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={acPageIdx}
                    disabled={admitPages.length === 0}
                    onChange={(e) => setAcPageIdx(Number(e.target.value))}
                    className="h-7 max-w-[230px] rounded-md bg-white/10 border border-white/20 px-2 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-45"
                  >
                    {admitPages.length === 0 ? (
                      <option value={0} className="text-slate-900">No students in this scope</option>
                    ) : (
                      admitPages.map((pair, i) => (
                        <option key={`ac-pair-${i}`} value={i} className="text-slate-900">
                          Pg {i + 1}: {pair.map((s) => s.name.split(' ')[0]).join(' + ')}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={admitPages.length === 0 || acPageIdx >= admitPages.length - 1}
                    onClick={() => setAcPageIdx((i) => Math.min(admitPages.length - 1, i + 1))}
                    className="h-7 w-7 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-[10px] font-mono tabular-nums text-cyan-200 font-bold px-1 whitespace-nowrap">
                    {admitPages.length > 0 ? `Pg ${acPageIdx + 1}/${admitPages.length}` : '0/0'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-white/20 overflow-hidden">
                    {[
                      { label: '70%', val: 0.7 },
                      { label: '82%', val: 0.82 },
                      { label: '100%', val: 1 }
                    ].map((z) => (
                      <button
                        key={z.label}
                        type="button"
                        onClick={() => setAcZoom(z.val)}
                        className={cn(
                          'h-6 px-2 text-[10px] font-bold cursor-pointer whitespace-nowrap',
                          acZoom === z.val ? 'bg-white text-slate-900' : 'bg-transparent text-slate-200 hover:bg-white/10'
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

              <div className="flex-1 overflow-auto p-4 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-200/70">
                {activeAdmitPage.length > 0 ? (
                  <div className="flex justify-center min-w-fit">
                    <div
                      style={{
                        width: '794px',
                        zoom: acZoom,
                        WebkitFontSmoothing: 'antialiased',
                        textRendering: 'geometricPrecision'
                      } as React.CSSProperties}
                      className="shadow-2xl bg-white"
                    >
                      <AdmitCardPairSheet
                        template={acTemplate}
                        students={activeAdmitPage}
                        school={schoolInfo}
                        schedule={acSchedule}
                        options={acOptions}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white flex items-center justify-center shadow-md mb-3">
                      <IdCard className="w-6 h-6" />
                    </div>
                    <h3 className="text-sm font-black text-slate-900">
                      No students in the selected scope
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-sm">
                      Select students on Results / Imported Students page or switch scope to Class Filter / All Saved to print two-per-page admit cards.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                      <button
                        type="button"
                        onClick={() => setScope('class')}
                        className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Use Class Filter</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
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
          acPrintTargets.map((pair, idx) => (
            <div key={`docs-ac-${idx}`} className="docs-print-page">
              <AdmitCardPairSheet
                template={acTemplate}
                students={pair}
                school={schoolInfo}
                schedule={acSchedule}
                options={acOptions}
              />
            </div>
          ))}
      </div>
    </div>
  );
}
