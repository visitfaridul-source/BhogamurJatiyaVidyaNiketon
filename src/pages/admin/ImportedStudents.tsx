import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardList,
  Search,
  Award,
  IdCard,
  FileSpreadsheet,
  Trash2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  X,
  CheckSquare,
  Square,
  Save,
  FolderCheck,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { useSchool, StudentResult } from '../../context/SchoolContext';
import { useConfirm } from '../../context/ConfirmationContext';
import {
  cn,
  findMatchingStudent,
  resolveResultRoll,
  deduplicateStudentResults,
  getResultUniqueKey,
  normalizeResultClassBase
} from '../../lib/utils';
import { LATEST_IMPORT_STORAGE_KEY, SELECTED_DOCS_STORAGE_KEY } from './ResultDocumentsStudio';

const readLatestIds = (): string[] => {
  try {
    const raw = sessionStorage.getItem(LATEST_IMPORT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const getClassRank = (cls: string): number => {
  const norm = normalizeResultClassBase(cls);
  if (!norm) return 999;
  if (norm.includes('nursery')) return 1;
  if (norm.includes('lkg')) return 2;
  if (norm.includes('ukg')) return 3;
  const m = norm.match(/\d+/);
  if (m) return 10 + parseInt(m[0], 10);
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

export default function ImportedStudents() {
  const navigate = useNavigate();
  const {
    results,
    setResults,
    students,
    savedResultBatches,
    saveLoadedBatch,
    deleteSavedBatch,
    deduplicateResults
  } = useSchool();
  const { confirm } = useConfirm();

  const [latestIds] = useState<string[]>(readLatestIds);
  const latestIdSet = useMemo(() => new Set(latestIds), [latestIds]);

  // Source can be 'ALL', 'LATEST', or 'BATCH:<batchId>'
  const [sourceFilter, setSourceFilter] = useState<string>(() => {
    if (latestIds.length > 0) return 'LATEST';
    if (savedResultBatches.length > 0) return `BATCH:${savedResultBatches[0].id}`;
    return 'ALL';
  });

  const [classFilter, setClassFilter] = useState('ALL');
  const [examFilter, setExamFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pass' | 'Fail'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Inline Save Batch drawer
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [batchNameInput, setBatchNameInput] = useState('');
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  // Enforce strict uniqueness check on saved results (classBase + studentId/admNo)
  const dedupeAnalysis = useMemo(() => deduplicateStudentResults(results || []), [results]);
  const uniqueAllResults = dedupeAnalysis.unique;
  const legacyDuplicateCount = dedupeAnalysis.duplicateIds.length;

  const activeSavedBatch = useMemo(() => {
    if (!sourceFilter.startsWith('BATCH:')) return null;
    const id = sourceFilter.slice(6);
    return savedResultBatches.find((b) => b.id === id) || null;
  }, [sourceFilter, savedResultBatches]);

  const activeBatchIdSet = useMemo(
    () => new Set(activeSavedBatch?.resultIds || []),
    [activeSavedBatch]
  );
  const activeBatchKeySet = useMemo(
    () => new Set(activeSavedBatch?.studentKeys || []),
    [activeSavedBatch]
  );

  const sourceRows = useMemo(() => {
    if (sourceFilter === 'LATEST') {
      return uniqueAllResults.filter((r) => latestIdSet.has(r.id));
    }
    if (activeSavedBatch) {
      return uniqueAllResults.filter((r) => {
        if (activeBatchIdSet.has(r.id)) return true;
        return activeBatchKeySet.has(getResultUniqueKey(r.className, r.studentId, r.studentName));
      });
    }
    return uniqueAllResults;
  }, [uniqueAllResults, sourceFilter, latestIdSet, activeSavedBatch, activeBatchIdSet, activeBatchKeySet]);

  const uniqueClasses = useMemo(() => {
    const map = new Map<string, string>();
    sourceRows.forEach((r) => {
      const base = (r.className || '').split('-')[0].trim();
      if (base && !map.has(base.toLowerCase())) map.set(base.toLowerCase(), base);
    });
    return Array.from(map.values()).sort(compareClassNames);
  }, [sourceRows]);

  const classCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    sourceRows.forEach((r) => {
      const base = normalizeResultClassBase(r.className);
      if (base) counts[base] = (counts[base] || 0) + 1;
    });
    return counts;
  }, [sourceRows]);

  const uniqueExams = useMemo(() => {
    const set = new Set<string>();
    sourceRows.forEach((r) => {
      if (r.examName) set.add(r.examName);
    });
    return Array.from(set).sort();
  }, [sourceRows]);

  const latestCount = useMemo(
    () => uniqueAllResults.filter((r) => latestIdSet.has(r.id)).length,
    [uniqueAllResults, latestIdSet]
  );

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sourceRows
      .filter((r) => {
        if (classFilter !== 'ALL' && normalizeResultClassBase(r.className) !== normalizeResultClassBase(classFilter)) {
          return false;
        }
        if (examFilter !== 'ALL' && (r.examName || '').toLowerCase() !== examFilter.toLowerCase()) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (q) {
          const hit =
            (r.studentName || '').toLowerCase().includes(q) ||
            (r.studentId || '').toLowerCase().includes(q) ||
            (r.roll || '').toLowerCase().includes(q) ||
            (r.className || '').toLowerCase().includes(q) ||
            (r.examName || '').toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpCls = compareClassNames(a.className || '', b.className || '');
        if (cmpCls !== 0) return cmpCls;
        return compareRollAndName(
          { roll: a.roll, name: a.studentName },
          { roll: b.roll, name: b.studentName }
        );
      });
  }, [sourceRows, classFilter, examFilter, statusFilter, searchTerm]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected = filteredRows.length > 0 && filteredRows.every((r) => selectedSet.has(r.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredRows.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set(selectedIds);
      filteredRows.forEach((r) => merged.add(r.id));
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const stats = useMemo(() => {
    const total = filteredRows.length;
    const pass = filteredRows.filter((r) => r.status === 'Pass').length;
    const fail = total - pass;
    const avg =
      total > 0
        ? (filteredRows.reduce((s, r) => s + (Number(r.percentage) || 0), 0) / total).toFixed(1)
        : '0.0';
    return { total, pass, fail, avg };
  }, [filteredRows]);

  const handleOpenSaveBar = () => {
    const targetRecords = selectedIds.length > 0 ? uniqueAllResults.filter((r) => selectedSet.has(r.id)) : filteredRows;
    if (targetRecords.length === 0) {
      setNotice({ type: 'warning', text: 'No loaded students available to save.' });
      return;
    }
    const distinctClasses = Array.from(new Set(targetRecords.map((r) => r.className.split('-')[0].trim())));
    const distinctExams = Array.from(new Set(targetRecords.map((r) => r.examName.trim())));
    const dateStamp = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    setBatchNameInput(
      activeSavedBatch
        ? activeSavedBatch.name
        : `${distinctClasses.length === 1 ? distinctClasses[0] : 'Multi-Class'} · ${distinctExams.length === 1 ? distinctExams[0] : 'Exams'} · ${dateStamp}`
    );
    setShowSaveBar(true);
  };

  const handleSaveCurrentBatch = async () => {
    const targetRecords = selectedIds.length > 0 ? uniqueAllResults.filter((r) => selectedSet.has(r.id)) : filteredRows;
    const { unique: cleanRecords } = deduplicateStudentResults<StudentResult>(targetRecords);
    if (cleanRecords.length === 0) {
      setNotice({ type: 'warning', text: 'No unique student records to save.' });
      return;
    }
    setIsSavingBatch(true);
    try {
      const distinctClasses = Array.from(new Set(cleanRecords.map((r) => r.className.split('-')[0].trim())));
      const distinctExams = Array.from(new Set(cleanRecords.map((r) => r.examName.trim())));
      const saved = await saveLoadedBatch({
        name: batchNameInput.trim() || `${distinctClasses[0] || 'Loaded'} Batch`,
        className: distinctClasses.length === 1 ? distinctClasses[0] : 'Mixed Classes',
        examName: distinctExams.length === 1 ? distinctExams[0] : 'Mixed Exams',
        records: cleanRecords
      });
      if (saved) {
        setShowSaveBar(false);
        setSourceFilter(`BATCH:${saved.id}`);
        setNotice({
          type: 'success',
          text: `Saved "${saved.name}" permanently (${saved.recordCount} unique student records).`
        });
      } else {
        setNotice({ type: 'error', text: 'Could not save batch. Please try again.' });
      }
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleDeleteBatch = async () => {
    if (!activeSavedBatch) return;
    const ok = await confirm({
      title: 'Delete Saved Batch',
      message: `Remove saved batch "${activeSavedBatch.name}"? (Student result records stay safe in All Unique.)`,
      variant: 'danger',
      confirmLabel: 'Remove Batch',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    await deleteSavedBatch(activeSavedBatch.id);
    setSourceFilter('ALL');
    setNotice({ type: 'success', text: `Removed saved batch "${activeSavedBatch.name}".` });
  };

  const handleCleanDuplicates = async () => {
    const ok = await confirm({
      title: 'Remove Duplicate Records',
      message: `Found ${legacyDuplicateCount} duplicate record(s) with the same class & student/admission ID. Keep only the latest unique record for each student?`,
      variant: 'danger',
      confirmLabel: 'Clean Duplicates',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    const res = await deduplicateResults();
    setNotice({
      type: 'success',
      text: `Cleaned ${res.removedCount} duplicate(s). ${res.keptCount} unique record(s) remain.`
    });
  };

  const openDocsStudio = (tab: 'marksheets' | 'admitcards', specificIds?: string[]) => {
    const targetIds =
      specificIds && specificIds.length > 0
        ? specificIds
        : selectedIds.length > 0
          ? selectedIds
          : filteredRows.map((r) => r.id);

    try {
      sessionStorage.setItem(SELECTED_DOCS_STORAGE_KEY, JSON.stringify(targetIds));
    } catch {
      // ignore storage errors
    }

    navigate('/admin/results/documents', {
      state: {
        tab,
        selectedResultIds: targetIds,
        scope: 'selected',
        className: classFilter !== 'ALL' ? classFilter : undefined,
        examName: examFilter !== 'ALL' ? examFilter : undefined
      }
    });
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirm({
      title: 'Remove Selected Results',
      message: `Delete ${selectedIds.length} selected unique result record(s)?`,
      variant: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    const delSet = new Set(selectedIds);
    setResults((prev) => prev.filter((r) => !delSet.has(r.id)));
    setSelectedIds([]);
  };

  const handleDeleteOne = async (id: string, name: string) => {
    const ok = await confirm({
      title: 'Delete Result Record',
      message: `Delete result record for ${name}?`,
      variant: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (!ok) return;
    setResults((prev) => prev.filter((r) => r.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const hasFilters = classFilter !== 'ALL' || examFilter !== 'ALL' || statusFilter !== 'ALL' || searchTerm.trim() !== '';

  return (
    <div className="space-y-2">
      {/* Band 1: Unified Dark Gradient Command Header */}
      <div className="rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-teal-950 shadow-md overflow-hidden border border-indigo-900/60">
        <div className="h-[2px] w-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400" />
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
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shadow-sm shrink-0">
              <ClipboardList className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-sm font-black text-white tracking-tight whitespace-nowrap">
              Imported &amp; Saved Students
            </h1>
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold whitespace-nowrap">
              <ShieldCheck className="w-3 h-3" /> Unique Class + ID
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase text-cyan-200">Unique</span>
              <span className="text-xs font-black text-white font-mono tabular-nums">{stats.total}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase text-emerald-200">Pass</span>
              <span className="text-xs font-black text-emerald-100 font-mono tabular-nums">{stats.pass}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase text-rose-200">Fail</span>
              <span className="text-xs font-black text-rose-100 font-mono tabular-nums">{stats.fail}</span>
            </div>
            <div className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <span className="text-[10px] font-bold uppercase text-amber-200">Saved</span>
              <span className="text-xs font-black text-amber-100 font-mono tabular-nums">{savedResultBatches.length}</span>
            </div>

            {legacyDuplicateCount > 0 && (
              <button
                type="button"
                onClick={handleCleanDuplicates}
                className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Clean Dup ({legacyDuplicateCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenSaveBar}
              disabled={filteredRows.length === 0 && selectedIds.length === 0}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-45 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Save className="w-3 h-3" />
              <span>Save Loaded</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/results/import')}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <FileSpreadsheet className="w-3 h-3" />
              <span>Import</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0 && selectedIds.length === 0}
              onClick={() => openDocsStudio('marksheets')}
              className="h-7 px-2.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 disabled:opacity-45 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Award className="w-3 h-3" />
              <span>
                Marksheets &amp; Admit ({selectedIds.length > 0 ? selectedIds.length : filteredRows.length})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          className={cn(
            'px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-semibold',
            notice.type === 'success' && 'bg-emerald-50 border-emerald-200 text-emerald-800',
            notice.type === 'warning' && 'bg-amber-50 border-amber-200 text-amber-800',
            notice.type === 'error' && 'bg-rose-50 border-rose-200 text-rose-800'
          )}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 hover:bg-black/5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Save Loaded Batch Bar */}
      {showSaveBar && (
        <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-50 via-blue-50 to-indigo-50 border border-cyan-300 shadow-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <FolderCheck className="w-4 h-4 text-cyan-700 shrink-0" />
            <span className="text-[11px] font-black text-slate-900 whitespace-nowrap">
              Save {selectedIds.length > 0 ? `${selectedIds.length} Selected` : `${filteredRows.length} Loaded`} Unique Student(s):
            </span>
            <input
              type="text"
              value={batchNameInput}
              onChange={(e) => setBatchNameInput(e.target.value)}
              placeholder="e.g. Class 10 · Half Yearly 2026"
              className="h-7 px-2.5 flex-1 max-w-xs rounded-lg border border-cyan-300 bg-white text-[11.5px] font-bold text-slate-900 outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSaveCurrentBatch}
              disabled={isSavingBatch}
              className="h-7 px-3 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              {isSavingBatch ? 'Saving...' : 'Confirm Save'}
            </button>
            <button
              type="button"
              onClick={() => setShowSaveBar(false)}
              className="h-7 px-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Band 2: Filters + Saved Batches Dropdown + Dense Excel-Bordered Table */}
      <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-146px)]">
        <div className="px-2.5 py-1.5 border-b border-indigo-200/80 bg-gradient-to-r from-slate-50 via-amber-50/40 to-cyan-50/50 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Persistent Saved Batches Dropdown */}
            <label className="flex items-center gap-1 h-7 pl-2 pr-1 rounded-lg border border-amber-300 bg-amber-50/70 text-[10px] font-black uppercase text-amber-900 shrink-0">
              <FolderCheck className="w-3 h-3" />
              <select
                aria-label="Select Loaded or Saved Batch"
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value);
                  setSelectedIds([]);
                }}
                className="h-6 bg-transparent text-[11px] font-bold text-slate-900 outline-none cursor-pointer normal-case max-w-[240px]"
              >
                <option value="ALL">All Unique ({uniqueAllResults.length})</option>
                <option value="LATEST">Latest Import ({latestCount})</option>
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

            {activeSavedBatch && (
              <button
                type="button"
                onClick={handleDeleteBatch}
                className="h-7 w-7 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                title={`Delete saved batch "${activeSavedBatch.name}"`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            {(['ALL', 'Pass', 'Fail'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'h-7 px-2 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0',
                  statusFilter === st
                    ? st === 'Pass'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : st === 'Fail'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                )}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 flex-1 sm:flex-initial justify-end">
            <div className="relative w-full sm:w-44">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-indigo-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, ID, roll..."
                className="w-full h-7 pl-7 pr-6 rounded-lg border border-indigo-200 bg-white text-[11px] font-medium outline-none focus:border-indigo-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-7 px-2 rounded-lg border border-indigo-300 bg-indigo-50/70 text-[11px] font-bold text-indigo-950 outline-none cursor-pointer"
            >
              <option value="ALL">All Classes ({sourceRows.length})</option>
              {uniqueClasses.map((c) => (
                <option key={c} value={c}>
                  {c} ({classCounts[normalizeResultClassBase(c)] || 0})
                </option>
              ))}
            </select>
            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="h-7 px-2 rounded-lg border border-indigo-200 bg-white text-[11px] font-bold text-indigo-900 outline-none cursor-pointer max-w-[160px]"
            >
              <option value="ALL">All Exams</option>
              {uniqueExams.map((ex) => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setClassFilter('ALL');
                  setExamFilter('ALL');
                  setStatusFilter('ALL');
                  setSearchTerm('');
                }}
                className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Excel-Bordered Table */}
        <div className="overflow-auto flex-1">
          <table className="w-full text-left text-[11px] text-slate-800 border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300/60 [&_td]:border [&_td]:border-slate-300">
            <thead className="bg-gradient-to-r from-indigo-900 via-blue-900 to-teal-800 text-white font-bold sticky top-0 z-10 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-2 py-1.5 w-9 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisible}
                    className="inline-flex items-center justify-center cursor-pointer text-white"
                    title={allVisibleSelected ? 'Deselect visible' : 'Select all visible'}
                  >
                    {allVisibleSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                  </button>
                </th>
                <th className="px-2 py-1.5 w-14 text-center">Roll</th>
                <th className="px-2.5 py-1.5">Student &amp; Adm/ID</th>
                <th className="px-2 py-1.5 w-24 text-center">Class</th>
                <th className="px-2.5 py-1.5">Examination</th>
                <th className="px-2.5 py-1.5 text-right w-28">Score</th>
                <th className="px-2 py-1.5 text-center w-14">Grade</th>
                <th className="px-2 py-1.5 text-center w-20">Status</th>
                <th className="px-2 py-1.5 text-center w-36">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => {
                const matched = findMatchingStudent(students, row.studentId, row.studentName, row.className);
                const displayRoll = resolveResultRoll(matched, row);
                const isSelected = selectedSet.has(row.id);
                const isLatest = latestIdSet.has(row.id);
                return (
                  <tr
                    key={row.id}
                    className={cn(
                      'transition-colors hover:bg-indigo-50/75',
                      isSelected ? 'bg-purple-50/80' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                    )}
                  >
                    <td className="px-2 py-1 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(row.id)}
                        className="rounded border-slate-400 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      />
                    </td>
                    <td className="px-2 py-1 text-center font-mono font-bold text-indigo-900 bg-indigo-50/35 tabular-nums">
                      {displayRoll || '-'}
                    </td>
                    <td className="px-2.5 py-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-950 truncate">{row.studentName}</span>
                        <span className="text-[10px] font-mono text-slate-700 tabular-nums shrink-0">
                          {isLatest ? <span className="text-amber-700 font-black mr-1.5">NEW</span> : null}
                          {row.studentId}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-1 text-center font-bold text-teal-900 bg-teal-50/35 whitespace-nowrap">
                      {row.className}
                    </td>
                    <td className="px-2.5 py-1 font-semibold text-slate-800 whitespace-nowrap">
                      {row.examName}
                    </td>
                    <td className="px-2.5 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="font-black text-slate-950">{Number(row.percentage || 0).toFixed(1)}%</span>
                      <span className="text-[10px] text-slate-600 ml-1">({row.totalMarks})</span>
                    </td>
                    <td className="px-2 py-1 text-center font-mono font-black text-indigo-900">
                      {row.grade}
                    </td>
                    <td
                      className={cn(
                        'px-2 py-1 text-center font-bold whitespace-nowrap',
                        row.status === 'Pass' ? 'bg-emerald-50/80 text-emerald-800' : 'bg-rose-50/80 text-rose-800'
                      )}
                    >
                      {row.status === 'Pass' ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> Fail
                        </span>
                      )}
                    </td>
                    <td className="px-1.5 py-1 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDocsStudio('marksheets', [row.id])}
                          className="h-6 px-2 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Generate Marksheet"
                        >
                          <Award className="w-2.5 h-2.5" /> MS
                        </button>
                        <button
                          type="button"
                          onClick={() => openDocsStudio('admitcards', [row.id])}
                          className="h-6 px-2 rounded bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title="Generate Admit Card"
                        >
                          <IdCard className="w-2.5 h-2.5" /> AC
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(row.id, row.studentName)}
                          className="h-6 w-6 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 inline-flex items-center justify-center cursor-pointer border border-rose-200"
                          title="Delete result"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-600 font-medium bg-slate-50/40">
                    {sourceFilter === 'LATEST'
                      ? 'No students in the latest import batch yet. Switch the dropdown to All Unique or a Saved Batch, or import a sheet.'
                      : 'No unique loaded results match this filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Summary Footer */}
        <div className="px-3 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 border-t border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span>Selected: <strong className="text-purple-800">{selectedIds.length}</strong></span>
            <span>Unique Showing: <strong className="text-slate-950">{filteredRows.length}</strong></span>
            {activeSavedBatch && (
              <span className="text-amber-800">
                Batch: <strong>{activeSavedBatch.name}</strong>
              </span>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-slate-600 hover:text-slate-900 underline cursor-pointer font-bold"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="h-6 px-2.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                Delete ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenSaveBar}
              disabled={filteredRows.length === 0 && selectedIds.length === 0}
              className="h-6 px-2.5 rounded-md bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              Save Loaded
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0 && selectedIds.length === 0}
              onClick={() => openDocsStudio('marksheets')}
              className="h-6 px-3 rounded-md bg-gradient-to-r from-fuchsia-600 to-teal-600 hover:from-fuchsia-500 hover:to-teal-500 disabled:opacity-45 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              Open Docs Studio ({selectedIds.length > 0 ? selectedIds.length : filteredRows.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
