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
  Megaphone,
  AlertTriangle,
  Volume2,
  VolumeX,
  UserCheck,
  Building2,
  Calendar,
  Clock,
} from 'lucide-react';
import {
  findActiveLeisureWindow,
  findDismissalTarget,
  findPeriodChangeTransitions,
  normalizeTeacherKey,
  type DayScheduleAnalysis,
  type ResolvedScheduleSlot,
  type ResolvedTeacherInfo,
} from '@/lib/substituteEngine';
import { TeacherAvatar } from '@/components/timetable/LiveScheduleWidgets';
import {
  buildProxyPeriodAnnouncementText,
  isAssameseScript,
  isAudioUnlocked,
  playAirportProxyAnnouncement,
  playDismissalAnnouncement,
  playLeisureBreakAnnouncement,
  playMorningAssemblyAnnouncement,
  playPeriodChangeAnnouncement,
  playBrowserSpeechFallback,
  playCachedTts,
  playTvChime,
  prefetchAnnouncementTts,
  stopTvAudio,
  unlockTvAudio,
  type ProxyCalloutEntry,
} from '@/lib/tvAudioEngine';
import { loadAnnouncementAudioEntry } from '@/lib/announcementAudioStore';
import {
  ProxyBroadcastPopup,
  type ProxyBroadcastCardData,
} from '@/components/timetable/ProxyBroadcastPopup';
import { MorningAssemblyPopup } from '@/components/timetable/MorningAssemblyPopup';
import { LeisureBreakPopup } from '@/components/timetable/LeisureBreakPopup';
import { DismissalPopup } from '@/components/timetable/DismissalPopup';
import { PeriodChangePopup } from '@/components/timetable/PeriodChangePopup';
import {
  DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
  DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
  DEFAULT_MORNING_ASSEMBLY_TEXT,
  DEFAULT_PERIOD_CHANGE_TEXT,
  type AnnouncementAudioItem,
} from '@/context/WebsiteContext';

const TEACHING_ROWS_PER_PAGE = 8;
const FREE_ROWS_PER_PAGE = 8;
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

function formatNameToken(word: string): string {
  const bare = word.trim().replace(/\.+$/g, '');
  if (bare.length === 1) return `${bare.toUpperCase()}.`;
  if (bare.length > 2 && bare === bare.toUpperCase()) {
    return bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase();
  }
  return bare;
}

function getTwoWordName(name?: string): string {
  if (!name) return '';
  const stripped = name
    .replace(/\b(mr|mrs|ms|miss|dr|prof|md|smt|sri|shri)\.?\s+/gi, '')
    .trim();
  if (!stripped) return name.trim();
  const tokens = stripped.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return name.trim();

  const meaningful = tokens.filter((tok) => tok.replace(/\./g, '').length > 1);
  const chosen = (meaningful.length >= 2 ? meaningful : tokens).slice(0, 2);
  return chosen.map(formatNameToken).join(' ');
}

