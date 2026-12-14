import React, { useMemo, useState } from 'react';
import {
  Trash2,
  RotateCcw,
  Search,
  CheckSquare,
  Square,
  GraduationCap,
  Users,
  FileText,
  BookOpen,
  Wallet,
  Calendar,
  Briefcase,
  ShieldCheck,
  Clock,
  Library,
  AlertCircle,
  CheckCircle2,
  ArchiveRestore,
  X
} from 'lucide-react';
import { useSchool, TrashEntityType, TrashItem } from '@/context/SchoolContext';
import { useConfirm } from '@/context/ConfirmationContext';
import { cn } from '@/lib/utils';

type CategoryFilter =
  | 'all'
  | 'student'
  | 'teacher'
  | 'admission'
  | 'result'
  | 'fee'
  | 'academic'
  | 'staff_other';

const ENTITY_META: Record<
  TrashEntityType,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  student: {
    label: 'Student',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: GraduationCap
  },
  teacher: {
    label: 'Teacher',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Users
  },
  admission: {
    label: 'Admission',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    icon: FileText
  },
  result: {
    label: 'Result',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    icon: BookOpen
  },
  fee: {
    label: 'Fee Receipt',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Wallet
  },
  session: {
    label: 'Session',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock
  },
  course: {
    label: 'Course',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    icon: Library
  },
  event: {
    label: 'Event',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    icon: Calendar
  },
  other_staff: {
    label: 'Other Staff',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Briefcase
  },
  administrator: {
    label: 'Administrator',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    icon: ShieldCheck
  },
  staff_member: {
    label: 'Website Staff',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
    icon: Briefcase
  }
};

const matchesCategory = (item: TrashItem, category: CategoryFilter): boolean => {
  if (category === 'all') return true;
  if (category === 'academic') return item.entityType === 'course' || item.entityType === 'session';
  if (category === 'staff_other') {
    return (
      item.entityType === 'other_staff' ||
      item.entityType === 'administrator' ||
      item.entityType === 'staff_member' ||
      item.entityType === 'event'
    );
  }
  return item.entityType === category;
};

const formatDeletedDate = (iso: string): string => {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
};

