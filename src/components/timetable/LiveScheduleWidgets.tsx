import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  UserX,
  UserCheck,
  Clock,
  MapPin,
  ArrowRightLeft,
  Radio,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  AbsentTeacherEntry,
  DayScheduleAnalysis,
  ResolvedScheduleSlot,
  ResolvedTeacherInfo,
} from '@/lib/substituteEngine';

const AVATAR_TONES = [
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-sky-600 text-white',
  'bg-amber-600 text-white',
  'bg-violet-600 text-white',
  'bg-teal-600 text-white',
  'bg-rose-600 text-white',
  'bg-blue-700 text-white',
];

const CARD_TOP_ACCENTS = [
  'bg-indigo-600',
  'bg-sky-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-amber-500',
  'bg-teal-600',
  'bg-blue-600',
  'bg-fuchsia-600',
];

export function getInitials(name?: string): string {
  if (!name) return '?';
  const cleaned = name
    .replace(/\b(mr|mrs|ms|miss|dr|prof|md|smt|sri|shri)\.?\s+/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return name.slice(0, 2).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getToneClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function TeacherAvatar({
  name,
  avatar,
  size = 'md',
  toneOverride,
}: {
  name: string;
  avatar?: string;
  size?: 'sm' | 'md' | 'lg';
  toneOverride?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[10px]'
      : size === 'lg'
        ? 'w-14 h-14 text-base'
        : 'w-9 h-9 text-xs';

  if (avatar && !imgFailed) {
    return (
      <img
        src={avatar}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-lg object-cover shrink-0 border border-slate-200 bg-white`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${toneOverride || getToneClass(name)} rounded-lg flex items-center justify-center font-bold shrink-0 tracking-tight`}
    >
      {getInitials(name)}
    </div>
  );
}

export function AbsentTeacherSlideShowcase({
  absentTeachers,
  intervalSec = 5,
  compact = false,
  dayName,
  onManageClick,
}: {
  absentTeachers: AbsentTeacherEntry[];
  intervalSec?: number;
  compact?: boolean;
  dayName?: string;
  onManageClick?: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPlaying, setIsPlaying] = useState(true);

  const count = absentTeachers.length;

  useEffect(() => {
    if (activeIndex >= count) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  useEffect(() => {
    if (!isPlaying || count <= 1 || shouldReduceMotion) return;
    const ms = Math.max(2000, intervalSec * 1000);
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % count);
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, count, intervalSec, shouldReduceMotion]);

  const goPrev = () => {
    if (count <= 1) return;
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % count);
  };

  if (count === 0) {
    return (
      <div className={`rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 ${compact ? 'p-3.5' : 'p-4'} flex items-center justify-between gap-3`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-emerald-950 truncate">
              All Faculty Present{dayName ? ` · ${dayName}` : ''}
            </h3>
            <p className="text-xs text-emerald-800/80 truncate">
              No absent teachers recorded today. Regular timetable is running smoothly.
            </p>
          </div>
        </div>
        {onManageClick && (
          <button
            onClick={onManageClick}
            className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100/70 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
          >
            Manage Absent
          </button>
        )}
      </div>
    );
  }

  const current = absentTeachers[activeIndex] || absentTeachers[0];
  const coveredCount = current.classes.filter((c) => c.isSubstitute).length;
  const unassignedCount = current.classes.length - coveredCount;

  const slideVariants = shouldReduceMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        enter: (dir: number) => ({
          x: dir >= 0 ? 56 : -56,
          opacity: 0,
        }),
        center: {
          x: 0,
          opacity: 1,
        },
        exit: (dir: number) => ({
          x: dir >= 0 ? -56 : 56,
          opacity: 0,
        }),
      };

  return (
    <div className="rounded-xl border border-rose-200 bg-white overflow-hidden">
      {/* Compact colorful header bar */}
      <div className="bg-gradient-to-r from-rose-600 via-rose-500 to-orange-500 text-white px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <UserX className="w-4 h-4 shrink-0" />
          <span className="text-xs sm:text-sm font-bold tracking-tight truncate">
            Absent Teachers Today ({count})
          </span>
          {dayName && (
            <span className="hidden sm:inline text-xs text-rose-100 font-medium">
              · {dayName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {count > 1 && (
            <>
              <span className="text-[11px] font-semibold text-rose-50 tabular-nums mr-1">
                {activeIndex + 1}/{count}
              </span>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                title={isPlaying ? 'Pause Slide' : 'Play Slide'}
                className="p-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={goPrev}
                title="Previous Absent Teacher"
                className="p-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                title="Next Absent Teacher"
                className="p-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onManageClick && (
            <button
              type="button"
              onClick={onManageClick}
              className="ml-1 px-2.5 py-1 rounded-md bg-white text-rose-700 hover:bg-rose-50 text-[11px] font-bold transition whitespace-nowrap cursor-pointer"
            >
              Adjust Proxy
            </button>
          )}
        </div>
      </div>

      {/* Animated slide progress bar */}
      {count > 1 && isPlaying && !shouldReduceMotion && (
        <div className="h-0.5 w-full bg-rose-100 overflow-hidden">
          <motion.div
            key={`${current.key}-${activeIndex}-${intervalSec}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: intervalSec, ease: 'linear' }}
            style={{ transformOrigin: 'left center' }}
            className="h-full bg-gradient-to-r from-rose-500 to-amber-500"
          />
        </div>
      )}

      {/* Slide Content */}
      <div className={`relative overflow-hidden ${compact ? 'p-3.5' : 'p-4'}`}>
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={current.key}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: shouldReduceMotion ? 0.15 : 0.32, ease: 'easeOut' }}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
          >
            {/* Left: Absent teacher profile */}
            <div className="md:col-span-4 flex items-center gap-3.5">
              <div className="relative">
                <TeacherAvatar
                  name={current.name}
                  avatar={current.avatar}
                  size={compact ? 'md' : 'lg'}
                  toneOverride="bg-rose-600 text-white"
                />
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border-2 border-white flex items-center justify-center">
                  <UserX className="w-2.5 h-2.5 text-white" />
                </span>
              </div>
              <div className="min-w-0">
                <h4 className={`font-extrabold text-slate-900 truncate ${compact ? 'text-sm' : 'text-base'}`}>
                  {current.name}
                </h4>
                <p className="text-xs font-medium text-slate-600 truncate">
                  {current.subject || 'Faculty'} ·{' '}
                  <span className="text-rose-700 font-semibold">
                    {current.source === 'both'
                      ? 'Attendance + Manual'
                      : current.source === 'manual'
                        ? 'Marked Absent'
                        : 'Attendance Absent'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {current.classes.length} class{current.classes.length === 1 ? '' : 'es'} today ·{' '}
                  <span className="text-emerald-700 font-semibold">{coveredCount} covered</span>
                  {unassignedCount > 0 && (
                    <>
                      {' · '}
                      <span className="text-amber-700 font-semibold">{unassignedCount} open</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Right: Assigned substitute periods */}
            <div className="md:col-span-8">
              {current.classes.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                  No scheduled classes on {dayName || 'today'} for this teacher.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {current.classes.slice(0, compact ? 4 : 6).map((slot) => (
                    <div
                      key={slot.overrideKey}
                      className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                        slot.isSubstitute
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-amber-50/70 border-amber-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-900 truncate tabular-nums">
                          {slot.classId} · {slot.periodLabel} · {slot.time}
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          {slot.subject}
                        </div>
                      </div>
                      <div className="text-right shrink-0 max-w-[140px]">
                        <div className="flex items-center justify-end gap-1 text-[11px] font-bold truncate">
                          {slot.isSubstitute ? (
                            <>
                              <ArrowRightLeft className="w-3 h-3 text-emerald-700 shrink-0" />
                              <span className="text-emerald-900 truncate">
                                {slot.effectiveTeacherName}
                              </span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                              <span className="text-amber-800 truncate">No Free Sub</span>
                            </>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {slot.isManualOverride
                            ? 'Manual proxy'
                            : slot.isSubstitute
                              ? 'Auto free sub'
                              : 'Needs assign'}
                        </div>
                      </div>
                    </div>
                  ))}
                  {current.classes.length > (compact ? 4 : 6) && (
                    <div className="text-[11px] text-slate-500 px-2 py-1">
                      +{current.classes.length - (compact ? 4 : 6)} more periods covered
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Slide indicator dots */}
        {count > 1 && (
          <div className="flex items-center justify-center gap-1.5 mt-3 pt-2 border-t border-slate-100">
            {absentTeachers.map((t, idx) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setDirection(idx > activeIndex ? 1 : -1);
                  setActiveIndex(idx);
                }}
                aria-label={`Show absent teacher ${t.name}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex ? 'w-6 bg-rose-600' : 'w-2 bg-slate-200 hover:bg-rose-300'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function CurrentlyTeachingBoard({
  analysis,
  previewTimeMinutes,
  onSelectPreviewTime,
  showFreeStrip = true,
  compact = false,
}: {
  analysis: DayScheduleAnalysis;
  previewTimeMinutes: number | null;
  onSelectPreviewTime?: (minutes: number | null) => void;
  showFreeStrip?: boolean;
  compact?: boolean;
}) {
  const modeLabel =
    analysis.liveMode === 'live'
      ? 'Teaching Right Now'
      : analysis.liveMode === 'upcoming'
        ? 'Next Period Preview'
        : analysis.liveMode === 'manual_preview'
          ? 'Selected Period'
          : 'First Period Preview';

  const modeDotClass =
    analysis.liveMode === 'live'
      ? 'bg-emerald-400 animate-pulse'
      : analysis.liveMode === 'upcoming'
        ? 'bg-amber-300'
        : 'bg-sky-300';

  const slotsToDisplay: ResolvedScheduleSlot[] = compact
    ? analysis.activePeriodSlots.slice(0, 6)
    : analysis.activePeriodSlots;

  return (
    <div className="rounded-xl border border-indigo-200 bg-white overflow-hidden">
      {/* Header Strip */}
      <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-sky-600 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${modeDotClass}`} />
          <Radio className="w-4 h-4 shrink-0" />
          <h3 className="text-xs sm:text-sm font-bold tracking-tight">
            {modeLabel}
          </h3>
          {analysis.activePeriodTime && (
            <span className="text-xs text-sky-100 font-medium tabular-nums">
              · {analysis.activePeriodLabel} ({analysis.activePeriodTime})
            </span>
          )}
        </div>

        {/* Period switcher */}
        {onSelectPreviewTime && analysis.periodTimeOptions.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => onSelectPreviewTime(null)}
              className={`px-2 py-1 rounded text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                previewTimeMinutes === null
                  ? 'bg-white text-indigo-800'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              Live
            </button>
            {analysis.periodTimeOptions.slice(0, 7).map((opt) => {
              const isSelected = previewTimeMinutes === opt.startMinutes;
              return (
                <button
                  key={`${opt.startMinutes}-${opt.endMinutes}`}
                  type="button"
                  onClick={() => onSelectPreviewTime(opt.startMinutes)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold transition whitespace-nowrap tabular-nums cursor-pointer ${
                    isSelected
                      ? 'bg-amber-300 text-slate-950 font-bold'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Class Cards */}
      <div className={compact ? 'p-3' : 'p-4'}>
        {slotsToDisplay.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-500">
            No active classes found for this period. Add timetable slots in Custom Pages to display live teachers.
          </div>
        ) : (
          <div
            className={`grid gap-2.5 ${
              compact
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
            }`}
          >
            {slotsToDisplay.map((slot, idx) => {
              const topAccent = slot.isSubstitute
                ? 'bg-emerald-600'
                : slot.substituteStatus === 'unassigned'
                  ? 'bg-rose-600'
                  : CARD_TOP_ACCENTS[idx % CARD_TOP_ACCENTS.length];

              return (
                <div
                  key={`${slot.classId}-${slot.id}-${idx}`}
                  className={`rounded-lg border overflow-hidden flex flex-col justify-between transition ${
                    slot.isSubstitute
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : slot.substituteStatus === 'unassigned'
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-slate-200 bg-slate-50/40 hover:border-indigo-300 hover:bg-white'
                  }`}
                >
                  <div className={`h-1 w-full ${topAccent}`} />
                  <div className="p-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {slot.classId}
                        </div>
                        <div className="text-[11px] font-semibold text-indigo-700 truncate">
                          {slot.subject}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap tabular-nums flex items-center gap-0.5 shrink-0">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {slot.room || 'Room'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1.5 border-t border-slate-200/70">
                      <TeacherAvatar
                        name={slot.effectiveTeacherName}
                        avatar={slot.effectiveTeacherAvatar}
                        size="sm"
                        toneOverride={
                          slot.isSubstitute
                            ? 'bg-emerald-600 text-white'
                            : slot.substituteStatus === 'unassigned'
                              ? 'bg-rose-600 text-white'
                              : undefined
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {slot.effectiveTeacherName}
                        </div>
                        {slot.isSubstitute ? (
                          <div className="text-[10px] font-semibold text-emerald-700 truncate">
                            Sub for {slot.originalTeacherName}
                          </div>
                        ) : slot.substituteStatus === 'unassigned' ? (
                          <div className="text-[10px] font-semibold text-rose-700 truncate">
                            {slot.originalTeacherName} absent
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 tabular-nums truncate">
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            {slot.time}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {compact && analysis.activePeriodSlots.length > 6 && (
          <p className="text-[11px] text-slate-500 mt-2 text-right tabular-nums">
            Showing 6 of {analysis.activePeriodSlots.length} live classes
          </p>
        )}

        {/* Free Teachers Strip */}
        {showFreeStrip && (
          <div className="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-teal-800 shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              Free Now ({analysis.freeTeachersNow.length}):
            </span>
            {analysis.freeTeachersNow.length === 0 ? (
              <span className="text-slate-500 text-[11px]">
                All present teachers are currently taking classes.
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-700 font-medium">
                {analysis.freeTeachersNow.slice(0, 12).map((t: ResolvedTeacherInfo, i: number) => (
                  <span key={t.id} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="text-slate-300 mr-1">·</span>}
                    <UserCheck className="w-3 h-3 text-teal-600 shrink-0" />
                    <span className="font-semibold text-slate-800">{t.name}</span>
                    <span className="text-slate-500">({t.subject})</span>
                  </span>
                ))}
                {analysis.freeTeachersNow.length > 12 && (
                  <span className="text-slate-500">
                    +{analysis.freeTeachersNow.length - 12} more
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
