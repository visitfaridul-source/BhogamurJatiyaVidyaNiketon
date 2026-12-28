import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Minimize2,
  Maximize2,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  UserX,
  ArrowRightLeft,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  VolumeX,
  Bell,
  UserCheck,
  MapPin,
} from 'lucide-react';
import {
  normalizeTeacherKey,
  type DayScheduleAnalysis,
  type ResolvedScheduleSlot,
  type ResolvedTeacherInfo,
} from '@/lib/substituteEngine';
import { TeacherAvatar } from '@/components/timetable/LiveScheduleWidgets';

const TEACHING_ROWS_PER_PAGE = 4;
const FREE_ROWS_PER_PAGE = 4;
const BOARD_CYCLE_SEC = 6;

interface FreeTeacherBoardEntry {
  teacher: ResolvedTeacherInfo;
  nextSlot: ResolvedScheduleSlot | null;
  allottedCount: number;
  allottedSummary: string;
  hasProxyDuty: boolean;
}

function playStationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    // Classic gentle two-tone station chime (E5 -> C5)
    playTone(659.25, now, 0.45);
    playTone(523.25, now + 0.35, 0.65);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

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
  const [teachingPage, setTeachingPage] = useState(0);
  const [freePage, setFreePage] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [absentIndex, setAbsentIndex] = useState(0);
  const [absentDirection, setAbsentDirection] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(false);
  const lastPeriodKeyRef = useRef<string>('');

  const teachingSlots = analysis.activePeriodSlots;
  const teachingTotalPages = Math.max(1, Math.ceil(teachingSlots.length / TEACHING_ROWS_PER_PAGE));

  // Build Free Teachers enriched with their allotted classes today & next upcoming class
  const freeTeacherEntries: FreeTeacherBoardEntry[] = useMemo(() => {
    const activeEnd = teachingSlots[0]?.endMinutes ?? null;
    const currentMin = now.getHours() * 60 + now.getMinutes();
    const refMin = activeEnd !== null && analysis.liveMode === 'live' ? activeEnd : currentMin;

    return analysis.freeTeachersNow.map((teacher) => {
      const tKey = normalizeTeacherKey(teacher.name);
      const mySlots = analysis.allSlots
        .filter((s) => !s.isBreak && normalizeTeacherKey(s.effectiveTeacherName) === tKey)
        .sort((a, b) => (a.startMinutes ?? 9999) - (b.startMinutes ?? 9999));

      const nextSlot =
        mySlots.find((s) => (s.startMinutes ?? 0) >= refMin) || mySlots[0] || null;

      const classList = Array.from(new Set(mySlots.map((s) => s.classId)));
      const allottedSummary =
        classList.length === 0
          ? 'Standby · Proxy Duty'
          : classList.slice(0, 3).join(', ') + (classList.length > 3 ? ` +${classList.length - 3}` : '');

      return {
        teacher,
        nextSlot,
        allottedCount: mySlots.length,
        allottedSummary,
        hasProxyDuty: mySlots.some((s) => s.isSubstitute),
      };
    });
  }, [analysis.freeTeachersNow, analysis.allSlots, teachingSlots, now, analysis.liveMode]);

  const freeTotalPages = Math.max(1, Math.ceil(freeTeacherEntries.length / FREE_ROWS_PER_PAGE));
  const absentCount = analysis.absentTeachers.length;

  // Keep page indices valid
  useEffect(() => {
    if (teachingPage >= teachingTotalPages) setTeachingPage(0);
  }, [teachingTotalPages, teachingPage]);

  useEffect(() => {
    if (freePage >= freeTotalPages) setFreePage(0);
  }, [freeTotalPages, freePage]);

  useEffect(() => {
    if (absentIndex >= absentCount) setAbsentIndex(0);
  }, [absentCount, absentIndex]);

  // Trigger optional station chime when active period changes
  useEffect(() => {
    const key = `${analysis.liveMode}:${analysis.activePeriodLabel}:${analysis.activePeriodTime}`;
    if (lastPeriodKeyRef.current && lastPeriodKeyRef.current !== key && chimeEnabled && analysis.liveMode === 'live') {
      playStationChime();
    }
    lastPeriodKeyRef.current = key;
  }, [analysis.liveMode, analysis.activePeriodLabel, analysis.activePeriodTime, chimeEnabled]);

  // Synchronized smooth auto-rotation for BOTH boards (3–4 teachers per batch)
  useEffect(() => {
    if (!isAutoPlay || shouldReduceMotion) return;
    if (teachingTotalPages <= 1 && freeTotalPages <= 1) return;

    const id = window.setInterval(() => {
      if (teachingTotalPages > 1) {
        setTeachingPage((prev) => (prev + 1) % teachingTotalPages);
      }
      if (freeTotalPages > 1) {
        setFreePage((prev) => (prev + 1) % freeTotalPages);
      }
    }, BOARD_CYCLE_SEC * 1000);

    return () => window.clearInterval(id);
  }, [isAutoPlay, teachingTotalPages, freeTotalPages, shouldReduceMotion]);

  // Auto-cycle absent teachers alert slider
  useEffect(() => {
    if (!isAutoPlay || absentCount <= 1 || shouldReduceMotion) return;
    const ms = Math.max(2500, absentSlideIntervalSec * 1000);
    const id = window.setInterval(() => {
      setAbsentDirection(1);
      setAbsentIndex((prev) => (prev + 1) % absentCount);
    }, ms);
    return () => window.clearInterval(id);
  }, [isAutoPlay, absentCount, absentSlideIntervalSec, shouldReduceMotion]);

  // Browser Fullscreen tracking
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  }, []);

  // Keyboard shortcuts for TV kiosk control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsAutoPlay((p) => !p);
      } else if (e.key === 'ArrowRight') {
        if (teachingTotalPages > 1) setTeachingPage((p) => (p + 1) % teachingTotalPages);
        if (freeTotalPages > 1) setFreePage((p) => (p + 1) % freeTotalPages);
      } else if (e.key === 'ArrowLeft') {
        if (teachingTotalPages > 1) setTeachingPage((p) => (p - 1 + teachingTotalPages) % teachingTotalPages);
        if (freeTotalPages > 1) setFreePage((p) => (p - 1 + freeTotalPages) % freeTotalPages);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
        onExitTv();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [teachingTotalPages, freeTotalPages, toggleFullscreen, onExitTv]);

  const visibleTeachingRows: ResolvedScheduleSlot[] = useMemo(() => {
    const start = teachingPage * TEACHING_ROWS_PER_PAGE;
    return teachingSlots.slice(start, start + TEACHING_ROWS_PER_PAGE);
  }, [teachingSlots, teachingPage]);

  const visibleFreeRows: FreeTeacherBoardEntry[] = useMemo(() => {
    const start = freePage * FREE_ROWS_PER_PAGE;
    return freeTeacherEntries.slice(start, start + FREE_ROWS_PER_PAGE);
  }, [freeTeacherEntries, freePage]);

  // Period countdown & progress bar
  const { periodProgressPct, bellCountdownText, bellCountdownLabel } = useMemo(() => {
    const curSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    const sample = teachingSlots[0];

    if (
      analysis.liveMode === 'live' &&
      sample &&
      sample.startMinutes !== null &&
      sample.endMinutes !== null
    ) {
      const startSec = sample.startMinutes * 60;
      const endSec = sample.endMinutes * 60;
      const remainSec = Math.max(0, endSec - curSec);
      const mins = Math.floor(remainSec / 60);
      const secs = remainSec % 60;
      const pct = endSec > startSec ? Math.min(100, Math.max(0, ((curSec - startSec) / (endSec - startSec)) * 100)) : 0;
      return {
        periodProgressPct: pct,
        bellCountdownText: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
        bellCountdownLabel: 'BELL IN',
      };
    }

    const nextOpt = analysis.periodTimeOptions.find((opt) => opt.startMinutes * 60 > curSec);
    if (nextOpt) {
      const remainSec = Math.max(0, nextOpt.startMinutes * 60 - curSec);
      const hrs = Math.floor(remainSec / 3600);
      const mins = Math.floor((remainSec % 3600) / 60);
      const secs = remainSec % 60;
      return {
        periodProgressPct: 0,
        bellCountdownText:
          hrs > 0
            ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
            : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
        bellCountdownLabel: `${nextOpt.label.toUpperCase()} IN`,
      };
    }

    return {
      periodProgressPct: 0,
      bellCountdownText: '--:--',
      bellCountdownLabel: 'CLOSED',
    };
  }, [now, teachingSlots, analysis.liveMode, analysis.periodTimeOptions]);

  // Airport/Railway Scrolling Notice Ticker items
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
                .join('  ·  ')
            : 'No classes scheduled today';
        items.push({
          id: `abs-${abs.key}`,
          tone: 'text-rose-400',
          label: 'ABSENT',
          text: `${abs.name}  ·  ${coveredText}`,
        });
      });
    } else {
      items.push({
        id: 'all-present',
        tone: 'text-emerald-400',
        label: 'FACULTY',
        text: 'All teachers present today · Normal schedule running on time',
      });
    }

    if (showFreeStrip && freeTeacherEntries.length > 0) {
      items.push({
        id: 'free-now',
        tone: 'text-cyan-300',
        label: 'FREE NOW',
        text: freeTeacherEntries
          .map((e) => `${e.teacher.name} (${e.allottedSummary})`)
          .join('  ·  '),
      });
    }

    return items;
  }, [analysis.absentTeachers, showFreeStrip, freeTeacherEntries]);

  const statusHeadline =
    analysis.liveMode === 'live'
      ? 'LIVE ON AIR'
      : analysis.liveMode === 'upcoming'
        ? 'NEXT PERIOD'
        : analysis.liveMode === 'manual_preview'
          ? 'PREVIEW'
          : 'SCHEDULE';

  const currentAbsent =
    absentCount > 0 ? analysis.absentTeachers[absentIndex] || analysis.absentTeachers[0] : null;

  return (
    <div className="min-h-screen bg-[#060A13] text-slate-100 flex flex-col justify-between overflow-x-hidden select-none">
      {/* Top Signal Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 shrink-0" />

      {/* 1. Economical High-Visibility Terminal Header */}
      <header className="bg-[#0B1221] border-b-2 border-slate-800 px-3 sm:px-5 py-2 shrink-0">
        <div className="max-w-[1920px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Back + Crest + Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs sm:text-sm font-black transition cursor-pointer shrink-0"
              title="Go Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            {logoUrl ? (
              <img
                src={logoUrl}
                alt={schoolName}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-contain bg-white p-0.5 shrink-0"
              />
            ) : (
              <svg viewBox="0 0 36 36" className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" aria-hidden="true">
                <rect x="2" y="2" width="32" height="32" rx="6" fill="#1E293B" stroke="#FBBF24" strokeWidth="1.6" />
                <path d="M10 24V13l8-4 8 4v11" fill="none" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M18 9v15M13 18h10" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-base sm:text-xl lg:text-2xl font-black tracking-wide uppercase text-white truncate leading-tight">
                  {schoolName}
                </h1>
                <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-mono font-black tracking-widest text-emerald-400 uppercase shrink-0">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  {statusHeadline}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs lg:text-sm font-mono font-bold text-slate-300 tracking-wide truncate">
                {analysis.dayName.toUpperCase()}, {format(now, 'dd MMM yyyy').toUpperCase()}
                {analysis.activePeriodLabel ? ` · ${analysis.activePeriodLabel.toUpperCase()} (${analysis.activePeriodTime})` : ''}
              </p>
            </div>
          </div>

          {/* Right: Countdown + Giant Clock + TV Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Next Bell Countdown Box */}
            <div className="hidden md:flex flex-col items-center justify-center bg-[#04070D] border-2 border-cyan-500/40 rounded-lg px-3 py-1">
              <span className="font-mono text-[9px] font-black tracking-widest text-cyan-300 flex items-center gap-1">
                <Bell className="w-2.5 h-2.5" />
                {bellCountdownLabel}
              </span>
              <span className="font-mono text-lg lg:text-2xl font-black text-cyan-300 tabular-nums leading-none mt-0.5">
                {bellCountdownText}
              </span>
            </div>

            {/* Digital Clock */}
            <div className="bg-[#04070D] border-2 border-slate-700 rounded-lg px-3 sm:px-4 py-1 text-right">
              <div className="font-mono text-2xl sm:text-3xl lg:text-4xl font-black tracking-[0.04em] text-amber-400 leading-none tabular-nums">
                {format(now, 'HH:mm')}
                <span className="text-base sm:text-xl lg:text-2xl text-amber-300/80">
                  :{format(now, 'ss')}
                </span>
              </div>
            </div>

            {/* Chime Sound Toggle */}
            <button
              type="button"
              onClick={() => {
                setChimeEnabled((prev) => {
                  const next = !prev;
                  if (next) playStationChime();
                  return next;
                });
              }}
              title={chimeEnabled ? 'Mute Bell Chime' : 'Enable Period Bell Chime'}
              className={`p-2 rounded-lg border transition cursor-pointer shrink-0 ${
                chimeEnabled
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {chimeEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Fullscreen Kiosk Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen TV (F)'}
              className="hidden sm:inline-flex p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 transition cursor-pointer shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onExitTv}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap"
            >
              <Minimize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Exit TV</span>
            </button>
          </div>
        </div>

        {/* Live Period Progress Line */}
        {analysis.liveMode === 'live' && (
          <div className="max-w-[1920px] mx-auto mt-1.5">
            <div className="h-1 w-full bg-slate-800 overflow-hidden rounded-full">
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-400"
                initial={false}
                animate={{ width: `${periodProgressPct}%` }}
                transition={{ duration: 0.8, ease: 'linear' }}
              />
            </div>
          </div>
        )}
      </header>

      {/* 2. Dual Rotating Airport Boards */}
      <main className="flex-1 max-w-[1920px] w-full mx-auto px-3 sm:px-5 py-2.5 flex flex-col gap-2.5">
        {/* Compact Control & Live Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1221] border-2 border-slate-800 rounded-lg px-3.5 py-1.5">
          <div className="flex flex-wrap items-center gap-x-5 lg:gap-x-7 gap-y-1 font-mono tabular-nums">
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-300 uppercase text-[11px] sm:text-xs font-bold">Teaching</span>
              <span className="font-black text-sky-400 text-lg sm:text-2xl leading-none">
                {teachingSlots.length}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-300 uppercase text-[11px] sm:text-xs font-bold">Proxy</span>
              <span className="font-black text-amber-400 text-lg sm:text-2xl leading-none">
                {teachingSlots.filter((s) => s.isSubstitute).length}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-300 uppercase text-[11px] sm:text-xs font-bold">Free</span>
              <span className="font-black text-emerald-400 text-lg sm:text-2xl leading-none">
                {freeTeacherEntries.length}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-300 uppercase text-[11px] sm:text-xs font-bold">Absent</span>
              <span className="font-black text-rose-400 text-lg sm:text-2xl leading-none">
                {absentCount}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => {
                onSelectPreviewTime(null);
                setTeachingPage(0);
                setFreePage(0);
              }}
              className={`px-2.5 py-1 rounded text-xs font-mono font-black uppercase transition cursor-pointer whitespace-nowrap ${
                previewTimeMinutes === null
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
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
                  setTeachingPage(0);
                  setFreePage(0);
                }}
                className={`px-2.5 py-1 rounded text-xs font-mono font-black uppercase transition cursor-pointer whitespace-nowrap tabular-nums ${
                  previewTimeMinutes === opt.startMinutes
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsAutoPlay((p) => !p)}
              title={isAutoPlay ? 'Pause rotation (Space)' : 'Resume rotation (Space)'}
              className="ml-1 p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer shrink-0"
            >
              {isAutoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Dual Grid: Main Teaching Board (Teacher FIRST!) + Free Teachers Board */}
        <div
          className={`flex-1 grid grid-cols-1 gap-3 ${
            showFreeStrip ? 'xl:grid-cols-12' : ''
          }`}
        >
          {/* LEFT BOARD: TEACHING NOW (Teacher Name FIRST · 4 per batch) */}
          <section
            className={`${
              showFreeStrip ? 'xl:col-span-7' : ''
            } bg-[#0B1221] border-2 border-slate-700/90 rounded-lg overflow-hidden flex flex-col`}
          >
            {/* Board Title Bar */}
            <div className="bg-[#111E35] border-b border-slate-700 px-4 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <h2 className="font-mono text-sm sm:text-base lg:text-lg font-black uppercase tracking-wider text-white truncate">
                  Teaching Now
                </h2>
                <span className="text-xs font-mono font-bold text-slate-400 tabular-nums shrink-0">
                  ({teachingSlots.length})
                </span>
              </div>

              <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums shrink-0">
                {teachingTotalPages > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setTeachingPage((p) => (p - 1 + teachingTotalPages) % teachingTotalPages)
                      }
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1">
                      {teachingPage + 1}/{teachingTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTeachingPage((p) => (p + 1) % teachingTotalPages)}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Smooth Cycle Countdown Bar */}
            {teachingTotalPages > 1 && isAutoPlay && !shouldReduceMotion && (
              <div className="h-1 w-full bg-slate-800 overflow-hidden">
                <motion.div
                  key={`teach-prog-${teachingPage}-${previewTimeMinutes ?? 'live'}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: BOARD_CYCLE_SEC, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                />
              </div>
            )}

            {/* Column Headers — TEACHER NAME FIRST */}
            <div className="grid grid-cols-12 bg-[#0F1A2E] border-b border-slate-700 px-3 sm:px-4 py-2 font-mono text-[11px] sm:text-xs lg:text-sm font-black uppercase tracking-widest text-amber-300">
              <div className="col-span-5">Teacher Name</div>
              <div className="col-span-3">Class & Room</div>
              <div className="col-span-2">Subject</div>
              <div className="col-span-2 text-right">Status</div>
            </div>

            {/* 4 Large Animated Rows */}
            <div className="flex-1 flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`t-page-${teachingPage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="divide-y-2 divide-slate-800/90 w-full"
                >
                  {visibleTeachingRows.length === 0 ? (
                    <div className="py-16 text-center font-mono text-base sm:text-xl font-bold text-slate-400">
                      NO ACTIVE CLASSES NOW
                    </div>
                  ) : (
                    visibleTeachingRows.map((slot, idx) => {
                      const isSub = slot.isSubstitute;
                      const isOpen = slot.substituteStatus === 'unassigned';
                      const rowTone = idx % 2 === 0 ? 'bg-[#0B1221]' : 'bg-[#0E182D]';

                      return (
                        <motion.div
                          key={`${slot.classId}-${slot.id}-${idx}`}
                          initial={
                            shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotateX: -22 }
                          }
                          animate={{ opacity: 1, rotateX: 0 }}
                          transition={{
                            duration: 0.3,
                            delay: shouldReduceMotion ? 0 : idx * 0.06,
                            ease: 'easeOut',
                          }}
                          style={{ transformPerspective: 700 }}
                          className={`grid grid-cols-12 items-center px-3 sm:px-4 py-4 sm:py-5 gap-2 ${rowTone}`}
                        >
                          {/* 1. TEACHER NAME FIRST (HUGE 12FT READABLE) */}
                          <div className="col-span-5 flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <div className="hidden sm:block shrink-0">
                              <TeacherAvatar
                                name={slot.effectiveTeacherName}
                                avatar={slot.effectiveTeacherAvatar}
                                size="md"
                                toneOverride={
                                  isSub
                                    ? 'bg-amber-400 text-slate-950'
                                    : isOpen
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-indigo-600 text-white'
                                }
                              />
                            </div>
                            <div className="min-w-0 leading-tight">
                              <div
                                className={`text-base sm:text-xl lg:text-[26px] font-black truncate ${
                                  isSub
                                    ? 'text-amber-300'
                                    : isOpen
                                      ? 'text-rose-400'
                                      : 'text-white'
                                }`}
                              >
                                {slot.effectiveTeacherName}
                              </div>
                              {isSub && (
                                <div className="text-[11px] sm:text-sm font-mono font-bold text-rose-300 truncate">
                                  FOR {slot.originalTeacherName}
                                </div>
                              )}
                              {isOpen && (
                                <div className="text-[11px] sm:text-sm font-mono font-bold text-rose-400 truncate">
                                  {slot.originalTeacherName} ABSENT
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 2. CLASS & ROOM */}
                          <div className="col-span-3 min-w-0 leading-tight">
                            <div className="font-mono text-base sm:text-xl lg:text-2xl font-black text-amber-200 truncate">
                              {slot.classId}
                            </div>
                            <div className="flex items-center gap-1 font-mono text-[11px] sm:text-sm font-bold text-slate-300 truncate">
                              <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 hidden sm:block" />
                              {slot.room || 'Room'}
                            </div>
                          </div>

                          {/* 3. SUBJECT */}
                          <div className="col-span-2 min-w-0">
                            <div className="text-sm sm:text-base lg:text-xl font-extrabold text-sky-300 truncate">
                              {slot.subject}
                            </div>
                          </div>

                          {/* 4. STATUS */}
                          <div className="col-span-2 text-right font-mono text-xs sm:text-sm lg:text-lg font-black uppercase tracking-wider whitespace-nowrap">
                            {isSub ? (
                              <span className="inline-flex items-center gap-1 text-amber-400">
                                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                PROXY
                              </span>
                            ) : isOpen ? (
                              <span className="inline-flex items-center gap-1 text-rose-400">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                OPEN
                              </span>
                            ) : analysis.liveMode === 'live' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                LIVE
                              </span>
                            ) : (
                              <span className="text-sky-400">NEXT</span>
                            )}
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </section>

          {/* RIGHT BOARD: FREE TEACHERS & ALLOTTED CLASS (Same Smooth Animation · 4 per batch) */}
          {showFreeStrip && (
            <section className="xl:col-span-5 bg-[#0A1320] border-2 border-teal-900/80 rounded-lg overflow-hidden flex flex-col">
              {/* Board Title Bar */}
              <div className="bg-[#0E242E] border-b border-teal-800/80 px-4 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0" />
                  <h2 className="font-mono text-sm sm:text-base lg:text-lg font-black uppercase tracking-wider text-emerald-300 truncate">
                    Free & Allotted
                  </h2>
                  <span className="text-xs font-mono font-bold text-teal-200 tabular-nums shrink-0">
                    ({freeTeacherEntries.length})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-cyan-300 tabular-nums shrink-0">
                  {freeTotalPages > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setFreePage((p) => (p - 1 + freeTotalPages) % freeTotalPages)
                        }
                        className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1">
                        {freePage + 1}/{freeTotalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFreePage((p) => (p + 1) % freeTotalPages)}
                        className="p-1 rounded bg-slate-800/80 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Synchronized Cycle Countdown Bar */}
              {freeTotalPages > 1 && isAutoPlay && !shouldReduceMotion && (
                <div className="h-1 w-full bg-slate-800 overflow-hidden">
                  <motion.div
                    key={`free-prog-${freePage}-${previewTimeMinutes ?? 'live'}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: BOARD_CYCLE_SEC, ease: 'linear' }}
                    style={{ transformOrigin: 'left center' }}
                    className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                  />
                </div>
              )}

              {/* Column Headers — FREE TEACHER FIRST */}
              <div className="grid grid-cols-12 bg-[#0C1D26] border-b border-teal-900 px-3 sm:px-4 py-2 font-mono text-[11px] sm:text-xs lg:text-sm font-black uppercase tracking-widest text-cyan-300">
                <div className="col-span-6">Free Teacher</div>
                <div className="col-span-6 text-right">Allotted / Next Class</div>
              </div>

              {/* 4 Large Animated Free Teacher Rows */}
              <div className="flex-1 flex flex-col justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`f-page-${freePage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="divide-y-2 divide-slate-800/90 w-full"
                  >
                    {visibleFreeRows.length === 0 ? (
                      <div className="py-16 text-center font-mono text-base sm:text-lg font-bold text-slate-400">
                        ALL FACULTY BUSY RIGHT NOW
                      </div>
                    ) : (
                      visibleFreeRows.map((entry, idx) => {
                        const rowTone = idx % 2 === 0 ? 'bg-[#0A1320]' : 'bg-[#0D1A29]';

                        return (
                          <motion.div
                            key={entry.teacher.id}
                            initial={
                              shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotateX: -22 }
                            }
                            animate={{ opacity: 1, rotateX: 0 }}
                            transition={{
                              duration: 0.3,
                              delay: shouldReduceMotion ? 0 : idx * 0.06,
                              ease: 'easeOut',
                            }}
                            style={{ transformPerspective: 700 }}
                            className={`grid grid-cols-12 items-center px-3 sm:px-4 py-4 sm:py-5 gap-2 ${rowTone}`}
                          >
                            {/* Free Teacher Name First */}
                            <div className="col-span-6 flex items-center gap-2.5 min-w-0">
                              <div className="hidden sm:block shrink-0">
                                <TeacherAvatar
                                  name={entry.teacher.name}
                                  avatar={entry.teacher.avatar}
                                  size="md"
                                  toneOverride="bg-emerald-600 text-white"
                                />
                              </div>
                              <div className="min-w-0 leading-tight">
                                <div className="text-base sm:text-xl lg:text-2xl font-black text-emerald-300 truncate">
                                  {entry.teacher.name}
                                </div>
                                <div className="text-[11px] sm:text-xs font-mono font-bold text-slate-300 truncate">
                                  {entry.teacher.subject}
                                  {entry.allottedCount > 0 ? ` · ${entry.allottedCount}p today` : ''}
                                </div>
                              </div>
                            </div>

                            {/* Allotted / Next Class */}
                            <div className="col-span-6 text-right leading-tight min-w-0">
                              <div className="font-mono text-sm sm:text-lg lg:text-xl font-black text-white truncate">
                                {entry.nextSlot
                                  ? `${entry.nextSlot.classId} · ${entry.nextSlot.periodLabel}`
                                  : 'STANDBY'}
                              </div>
                              <div className="font-mono text-[11px] sm:text-xs font-bold text-cyan-300 truncate">
                                {entry.nextSlot
                                  ? `${entry.nextSlot.subject}${entry.nextSlot.isSubstitute ? ' (PROXY)' : ''}`
                                  : entry.allottedSummary}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </section>
          )}
        </div>

        {/* 3. Absent Teachers Alert Slide Bar (12ft Readable) */}
        {showAbsentSlider && (
          <div className="bg-[#0B1221] border-2 border-slate-800 rounded-lg overflow-hidden shrink-0">
            {currentAbsent ? (
              <div className="relative">
                {absentCount > 1 && isAutoPlay && !shouldReduceMotion && (
                  <div className="h-1 w-full bg-slate-800 overflow-hidden">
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

                <div className="px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <span className="inline-flex items-center gap-2 font-mono text-xs sm:text-sm font-black uppercase tracking-widest text-rose-400 shrink-0">
                    <UserX className="w-4 h-4 sm:w-5 sm:h-5" />
                    Absent ({absentIndex + 1}/{absentCount})
                  </span>

                  <div className="flex-1 overflow-hidden">
                    <AnimatePresence mode="wait" custom={absentDirection}>
                      <motion.div
                        key={currentAbsent.key}
                        custom={absentDirection}
                        initial={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { x: absentDirection >= 0 ? 52 : -52, opacity: 0 }
                        }
                        animate={{ x: 0, opacity: 1 }}
                        exit={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { x: absentDirection >= 0 ? -52 : 52, opacity: 0 }
                        }
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        className="flex flex-wrap items-center gap-x-5 gap-y-1.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <TeacherAvatar
                            name={currentAbsent.name}
                            avatar={currentAbsent.avatar}
                            size="sm"
                            toneOverride="bg-rose-600 text-white"
                          />
                          <span className="text-base sm:text-xl font-black text-white">
                            {currentAbsent.name}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs sm:text-base lg:text-lg">
                          {currentAbsent.classes.length === 0 ? (
                            <span className="text-slate-300 font-bold">No classes scheduled today</span>
                          ) : (
                            currentAbsent.classes.slice(0, 4).map((c) => (
                              <span key={c.overrideKey} className="inline-flex items-center gap-1.5">
                                <span className="text-sky-300 font-black">{c.classId}</span>
                                <span className="text-slate-400 font-bold">({c.periodLabel})</span>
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
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAbsentDirection(1);
                          setAbsentIndex((p) => (p + 1) % absentCount);
                        }}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-mono text-sm sm:text-base lg:text-lg font-black text-emerald-400">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  ALL FACULTY PRESENT TODAY · ZERO ABSENT
                </span>
                <span className="hidden sm:inline font-mono text-xs sm:text-sm font-bold text-slate-400">
                  SPACE: Pause · ←/→: Next · F: Fullscreen · ESC: Exit
                </span>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 4. Scrolling Railway / Airport Ticker */}
      <footer className="bg-[#04070D] border-t-2 border-slate-800 py-2 overflow-hidden shrink-0">
        <div className="flex items-center">
          <div className="bg-amber-400 text-slate-950 font-mono text-xs sm:text-sm font-black uppercase tracking-widest px-3.5 py-1.5 shrink-0 z-10 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" />
            NOTICE
          </div>

          <div className="flex-1 overflow-hidden relative">
            {shouldReduceMotion ? (
              <div className="px-4 font-mono text-sm sm:text-base font-bold text-white truncate">
                {tickerItems.map((item) => `${item.label}: ${item.text}`).join('   |   ')}
              </div>
            ) : (
              <motion.div
                className="flex items-center whitespace-nowrap gap-12 pl-6 will-change-transform"
                animate={{ x: ['0%', '-50%'] }}
                transition={{
                  repeat: Infinity,
                  repeatType: 'loop',
                  duration: Math.max(20, tickerItems.length * 11),
                  ease: 'linear',
                }}
              >
                {[...tickerItems, ...tickerItems].map((item, idx) => (
                  <span
                    key={`${item.id}-${idx}`}
                    className="inline-flex items-center gap-2 font-mono text-sm sm:text-base lg:text-lg"
                  >
                    <span className={`font-black tracking-wider ${item.tone}`}>
                      [{item.label}]
                    </span>
                    <span className="text-white font-bold">{item.text}</span>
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