function getClassShort(classId?: string): string {
  if (!classId) return '';
  return classId
    .trim()
    .replace(/^(class|cls|std|grade)\.?\s*/i, '')
    .replace(/\s*-\s*/g, '-')
    .trim();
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


function formatAnnouncementLabel(title?: string): string {
  const cleaned = (title || '')
    .trim()
    .replace(/^principal['’]?s?\s+/i, '')
    .trim();
  return cleaned || 'Announcement';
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
  principalAnnouncementEnabled = true,
  principalAnnouncementAutoSound = true,
  principalAnnouncementTitle = 'Announcement',
  principalAnnouncements = [],
  announcementItems,
  principalAnnouncementIntervalSec = 10,
  proxyPaEnabled = true,
  proxyPaRepeatCount = 2,
  proxyPaChime = 'airport',
  proxyPaAccent = 'en-us',
  proxyPaShowPopup = true,
  morningAssemblyEnabled = true,
  morningAssemblyTime = '08:45',
  morningAssemblyChime = 'airport',
  morningAssemblyText = DEFAULT_MORNING_ASSEMBLY_TEXT,
  leisureAnnouncementEnabled = true,
  leisureAnnouncementIntervalMin = 5,
  leisureAnnouncementChime = 'bell',
  leisureAnnouncementText = DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
  leisureStartTime = '',
  leisureEndTime = '',
  dismissalAnnouncementEnabled = true,
  dismissalAnnouncementTime = '',
  dismissalAnnouncementChime = 'bell',
  dismissalAnnouncementText = DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
  dismissalRepeatCount = 1,
  periodChangeAnnouncementEnabled = true,
  periodChangeAnnouncementChime = 'bell',
  periodChangeAnnouncementText = DEFAULT_PERIOD_CHANGE_TEXT,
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
  principalAnnouncementEnabled?: boolean;
  principalAnnouncementAutoSound?: boolean;
  principalAnnouncementTitle?: string;
  principalAnnouncements?: string[];
  announcementItems?: AnnouncementAudioItem[];
  principalAnnouncementIntervalSec?: number;
  proxyPaEnabled?: boolean;
  proxyPaRepeatCount?: number;
  proxyPaChime?: 'airport' | 'bell' | 'announcement';
  proxyPaAccent?: 'en-us' | 'en';
  proxyPaShowPopup?: boolean;
  morningAssemblyEnabled?: boolean;
  morningAssemblyTime?: string;
  morningAssemblyChime?: 'airport' | 'bell' | 'announcement' | 'none';
  morningAssemblyText?: string;
  leisureAnnouncementEnabled?: boolean;
  leisureAnnouncementIntervalMin?: number;
  leisureAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  leisureAnnouncementText?: string;
  leisureStartTime?: string;
  leisureEndTime?: string;
  dismissalAnnouncementEnabled?: boolean;
  dismissalAnnouncementTime?: string;
  dismissalAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  dismissalAnnouncementText?: string;
  dismissalRepeatCount?: number;
  periodChangeAnnouncementEnabled?: boolean;
  periodChangeAnnouncementChime?: 'airport' | 'bell' | 'announcement' | 'none';
  periodChangeAnnouncementText?: string;
  onExitTv: () => void;
  onBack: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [teachingPage, setTeachingPage] = useState(0);
  const [freePage, setFreePage] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [absentIndex, setAbsentIndex] = useState(0);
  const [absentDirection, setAbsentDirection] = useState(1);
  const [announcementIndex, setAnnouncementIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(principalAnnouncementAutoSound);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingSpeech, setIsLoadingSpeech] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [speechTrigger, setSpeechTrigger] = useState(0);
  const [activeProxyPa, setActiveProxyPa] = useState<{
    text: string;
    periodLabel: string;
    periodTime?: string;
    entries: ProxyCalloutEntry[];
    cards: ProxyBroadcastCardData[];
    phase: 'chime' | 'speaking';
    callNumber: number;
    totalCalls: number;
  } | null>(null);
  const [activeAssemblyPa, setActiveAssemblyPa] = useState<{
    phase: 'chime' | 'speaking';
    text: string;
    time: string;
  } | null>(null);
  const [activeLeisurePa, setActiveLeisurePa] = useState<{
    phase: 'chime' | 'speaking';
    text: string;
    label: string;
    timeRange: string;
    endSeconds: number;
  } | null>(null);
  const [activeDismissalPa, setActiveDismissalPa] = useState<{
    phase: 'chime' | 'speaking';
    text: string;
    timeLabel: string;
    callNumber: number;
    totalCalls: number;
  } | null>(null);
  const [activePeriodChangePa, setActivePeriodChangePa] = useState<{
    phase: 'chime' | 'speaking';
    text: string;
    endedLabel: string;
    nextLabel: string;
    timeLabel: string;
  } | null>(null);
  const announcedPeriodKeysRef = useRef<Set<string>>(new Set());
  const announcedLeisureSlotsRef = useRef<Set<string>>(new Set());
  const announcedPeriodChangeKeysRef = useRef<Set<string>>(new Set());
  const speechTokenRef = useRef(0);
  const proxyPaTokenRef = useRef(0);
  const proxyPaClearTimerRef = useRef<number | null>(null);
  const assemblyPaTokenRef = useRef(0);
  const assemblyPaClearTimerRef = useRef<number | null>(null);
  const assemblyTriggeredDateRef = useRef<string | null>(null);
  const leisurePaTokenRef = useRef(0);
  const leisurePaClearTimerRef = useRef<number | null>(null);
  const dismissalPaTokenRef = useRef(0);
  const dismissalPaClearTimerRef = useRef<number | null>(null);
  const dismissalTriggeredDateRef = useRef<string | null>(null);
  const periodChangePaTokenRef = useRef(0);
  const periodChangePaClearTimerRef = useRef<number | null>(null);

  // Sync live whenever admin toggles Auto Sound / Pause Sound in Custom Pages
  useEffect(() => {
    setChimeEnabled(principalAnnouncementAutoSound);
    if (!principalAnnouncementAutoSound) {
      speechTokenRef.current += 1;
      stopTvAudio();
      setIsSpeaking(false);
      setIsLoadingSpeech(false);
      setAudioBlocked(false);
    }
  }, [principalAnnouncementAutoSound]);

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

  const activeAnnouncementItems = useMemo<AnnouncementAudioItem[]>(() => {
    if (Array.isArray(announcementItems)) {
      return announcementItems
        .filter((item) => !!item && item.enabled !== false)
        .filter((item) => (item.text || '').trim().length > 0 || item.audioMode === 'custom');
    }
    return (principalAnnouncements || [])
      .map((m) => (typeof m === 'string' ? m.trim() : ''))
      .filter(Boolean)
      .map((text, idx) => ({
        id: `legacy-${idx}`,
        text,
        enabled: true,
        audioMode: 'none' as const,
      }));
  }, [announcementItems, principalAnnouncements]);

  const cleanAnnouncementLabel = useMemo(
    () => formatAnnouncementLabel(principalAnnouncementTitle),
    [principalAnnouncementTitle]
  );

  const dateDisplayStr = format(now, 'dd MMM yyyy').toUpperCase();

  const announcementSlides = useMemo(() => {
    const slides: {
      id: string;
      kind: 'announcement' | 'school' | 'date' | 'period';
      label: string;
      text: string;
      isAssamese?: boolean;
      audioItem?: AnnouncementAudioItem;
    }[] = [];

    activeAnnouncementItems.forEach((item, idx) => {
      const displayText =
        (item.text || '').trim() ||
        (item.source === 'recorded' ? 'Voice Announcement' : 'Audio Announcement');
      slides.push({
        id: `msg-${item.id || idx}`,
        kind: 'announcement',
        label:
          item.audioMode === 'custom'
            ? item.source === 'recorded'
              ? `${cleanAnnouncementLabel} · Recorded`
              : `${cleanAnnouncementLabel} · Audio`
            : cleanAnnouncementLabel,
        text: displayText,
        isAssamese: isAssameseScript(displayText),
        audioItem: item,
      });
    });

    if (schoolName?.trim()) {
      slides.push({
        id: 'school-name',
        kind: 'school',
        label: 'School',
        text: schoolName.trim(),
      });
    }

    const dateLine = `${analysis.dayName.toUpperCase()} · ${dateDisplayStr}${
      analysis.activePeriodLabel
        ? ` · ${analysis.activePeriodLabel.toUpperCase()} PERIOD (${analysis.activePeriodTime})`
        : ''
    }`;
    slides.push({
      id: 'date-schedule',
      kind: 'date',
      label: 'Schedule',
      text: dateLine,
    });

    const periodText = analysis.activePeriodLabel
      ? analysis.liveMode === 'live'
        ? `CURRENT PERIOD: ${analysis.activePeriodLabel.toUpperCase()} (${analysis.activePeriodTime})`
        : analysis.liveMode === 'upcoming'
          ? `NEXT PERIOD: ${analysis.activePeriodLabel.toUpperCase()} (${analysis.activePeriodTime})`
          : `PERIOD: ${analysis.activePeriodLabel.toUpperCase()} (${analysis.activePeriodTime})`
      : 'SCHOOL HOURS CLOSED';
    slides.push({
      id: 'current-period',
      kind: 'period',
      label:
        analysis.liveMode === 'live'
          ? 'Current Period'
          : analysis.liveMode === 'upcoming'
            ? 'Next Period'
            : 'Period Status',
      text: periodText,
    });

    return slides;
  }, [
    activeAnnouncementItems,
    cleanAnnouncementLabel,
    schoolName,
    analysis.dayName,
    analysis.activePeriodLabel,
    analysis.activePeriodTime,
    analysis.liveMode,
    dateDisplayStr,
  ]);

  const announcementCount = announcementSlides.length;
  const currentSlide =
    announcementCount > 0 ? announcementSlides[announcementIndex % announcementCount] : null;
  const showAnnouncementPanel = principalAnnouncementEnabled && !!currentSlide;
  const baseAnnouncementSec = Math.max(3, principalAnnouncementIntervalSec || 10);
  const currentSlideDurationSec =
    currentSlide?.kind === 'announcement'
      ? Math.max(
          baseAnnouncementSec,
          currentSlide.audioItem?.audioMode === 'custom' &&
            currentSlide.audioItem.audioDurationSec &&
            currentSlide.audioItem.audioDurationSec > 0
            ? Math.min(180, Math.ceil(currentSlide.audioItem.audioDurationSec) + 2)
            : 0
        )
      : 5;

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
    if (announcementIndex >= announcementCount) setAnnouncementIndex(0);
  }, [announcementCount, announcementIndex]);

  const clearProxyPaTimer = useCallback(() => {
    if (proxyPaClearTimerRef.current !== null) {
      window.clearTimeout(proxyPaClearTimerRef.current);
      proxyPaClearTimerRef.current = null;
    }
  }, []);

  const stopProxyPa = useCallback(() => {
    proxyPaTokenRef.current += 1;
    clearProxyPaTimer();
    setActiveProxyPa(null);
  }, [clearProxyPaTimer]);

  const clearAssemblyPaTimer = useCallback(() => {
    if (assemblyPaClearTimerRef.current !== null) {
      window.clearTimeout(assemblyPaClearTimerRef.current);
      assemblyPaClearTimerRef.current = null;
    }
  }, []);

  const stopAssemblyPa = useCallback(() => {
    assemblyPaTokenRef.current += 1;
    clearAssemblyPaTimer();
    setActiveAssemblyPa(null);
  }, [clearAssemblyPaTimer]);

  const clearLeisurePaTimer = useCallback(() => {
    if (leisurePaClearTimerRef.current !== null) {
      window.clearTimeout(leisurePaClearTimerRef.current);
      leisurePaClearTimerRef.current = null;
    }
  }, []);

  const stopLeisurePa = useCallback(
    (alsoStopAudio = false) => {
      leisurePaTokenRef.current += 1;
      clearLeisurePaTimer();
      if (alsoStopAudio) {
        stopTvAudio();
        setIsSpeaking(false);
      }
      setActiveLeisurePa(null);
    },
    [clearLeisurePaTimer]
  );

  const clearDismissalPaTimer = useCallback(() => {
    if (dismissalPaClearTimerRef.current !== null) {
      window.clearTimeout(dismissalPaClearTimerRef.current);
      dismissalPaClearTimerRef.current = null;
    }
  }, []);

  const stopDismissalPa = useCallback(
    (alsoStopAudio = false) => {
      dismissalPaTokenRef.current += 1;
      clearDismissalPaTimer();
      if (alsoStopAudio) {
        stopTvAudio();
        setIsSpeaking(false);
      }
      setActiveDismissalPa(null);
    },
    [clearDismissalPaTimer]
  );

  const clearPeriodChangePaTimer = useCallback(() => {
    if (periodChangePaClearTimerRef.current !== null) {
      window.clearTimeout(periodChangePaClearTimerRef.current);
      periodChangePaClearTimerRef.current = null;
    }
  }, []);

  const stopPeriodChangePa = useCallback(
    (alsoStopAudio = false) => {
      periodChangePaTokenRef.current += 1;
      clearPeriodChangePaTimer();
      if (alsoStopAudio) {
        stopTvAudio();
        setIsSpeaking(false);
      }
      setActivePeriodChangePa(null);
    },
    [clearPeriodChangePaTimer]
  );

  const stopCurrentAudio = useCallback(() => {
    speechTokenRef.current += 1;
    stopTvAudio();
    setIsSpeaking(false);
    setIsLoadingSpeech(false);
  }, []);

  const triggerProxyPeriodPa = useCallback(
    async (periodLabel: string | undefined, slots: ResolvedScheduleSlot[], periodKey?: string) => {
      if (!proxyPaEnabled) return;

      const entries: ProxyCalloutEntry[] = [];
      const cards: ProxyBroadcastCardData[] = [];
      for (const slot of slots || []) {
        if (slot.isBreak) continue;
        const isProxy =
          slot.isSubstitute ||
          slot.isManualOverride ||
          slot.substituteStatus === 'assigned' ||
          slot.substituteStatus === 'override';
        if (!isProxy) continue;
        const teacherName = String(slot.effectiveTeacherName || '').trim();
        const className = String(slot.classId || '').trim();
        if (!teacherName || !className) continue;
        const subject = slot.subject ? String(slot.subject).trim() : undefined;
        entries.push({
          teacherName,
          className,
          subject,
        });
        cards.push({
          id: slot.id || `${teacherName}-${className}-${cards.length}`,
          teacherName,
          teacherAvatar: slot.effectiveTeacherAvatar || undefined,
          originalTeacherName: slot.originalTeacherName
            ? String(slot.originalTeacherName).trim()
            : undefined,
          classId: className,
          subject,
          room: slot.room ? String(slot.room).trim() : undefined,
          periodTime: slot.time ? String(slot.time).trim() : undefined,
          isManualOverride: !!slot.isManualOverride,
        });
      }

      // Only announce when at least one proxy teacher is assigned in this period
      if (entries.length === 0) return;

      const totalCalls = Math.min(3, Math.max(1, Math.round(proxyPaRepeatCount || 2)));
      const label = (periodLabel || analysis.activePeriodLabel || 'Next').trim();
      const text = buildProxyPeriodAnnouncementText(label, entries);

      // Pause any competing announcement slide speech so voices never overlap
      stopCurrentAudio();
      clearProxyPaTimer();
      proxyPaTokenRef.current += 1;
      const myToken = proxyPaTokenRef.current;
      const isCancelled = () => proxyPaTokenRef.current !== myToken;

      const waitMs = (ms: number) =>
        new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, ms);
          if (isCancelled()) {
            window.clearTimeout(timer);
            resolve();
          }
        });

      const runSingleCall = (callNumber: number): Promise<'ended' | 'blocked' | 'error'> =>
        new Promise((resolve) => {
          let settled = false;
          const finish = (outcome: 'ended' | 'blocked' | 'error') => {
            if (settled) return;
            settled = true;
            window.clearTimeout(safetyTimer);
            resolve(outcome);
          };

          const safetyTimer = window.setTimeout(() => finish('ended'), 24000);

          setActiveProxyPa({
            text,
            periodLabel: label,
            periodTime: analysis.activePeriodTime || undefined,
            entries,
            cards,
            phase: 'chime',
            callNumber,
            totalCalls,
          });
          setTtsError(null);

          playAirportProxyAnnouncement(text, {
            chime: proxyPaChime || 'airport',
            lang: proxyPaAccent || 'en-us',
            isCancelled,
            onChimeStart: () => {
              if (!isCancelled()) {
                setActiveProxyPa((cur) =>
                  cur ? { ...cur, phase: 'chime', callNumber, totalCalls } : cur
                );
              }
            },
            onStart: () => {
              if (!isCancelled()) {
                setIsSpeaking(true);
                setAudioBlocked(false);
                setActiveProxyPa((cur) =>
                  cur ? { ...cur, phase: 'speaking', callNumber, totalCalls } : cur
                );
              }
            },
            onEnd: () => {
              if (!isCancelled()) {
                setIsSpeaking(false);
              }
              finish('ended');
            },
          })
            .then((status) => {
              if (isCancelled()) return finish('error');
              if (status === 'blocked') {
                setAudioBlocked(true);
                setIsSpeaking(false);
                return finish('blocked');
              }
              if (status === 'error') {
                setIsSpeaking(false);
                return finish('error');
              }
            })
            .catch(() => finish('error'));
        });

      // Announce configured repeat count (default 2) at the start of the period, then stay silent until the next period
      for (let callNumber = 1; callNumber <= totalCalls; callNumber += 1) {
        const outcome = await runSingleCall(callNumber);
        if (isCancelled()) return;
        if (outcome === 'blocked' || outcome === 'error') {
          if (outcome === 'blocked' && periodKey) {
            announcedPeriodKeysRef.current.delete(periodKey);
          }
          clearProxyPaTimer();
          proxyPaClearTimerRef.current = window.setTimeout(() => {
            if (!isCancelled()) setActiveProxyPa(null);
          }, outcome === 'blocked' ? 3500 : 2200);
          return;
        }
        if (callNumber < totalCalls) {
          await waitMs(1100);
          if (isCancelled()) return;
        }
      }

      setIsSpeaking(false);
      clearProxyPaTimer();
      proxyPaClearTimerRef.current = window.setTimeout(() => {
        if (!isCancelled()) setActiveProxyPa(null);
      }, 1400);
    },
    [
      proxyPaEnabled,
      proxyPaRepeatCount,
      proxyPaChime,
      proxyPaAccent,
      analysis.activePeriodLabel,
      analysis.activePeriodTime,
      clearProxyPaTimer,
      stopCurrentAudio,
    ]
  );

  // Automatically trigger the pure Assamese Morning Assembly announcement strictly ONCE per day at configured time
  useEffect(() => {
    if (!morningAssemblyEnabled || !chimeEnabled || audioBlocked) return;
    if (previewTimeMinutes !== null) return;
    if (!analysis.dateStr) return;

    const storageKey = `bjvn_morning_assembly_played_${analysis.dateStr}`;
    if (assemblyTriggeredDateRef.current === analysis.dateStr) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage.getItem(storageKey) === '1') {
        assemblyTriggeredDateRef.current = analysis.dateStr;
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    const match = String(morningAssemblyTime || '08:45').match(/^(\d{1,2}):(\d{2})$/);
    const targetMin = match ? Number(match[1]) * 60 + Number(match[2]) : 8 * 60 + 45;
    const currentMin = now.getHours() * 60 + now.getMinutes();
    if (currentMin < targetMin || currentMin > targetMin + 120) return;

    const assemblyText = (morningAssemblyText || DEFAULT_MORNING_ASSEMBLY_TEXT).trim();
    if (!assemblyText) return;

    assemblyTriggeredDateRef.current = analysis.dateStr;
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage access errors
    }

    stopProxyPa();
    stopCurrentAudio();
    clearAssemblyPaTimer();
    assemblyPaTokenRef.current += 1;
    const myToken = assemblyPaTokenRef.current;
    const isCancelled = () => assemblyPaTokenRef.current !== myToken;

    setActiveAssemblyPa({
      phase: morningAssemblyChime === 'none' ? 'speaking' : 'chime',
      text: assemblyText,
      time: morningAssemblyTime || '08:45',
    });

    const safetyTimer = window.setTimeout(() => {
      if (!isCancelled()) {
        setActiveAssemblyPa(null);
        setIsSpeaking(false);
      }
    }, 95000);

    playMorningAssemblyAnnouncement(assemblyText, {
      chime: morningAssemblyChime || 'airport',
      isCancelled,
      onChimeStart: () => {
        if (!isCancelled()) {
          setActiveAssemblyPa((cur) => (cur ? { ...cur, phase: 'chime' } : cur));
        }
      },
      onStart: () => {
        if (!isCancelled()) {
          setIsSpeaking(true);
          setAudioBlocked(false);
          setActiveAssemblyPa((cur) => (cur ? { ...cur, phase: 'speaking' } : cur));
        }
      },
      onEnd: () => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          clearAssemblyPaTimer();
          assemblyPaClearTimerRef.current = window.setTimeout(() => {
            if (!isCancelled()) setActiveAssemblyPa(null);
          }, 1600);
        }
      },
    })
      .then((status) => {
        if (isCancelled()) return;
        if (status === 'blocked') {
          window.clearTimeout(safetyTimer);
          assemblyTriggeredDateRef.current = null;
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // Ignore
          }
          setAudioBlocked(true);
          setIsSpeaking(false);
          setActiveAssemblyPa(null);
        } else if (status === 'error') {
          window.clearTimeout(safetyTimer);
          setIsSpeaking(false);
          setActiveAssemblyPa(null);
        }
      })
      .catch(() => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          setActiveAssemblyPa(null);
        }
      });
  }, [
    morningAssemblyEnabled,
    morningAssemblyTime,
    morningAssemblyChime,
    morningAssemblyText,
    chimeEnabled,
    audioBlocked,
    previewTimeMinutes,
    analysis.dateStr,
    now,
    clearAssemblyPaTimer,
    stopCurrentAudio,
    stopProxyPa,
  ]);

  const activeLeisureWindow = useMemo(() => {
    const activeMin =
      previewTimeMinutes !== null
        ? previewTimeMinutes
        : now.getHours() * 60 + now.getMinutes();
    return findActiveLeisureWindow(
      analysis.allSlots,
      activeMin,
      leisureStartTime,
      leisureEndTime
    );
  }, [analysis.allSlots, now, previewTimeMinutes, leisureStartTime, leisureEndTime]);

  const leisureCurrentSec = useMemo(
    () =>
      previewTimeMinutes !== null
        ? previewTimeMinutes * 60 + now.getSeconds()
        : now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(),
    [now, previewTimeMinutes]
  );

  const leisureRemainingText = useMemo(() => {
    if (!activeLeisurePa) return '';
    const rem = Math.max(0, activeLeisurePa.endSeconds - leisureCurrentSec);
    const m = Math.floor(rem / 60);
    const s = rem % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [activeLeisurePa, leisureCurrentSec]);

  // Automatically play pure Assamese Leisure announcement 2 times per 10 min (every 5 min by default)
  // and STOP immediately the moment leisure ends ("leisure khatam bajna khatam").
  useEffect(() => {
    if (!leisureAnnouncementEnabled || !chimeEnabled || !activeLeisureWindow) {
      if (activeLeisurePa) {
        stopLeisurePa(true);
      }
      return;
    }

    const endSec = activeLeisureWindow.endMinutes * 60;
    if (leisureCurrentSec >= endSec) {
      if (activeLeisurePa) {
        stopLeisurePa(true);
      }
      return;
    }

    if (audioBlocked || activeAssemblyPa || activeProxyPa) return;

    const startSec = activeLeisureWindow.startMinutes * 60;
    const intervalMin = Math.min(30, Math.max(1, Math.round(leisureAnnouncementIntervalMin || 5)));
    const intervalSec = intervalMin * 60;
    const elapsedSec = Math.max(0, leisureCurrentSec - startSec);
    const slotIndex = Math.floor(elapsedSec / intervalSec);
    const windowKey = `${activeLeisureWindow.source}:${activeLeisureWindow.startMinutes}-${activeLeisureWindow.endMinutes}`;
    const slotKey = `${analysis.dateStr}:${windowKey}:${slotIndex}`;

    if (announcedLeisureSlotsRef.current.has(slotKey)) return;
    // Skip starting a new 24s voice clip if fewer than 30s remain before leisure ends
    if (endSec - leisureCurrentSec < 30) return;

    const leisureText = (leisureAnnouncementText || DEFAULT_LEISURE_ANNOUNCEMENT_TEXT).trim();
    if (!leisureText) return;

    announcedLeisureSlotsRef.current.add(slotKey);
    stopCurrentAudio();
    clearLeisurePaTimer();
    leisurePaTokenRef.current += 1;
    const myToken = leisurePaTokenRef.current;
    const isCancelled = () => leisurePaTokenRef.current !== myToken;

    setActiveLeisurePa({
      phase: leisureAnnouncementChime === 'none' ? 'speaking' : 'chime',
      text: leisureText,
      label: activeLeisureWindow.label,
      timeRange: activeLeisureWindow.timeRange,
      endSeconds: endSec,
    });

    const safetyTimer = window.setTimeout(() => {
      if (!isCancelled()) {
        setActiveLeisurePa(null);
        setIsSpeaking(false);
      }
    }, 60000);

    playLeisureBreakAnnouncement(leisureText, {
      chime: leisureAnnouncementChime || 'bell',
      isCancelled,
      onChimeStart: () => {
        if (!isCancelled()) {
          setActiveLeisurePa((cur) => (cur ? { ...cur, phase: 'chime' } : cur));
        }
      },
      onStart: () => {
        if (!isCancelled()) {
          setIsSpeaking(true);
          setAudioBlocked(false);
          setActiveLeisurePa((cur) => (cur ? { ...cur, phase: 'speaking' } : cur));
        }
      },
      onEnd: () => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          clearLeisurePaTimer();
          leisurePaClearTimerRef.current = window.setTimeout(() => {
            if (!isCancelled()) setActiveLeisurePa(null);
          }, 1200);
        }
      },
    })
      .then((status) => {
        if (isCancelled()) return;
        if (status === 'blocked') {
          window.clearTimeout(safetyTimer);
          announcedLeisureSlotsRef.current.delete(slotKey);
          setAudioBlocked(true);
          setIsSpeaking(false);
          setActiveLeisurePa(null);
        } else if (status === 'error') {
          window.clearTimeout(safetyTimer);
          setIsSpeaking(false);
          setActiveLeisurePa(null);
        }
      })
      .catch(() => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          setActiveLeisurePa(null);
        }
      });
  }, [
    leisureAnnouncementEnabled,
    leisureAnnouncementIntervalMin,
    leisureAnnouncementChime,
    leisureAnnouncementText,
    chimeEnabled,
    audioBlocked,
    activeLeisureWindow,
    activeLeisurePa,
    activeAssemblyPa,
    activeProxyPa,
    leisureCurrentSec,
    analysis.dateStr,
    clearLeisurePaTimer,
    stopCurrentAudio,
    stopLeisurePa,
  ]);

  const dismissalTarget = useMemo(
    () => findDismissalTarget(analysis.allSlots, dismissalAnnouncementTime),
    [analysis.allSlots, dismissalAnnouncementTime]
  );

  // Automatically play pure Assamese School Dismissal (Chutti) announcement ONCE per day
  // at the configured time or right when the last teaching period ends in the Timetable.
  useEffect(() => {
    if (!dismissalAnnouncementEnabled || !chimeEnabled || audioBlocked) return;
    if (previewTimeMinutes !== null) return;
    if (!analysis.dateStr || !dismissalTarget) return;
    if (activeAssemblyPa) return;

    const storageKey = `bjvn_dismissal_played_${analysis.dateStr}`;
    if (dismissalTriggeredDateRef.current === analysis.dateStr) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage.getItem(storageKey) === '1') {
        dismissalTriggeredDateRef.current = analysis.dateStr;
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    const currentMin = now.getHours() * 60 + now.getMinutes();
    if (currentMin < dismissalTarget.startMinutes || currentMin > dismissalTarget.startMinutes + 90) {
      return;
    }

    const dismissalText = (dismissalAnnouncementText || DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT).trim();
    if (!dismissalText) return;

    const totalCalls = Math.min(2, Math.max(1, Math.round(dismissalRepeatCount || 1)));

    dismissalTriggeredDateRef.current = analysis.dateStr;
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Ignore storage access errors
    }

    stopLeisurePa(false);
    stopProxyPa();
    stopCurrentAudio();
    clearDismissalPaTimer();
    dismissalPaTokenRef.current += 1;
    const myToken = dismissalPaTokenRef.current;
    const isCancelled = () => dismissalPaTokenRef.current !== myToken;

    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, ms);
        if (isCancelled()) {
          window.clearTimeout(timer);
          resolve();
        }
      });

    const runSingleCall = (callNumber: number): Promise<'ended' | 'blocked' | 'error'> =>
      new Promise((resolve) => {
        let settled = false;
        const finish = (outcome: 'ended' | 'blocked' | 'error') => {
          if (settled) return;
          settled = true;
          window.clearTimeout(safetyTimer);
          resolve(outcome);
        };

        const safetyTimer = window.setTimeout(() => finish('ended'), 60000);

        setActiveDismissalPa({
          phase: dismissalAnnouncementChime === 'none' ? 'speaking' : 'chime',
          text: dismissalText,
          timeLabel: dismissalTarget.timeLabel,
          callNumber,
          totalCalls,
        });

        playDismissalAnnouncement(dismissalText, {
          chime: dismissalAnnouncementChime || 'bell',
          isCancelled,
          onChimeStart: () => {
            if (!isCancelled()) {
              setActiveDismissalPa((cur) =>
                cur ? { ...cur, phase: 'chime', callNumber, totalCalls } : cur
              );
            }
          },
          onStart: () => {
            if (!isCancelled()) {
              setIsSpeaking(true);
              setAudioBlocked(false);
              setActiveDismissalPa((cur) =>
                cur ? { ...cur, phase: 'speaking', callNumber, totalCalls } : cur
              );
            }
          },
          onEnd: () => {
            if (!isCancelled()) setIsSpeaking(false);
            finish('ended');
          },
        })
          .then((status) => {
            if (isCancelled()) return finish('error');
            if (status === 'blocked') return finish('blocked');
            if (status === 'error') return finish('error');
          })
          .catch(() => finish('error'));
      });

    const runAll = async () => {
      for (let callNumber = 1; callNumber <= totalCalls; callNumber += 1) {
        const outcome = await runSingleCall(callNumber);
        if (isCancelled()) return;
        if (outcome === 'blocked') {
          dismissalTriggeredDateRef.current = null;
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // Ignore
          }
          setAudioBlocked(true);
          setIsSpeaking(false);
          setActiveDismissalPa(null);
          return;
        }
        if (outcome === 'error') {
          setIsSpeaking(false);
          setActiveDismissalPa(null);
          return;
        }
        if (callNumber < totalCalls) {
          await waitMs(1100);
          if (isCancelled()) return;
        }
      }

      setIsSpeaking(false);
      clearDismissalPaTimer();
      dismissalPaClearTimerRef.current = window.setTimeout(() => {
        if (!isCancelled()) setActiveDismissalPa(null);
      }, 1600);
    };

    void runAll();
  }, [
    dismissalAnnouncementEnabled,
    dismissalAnnouncementChime,
    dismissalAnnouncementText,
    dismissalRepeatCount,
    dismissalTarget,
    chimeEnabled,
    audioBlocked,
    previewTimeMinutes,
    activeAssemblyPa,
    analysis.dateStr,
    now,
    clearDismissalPaTimer,
    stopCurrentAudio,
    stopLeisurePa,
    stopProxyPa,
  ]);

  const periodChangeTransitions = useMemo(
    () => findPeriodChangeTransitions(analysis.allSlots),
    [analysis.allSlots]
  );

  // Check if a period transition is currently inside its 90s announcement trigger window
  const pendingPeriodChangeNow = useMemo(() => {
    if (!periodChangeAnnouncementEnabled || previewTimeMinutes !== null) return null;
    const curSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    return (
      periodChangeTransitions.find((tr) => {
        const endSec = tr.endMinutes * 60;
        const key = `${analysis.dateStr}:${tr.endMinutes}`;
        return curSec >= endSec && curSec <= endSec + 90 && !announcedPeriodChangeKeysRef.current.has(key);
      }) || null
    );
  }, [periodChangeAnnouncementEnabled, previewTimeMinutes, periodChangeTransitions, now, analysis.dateStr]);

  // Automatically play pure Assamese Period Change announcement when each teaching period ends
  // (skips Leisure start and final School Dismissal so announcements never clash)
  useEffect(() => {
    if (!periodChangeAnnouncementEnabled || !chimeEnabled || audioBlocked) return;
    if (previewTimeMinutes !== null) return;
    if (activeAssemblyPa || activeDismissalPa || activeLeisurePa || activeLeisureWindow) return;
    if (!pendingPeriodChangeNow) return;

    const key = `${analysis.dateStr}:${pendingPeriodChangeNow.endMinutes}`;
    if (announcedPeriodChangeKeysRef.current.has(key)) return;

    const text = (periodChangeAnnouncementText || DEFAULT_PERIOD_CHANGE_TEXT).trim();
    if (!text) return;

    announcedPeriodChangeKeysRef.current.add(key);
    stopProxyPa();
    stopCurrentAudio();
    clearPeriodChangePaTimer();
    periodChangePaTokenRef.current += 1;
    const myToken = periodChangePaTokenRef.current;
    const isCancelled = () => periodChangePaTokenRef.current !== myToken;

    setActivePeriodChangePa({
      phase: periodChangeAnnouncementChime === 'none' ? 'speaking' : 'chime',
      text,
      endedLabel: pendingPeriodChangeNow.endedLabel,
      nextLabel: pendingPeriodChangeNow.nextLabel,
      timeLabel: pendingPeriodChangeNow.timeLabel,
    });

    const safetyTimer = window.setTimeout(() => {
      if (!isCancelled()) {
        setActivePeriodChangePa(null);
        setIsSpeaking(false);
      }
    }, 45000);

    playPeriodChangeAnnouncement(text, {
      chime: periodChangeAnnouncementChime || 'bell',
      isCancelled,
      onChimeStart: () => {
        if (!isCancelled()) {
          setActivePeriodChangePa((cur) => (cur ? { ...cur, phase: 'chime' } : cur));
        }
      },
      onStart: () => {
        if (!isCancelled()) {
          setIsSpeaking(true);
          setAudioBlocked(false);
          setActivePeriodChangePa((cur) => (cur ? { ...cur, phase: 'speaking' } : cur));
        }
      },
      onEnd: () => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          clearPeriodChangePaTimer();
          periodChangePaClearTimerRef.current = window.setTimeout(() => {
            if (!isCancelled()) setActivePeriodChangePa(null);
          }, 1200);
        }
      },
    })
      .then((status) => {
        if (isCancelled()) return;
        if (status === 'blocked') {
          window.clearTimeout(safetyTimer);
          announcedPeriodChangeKeysRef.current.delete(key);
          setAudioBlocked(true);
          setIsSpeaking(false);
          setActivePeriodChangePa(null);
        } else if (status === 'error') {
          window.clearTimeout(safetyTimer);
          setIsSpeaking(false);
          setActivePeriodChangePa(null);
        }
      })
      .catch(() => {
        window.clearTimeout(safetyTimer);
        if (!isCancelled()) {
          setIsSpeaking(false);
          setActivePeriodChangePa(null);
        }
      });
  }, [
    periodChangeAnnouncementEnabled,
    periodChangeAnnouncementChime,
    periodChangeAnnouncementText,
    chimeEnabled,
    audioBlocked,
    previewTimeMinutes,
    activeAssemblyPa,
    activeDismissalPa,
    activeLeisurePa,
    activeLeisureWindow,
    pendingPeriodChangeNow,
    analysis.dateStr,
    clearPeriodChangePaTimer,
    stopCurrentAudio,
    stopProxyPa,
  ]);

  // Automatically announce proxy teachers at the start of every live period that has proxy assignments
  useEffect(() => {
    if (!proxyPaEnabled) return;
    if (
      activeAssemblyPa ||
      activeLeisurePa ||
      activeLeisureWindow ||
      activeDismissalPa ||
      activePeriodChangePa ||
      pendingPeriodChangeNow
    ) {
      return;
    }
    if (analysis.liveMode !== 'live') return;
    if (audioBlocked) return;
    if (!analysis.activePeriodLabel) return;
    const periodKey = `${analysis.dateStr}:${analysis.activePeriodLabel}:${analysis.activePeriodTime}`;
    if (announcedPeriodKeysRef.current.has(periodKey)) return;

    const hasProxy = (analysis.activePeriodSlots || []).some(
      (slot) =>
        !slot.isBreak &&
        (slot.isSubstitute ||
          slot.isManualOverride ||
          slot.substituteStatus === 'assigned' ||
          slot.substituteStatus === 'override') &&
        !!String(slot.effectiveTeacherName || '').trim() &&
        !!String(slot.classId || '').trim()
    );
    if (!hasProxy) return;

    announcedPeriodKeysRef.current.add(periodKey);
    void triggerProxyPeriodPa(analysis.activePeriodLabel, analysis.activePeriodSlots, periodKey);
  }, [
    proxyPaEnabled,
    activeAssemblyPa,
    activeLeisurePa,
    activeLeisureWindow,
    activeDismissalPa,
    activePeriodChangePa,
    pendingPeriodChangeNow,
    analysis.dateStr,
    analysis.liveMode,
    analysis.activePeriodLabel,
    analysis.activePeriodTime,
    analysis.activePeriodSlots,
    audioBlocked,
    triggerProxyPeriodPa,
  ]);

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

  // Attempt unlocking AudioContext & HTMLAudioElement immediately on mount
  useEffect(() => {
    if (chimeEnabled) {
      unlockTvAudio().catch(() => {});
    }
  }, [chimeEnabled]);

  // Play chime sound + auto Gemini speech whenever announcement slide appears
  useEffect(() => {
    if (activeProxyPa || activeAssemblyPa || activeLeisurePa || activeDismissalPa || activePeriodChangePa) return;
    stopCurrentAudio();
    if (!showAnnouncementPanel || !currentSlide || !chimeEnabled) return;
    if (currentSlide.kind !== 'announcement') return;

    const myToken = speechTokenRef.current;
    let cancelled = false;
    const isCancelled = () => cancelled || speechTokenRef.current !== myToken;

    // Safety cap so a stalled network call never holds the slide forever
    const loadCapTimer = window.setTimeout(() => {
      if (!isCancelled()) setIsLoadingSpeech(false);
    }, 18000);

    const run = async () => {
      setIsLoadingSpeech(true);
      const resolvedLang: 'en' | 'as' = currentSlide.isAssamese ? 'as' : 'en';
      const customItem =
        currentSlide.audioItem?.audioMode === 'custom' ? currentSlide.audioItem : null;

      // Kick off custom uploaded/recorded audio OR studio TTS fetch in parallel with chime
      const ttsPromise = customItem
        ? loadAnnouncementAudioEntry(customItem, resolvedLang)
        : prefetchAnnouncementTts(currentSlide.text, resolvedLang);

      const chimePlayed = await playTvChime('announcement');
      if (isCancelled()) return;

      if (!chimePlayed && !isAudioUnlocked()) {
        setAudioBlocked(true);
      }

      const { entry, error } = await ttsPromise;
      if (isCancelled()) return;

      window.clearTimeout(loadCapTimer);
      setIsLoadingSpeech(false);

      if (entry) {
        setTtsError(null);
        const status = await playCachedTts(entry, {
          isCancelled,
          onStart: () => {
            if (!isCancelled()) {
              setIsSpeaking(true);
              setAudioBlocked(false);
            }
          },
          onEnd: () => {
            if (!isCancelled()) {
              setIsSpeaking(false);
            }
          },
        });

        if (!isCancelled() && status === 'blocked') {
          setAudioBlocked(true);
          setIsSpeaking(false);
          return;
        }
        if (!isCancelled() && status === 'played') {
          return;
        }
      }

      if (customItem) {
        if (!isCancelled()) {
          setTtsError(error || 'Custom audio unavailable — tap to retry');
          setIsSpeaking(false);
        }
        return;
      }

      // Never use browser speechSynthesis for Assamese (every browser substitutes a non-Assamese accent)
      if (resolvedLang === 'as') {
        if (!isCancelled()) {
          setTtsError(error || 'Pure Assamese voice temporarily unavailable — tap to retry');
          setIsSpeaking(false);
        }
        return;
      }

      // If /api/tts failed or audio element couldn't play for English, use browser speech fallback
      const fallbackStatus = await playBrowserSpeechFallback(currentSlide.text, resolvedLang, {
        isCancelled,
        onStart: () => {
          if (!isCancelled()) {
            setIsSpeaking(true);
            setAudioBlocked(false);
            setTtsError(null);
          }
        },
        onEnd: () => {
          if (!isCancelled()) {
            setIsSpeaking(false);
          }
        },
      });

      if (!isCancelled()) {
        if (fallbackStatus === 'blocked') {
          setAudioBlocked(true);
          setIsSpeaking(false);
        } else if (fallbackStatus === 'error') {
          setTtsError(error || 'Audio playback failed — tap to retry');
          setIsSpeaking(false);
        }
      }
    };

    run();

    return () => {
      cancelled = true;
      window.clearTimeout(loadCapTimer);
      stopCurrentAudio();
    };
  }, [
    showAnnouncementPanel,
    activeProxyPa,
    activeAssemblyPa,
    activeLeisurePa,
    activeDismissalPa,
    activePeriodChangePa,
    currentSlide?.id,
    currentSlide?.text,
    currentSlide?.kind,
    currentSlide?.isAssamese,
    chimeEnabled,
    speechTrigger,
    stopCurrentAudio,
  ]);

  // Automatically unlock & replay on the very first user gesture whenever audio is still locked
  useEffect(() => {
    if (!chimeEnabled) return;
    if (isAudioUnlocked() && !audioBlocked) return;

    const unlockOnGesture = (ev: Event) => {
      const target = ev.target instanceof Element ? ev.target : null;
      const handledByAudioBtn = !!target?.closest('[data-tv-audio-control="true"]');
      unlockTvAudio().then((ok) => {
        if (ok) {
          setAudioBlocked(false);
          if (!handledByAudioBtn) {
            setSpeechTrigger((n) => n + 1);
          }
        }
      });
    };

    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, [audioBlocked, chimeEnabled]);

  useEffect(() => {
    return () => {
      stopPeriodChangePa();
      stopDismissalPa();
      stopLeisurePa();
      stopAssemblyPa();
      stopProxyPa();
      stopCurrentAudio();
    };
  }, [stopAssemblyPa, stopCurrentAudio, stopDismissalPa, stopLeisurePa, stopPeriodChangePa, stopProxyPa]);

  // Keep slide on screen until timer finishes AND speech loading/playback ends (never cut off mid-sentence)
  useEffect(() => {
    if (!isAutoPlay || !showAnnouncementPanel || announcementCount <= 1 || shouldReduceMotion) {
      return;
    }
    if (isSpeaking || isLoadingSpeech || activeProxyPa || activeAssemblyPa || activeLeisurePa || activeDismissalPa || activePeriodChangePa) return;
    const id = window.setTimeout(() => {
      setAnnouncementIndex((prev) => (prev + 1) % announcementCount);
    }, currentSlideDurationSec * 1000);
    return () => window.clearTimeout(id);
  }, [
    isAutoPlay,
    showAnnouncementPanel,
    announcementCount,
    announcementIndex,
    currentSlideDurationSec,
    isSpeaking,
    isLoadingSpeech,
    activeProxyPa,
    activeAssemblyPa,
    activeLeisurePa,
    activeDismissalPa,
    activePeriodChangePa,
    shouldReduceMotion,
  ]);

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

  const currentAbsent =
    absentCount > 0 ? analysis.absentTeachers[absentIndex] || analysis.absentTeachers[0] : null;
  const colonVisible = now.getSeconds() % 2 === 0;
  const proxyCountNow = teachingSlots.filter((s) => s.isSubstitute).length;

  return (
    <div className="relative min-h-screen bg-[#040710] text-slate-100 flex flex-col justify-between overflow-x-hidden select-text">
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

            <div className="flex items-center gap-2 pl-0.5 shrink-0">
              <span className="font-mono text-base sm:text-xl lg:text-2xl font-black uppercase tracking-[0.2em] bg-gradient-to-r from-cyan-200 via-white to-sky-300 bg-clip-text text-transparent leading-none">
                SCHEDULE
              </span>
              <LiveSignalBars active={analysis.liveMode === 'live'} />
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
              data-tv-audio-control="true"
              onClick={() => {
                const next = !chimeEnabled;
                setChimeEnabled(next);
                if (next) {
                  unlockTvAudio().catch(() => {});
                  setAudioBlocked(false);
                  setTtsError(null);
                  setSpeechTrigger((n) => n + 1);
                } else {
                  stopPeriodChangePa(true);
                  stopDismissalPa(true);
                  stopLeisurePa(true);
                  stopAssemblyPa();
                  stopProxyPa();
                  stopCurrentAudio();
                }
              }}
              title={
                chimeEnabled
                  ? ttsError
                    ? `Sound On (${ttsError})`
                    : 'Mute Sound & Auto Voice'
                  : 'Enable Sound & Auto Voice'
              }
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
        {/* Sports-broadcast-style pop-up window during Airport PA proxy announcements */}
        <ProxyBroadcastPopup
          open={!!activeProxyPa && proxyPaShowPopup}
          phase={activeProxyPa?.phase || 'chime'}
          callNumber={activeProxyPa?.callNumber}
          totalCalls={activeProxyPa?.totalCalls}
          periodLabel={activeProxyPa?.periodLabel || analysis.activePeriodLabel || 'Current'}
          periodTime={activeProxyPa?.periodTime || analysis.activePeriodTime || undefined}
          entries={activeProxyPa?.cards || []}
          announcementText={activeProxyPa?.text || ''}
          onClose={() => {
            stopProxyPa();
            stopCurrentAudio();
          }}
        />

        {/* Once-daily sunrise popup during pure Assamese Morning Prayer Assembly */}
        <MorningAssemblyPopup
          open={!!activeAssemblyPa}
          schoolName={schoolName}
          assemblyTime={activeAssemblyPa?.time || morningAssemblyTime || '08:45'}
          phase={activeAssemblyPa?.phase || 'chime'}
          text={activeAssemblyPa?.text || morningAssemblyText || DEFAULT_MORNING_ASSEMBLY_TEXT}
          onClose={() => {
            stopAssemblyPa();
            stopCurrentAudio();
          }}
        />

        {/* Repeating leisure/break popup during pure Assamese supervision announcement */}
        <LeisureBreakPopup
          open={!!activeLeisurePa}
          schoolName={schoolName}
          label={activeLeisurePa?.label || 'Leisure Break'}
          timeRange={activeLeisurePa?.timeRange || ''}
          remainingText={leisureRemainingText}
          intervalMin={Math.min(30, Math.max(1, Math.round(leisureAnnouncementIntervalMin || 5)))}
          phase={activeLeisurePa?.phase || 'chime'}
          text={activeLeisurePa?.text || leisureAnnouncementText || DEFAULT_LEISURE_ANNOUNCEMENT_TEXT}
          onClose={() => {
            stopLeisurePa(true);
          }}
        />

        {/* Once-daily dusk popup during pure Assamese School Dismissal (Chutti) announcement */}
        <DismissalPopup
          open={!!activeDismissalPa}
          schoolName={schoolName}
          timeLabel={activeDismissalPa?.timeLabel || dismissalTarget?.timeLabel || 'Closing'}
          phase={activeDismissalPa?.phase || 'chime'}
          callNumber={activeDismissalPa?.callNumber}
          totalCalls={activeDismissalPa?.totalCalls}
          text={activeDismissalPa?.text || dismissalAnnouncementText || DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT}
          onClose={() => {
            stopDismissalPa(true);
          }}
        />

        {/* Period transition popup when each teaching period ends */}
        <PeriodChangePopup
          open={!!activePeriodChangePa}
          schoolName={schoolName}
          endedLabel={activePeriodChangePa?.endedLabel || 'Previous'}
          nextLabel={activePeriodChangePa?.nextLabel || 'Next'}
          timeLabel={activePeriodChangePa?.timeLabel || ''}
          phase={activePeriodChangePa?.phase || 'chime'}
          text={activePeriodChangePa?.text || periodChangeAnnouncementText || DEFAULT_PERIOD_CHANGE_TEXT}
          onClose={() => {
            stopPeriodChangePa(true);
          }}
        />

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

            {/* Column Headers — Tight right cluster for maximum Teacher Name space */}
            <div className="flex items-center justify-between gap-2 bg-[#060E1D]/90 border-b border-slate-800/90 px-3.5 sm:px-4 py-2 font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.08em] text-cyan-300/90">
              <div className="flex-1 min-w-0">Teacher</div>
              <div className="shrink-0 flex items-center gap-1.5 sm:gap-2.5">
                <div className="w-10 sm:w-12 lg:w-14 text-center">Class</div>
                <div className="w-14 sm:w-[72px] lg:w-[86px] text-center">Subject</div>
                <div className="w-16 sm:w-20 lg:w-24 text-right">Status</div>
              </div>
            </div>

            {/* 6 Tight Fast-Animated Rows (anchored from top) */}
            <div className="flex-1 flex flex-col justify-start">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`t-page-${teachingPage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="divide-y divide-slate-800/80 w-full will-change-transform"
                >
                  {visibleTeachingRows.length === 0 ? (
                    <div className="py-12 text-center font-mono text-base sm:text-xl font-bold text-slate-400">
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
                            shouldReduceMotion
                              ? { opacity: 1 }
                              : { opacity: 0, y: -6, rotateX: -14 }
                          }
                          animate={{ opacity: 1, y: 0, rotateX: 0 }}
                          transition={{
                            duration: 0.16,
                            delay: shouldReduceMotion ? 0 : idx * 0.02,
                            ease: [0.2, 0.85, 0.25, 1],
                          }}
                          style={{ transformPerspective: 760, backfaceVisibility: 'hidden' }}
                          className={`relative flex items-center justify-between gap-2 px-3 sm:px-3.5 py-1.5 will-change-transform ${rowBg}`}
                        >
                          {/* Slim luminous status rail */}
                          <span className={`absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full ${edgeColor}`} />

                          {/* 1. TEACHER NAME (First + 2nd Name, max space) */}
                          <div className="flex-1 flex items-center gap-2 min-w-0 pl-1">
                            <div
                              className={`hidden sm:block shrink-0 rounded-lg p-[1px] ${
                                isSub
                                  ? 'ring-2 ring-amber-400/70'
                                  : isOpen
                                    ? 'ring-2 ring-rose-500/70'
                                    : 'ring-1 ring-cyan-400/40'
                              }`}
                            >
                              <TeacherAvatar
                                name={slot.effectiveTeacherName}
                                avatar={slot.effectiveTeacherAvatar}
                                size="sm"
                                toneOverride={
                                  isSub
                                    ? 'bg-amber-400 text-slate-950'
                                    : isOpen
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-gradient-to-br from-indigo-500 to-cyan-600 text-white'
                                }
                              />
                            </div>
                            <div className="min-w-0 flex items-baseline gap-2 leading-tight">
                              <span
                                className={`text-sm sm:text-lg lg:text-[21px] font-black truncate ${
                                  isSub
                                    ? 'text-amber-300'
                                    : isOpen
                                      ? 'text-rose-400'
                                      : 'text-white'
                                }`}
                              >
                                {isOpen ? slot.effectiveTeacherName : getTwoWordName(slot.effectiveTeacherName)}
                              </span>
                              {isSub && (
                                <span className="text-[10px] sm:text-xs font-mono font-bold text-rose-300 truncate shrink-0">
                                  FOR {getFirstName(slot.originalTeacherName)}
                                </span>
                              )}
                              {isOpen && (
                                <span className="text-[10px] sm:text-xs font-mono font-bold text-rose-400 truncate shrink-0">
                                  {getFirstName(slot.originalTeacherName)} ABS
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Tight right-side cluster: Class (digits) · Subject · Status */}
                          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2.5">
                            <div className="w-10 sm:w-12 lg:w-14 text-center font-mono text-sm sm:text-lg lg:text-[21px] font-black text-amber-200 leading-tight tabular-nums whitespace-nowrap">
                              {getClassShort(slot.classId)}
                            </div>

                            <div className="w-14 sm:w-[72px] lg:w-[86px] text-center font-mono text-sm sm:text-base lg:text-[19px] font-black text-sky-300 tracking-tight whitespace-nowrap truncate">
                              {getShortSubject(slot.subject)}
                            </div>

                            <div className="w-16 sm:w-20 lg:w-24 text-right font-mono text-xs sm:text-sm lg:text-lg font-black uppercase tracking-wider whitespace-nowrap">
                              {isSub ? (
                                <span className="inline-flex items-center justify-end gap-1 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                                  <ArrowRightLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                  PROXY
                                </span>
                              ) : isOpen ? (
                                <span className="inline-flex items-center justify-end gap-1 text-rose-400 drop-shadow-[0_0_8px_rgba(251,113,133,0.5)]">
                                  <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                  OPEN
                                </span>
                              ) : analysis.liveMode === 'live' ? (
                                <span className="inline-flex items-center justify-end gap-1.5 text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.5)]">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                  LIVE
                                </span>
                              ) : (
                                <span className="text-cyan-300">NEXT</span>
                              )}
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

              {/* Column Headers — Tight right cluster for maximum Free Teacher Name space */}
              <div className="flex items-center justify-between gap-2 bg-[#06141C]/90 border-b border-slate-800/90 px-3.5 sm:px-4 py-2 font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.06em] text-emerald-300/90">
                <div className="flex-1 min-w-0">Free Teacher</div>
                <div className="shrink-0 flex items-center gap-1.5 sm:gap-2.5">
                  <div className="w-[74px] sm:w-[92px] lg:w-[112px] text-center">Allotted</div>
                  <div className="w-14 sm:w-[70px] lg:w-[84px] text-center">Subject</div>
                  <div className="w-[100px] sm:w-[114px] lg:w-[126px] text-right whitespace-nowrap">Standby / Proxy</div>
                </div>
              </div>

              {/* 6 Tight Fast-Animated Free Teacher Rows (anchored from top) */}
              <div className="flex-1 flex flex-col justify-start">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`f-page-${freePage}-${previewTimeMinutes ?? 'live'}-${analysis.activePeriodLabel}`}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="divide-y divide-slate-800/80 w-full will-change-transform"
                  >
                    {visibleFreeRows.length === 0 ? (
                      <div className="py-12 text-center font-mono text-base sm:text-lg font-bold text-slate-400">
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
                              shouldReduceMotion
                                ? { opacity: 1 }
                                : { opacity: 0, y: -6, rotateX: -14 }
                            }
                            animate={{ opacity: 1, y: 0, rotateX: 0 }}
                            transition={{
                              duration: 0.16,
                              delay: shouldReduceMotion ? 0 : idx * 0.02,
                              ease: [0.2, 0.85, 0.25, 1],
                            }}
                            style={{ transformPerspective: 760, backfaceVisibility: 'hidden' }}
                            className={`relative flex items-center justify-between gap-2 px-3 sm:px-3.5 py-1.5 will-change-transform ${rowBg}`}
                          >
                            <span className={`absolute left-0 top-1 bottom-1 w-[3px] rounded-r-full ${railClass}`} />

                            {/* 1. Free Teacher Name (First + 2nd Name, max space) */}
                            <div className="flex-1 flex items-center gap-2 min-w-0 pl-1">
                              <div
                                className={`hidden sm:block shrink-0 rounded-lg p-[1px] ${
                                  isProxy ? 'ring-2 ring-amber-400/70' : 'ring-1 ring-emerald-400/50'
                                }`}
                              >
                                <TeacherAvatar
                                  name={entry.teacher.name}
                                  avatar={entry.teacher.avatar}
                                  size="sm"
                                  toneOverride={
                                    isProxy
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm sm:text-lg lg:text-[20px] font-black text-emerald-200 truncate leading-tight">
                                  {getTwoWordName(entry.teacher.name)}
                                </div>
                              </div>
                            </div>

                            {/* Tight right-side cluster: Allotted (digits) · Subject · Standby/Proxy */}
                            <div className="shrink-0 flex items-center gap-1.5 sm:gap-2.5">
                              <div className="w-[74px] sm:w-[92px] lg:w-[112px] text-center font-mono text-sm sm:text-base lg:text-[19px] font-black text-amber-200 leading-tight tabular-nums whitespace-nowrap">
                                {entry.nextSlot
                                  ? `${getClassShort(entry.nextSlot.classId)} (${entry.nextSlot.periodLabel})`
                                  : '—'}
                              </div>

                              <div className="w-14 sm:w-[70px] lg:w-[84px] text-center font-mono text-sm sm:text-base lg:text-[19px] font-black text-sky-300 tracking-tight whitespace-nowrap truncate">
                                {entry.nextSlot
                                  ? getShortSubject(entry.nextSlot.subject)
                                  : getShortSubject(entry.teacher.subject)}
                              </div>

                              <div className="w-[100px] sm:w-[114px] lg:w-[126px] text-right font-mono text-xs sm:text-sm lg:text-lg font-black uppercase tracking-wider whitespace-nowrap">
                                {isProxy ? (
                                  <span className="inline-flex items-center justify-end gap-1 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]">
                                    <ArrowRightLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                    PROXY
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center justify-end gap-1.5 text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                    STANDBY
                                  </span>
                                )}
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

        {/* 3. Holographic Absent Alert Slide Banner (only when teachers are absent) */}
        {showAbsentSlider && currentAbsent && (
          <div className="relative rounded-xl overflow-hidden shrink-0 backdrop-blur-md border bg-rose-950/35 border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.14)]">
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
                              <span className="text-cyan-300 font-black">{getClassShort(c.classId)}</span>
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
          </div>
        )}

        {/* 4. Principal's Announcement — Fast 60fps 3D Dissolve Showcase */}
        {showAnnouncementPanel && currentSlide && (
          <div className="relative rounded-xl overflow-hidden shrink-0 border border-cyan-400/35 bg-gradient-to-r from-[#0B1733] via-[#0F1F42] to-[#0A1835] shadow-[0_0_24px_rgba(56,189,248,0.14)]">
            <CornerReticles
              colorClass={
                currentSlide.kind === 'school'
                  ? 'border-cyan-400/80'
                  : currentSlide.kind === 'period'
                    ? 'border-emerald-400/80'
                    : currentSlide.kind === 'date'
                      ? 'border-sky-400/80'
                      : 'border-amber-400/80'
              }
            />

            {announcementCount > 1 && isAutoPlay && !shouldReduceMotion && (
              <div className="h-1 w-full bg-slate-900/90 overflow-hidden">
                <motion.div
                  key={`pa-bar-${announcementIndex}-${currentSlideDurationSec}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: currentSlideDurationSec, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full will-change-transform bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400"
                />
              </div>
            )}

            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 min-h-[68px]">
              <button
                type="button"
                data-tv-audio-control="true"
                onClick={() => {
                  unlockTvAudio().catch(() => {});
                  if (!chimeEnabled) setChimeEnabled(true);
                  setAudioBlocked(false);
                  setTtsError(null);
                  if (currentSlide.kind === 'announcement') {
                    setSpeechTrigger((n) => n + 1);
                  } else if (announcementCount > 1) {
                    setAnnouncementIndex((p) => (p + 1) % announcementCount);
                  }
                }}
                title={
                  ttsError
                    ? ttsError
                    : audioBlocked
                      ? 'Click to enable announcement sound & voice'
                      : 'Click to replay announcement with sound & voice'
                }
                className={`group inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-left transition cursor-pointer shrink-0 shadow-sm ${
                  currentSlide.kind === 'school'
                    ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                    : currentSlide.kind === 'date'
                      ? 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-400/50 text-sky-200'
                      : currentSlide.kind === 'period'
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                        : 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 border-amber-400/60 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.18)]'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-950 shrink-0 transition-transform group-hover:scale-105 ${
                    currentSlide.kind === 'school'
                      ? 'bg-gradient-to-br from-cyan-300 to-sky-500'
                      : currentSlide.kind === 'date'
                        ? 'bg-gradient-to-br from-indigo-300 to-cyan-400'
                        : currentSlide.kind === 'period'
                          ? 'bg-gradient-to-br from-emerald-300 to-teal-500'
                          : 'bg-gradient-to-br from-amber-400 to-orange-500'
                  }`}
                >
                  {currentSlide.kind === 'school' ? (
                    <Building2 className="w-4 h-4" />
                  ) : currentSlide.kind === 'date' ? (
                    <Calendar className="w-4 h-4" />
                  ) : currentSlide.kind === 'period' ? (
                    <Clock className="w-4 h-4" />
                  ) : isSpeaking ? (
                    <Volume2 className="w-4 h-4 animate-pulse" />
                  ) : (
                    <Megaphone className="w-4 h-4" />
                  )}
                </span>
                <div className="leading-tight">
                  <div className="font-mono text-[11px] sm:text-xs font-black uppercase tracking-[0.14em] whitespace-nowrap">
                    {currentSlide.label}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10px] font-bold text-slate-200/85 tabular-nums">
                    {announcementCount > 1 && (
                      <span>
                        {announcementIndex + 1} / {announcementCount}
                      </span>
                    )}
                    {currentSlide.kind === 'announcement' && isLoadingSpeech && !audioBlocked && (
                      <span className="text-sky-300 animate-pulse">· LOADING VOICE</span>
                    )}
                    {currentSlide.kind === 'announcement' && audioBlocked && (
                      <span className="text-amber-300 animate-pulse">· TAP TO ENABLE SOUND</span>
                    )}
                    {currentSlide.kind === 'announcement' && !audioBlocked && !isLoadingSpeech && ttsError && (
                      <span className="text-rose-300">· TAP TO RETRY</span>
                    )}
                    {currentSlide.kind === 'announcement' && isSpeaking && (
                      <span className="text-emerald-300">· ON AIR</span>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex-1 min-w-0 overflow-hidden text-center px-2" style={{ perspective: '900px' }}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`pa-slide-${currentSlide.id}`}
                    initial={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            rotateX: -60,
                            y: 12,
                            scale: 0.96,
                          }
                    }
                    animate={{
                      opacity: 1,
                      rotateX: 0,
                      y: 0,
                      scale: 1,
                    }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            rotateX: 60,
                            y: -12,
                            scale: 0.96,
                          }
                    }
                    transition={{ duration: 0.32, ease: [0.2, 0.85, 0.25, 1] }}
                    style={{
                      transformOrigin: 'center center',
                      backfaceVisibility: 'hidden',
                    }}
                    className={`will-change-transform text-center ${
                      currentSlide.kind === 'school'
                        ? 'text-lg sm:text-2xl lg:text-[28px] font-black uppercase tracking-[0.06em] bg-gradient-to-r from-cyan-200 via-white to-amber-200 bg-clip-text text-transparent leading-tight'
                        : currentSlide.kind === 'date'
                          ? 'font-mono text-sm sm:text-lg lg:text-[22px] font-black text-sky-200 tracking-[0.06em] leading-snug'
                          : currentSlide.kind === 'period'
                            ? 'font-mono text-base sm:text-xl lg:text-[25px] font-black text-emerald-300 tracking-[0.05em] leading-snug'
                            : currentSlide.isAssamese
                              ? 'font-tiro text-lg sm:text-2xl lg:text-[26px] font-bold text-amber-100 leading-relaxed tracking-normal'
                              : 'text-base sm:text-xl lg:text-[23px] font-black text-amber-100 leading-snug tracking-wide'
                    }`}
                  >
                    {currentSlide.text}
                  </motion.div>
                </AnimatePresence>
              </div>

              {announcementCount > 1 && (
                <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() =>
                      setAnnouncementIndex((p) => (p - 1 + announcementCount) % announcementCount)
                    }
                    className="p-1.5 rounded-md bg-slate-900/80 hover:bg-cyan-500/20 border border-cyan-400/30 text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnouncementIndex((p) => (p + 1) % announcementCount)}
                    className="p-1.5 rounded-md bg-slate-900/80 hover:bg-cyan-500/20 border border-cyan-400/30 text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
