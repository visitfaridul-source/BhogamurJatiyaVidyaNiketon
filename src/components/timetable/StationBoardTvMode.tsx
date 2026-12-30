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
  UserCheck,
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

function getFirstName(name?: string): string {
  if (!name) return '';
  const stripped = name
    .replace(/\b(mr|mrs|ms|miss|dr|prof|md|smt|sri|shri)\.?\s+/gi, '')
    .trim();
  if (!stripped) return name.trim();
  const tokens = stripped.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return name.trim();

  // Skip leading single-letter initials (e.g. "S. K. Baruah" -> "Baruah", "J. Dutta" -> "Dutta")
  const firstWord = tokens.find((tok) => tok.replace(/\./g, '').length > 1) || tokens[0];
  const cleaned = firstWord.replace(/\.+$/g, '');

  // Keep clean title case if stored in ALL CAPS (e.g. "SARAH" -> "Sarah")
  if (cleaned.length > 2 && cleaned === cleaned.toUpperCase()) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
  }
  return cleaned;
}

function getShortSubject(subject?: string): string {
  if (!subject) return '';
  const raw = subject.trim();
  const lower = raw.toLowerCase();

  if (lower.includes('adv') && lower.includes('math')) return 'A.MATH';
  if (lower.includes('alt') && lower.includes('eng')) return 'ALT.ENG';
  if (lower.includes('math') || lower.includes('arith')) return 'MATH';
  if (lower.includes('social')) return 'SST';
  if (lower.includes('computer') || lower.includes('ict')) return 'COMP';
  if (lower.includes('physics')) return 'PHY';
  if (lower.includes('chem')) return 'CHEM';
  if (lower.includes('bio')) return 'BIO';
  if (lower.includes('science') || lower.includes('nature')) return lower.includes('evs') ? 'EVS' : 'SCI';
  if (lower.includes('assamese') || lower.includes('akhar')) return 'ASM';
  if (lower.includes('english')) return 'ENG';
  if (lower.includes('hindi')) return 'HIN';
  if (lower.includes('history')) return 'HIST';
  if (lower.includes('geo')) return 'GEO';
  if (lower.includes('econ')) return 'ECON';
  if (lower.includes('pol')) return 'POL';
  if (lower.includes('evs')) return 'EVS';
  if (lower.includes('physical')) return 'P.E.';
  if (lower.includes('gk') || lower.includes('general knowledge')) return 'GK';
  if (lower.includes('draw') || lower.includes('color') || lower.includes('sketch') || lower.includes('art')) return 'ART';
  if (lower.includes('clay') || lower.includes('craft')) return 'CRAFT';
  if (lower.includes('rhyme') || lower.includes('shora') || lower.includes('song') || lower.includes('music')) return 'RHYME';
  if (lower.includes('story')) return 'STORY';
  if (lower.includes('phon')) return 'PHON';
  if (lower.includes('alphabet') || lower.includes('trace')) return 'ALPHA';
  if (lower.includes('number') || lower.includes('count')) return 'NUM';
  if (lower.includes('picture') || lower.includes('read')) return 'READ';
  if (lower.includes('play') || lower.includes('toy')) return 'PLAY';

  if (raw.length <= 5) return raw.toUpperCase();
  const words = raw.replace(/[^a-zA-Z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0]).join('').toUpperCase().slice(0, 5);
  }
  return raw.slice(0, 4).toUpperCase();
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
      gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    playTone(659.25, now, 0.45);
    playTone(523.25, now + 0.35, 0.65);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // Ignore autoplay restriction
  }
}

function CornerReticles({ colorClass = 'border-cyan-400/70' }: { colorClass?: string }) {
  return (
    <>
      <span className={`pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 ${colorClass} rounded-tl-sm`} />
      <span className={`pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 ${colorClass} rounded-tr-sm`} />
      <span className={`pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 ${colorClass} rounded-bl-sm`} />
      <span className={`pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 ${colorClass} rounded-br-sm`} />
    </>
  );
}