export default function Trash() {
  const { trashItems, restoreFromTrash, permanentlyDeleteFromTrash, emptyTrash } = useSchool();
  const { confirm } = useConfirm();

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const categoryCounts = useMemo(() => {
    return {
      all: trashItems.length,
      student: trashItems.filter((i) => i.entityType === 'student').length,
      teacher: trashItems.filter((i) => i.entityType === 'teacher').length,
      admission: trashItems.filter((i) => i.entityType === 'admission').length,
      result: trashItems.filter((i) => i.entityType === 'result').length,
      fee: trashItems.filter((i) => i.entityType === 'fee').length,
      academic: trashItems.filter((i) => i.entityType === 'course' || i.entityType === 'session').length,
      staff_other: trashItems.filter((i) =>
        ['other_staff', 'administrator', 'staff_member', 'event'].includes(i.entityType)
      ).length
    };
  }, [trashItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...trashItems]
      .sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime())
      .filter((item) => {
        if (!matchesCategory(item, category)) return false;
        if (!q) return true;
        const meta = ENTITY_META[item.entityType];
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.subtitle || '').toLowerCase().includes(q) ||
          (item.originalId || '').toLowerCase().includes(q) ||
          (item.deletedBy || '').toLowerCase().includes(q) ||
          (meta?.label || '').toLowerCase().includes(q)
        );
      });
  }, [trashItems, category, searchQuery]);

  const filteredIdSet = useMemo(() => new Set(filteredItems.map((i) => i.id)), [filteredItems]);
  const selectedInView = useMemo(
    () => selectedIds.filter((id) => filteredIdSet.has(id)),
    [selectedIds, filteredIdSet]
  );
  const allSelectedInView =
    filteredItems.length > 0 && selectedInView.length === filteredItems.length;

  const toggleSelectAll = () => {
    if (allSelectedInView) {
      setSelectedIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      filteredItems.forEach((i) => next.add(i.id));
      setSelectedIds(Array.from(next));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleRestoreOne = async (item: TrashItem) => {
    setBusyId(item.id);
    try {
      const ok = await restoreFromTrash(item.id);
      if (ok) {
        setSelectedIds((prev) => prev.filter((id) => id !== item.id));
        showBanner('success', `"${item.title}" restored back to its original list.`);
      } else {
        showBanner('error', `Could not restore "${item.title}". Missing original record payload.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOne = async (item: TrashItem) => {
    const confirmed = await confirm({
      title: 'Delete Permanently',
      message: `Permanently delete "${item.title}" from Trash? This cannot be undone.`,
      confirmLabel: 'Delete Forever',
      variant: 'danger'
    });
    if (!confirmed) return;

    setBusyId(item.id);
    try {
      await permanentlyDeleteFromTrash(item.id);
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      showBanner('success', `"${item.title}" permanently removed.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreSelected = async () => {
    if (selectedInView.length === 0) return;
    setIsBulkBusy(true);
    let restoredCount = 0;
    try {
      for (const id of selectedInView) {
        const ok = await restoreFromTrash(id);
        if (ok) restoredCount += 1;
      }
      setSelectedIds((prev) => prev.filter((id) => !selectedInView.includes(id)));
      showBanner('success', `Restored ${restoredCount} item${restoredCount === 1 ? '' : 's'} successfully.`);
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedInView.length === 0) return;
    const confirmed = await confirm({
      title: 'Delete Selected Forever',
      message: `Permanently delete ${selectedInView.length} selected item${selectedInView.length === 1 ? '' : 's'}? This action cannot be undone.`,
      confirmLabel: 'Delete Forever',
      variant: 'danger'
    });
    if (!confirmed) return;

    setIsBulkBusy(true);
    try {
      for (const id of selectedInView) {
        await permanentlyDeleteFromTrash(id);
      }
      setSelectedIds((prev) => prev.filter((id) => !selectedInView.includes(id)));
      showBanner('success', `Permanently deleted ${selectedInView.length} item${selectedInView.length === 1 ? '' : 's'}.`);
    } finally {
      setIsBulkBusy(false);
    }
  };

  const handleEmptyTrash = async () => {
    if (trashItems.length === 0) return;
    const confirmed = await confirm({
      title: 'Empty Trash Bin',
      message: `Permanently remove all ${trashItems.length} item${trashItems.length === 1 ? '' : 's'} in Trash? They cannot be recovered afterward.`,
      confirmLabel: 'Empty Trash',
      variant: 'danger'
    });
    if (!confirmed) return;

    setIsBulkBusy(true);
    try {
      await emptyTrash();
      setSelectedIds([]);
      showBanner('success', 'Trash emptied.');
    } finally {
      setIsBulkBusy(false);
    }
  };

  const filterChips: {
    id: CategoryFilter;
    label: string;
    count: number;
    activeClass: string;
  }[] = [
    {
      id: 'all',
      label: 'All',
      count: categoryCounts.all,
      activeClass: 'bg-gradient-to-r from-rose-600 to-amber-600 text-white border-transparent shadow-sm'
    },
    {
      id: 'student',
      label: 'Students',
      count: categoryCounts.student,
      activeClass: 'bg-blue-600 text-white border-blue-600 shadow-sm'
    },
    {
      id: 'teacher',
      label: 'Teachers',
      count: categoryCounts.teacher,
      activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
    },
    {
      id: 'admission',
      label: 'Admissions',
      count: categoryCounts.admission,
      activeClass: 'bg-teal-600 text-white border-teal-600 shadow-sm'
    },
    {
      id: 'result',
      label: 'Results',
      count: categoryCounts.result,
      activeClass: 'bg-purple-600 text-white border-purple-600 shadow-sm'
    },
    {
      id: 'fee',
      label: 'Fees',
      count: categoryCounts.fee,
      activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
    },
    {
      id: 'academic',
      label: 'Courses & Sessions',
      count: categoryCounts.academic,
      activeClass: 'bg-cyan-600 text-white border-cyan-600 shadow-sm'
    },
    {
      id: 'staff_other',
      label: 'Staff & Events',
      count: categoryCounts.staff_other,
      activeClass: 'bg-orange-600 text-white border-orange-600 shadow-sm'
    }
  ];

  return (
    <div className="space-y-4">
      {/* Compact Colorful Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  Trash &amp; Recovery Bin
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums bg-rose-50 text-rose-700 border border-rose-200">
                  {trashItems.length}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Deleted students, staff, results, fees &amp; records are saved here for one-click restore.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedInView.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={isBulkBusy}
                  onClick={handleRestoreSelected}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore ({selectedInView.length})
                </button>
                <button
                  type="button"
                  disabled={isBulkBusy}
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete ({selectedInView.length})
                </button>
              </>
            )}

            <button
              type="button"
              disabled={trashItems.length === 0 || isBulkBusy}
              onClick={handleEmptyTrash}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 shadow-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Trash
            </button>
          </div>
        </div>

        {/* Search + Category Pills */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deleted name, ID, class, or type..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-rose-400 focus:ring-2 focus:ring-rose-500/15 text-slate-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {filterChips.map((chip) => {
              const active = category === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setCategory(chip.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap transition-all cursor-pointer shrink-0',
                    active
                      ? chip.activeClass
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  )}
                >
                  <span>{chip.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.2 rounded-md text-[10px] font-mono tabular-nums',
                      active ? 'bg-white/25 text-white' : 'bg-white text-slate-500 border border-slate-200/70'
                    )}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={cn(
            'flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold shadow-xs',
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          )}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current opacity-60 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Empty State */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 sm:p-12 text-center shadow-xs">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-rose-50 to-amber-50 border border-rose-100 flex items-center justify-center text-rose-500">
            <ArchiveRestore className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-slate-800">
            {trashItems.length === 0 ? 'Trash is Empty' : 'No matching deleted items'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
            {trashItems.length === 0
              ? 'Whenever you delete a student, teacher, staff profile, admission, fee receipt, or result, it will appear here so you can restore it safely.'
              : 'Try clearing your search query or switching to the All category.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Compact Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-2 cursor-pointer"
              >
                {allSelectedInView ? (
                  <CheckSquare className="w-4 h-4 text-rose-600" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>Select All ({filteredItems.length})</span>
              </button>
              <span className="text-[11px] text-slate-400">
                {selectedInView.length} selected
              </span>
            </div>

            {filteredItems.map((item) => {
              const meta = ENTITY_META[item.entityType] || {
                label: item.entityType,
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                icon: FileText
              };
              const Icon = meta.icon;
              const isSelected = selectedIds.includes(item.id);
              const isBusy = busyId === item.id || isBulkBusy;

              return (
                <div
                  key={item.id}
                  className={cn(
                    'bg-white rounded-2xl border p-3 shadow-xs transition-all space-y-2.5',
                    isSelected ? 'border-rose-300 ring-2 ring-rose-500/10' : 'border-slate-200/80'
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSelectOne(item.id)}
                      className="mt-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border',
                            meta.badgeClass
                          )}
                        >
                          <Icon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 truncate max-w-[110px]">
                          {item.originalId}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">
                        {item.title}
                      </h3>
                      {item.subtitle && (
                        <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                      )}
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                        <span>{formatDeletedDate(item.deletedAt)}</span>
                        <span className="truncate max-w-[120px]">By {item.deletedBy || 'Admin'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRestoreOne(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteOne(item)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Compact Table */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-slate-500 hover:text-rose-600 cursor-pointer flex items-center"
                        aria-label="Select all items"
                      >
                        {allSelectedInView ? (
                          <CheckSquare className="w-4 h-4 text-rose-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3">Record</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Original ID</th>
                    <th className="py-3 px-3">Deleted On</th>
                    <th className="py-3 px-3">Deleted By</th>
                    <th className="py-3 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredItems.map((item) => {
                    const meta = ENTITY_META[item.entityType] || {
                      label: item.entityType,
                      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                      icon: FileText
                    };
                    const Icon = meta.icon;
                    const isSelected = selectedIds.includes(item.id);
                    const isBusy = busyId === item.id || isBulkBusy;

                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'transition-colors hover:bg-slate-50/80',
                          isSelected && 'bg-rose-50/40'
                        )}
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <button
                            type="button"
                            onClick={() => toggleSelectOne(item.id)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer flex items-center"
                            aria-label={`Select ${item.title}`}
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-rose-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 max-w-xs">
                          <p className="font-bold text-slate-900 truncate">{item.title}</p>
                          {item.subtitle && (
                            <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border',
                              meta.badgeClass
                            )}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {item.originalId || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDeletedDate(item.deletedAt)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {item.deletedBy || 'Admin'}
                        </td>
                        <td className="py-2.5 pr-4 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRestoreOne(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restore
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteOne(item)}
                              title="Delete Forever"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-all cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
