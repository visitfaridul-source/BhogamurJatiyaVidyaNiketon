import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Minimize2,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  UserX,
  ArrowRightLeft,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Users,
  MapPin,
} from 'lucide-react';
import type {
  DayScheduleAnalysis,
  ResolvedScheduleSlot,
} from '@/lib/substituteEngine';
import { TeacherAvatar } from '@/components/timetable/LiveScheduleWidgets';

const ROWS_PER_TV_PAGE = 8;
const BOARD_PAGE_ROTATE_MS = 7000;

export function StationBoardTvMode({
  schoolName,
  logoUrl,
  now,
  analysis,
  previewTimeMinutes,
  onSelectPreviewTime,
  absentSlideIntervalSec = 5,
  showAbsentSlider = true,
  showFreeStrip = true,
  onExitTv,
  onBack,
}: {
  schoolName: string;
  logoUrl?: string | null;
  now: Date;
  analysis: DayScheduleAnalysis;
  previewTimeMinutes: number | null;
  onSelectPreviewTime: (m: number | null) => void;
  absentSlideIntervalSec?: number;
  showAbsentSlider?: boolean;
  showFreeStrip?: boolean;
  onExitTv: () => void;
  onBack: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [boardPage, setBoardPage] = useState(0);
  const [isBoardAutoPlay, setIsBoardAutoPlay] = useState(true);
  const [absentIndex, setAbsentIndex] = useState(0);
  const [absentDirection, setAbsentDirection] = useState(1);

  const slots = analysis.activePeriodSlots;
  const totalPages = Math.max(1, Math.ceil(slots.length / ROWS_PER_TV_PAGE));
  const absentCount = analysis.absentTeachers.length;

  useEffect(() => {
    if (boardPage >= totalPages) setBoardPage(0);
  }, [totalPages, boardPage]);

  // Auto-cycle departure board pages when more than ROWS_PER_TV_PAGE classes exist
  useEffect(() => {
    if (!isBoardAutoPlay || totalPages <= 1 || shouldReduceMotion) return;
    const id = window.setInterval(() => {
      setBoardPage((prev) => (prev + 1) % totalPages);
    }, BOARD_PAGE_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [isBoardAutoPlay, totalPages, shouldReduceMotion]);

  // Auto-cycle absent teachers slide banner
  useEffect(() => {
    if (absentIndex >= absentCount) setAbsentIndex(0);
  }, [absentCount, absentIndex]);

  useEffect(() => {
    if (!isBoardAutoPlay || absentCount <= 1 || shouldReduceMotion) return;
    const ms = Math.max(2500, absentSlideIntervalSec * 1000);
    const id = window.setInterval(() => {
      setAbsentDirection(1);
      setAbsentIndex((prev) => (prev + 1) % absentCount);
    }, ms);
    return () => window.clearInterval(id);
  }, [isBoardAutoPlay, absentCount, absentSlideIntervalSec, shouldReduceMotion]);

  const visibleRows: ResolvedScheduleSlot[] = useMemo(() => {
    const start = boardPage * ROWS_PER_TV_PAGE;
    return slots.slice(start, start + ROWS_PER_TV_PAGE);
  }, [slots, boardPage]);

  // Compute progress percentage inside current active period
  const periodProgressPct = useMemo(() => {
    const sample = slots[0];
    if (!sample || sample.startMinutes === null || sample.endMinutes === null) return 0;
    if (analysis.liveMode !== 'live') return 0;
    const currentMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const total = sample.endMinutes - sample.startMinutes;
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, ((currentMin - sample.startMinutes) / total) * 100));
  }, [slots, analysis.liveMode, now]);

  // Ticker items for railway/airport scrolling strip
  const tickerItems = useMemo(() => {
    const items: { id: string; tone: string; label: string; text: string }[] = [];

    if (analysis.absentTeachers.length > 0) {
      analysis.absentTeachers.forEach((abs) => {
        const coveredText =
          abs.classes.length > 0
            ? abs.classes
                .slice(0, 3)
                .map(
                  (c) =>
                    `${c.classId} (${c.periodLabel}) → ${c.isSubstitute ? c.effectiveTeacherName : 'OPEN'}`
                )
                .join(' · ')
            : 'No periods scheduled today';
        items.push({
          id: `abs-${abs.key}`,
          tone: 'text-rose-400',
          label: 'ABSENT',
          text: `${abs.name} · ${coveredText}`,
        });
      });
    } else {
      items.push({
        id: 'all-present',
        tone: 'text-emerald-400',
        label: 'FACULTY',
        text: 'All teachers present today · Normal academic schedule running on time',
      });
    }

    if (showFreeStrip && analysis.freeTeachersNow.length > 0) {
      items.push({
        id: 'free-now',
        tone: 'text-cyan-300',
        label: 'FREE NOW',
        text: analysis.freeTeachersNow
          .map((t) => `${t.name} (${t.subject})`)
          .join(' · '),
      });
    }

    const nextOpt = analysis.periodTimeOptions.find((opt) => {
      const cur = now.getHours() * 60 + now.getMinutes();
      return opt.startMinutes > cur;
    });
    if (nextOpt) {
      items.push({
        id: 'next-bell',
        tone: 'text-amber-300',
        label: 'NEXT BELL',
        text: `${nextOpt.label} Period starts at ${nextOpt.time}`,
      });
    }

    return items;
  }, [analysis, showFreeStrip, now]);

  const statusHeadline =
    analysis.liveMode === 'live'
      ? 'ON TIME · LIVE'
      : analysis.liveMode === 'upcoming'
        ? 'NEXT PERIOD'
        : analysis.liveMode === 'manual_preview'
          ? 'PREVIEW MODE'
          : 'DAY PREVIEW';

  const currentAbsent = absentCount > 0 ? analysis.absentTeachers[absentIndex] || analysis.absentTeachers[0] : null;

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col justify-between overflow-x-hidden select-none">
      {/* Subtle architectural scanline SVG accent along top */}
      <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-emerald-400 to-sky-400 shrink-0" />

      {/* 1. Station Header Bar */}
      <header className="bg-[#0B1221] border-b border-slate-800 px-3 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Back + School Crest + Board Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer shrink-0"
              title="Go Back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>

            {logoUrl ? (
              <img
                src={logoUrl}
                alt={schoolName}
                className="w-9 h-9 rounded-md object-contain bg-white/95 p-0.5 shrink-0"
              />
            ) : (
              <svg
                viewBox="0 0 36 36"
                className="w-9 h-9 shrink-0"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="32" height="32" rx="6" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.5" />
                <path d="M10 24V13l8-4 8 4v11" fill="none" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M18 9v15M13 18h10" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-lg font-extrabold tracking-wide uppercase text-white truncate">
                  {schoolName}
                </h1>
                <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono font-bold tracking-widest text-amber-300 uppercase">
                  <Radio className="w-3 h-3 animate-pulse text-emerald-400" />
                  {statusHeadline}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 tracking-wide truncate">
                LIVE CLASS DEPARTURE BOARD · {analysis.dayName.toUpperCase()}, {format(now, 'dd MMM yyyy').toUpperCase()}
              </p>
            </div>
          </div>

          {/* Right: Segmented Digital Clock + Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="bg-[#05080F] border border-slate-700/80 rounded-md px-3 py-1.5 flex items-center gap-3">
              <div className="text-right">
                <div className="font-mono text-lg sm:text-2xl font-black tracking-[0.06em] text-amber-400 leading-none tabular-nums">
                  {format(now, 'HH:mm')}
                  <span className="text-sm sm:text-base text-amber-300/80">
                    :{format(now, 'ss')}
                  </span>
                </div>
                <div className="font-mono text-[9px] text-slate-400 tracking-widest uppercase mt-0.5 tabular-nums">
                  {analysis.activePeriodLabel
                    ? `${analysis.activePeriodLabel.toUpperCase()} · ${analysis.activePeriodTime}`
                    : 'BETWEEN PERIODS'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onExitTv}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit TV</span>
            </button>
          </div>
        </div>

        {/* Live Period Progress Bar */}
        {analysis.liveMode === 'live' && (
          <div className="max-w-[1600px] mx-auto mt-2">
            <div className="h-0.5 w-full bg-slate-800 overflow-hidden rounded-full">
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-400"
                initial={false}
                animate={{ width: `${periodProgressPct}%` }}
                transition={{ duration: 0.8, ease: 'linear' }}
              />
            </div>
          </div>
        )}
      </header>

      {/* 2. Main Departure Board Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-3 flex flex-col gap-3 justify-between">
        {/* Top Economical Telemetry Strip (Real Counts Only) + Period Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1221] border border-slate-800 rounded-md px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 uppercase text-[10px]">Classes</span>
              <span className="font-black text-sky-400 text-sm">{slots.length}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 uppercase text-[10px]">Proxy Active</span>
              <span className="font-black text-amber-400 text-sm">
                {slots.filter((s) => s.isSubstitute).length}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 uppercase text-[10px]">Absent</span>
              <span className="font-black text-rose-400 text-sm">{absentCount}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 uppercase text-[10px]">Free Staff</span>
              <span className="font-black text-emerald-400 text-sm">
                {analysis.freeTeachersNow.length}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => {
                onSelectPreviewTime(null);
                setBoardPage(0);
              }}
              className={`px-2 py-1 rounded text-[10px] font-mono font-bold uppercase transition cursor-pointer whitespace-nowrap ${
                previewTimeMinutes === null
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Live
            </button>
            {analysis.periodTimeOptions.slice(0, 7).map((opt) => (
              <button
                key={`${opt.startMinutes}-${opt.endMinutes}`}
                type="button"
                onClick={() => {
                  onSelectPreviewTime(opt.startMinutes);
                  setBoardPage(0);
                }}
                className={`px-2 py-1 rounded text-[10px] font-mono font-bold uppercase transition cursor-pointer whitespace-nowrap tabular-nums ${
                  previewTimeMinutes === opt.startMinutes
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsBoardAutoPlay((p) => !p)}
              title={isBoardAutoPlay ? 'Pause auto cycle' : 'Resume auto cycle'}
              className="ml-1 p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer shrink-0"
            >
              {isBoardAutoPlay ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 font-mono text-[10px] text-slate-400 tabular-nums">
                <button
                  type="button"
                  onClick={() => setBoardPage((p) => (p - 1 + totalPages) % totalPages)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <span className="px-1">
                  {boardPage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setBoardPage((p) => (p + 1) % totalPages)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Airport / Railway FIDS Split-Flap Table */}
        <div className="flex-1 bg-[#0B1221] border border-slate-800 rounded-md overflow-hidden flex flex-col">
          {/* Board Table Head */}
          <div className="grid grid-cols-12 bg-[#111B2E] border-b border-slate-700/80 px-3 sm:px-4 py-2 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-amber-300">
            <div className="col-span-3 sm:col-span-2">Class</div>
            <div className="col-span-3 sm:col-span-2">Subject</div>
            <div className="col-span-4 sm:col-span-3">Faculty / Live Teacher</div>
            <div className="hidden sm:block sm:col-span-2">Room</div>
            <div className="hidden sm:block sm:col-span-1">Time</div>
            <div className="col-span-2 text-right">Status</div>
          </div>

          {/* Animated Rows */}
          <div className="flex-1 relative min-h-[240px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={`page-${boardPage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.28, ease: 'easeOut' }}
                className="divide-y divide-slate-800/90"
              >
                {visibleRows.length === 0 ? (
                  <div className="py-16 text-center text-slate-400 font-mono text-xs">
                    NO ACTIVE CLASSES SCHEDULED FOR THIS PERIOD
                  </div>
                ) : (
                  visibleRows.map((slot, idx) => {
                    const isSub = slot.isSubstitute;
                    const isOpen = slot.substituteStatus === 'unassigned';
                    const rowTone = idx % 2 === 0 ? 'bg-[#0B1221]' : 'bg-[#0E1628]';

                    return (
                      <motion.div
                        key={`${slot.classId}-${slot.id}-${idx}`}
                        initial={
                          shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotateX: -20 }
                        }
                        animate={{ opacity: 1, rotateX: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: shouldReduceMotion ? 0 : idx * 0.04,
                          ease: 'easeOut',
                        }}
                        style={{ transformPerspective: 600 }}
                        className={`grid grid-cols-12 items-center px-3 sm:px-4 py-2.5 sm:py-3 ${rowTone} hover:bg-slate-800/50 transition-colors gap-1`}
                      >
                        {/* CLASS */}
                        <div className="col-span-3 sm:col-span-2 flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs sm:text-sm font-black text-white tracking-tight truncate">
                            {slot.classId}
                          </span>
                        </div>

                        {/* SUBJECT */}
                        <div className="col-span-3 sm:col-span-2 min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-sky-300 truncate">
                            {slot.subject}
                          </div>
                          <div className="sm:hidden font-mono text-[10px] text-slate-400 tabular-nums truncate">
                            {slot.room || 'Room'} · {slot.periodLabel}
                          </div>
                        </div>

                        {/* TEACHER */}
                        <div className="col-span-4 sm:col-span-3 flex items-center gap-2 min-w-0">
                          <TeacherAvatar
                            name={slot.effectiveTeacherName}
                            avatar={slot.effectiveTeacherAvatar}
                            size="sm"
                            toneOverride={
                              isSub
                                ? 'bg-amber-500 text-slate-950'
                                : isOpen
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-indigo-600 text-white'
                            }
                          />
                          <div className="min-w-0 leading-tight">
                            <div
                              className={`text-xs sm:text-sm font-extrabold truncate ${
                                isSub
                                  ? 'text-amber-300'
                                  : isOpen
                                    ? 'text-rose-400'
                                    : 'text-slate-100'
                              }`}
                            >
                              {slot.effectiveTeacherName}
                            </div>
                            {isSub && (
                              <div className="text-[10px] font-mono text-rose-300/90 truncate">
                                FOR {slot.originalTeacherName}
                              </div>
                            )}
                            {isOpen && (
                              <div className="text-[10px] font-mono text-rose-400 truncate">
                                {slot.originalTeacherName} ABSENT
                              </div>
                            )}
                          </div>
                        </div>

                        {/* ROOM */}
                        <div className="hidden sm:flex sm:col-span-2 items-center gap-1.5 font-mono text-xs font-bold text-slate-200 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">{slot.room || 'ROOM'}</span>
                        </div>

                        {/* TIME */}
                        <div className="hidden sm:flex sm:col-span-1 items-center gap-1 font-mono text-[11px] font-bold text-amber-200 tabular-nums whitespace-nowrap">
                          <Clock className="w-3 h-3 text-slate-500 shrink-0 hidden lg:block" />
                          {slot.startMinutes !== null
                            ? `${Math.floor(slot.startMinutes / 60) % 12 || 12}:${String(slot.startMinutes % 60).padStart(2, '0')}`
                            : slot.periodLabel}
                        </div>

                        {/* STATUS */}
                        <div className="col-span-2 text-right font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
                          {isSub ? (
                            <span className="inline-flex items-center gap-1 text-amber-400">
                              <ArrowRightLeft className="w-3 h-3 shrink-0" />
                              PROXY
                            </span>
                          ) : isOpen ? (
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              OPEN
                            </span>
                          ) : analysis.liveMode === 'live' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                              ONGOING
                            </span>
                          ) : (
                            <span className="text-sky-400">NEXT UP</span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* 3. Absent Teachers Slide Alert Panel (Dark FIDS Style) */}
        {showAbsentSlider && (
          <div className="bg-[#0B1221] border border-slate-800 rounded-md overflow-hidden shrink-0">
            {currentAbsent ? (
              <div className="relative">
                {/* Progress bar */}
                {absentCount > 1 && isBoardAutoPlay && !shouldReduceMotion && (
                  <div className="h-0.5 w-full bg-slate-800 overflow-hidden">
                    <motion.div
                      key={`abs-bar-${currentAbsent.key}-${absentIndex}-${absentSlideIntervalSec}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: absentSlideIntervalSec, ease: 'linear' }}
                      style={{ transformOrigin: 'left center' }}
                      className="h-full bg-gradient-to-r from-rose-500 to-amber-400"
                    />
                  </div>
                )}

                <div className="px-3 sm:px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black uppercase tracking-widest text-rose-400">
                      <UserX className="w-3.5 h-3.5" />
                      Absent Alert ({absentIndex + 1}/{absentCount})
                    </span>
                  </div>

                  <div className="flex-1 overflow-hidden">
                    <AnimatePresence mode="wait" custom={absentDirection}>
                      <motion.div
                        key={currentAbsent.key}
                        custom={absentDirection}
                        initial={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { x: absentDirection >= 0 ? 44 : -44, opacity: 0 }
                        }
                        animate={{ x: 0, opacity: 1 }}
                        exit={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { x: absentDirection >= 0 ? -44 : 44, opacity: 0 }
                        }
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        className="flex flex-wrap items-center gap-x-4 gap-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <TeacherAvatar
                            name={currentAbsent.name}
                            avatar={currentAbsent.avatar}
                            size="sm"
                            toneOverride="bg-rose-600 text-white"
                          />
                          <div>
                            <div className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                              {currentAbsent.name}
                            </div>
                            <div className="font-mono text-[10px] text-rose-300 leading-tight">
                              {currentAbsent.subject} · {currentAbsent.classes.length} class{currentAbsent.classes.length === 1 ? '' : 'es'}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
                          {currentAbsent.classes.length === 0 ? (
                            <span className="text-slate-400">No classes scheduled today</span>
                          ) : (
                            currentAbsent.classes.slice(0, 4).map((c) => (
                              <span key={c.overrideKey} className="inline-flex items-center gap-1.5">
                                <span className="text-sky-300 font-bold">{c.classId}</span>
                                <span className="text-slate-500">({c.periodLabel})</span>
                                <span className="text-slate-500">→</span>
                                <span
                                  className={`font-black ${
                                    c.isSubstitute ? 'text-amber-300' : 'text-rose-400'
                                  }`}
                                >
                                  {c.isSubstitute ? c.effectiveTeacherName : 'OPEN'}
                                </span>
                              </span>
                            ))
                          )}
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {absentCount > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setAbsentDirection(-1);
                          setAbsentIndex((p) => (p - 1 + absentCount) % absentCount);
                        }}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAbsentDirection(1);
                          setAbsentIndex((p) => (p + 1) % absentCount);
                        }}
                        className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-4 py-2 flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-2 font-mono font-bold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ALL FACULTY PRESENT TODAY · NO SUBSTITUTIONS REQUIRED
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] text-cyan-300 tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  {analysis.freeTeachersNow.length} FREE NOW
                </span>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 4. Railway / Airport Scrolling Announcement Ticker */}
      <footer className="bg-[#05080F] border-t border-slate-800 py-2 overflow-hidden shrink-0">
        <div className="flex items-center">
          <div className="bg-amber-400 text-slate-950 font-mono text-[10px] font-black uppercase tracking-widest px-3 py-1 shrink-0 z-10 flex items-center gap-1.5">
            <Radio className="w-3 h-3" />
            NOTICE
          </div>

          <div className="flex-1 overflow-hidden relative">
            {shouldReduceMotion ? (
              <div className="px-4 font-mono text-xs text-slate-200 truncate">
                {tickerItems.map((item) => `${item.label}: ${item.text}`).join('   |   ')}
              </div>
            ) : (
              <motion.div
                className="flex items-center whitespace-nowrap gap-10 pl-6 will-change-transform"
                animate={{ x: ['0%', '-50%'] }}
                transition={{
                  repeat: Infinity,
                  repeatType: 'loop',
                  duration: Math.max(18, tickerItems.length * 10),
                  ease: 'linear',
                }}
              >
                {[...tickerItems, ...tickerItems].map((item, idx) => (
                  <span
                    key={`${item.id}-${idx}`}
                    className="inline-flex items-center gap-2 font-mono text-xs"
                  >
                    <span className={`font-black tracking-wider ${item.tone}`}>
                      [{item.label}]
                    </span>
                    <span className="text-slate-200 font-semibold">{item.text}</span>
                    <span className="text-slate-600 ml-4">◆</span>
                  </span>
                ))}
              </motion.div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