function LiveSignalBars({ active = true }: { active?: boolean }) {
  const shouldReduceMotion = useReducedMotion();
  const heights = [0.45, 0.9, 0.65, 1];
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          className={`w-[2.5px] rounded-full ${active ? 'bg-emerald-400' : 'bg-sky-400'}`}
          initial={{ scaleY: h }}
          animate={
            active && !shouldReduceMotion
              ? { scaleY: [h, 0.25, 1, h * 0.6, h] }
              : { scaleY: h }
          }
          transition={{
            repeat: Infinity,
            duration: 1.1 + i * 0.18,
            ease: 'easeInOut',
          }}
          style={{ height: '100%', transformOrigin: 'bottom center' }}
        />
      ))}
    </span>
  );
}

function BellCountdownRing({
  progressPct,
  countdownText,
  label,
}: {
  progressPct: number;
  countdownText: string;
  label: string;
}) {
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, progressPct));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="hidden md:flex items-center gap-2.5 bg-[#050B18]/90 border border-cyan-400/35 rounded-xl px-3 py-1.5 backdrop-blur-md">
      <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
        <svg className="w-12 h-12 -rotate-90" viewBox="0 0 50 50" aria-hidden="true">
          <circle
            cx="25"
            cy="25"
            r={radius}
            fill="none"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth="3.5"
          />
          <motion.circle
            cx="25"
            cy="25"
            r={radius}
            fill="none"
            stroke="url(#bellRingGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={false}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.75, ease: 'linear' }}
          />
          <defs>
            <linearGradient id="bellRingGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
        </svg>
        <span className="absolute font-mono text-[10px] font-black text-cyan-200 tabular-nums">
          {Math.round(clamped)}%
        </span>
      </div>
      <div className="leading-none">
        <div className="font-mono text-[9px] font-black tracking-[0.18em] text-cyan-300/90 uppercase">
          {label}
        </div>
        <div className="font-mono text-xl lg:text-2xl font-black text-cyan-200 tabular-nums mt-1 drop-shadow-[0_0_8px_rgba(34,211,238,0.4)]">
          {countdownText}
        </div>
      </div>
    </div>
  );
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
          ? 'Standby · Proxy Ready'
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

  useEffect(() => {
    if (teachingPage >= teachingTotalPages) setTeachingPage(0);
  }, [teachingTotalPages, teachingPage]);

  useEffect(() => {
    if (freePage >= freeTotalPages) setFreePage(0);
  }, [freeTotalPages, freePage]);

  useEffect(() => {
    if (absentIndex >= absentCount) setAbsentIndex(0);
  }, [absentCount, absentIndex]);

  useEffect(() => {
    const key = `${analysis.liveMode}:${analysis.activePeriodLabel}:${analysis.activePeriodTime}`;
    if (
      lastPeriodKeyRef.current &&
      lastPeriodKeyRef.current !== key &&
      chimeEnabled &&
      analysis.liveMode === 'live'
    ) {
      playStationChime();
    }
    lastPeriodKeyRef.current = key;
  }, [analysis.liveMode, analysis.activePeriodLabel, analysis.activePeriodTime, chimeEnabled]);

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

  useEffect(() => {
    if (!isAutoPlay || absentCount <= 1 || shouldReduceMotion) return;
    const ms = Math.max(2500, absentSlideIntervalSec * 1000);
    const id = window.setInterval(() => {
      setAbsentDirection(1);
      setAbsentIndex((prev) => (prev + 1) % absentCount);
    }, ms);
    return () => window.clearInterval(id);
  }, [isAutoPlay, absentCount, absentSlideIntervalSec, shouldReduceMotion]);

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
      // Ignore fullscreen denial
    }
  }, []);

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
      const pct =
        endSec > startSec
          ? Math.min(100, Math.max(0, ((curSec - startSec) / (endSec - startSec)) * 100))
          : 0;
      return {
        periodProgressPct: pct,
        bellCountdownText: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
        bellCountdownLabel: 'Bell In',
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
        bellCountdownLabel: `${nextOpt.label} In`,
      };
    }

    return {
      periodProgressPct: 0,
      bellCountdownText: '--:--',
      bellCountdownLabel: 'Closed',
    };
  }, [now, teachingSlots, analysis.liveMode, analysis.periodTimeOptions]);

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
                    `${c.classId} (${c.periodLabel}) → ${c.isSubstitute ? getFirstName(c.effectiveTeacherName) : 'OPEN'}`
                )
                .join('  ·  ')
            : 'No classes scheduled today';
        items.push({
          id: `abs-${abs.key}`,
          tone: 'text-rose-400',
          label: 'ABSENT',
          text: `${getFirstName(abs.name)}  ·  ${coveredText}`,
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
          .map((e) => `${getFirstName(e.teacher.name)} (${e.allottedSummary})`)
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
  const colonVisible = now.getSeconds() % 2 === 0;
  const proxyCountNow = teachingSlots.filter((s) => s.isSubstitute).length;

  return (
    <div className="relative min-h-screen bg-[#040710] text-slate-100 flex flex-col justify-between overflow-x-hidden select-none">
      {/* Subtle Futuristic Precision Grid Backdrop & Ambient Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #38BDF8 1px, transparent 1px), linear-gradient(to bottom, #38BDF8 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />
        <div className="absolute -top-32 -left-24 w-[480px] h-[480px] rounded-full bg-cyan-500/12 blur-[120px]" />
        <div className="absolute top-1/3 right-[-120px] w-[420px] h-[420px] rounded-full bg-indigo-500/12 blur-[120px]" />
        <div className="absolute -bottom-32 left-1/3 w-[520px] h-[360px] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      {/* Luminous Top Spectrum Horizon Line */}
      <div className="relative z-10 h-1 w-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-amber-400 shrink-0 shadow-[0_0_16px_rgba(34,211,238,0.6)]" />

      {/* 1. Futuristic Aerospace Command Header */}
      <header className="relative z-10 bg-[#080F1E]/85 backdrop-blur-xl border-b border-cyan-400/20 px-3 sm:px-5 py-2 shrink-0">
        <div className="max-w-[1920px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Back + Glowing Crest + Title */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/90 hover:bg-cyan-500/20 border border-cyan-400/30 text-cyan-100 hover:text-white text-xs sm:text-sm font-black transition cursor-pointer shrink-0"
              title="Go Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="relative shrink-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={schoolName}
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-contain bg-white p-0.5 ring-2 ring-cyan-400/50 shadow-[0_0_18px_rgba(34,211,238,0.28)]"
                />
              ) : (
                <svg
                  viewBox="0 0 40 40"
                  className="w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]"
                  aria-hidden="true"
                >
                  <polygon
                    points="20,2 36,11 36,29 20,38 4,29 4,11"
                    fill="#0A1428"
                    stroke="#22D3EE"
                    strokeWidth="2"
                  />
                  <path
                    d="M12 26V16l8-4 8 4v10"
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="20" cy="20" r="2.2" fill="#34D399" />
                </svg>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <h1 className="text-base sm:text-xl lg:text-2xl font-black tracking-[0.06em] uppercase text-white truncate leading-tight drop-shadow-[0_0_12px_rgba(255,255,255,0.12)]">
                  {schoolName}
                </h1>
                <span className="hidden xl:inline-flex items-center gap-2 text-xs font-mono font-black tracking-[0.18em] text-emerald-300 uppercase shrink-0 px-2.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/30">
                  <LiveSignalBars active={analysis.liveMode === 'live'} />
                  {statusHeadline}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs lg:text-sm font-mono font-bold text-cyan-200/80 tracking-[0.08em] truncate">
                {analysis.dayName.toUpperCase()} · {format(now, 'dd MMM yyyy').toUpperCase()}
                {analysis.activePeriodLabel
                  ? ` · ${analysis.activePeriodLabel.toUpperCase()} PERIOD (${analysis.activePeriodTime})`
                  : ''}
              </p>
            </div>
          </div>

          {/* Right: Circular Bell Ring + LED Clock + Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <BellCountdownRing
              progressPct={periodProgressPct}
              countdownText={bellCountdownText}
              label={bellCountdownLabel}
            />

            {/* Segmented Luminous Clock */}
            <div className="relative bg-[#040914]/95 border border-amber-400/40 rounded-xl px-3.5 sm:px-4 py-1.5 shadow-[0_0_24px_rgba(251,191,36,0.1)]">
              <div className="font-mono text-2xl sm:text-3xl lg:text-4xl font-black tracking-[0.05em] text-amber-300 leading-none tabular-nums drop-shadow-[0_0_14px_rgba(251,191,36,0.45)] flex items-baseline">
                <span>{format(now, 'HH')}</span>
                <span
                  className={`mx-0.5 transition-opacity duration-200 ${
                    colonVisible ? 'opacity-100' : 'opacity-30'
                  }`}
                >
                  :
                </span>
                <span>{format(now, 'mm')}</span>
                <span className="text-base sm:text-xl lg:text-2xl text-amber-200/80 ml-1">
                  {format(now, 'ss')}
                </span>
              </div>
            </div>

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
              className={`p-2.5 rounded-lg border transition cursor-pointer shrink-0 ${
                chimeEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                  : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {chimeEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen TV (F)'}
              className="hidden sm:inline-flex p-2.5 rounded-lg bg-slate-900/90 hover:bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 transition cursor-pointer shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onExitTv}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap shadow-[0_0_18px_rgba(251,191,36,0.3)]"
            >
              <Minimize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Exit TV</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Main Futuristic Dual-Board Deck */}
      <main className="relative z-10 flex-1 max-w-[1920px] w-full mx-auto px-3 sm:px-5 py-2.5 flex flex-col gap-2.5">
        {/* Holographic Telemetry & Period Jump Deck */}
        <div className="relative flex flex-wrap items-center justify-between gap-2.5 bg-[#091122]/85 backdrop-blur-md border border-cyan-400/20 rounded-xl px-4 py-2">
          <div className="flex flex-wrap items-center gap-x-5 lg:gap-x-7 gap-y-1 font-mono tabular-nums">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[11px] sm:text-xs font-bold tracking-wider">
                Teaching
              </span>
              <span className="font-black text-sky-300 text-xl sm:text-2xl leading-none drop-shadow-[0_0_10px_rgba(56,189,248,0.45)]">
                {teachingSlots.length}
              </span>
            </div>

            <span className="hidden sm:block w-px h-5 bg-slate-700/80" />

            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[11px] sm:text-xs font-bold tracking-wider">
                Proxy
              </span>
              <span className="font-black text-amber-300 text-xl sm:text-2xl leading-none drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]">
                {proxyCountNow}
              </span>
            </div>

            <span className="hidden sm:block w-px h-5 bg-slate-700/80" />

            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[11px] sm:text-xs font-bold tracking-wider">
                Free
              </span>
              <span className="font-black text-emerald-300 text-xl sm:text-2xl leading-none drop-shadow-[0_0_10px_rgba(52,211,153,0.45)]">
                {freeTeacherEntries.length}
              </span>
            </div>

            <span className="hidden sm:block w-px h-5 bg-slate-700/80" />

            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase text-[11px] sm:text-xs font-bold tracking-wider">
                Absent
              </span>
              <span
                className={`font-black text-xl sm:text-2xl leading-none ${
                  absentCount > 0
                    ? 'text-rose-400 drop-shadow-[0_0_10px_rgba(251,113,133,0.55)]'
                    : 'text-slate-400'
                }`}
              >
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
              className={`px-3 py-1 rounded-md text-xs font-mono font-black uppercase transition cursor-pointer whitespace-nowrap border ${
                previewTimeMinutes === null
                  ? 'bg-emerald-400 text-slate-950 border-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.4)]'
                  : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:bg-slate-800'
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
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-black uppercase transition cursor-pointer whitespace-nowrap tabular-nums border ${
                  previewTimeMinutes === opt.startMinutes
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                    : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsAutoPlay((p) => !p)}
              title={isAutoPlay ? 'Pause rotation (Space)' : 'Resume rotation (Space)'}
              className="ml-1 p-1.5 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-amber-400/30 text-amber-300 cursor-pointer shrink-0"
            >
              {isAutoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Dual Rotating Holographic Boards */}
        <div className={`flex-1 grid grid-cols-1 gap-3 ${showFreeStrip ? 'xl:grid-cols-12' : ''}`}>
          {/* LEFT: TEACHING NOW (Teacher Name FIRST · 4 per batch) */}
          <section
            className={`relative ${
              showFreeStrip ? 'xl:col-span-6' : ''
            } bg-[#081020]/85 backdrop-blur-md border border-cyan-400/25 rounded-xl overflow-hidden flex flex-col shadow-[0_12px_40px_rgba(0,0,0,0.45)]`}
          >
            <CornerReticles colorClass="border-cyan-400/75" />

            {/* Subtle top luminous horizon */}
            <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />

            {/* Board Title Bar */}
            <div className="bg-gradient-to-r from-[#0E1E3B]/95 via-[#0B1730]/95 to-[#091529]/95 border-b border-cyan-400/20 px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <LiveSignalBars active={analysis.liveMode === 'live'} />
                <h2 className="font-mono text-sm sm:text-base lg:text-lg font-black uppercase tracking-[0.14em] text-white truncate">
                  Teaching Now
                </h2>
                <span className="text-xs sm:text-sm font-mono font-bold text-cyan-300/90 tabular-nums shrink-0">
                  [{teachingSlots.length}]
                </span>
              </div>

              <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-black text-amber-300 tabular-nums shrink-0">
                {teachingTotalPages > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setTeachingPage((p) => (p - 1 + teachingTotalPages) % teachingTotalPages)
                      }
                      className="p-1 rounded-md bg-slate-900/90 hover:bg-cyan-500/20 border border-slate-700 text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5">
                      {teachingPage + 1} / {teachingTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTeachingPage((p) => (p + 1) % teachingTotalPages)}
                      className="p-1 rounded-md bg-slate-900/90 hover:bg-cyan-500/20 border border-slate-700 text-white cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Smooth Cycle Progress Sweep */}
            {teachingTotalPages > 1 && isAutoPlay && !shouldReduceMotion && (
              <div className="h-1 w-full bg-slate-900 overflow-hidden">
                <motion.div
                  key={`teach-prog-${teachingPage}-${previewTimeMinutes ?? 'live'}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: BOARD_CYCLE_SEC, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                />
              </div>
            )}

            {/* Column Headers */}
            <div className="grid grid-cols-12 bg-[#060E1D]/90 border-b border-slate-800/90 px-4 py-2 font-mono text-[11px] sm:text-xs font-black uppercase tracking-[0.14em] text-cyan-300/90">
              <div className="col-span-5">Teacher Name</div>
              <div className="col-span-3">Class</div>
              <div className="col-span-2">Subject</div>
              <div className="col-span-2 text-right">Status</div>
            </div>

            {/* 4 Giant Animated Rows */}
            <div className="flex-1 flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`t-page-${teachingPage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -18 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="divide-y divide-slate-800/80 w-full"
                >
                  {visibleTeachingRows.length === 0 ? (
                    <div className="py-16 text-center font-mono text-base sm:text-xl font-bold text-slate-400">
                      NO ACTIVE CLASSES RIGHT NOW
                    </div>
                  ) : (
                    visibleTeachingRows.map((slot, idx) => {
                      const isSub = slot.isSubstitute;
                      const isOpen = slot.substituteStatus === 'unassigned';
                      const edgeColor = isSub
                        ? 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]'
                        : isOpen
                          ? 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.9)]'
                          : 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]';
                      const rowBg = isSub
                        ? 'bg-amber-500/[0.06]'
                        : isOpen
                          ? 'bg-rose-500/[0.07]'
                          : idx % 2 === 0
                            ? 'bg-transparent'
                            : 'bg-cyan-400/[0.025]';

                      return (
                        <motion.div
                          key={`${slot.classId}-${slot.id}-${idx}`}
                          initial={
                            shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotateX: -24 }
                          }
                          animate={{ opacity: 1, rotateX: 0 }}
                          transition={{
                            duration: 0.32,
                            delay: shouldReduceMotion ? 0 : idx * 0.06,
                            ease: 'easeOut',
                          }}
                          style={{ transformPerspective: 760 }}
                          className={`relative grid grid-cols-12 items-center px-4 py-4 sm:py-5 gap-2 ${rowBg}`}
                        >
                          {/* Slim luminous status rail */}
                          <span className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full ${edgeColor}`} />

                          {/* 1. TEACHER NAME FIRST */}
                          <div className="col-span-5 flex items-center gap-3 min-w-0 pl-1">
                            <div
                              className={`hidden sm:block shrink-0 rounded-lg p-[2px] ${
                                isSub
                                  ? 'ring-2 ring-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                                  : isOpen
                                    ? 'ring-2 ring-rose-500/70'
                                    : 'ring-2 ring-cyan-400/40'
                              }`}
                            >
                              <TeacherAvatar
                                name={slot.effectiveTeacherName}
                                avatar={slot.effectiveTeacherAvatar}
                                size="md"
                                toneOverride={
                                  isSub
                                    ? 'bg-amber-400 text-slate-950'
                                    : isOpen
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-gradient-to-br from-indigo-500 to-cyan-600 text-white'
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
                                {isOpen ? slot.effectiveTeacherName : getFirstName(slot.effectiveTeacherName)}
                              </div>
                              {isSub && (
                                <div className="text-[11px] sm:text-sm font-mono font-bold text-rose-300 truncate">
                                  FOR {getFirstName(slot.originalTeacherName)}
                                </div>
                              )}
                              {isOpen && (
                                <div className="text-[11px] sm:text-sm font-mono font-bold text-rose-400 truncate">
                                  {getFirstName(slot.originalTeacherName)} ABSENT
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 2. CLASS ONLY */}
                          <div className="col-span-3 min-w-0">
                            <div className="font-mono text-base sm:text-xl lg:text-[26px] font-black text-amber-200 truncate leading-tight">
                              {slot.classId}
                            </div>
                          </div>

                          {/* 3. SUBJECT SHORT FORM */}
                          <div className="col-span-2 min-w-0">
                            <div className="font-mono text-sm sm:text-lg lg:text-2xl font-black text-sky-300 tracking-wide truncate">
                              {getShortSubject(slot.subject)}
                            </div>
                          </div>

                          {/* 4. STATUS */}
                          <div className="col-span-2 text-right font-mono text-xs sm:text-sm lg:text-lg font-black uppercase tracking-wider whitespace-nowrap">
                            {isSub ? (
                              <span className="inline-flex items-center gap-1.5 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                                <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                PROXY
                              </span>
                            ) : isOpen ? (
                              <span className="inline-flex items-center gap-1.5 text-rose-400 drop-shadow-[0_0_8px_rgba(251,113,133,0.5)]">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                OPEN
                              </span>
                            ) : analysis.liveMode === 'live' ? (
                              <span className="inline-flex items-center gap-1.5 text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.5)]">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                LIVE
                              </span>
                            ) : (
                              <span className="text-cyan-300">NEXT</span>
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

          {/* RIGHT: FREE TEACHERS & ALLOTTED CLASS */}
          {showFreeStrip && (
            <section className="relative xl:col-span-6 bg-[#07131E]/85 backdrop-blur-md border border-emerald-400/25 rounded-xl overflow-hidden flex flex-col shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
              <CornerReticles colorClass="border-emerald-400/75" />
              <div className="h-[1px] w-full bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />

              {/* Board Title Bar */}
              <div className="bg-gradient-to-r from-[#0A262D]/95 via-[#091F29]/95 to-[#081A24]/95 border-b border-emerald-400/20 px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-300 shrink-0" />
                  <h2 className="font-mono text-sm sm:text-base lg:text-lg font-black uppercase tracking-[0.14em] text-emerald-200 truncate">
                    Free & Allotted
                  </h2>
                  <span className="text-xs sm:text-sm font-mono font-bold text-emerald-300/90 tabular-nums shrink-0">
                    [{freeTeacherEntries.length}]
                  </span>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-black text-cyan-300 tabular-nums shrink-0">
                  {freeTotalPages > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setFreePage((p) => (p - 1 + freeTotalPages) % freeTotalPages)
                        }
                        className="p-1 rounded-md bg-slate-900/90 hover:bg-emerald-500/20 border border-slate-700 text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5">
                        {freePage + 1} / {freeTotalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFreePage((p) => (p + 1) % freeTotalPages)}
                        className="p-1 rounded-md bg-slate-900/90 hover:bg-emerald-500/20 border border-slate-700 text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Synchronized Cycle Progress Sweep */}
              {freeTotalPages > 1 && isAutoPlay && !shouldReduceMotion && (
                <div className="h-1 w-full bg-slate-900 overflow-hidden">
                  <motion.div
                    key={`free-prog-${freePage}-${previewTimeMinutes ?? 'live'}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: BOARD_CYCLE_SEC, ease: 'linear' }}
                    style={{ transformOrigin: 'left center' }}
                    className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]"
                  />
                </div>
              )}

              {/* Column Headers — Separate Subject & Standby / Proxy headers */}
              <div className="grid grid-cols-12 bg-[#06141C]/90 border-b border-slate-800/90 px-4 py-2 font-mono text-[11px] sm:text-xs font-black uppercase tracking-[0.12em] text-emerald-300/90">
                <div className="col-span-4">Free Teacher</div>
                <div className="col-span-3">Allotted</div>
                <div className="col-span-2">Subject</div>
                <div className="col-span-3 text-right">Standby / Proxy</div>
              </div>

              {/* 4 Giant Animated Free Teacher Rows */}
              <div className="flex-1 flex flex-col justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`f-page-${freePage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -18 }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="divide-y divide-slate-800/80 w-full"
                  >
                    {visibleFreeRows.length === 0 ? (
                      <div className="py-16 text-center font-mono text-base sm:text-lg font-bold text-slate-400">
                        ALL FACULTY BUSY NOW
                      </div>
                    ) : (
                      visibleFreeRows.map((entry, idx) => {
                        const isProxy = !!entry.nextSlot?.isSubstitute || entry.hasProxyDuty;
                        const railClass = isProxy
                          ? 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                          : 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]';
                        const rowBg = isProxy
                          ? 'bg-amber-500/[0.05]'
                          : idx % 2 === 0
                            ? 'bg-transparent'
                            : 'bg-emerald-400/[0.025]';

                        return (
                          <motion.div
                            key={entry.teacher.id}
                            initial={
                              shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotateX: -24 }
                            }
                            animate={{ opacity: 1, rotateX: 0 }}
                            transition={{
                              duration: 0.32,
                              delay: shouldReduceMotion ? 0 : idx * 0.06,
                              ease: 'easeOut',
                            }}
                            style={{ transformPerspective: 760 }}
                            className={`relative grid grid-cols-12 items-center px-4 py-4 sm:py-5 gap-2 ${rowBg}`}
                          >
                            <span className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full ${railClass}`} />

                            {/* 1. Free Teacher Name */}
                            <div className="col-span-4 flex items-center gap-2.5 min-w-0 pl-1">
                              <div
                                className={`hidden sm:block shrink-0 rounded-lg p-[2px] ring-2 ${
                                  isProxy ? 'ring-amber-400/70' : 'ring-emerald-400/50'
                                }`}
                              >
                                <TeacherAvatar
                                  name={entry.teacher.name}
                                  avatar={entry.teacher.avatar}
                                  size="md"
                                  toneOverride={
                                    isProxy
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-base sm:text-xl lg:text-[24px] font-black text-emerald-200 truncate leading-tight">
                                  {getFirstName(entry.teacher.name)}
                                </div>
                              </div>
                            </div>

                            {/* 2. Allotted Class (Single Line) */}
                            <div className="col-span-3 min-w-0">
                              <div className="font-mono text-sm sm:text-lg lg:text-[22px] font-black text-amber-200 truncate leading-tight">
                                {entry.nextSlot
                                  ? `${entry.nextSlot.classId} (${entry.nextSlot.periodLabel})`
                                  : '—'}
                              </div>
                            </div>

                            {/* 3. Subject (Short Form) */}
                            <div className="col-span-2 min-w-0">
                              <div className="font-mono text-sm sm:text-lg lg:text-2xl font-black text-sky-300 tracking-wide truncate">
                                {entry.nextSlot
                                  ? getShortSubject(entry.nextSlot.subject)
                                  : getShortSubject(entry.teacher.subject)}
                              </div>
                            </div>

                            {/* 4. Standby / Proxy */}
                            <div className="col-span-3 text-right font-mono text-xs sm:text-sm lg:text-lg font-black uppercase tracking-wider whitespace-nowrap">
                              {isProxy ? (
                                <span className="inline-flex items-center gap-1.5 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                                  <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                  PROXY
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                  STANDBY
                                </span>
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
          )}
        </div>

        {/* 3. Holographic Absent Alert Slide Banner */}
        {showAbsentSlider && (
          <div
            className={`relative rounded-xl overflow-hidden shrink-0 backdrop-blur-md border ${
              currentAbsent
                ? 'bg-rose-950/35 border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.14)]'
                : 'bg-emerald-950/25 border-emerald-500/35'
            }`}
          >
            {currentAbsent ? (
              <div className="relative">
                {absentCount > 1 && isAutoPlay && !shouldReduceMotion && (
                  <div className="h-1 w-full bg-rose-950 overflow-hidden">
                    <motion.div
                      key={`abs-bar-${currentAbsent.key}-${absentIndex}-${absentSlideIntervalSec}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: absentSlideIntervalSec, ease: 'linear' }}
                      style={{ transformOrigin: 'left center' }}
                      className="h-full bg-gradient-to-r from-rose-500 via-orange-400 to-amber-400"
                    />
                  </div>
                )}

                <div className="px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <span className="inline-flex items-center gap-2 font-mono text-xs sm:text-sm font-black uppercase tracking-[0.16em] text-rose-300 shrink-0">
                    <UserX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400" />
                    Absent Alert ({absentIndex + 1}/{absentCount})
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
                            {getFirstName(currentAbsent.name)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs sm:text-base lg:text-lg">
                          {currentAbsent.classes.length === 0 ? (
                            <span className="text-slate-300 font-bold">No classes scheduled today</span>
                          ) : (
                            currentAbsent.classes.slice(0, 4).map((c) => (
                              <span key={c.overrideKey} className="inline-flex items-center gap-1.5">
                                <span className="text-cyan-300 font-black">{c.classId}</span>
                                <span className="text-slate-400 font-bold">({c.periodLabel})</span>
                                <span className="text-slate-500">→</span>
                                <span
                                  className={`font-black ${
                                    c.isSubstitute ? 'text-amber-300' : 'text-rose-400'
                                  }`}
                                >
                                  {c.isSubstitute ? getFirstName(c.effectiveTeacherName) : 'OPEN'}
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
                        className="p-1.5 rounded-md bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAbsentDirection(1);
                          setAbsentIndex((p) => (p + 1) % absentCount);
                        }}
                        className="p-1.5 rounded-md bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-white cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 font-mono text-sm sm:text-base lg:text-lg font-black text-emerald-300 tracking-wide">
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                  ALL FACULTY PRESENT TODAY · ZERO ABSENT
                </span>
                <span className="hidden sm:inline font-mono text-xs font-bold text-slate-300/80 tracking-wider">
                  SPACE: Pause · ←/→: Next · F: Fullscreen · ESC: Exit
                </span>
              </div>
            )}
          </div>
        )}
      </main>

      {/* 4. Broadcast Horizon Scrolling Ticker */}
      <footer className="relative z-10 bg-[#040914]/95 border-t border-cyan-400/25 py-2 overflow-hidden shrink-0">
        <div className="flex items-center">
          <div className="bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 font-mono text-xs sm:text-sm font-black uppercase tracking-[0.16em] px-4 py-1.5 shrink-0 z-10 flex items-center gap-1.5 shadow-[4px_0_16px_rgba(251,191,36,0.35)]">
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
                    className="inline-flex items-center gap-2.5 font-mono text-sm sm:text-base lg:text-lg"
                  >
                    <span className={`font-black tracking-wider ${item.tone}`}>
                      [{item.label}]
                    </span>
                    <span className="text-slate-100 font-bold">{item.text}</span>
                    <span className="text-cyan-400/50 ml-4">◆</span>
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
