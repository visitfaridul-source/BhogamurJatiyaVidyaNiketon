import { format } from 'date-fns';
import {
  TimetableSlot,
  SubstituteDisplayConfig,
  AnnouncementAudioItem,
  DEFAULT_ANNOUNCEMENT_ITEMS,
  DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
  DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
  DEFAULT_MORNING_ASSEMBLY_TEXT,
  DEFAULT_PERIOD_CHANGE_TEXT,
  DEFAULT_SUBSTITUTE_DISPLAY_CONFIG,
  DEFAULT_UPPER_BLOCKED_CLASSES,
} from '@/context/WebsiteContext';
import type { Teacher } from '@/context/SchoolContext';

export interface ResolvedTeacherInfo {
  id: string;
  name: string;
  subject: string;
  avatar?: string;
  phone?: string;
  email?: string;
  fromDirectory: boolean;
}

export interface AbsentTeacherEntry {
  key: string;
  id: string;
  name: string;
  subject: string;
  avatar?: string;
  source: 'attendance' | 'manual' | 'both';
  classes: ResolvedScheduleSlot[];
}

export interface ResolvedScheduleSlot extends TimetableSlot {
  periodLabel: string;
  startMinutes: number | null;
  endMinutes: number | null;
  isBreak: boolean;
  isActiveNow: boolean;
  overrideKey: string;
  originalTeacherName: string;
  originalTeacherKey: string;
  originalTeacherAvatar?: string;
  isOriginalAbsent: boolean;
  absentSource?: 'attendance' | 'manual' | 'both';
  effectiveTeacherName: string;
  effectiveTeacherAvatar?: string;
  isSubstitute: boolean;
  isManualOverride: boolean;
  substituteStatus: 'normal' | 'assigned' | 'override' | 'unassigned' | 'break';
  candidateFreeTeachers: ResolvedTeacherInfo[];
  blockedByExclusionTeachers: ResolvedTeacherInfo[];
}

export interface DayScheduleAnalysis {
  dateStr: string;
  dayName: string;
  allSlots: ResolvedScheduleSlot[];
  slotsByClass: Record<string, ResolvedScheduleSlot[]>;
  activePeriodSlots: ResolvedScheduleSlot[];
  activePeriodLabel: string;
  activePeriodTime: string;
  liveMode: 'live' | 'upcoming' | 'after_hours' | 'manual_preview';
  absentTeachers: AbsentTeacherEntry[];
  presentTeachers: ResolvedTeacherInfo[];
  freeTeachersNow: ResolvedTeacherInfo[];
  totalTeachingSlots: number;
  coveredSlotsCount: number;
  unassignedSlotsCount: number;
  periodTimeOptions: { label: string; time: string; startMinutes: number; endMinutes: number }[];
}

export const SCHOOL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function getEffectiveSubstituteConfig(
  cfg?: Partial<SubstituteDisplayConfig>
): SubstituteDisplayConfig {
  return {
    autoAssignSubstitute:
      typeof cfg?.autoAssignSubstitute === 'boolean'
        ? cfg.autoAssignSubstitute
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.autoAssignSubstitute,
    preferSameSubject:
      typeof cfg?.preferSameSubject === 'boolean'
        ? cfg.preferSameSubject
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.preferSameSubject,
    balanceWorkload:
      typeof cfg?.balanceWorkload === 'boolean'
        ? cfg.balanceWorkload
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.balanceWorkload,
    showLiveTeacherDisplay:
      typeof cfg?.showLiveTeacherDisplay === 'boolean'
        ? cfg.showLiveTeacherDisplay
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.showLiveTeacherDisplay,
    showAbsentTeacherSlider:
      typeof cfg?.showAbsentTeacherSlider === 'boolean'
        ? cfg.showAbsentTeacherSlider
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.showAbsentTeacherSlider,
    absentSlideIntervalSec:
      typeof cfg?.absentSlideIntervalSec === 'number' &&
      Number.isFinite(cfg.absentSlideIntervalSec) &&
      cfg.absentSlideIntervalSec >= 2
        ? Math.min(20, Math.max(2, Math.round(cfg.absentSlideIntervalSec)))
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.absentSlideIntervalSec,
    showFreeTeachersStrip:
      typeof cfg?.showFreeTeachersStrip === 'boolean'
        ? cfg.showFreeTeachersStrip
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.showFreeTeachersStrip,
    manualAbsentByDate: cfg?.manualAbsentByDate && typeof cfg.manualAbsentByDate === 'object'
      ? cfg.manualAbsentByDate
      : {},
    substituteOverrides: cfg?.substituteOverrides && typeof cfg.substituteOverrides === 'object'
      ? cfg.substituteOverrides
      : {},
    enforceWingExclusion:
      typeof cfg?.enforceWingExclusion === 'boolean'
        ? cfg.enforceWingExclusion
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.enforceWingExclusion,
    primaryMaxTeacherNames: Array.isArray(cfg?.primaryMaxTeacherNames)
      ? cfg.primaryMaxTeacherNames.filter((x) => typeof x === 'string' && x.trim().length > 0)
      : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.primaryMaxTeacherNames,
    upperBlockedClasses: Array.isArray(cfg?.upperBlockedClasses) && cfg.upperBlockedClasses.length > 0
      ? cfg.upperBlockedClasses.filter((x) => typeof x === 'string' && x.trim().length > 0)
      : DEFAULT_UPPER_BLOCKED_CLASSES,
    teacherExcludedClasses:
      cfg?.teacherExcludedClasses && typeof cfg.teacherExcludedClasses === 'object'
        ? cfg.teacherExcludedClasses
        : {},
    principalAnnouncementEnabled:
      typeof cfg?.principalAnnouncementEnabled === 'boolean'
        ? cfg.principalAnnouncementEnabled
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.principalAnnouncementEnabled,
    principalAnnouncementAutoSound:
      typeof cfg?.principalAnnouncementAutoSound === 'boolean'
        ? cfg.principalAnnouncementAutoSound
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.principalAnnouncementAutoSound,
    principalAnnouncementTitle:
      typeof cfg?.principalAnnouncementTitle === 'string' && cfg.principalAnnouncementTitle.trim()
        ? cfg.principalAnnouncementTitle
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.principalAnnouncementTitle,
    principalAnnouncements: Array.isArray(cfg?.principalAnnouncements)
      ? cfg.principalAnnouncements.filter((x) => typeof x === 'string')
      : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.principalAnnouncements,
    announcementItems: (() => {
      if (Array.isArray(cfg?.announcementItems)) {
        return cfg.announcementItems
          .filter((item): item is AnnouncementAudioItem => !!item && typeof item === 'object' && typeof item.id === 'string')
          .map((item) => ({
            id: item.id,
            text: typeof item.text === 'string' ? item.text : '',
            enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
            audioMode: item.audioMode === 'custom' ? ('custom' as const) : ('none' as const),
            audioMimeType: typeof item.audioMimeType === 'string' ? item.audioMimeType : undefined,
            audioFileName: typeof item.audioFileName === 'string' ? item.audioFileName : undefined,
            audioChunks: typeof item.audioChunks === 'number' && item.audioChunks >= 1 ? Math.round(item.audioChunks) : undefined,
            audioSizeBytes: typeof item.audioSizeBytes === 'number' && item.audioSizeBytes >= 0 ? item.audioSizeBytes : undefined,
            audioDurationSec: typeof item.audioDurationSec === 'number' && item.audioDurationSec >= 0 ? item.audioDurationSec : undefined,
            audioUpdatedAt: typeof item.audioUpdatedAt === 'number' ? item.audioUpdatedAt : undefined,
            source: item.source === 'recorded' ? ('recorded' as const) : item.source === 'upload' ? ('upload' as const) : undefined,
          }));
      }
      if (Array.isArray(cfg?.principalAnnouncements)) {
        return cfg.principalAnnouncements
          .filter((x) => typeof x === 'string' && x.trim().length > 0)
          .map((text, idx) => ({
            id: `legacy-${idx}-${text.slice(0, 12).replace(/[^a-zA-Z0-9]/g, '') || 'msg'}`,
            text,
            enabled: true,
            audioMode: 'none' as const,
          }));
      }
      return DEFAULT_ANNOUNCEMENT_ITEMS;
    })(),
    principalAnnouncementIntervalSec:
      typeof cfg?.principalAnnouncementIntervalSec === 'number' &&
      Number.isFinite(cfg.principalAnnouncementIntervalSec) &&
      cfg.principalAnnouncementIntervalSec >= 3
        ? Math.min(20, Math.max(3, Math.round(cfg.principalAnnouncementIntervalSec)))
        : DEFAULT_SUBSTITUTE_DISPLAY_CONFIG.principalAnnouncementIntervalSec,
    proxyPaEnabled:
      typeof cfg?.proxyPaEnabled === 'boolean' ? cfg.proxyPaEnabled : true,
    proxyPaRepeatCount:
      typeof cfg?.proxyPaRepeatCount === 'number' && Number.isFinite(cfg.proxyPaRepeatCount)
        ? Math.min(3, Math.max(1, Math.round(cfg.proxyPaRepeatCount)))
        : 2,
    proxyPaChime:
      cfg?.proxyPaChime === 'bell' || cfg?.proxyPaChime === 'announcement'
        ? cfg.proxyPaChime
        : 'airport',
    proxyPaAccent: cfg?.proxyPaAccent === 'en' ? 'en' : 'en-us',
    proxyPaShowPopup:
      typeof cfg?.proxyPaShowPopup === 'boolean' ? cfg.proxyPaShowPopup : true,
    morningAssemblyEnabled:
      typeof cfg?.morningAssemblyEnabled === 'boolean' ? cfg.morningAssemblyEnabled : true,
    morningAssemblyTime:
      typeof cfg?.morningAssemblyTime === 'string' && /^\d{2}:\d{2}$/.test(cfg.morningAssemblyTime.trim())
        ? cfg.morningAssemblyTime.trim()
        : '08:45',
    morningAssemblyChime:
      cfg?.morningAssemblyChime === 'bell' ||
      cfg?.morningAssemblyChime === 'announcement' ||
      cfg?.morningAssemblyChime === 'none'
        ? cfg.morningAssemblyChime
        : 'airport',
    morningAssemblyText:
      typeof cfg?.morningAssemblyText === 'string' && cfg.morningAssemblyText.trim()
        ? cfg.morningAssemblyText
        : DEFAULT_MORNING_ASSEMBLY_TEXT,
    leisureAnnouncementEnabled:
      typeof cfg?.leisureAnnouncementEnabled === 'boolean' ? cfg.leisureAnnouncementEnabled : true,
    leisureAnnouncementIntervalMin:
      typeof cfg?.leisureAnnouncementIntervalMin === 'number' &&
      Number.isFinite(cfg.leisureAnnouncementIntervalMin)
        ? Math.min(30, Math.max(1, Math.round(cfg.leisureAnnouncementIntervalMin)))
        : 5,
    leisureAnnouncementChime:
      cfg?.leisureAnnouncementChime === 'airport' ||
      cfg?.leisureAnnouncementChime === 'announcement' ||
      cfg?.leisureAnnouncementChime === 'none'
        ? cfg.leisureAnnouncementChime
        : 'bell',
    leisureAnnouncementText:
      typeof cfg?.leisureAnnouncementText === 'string' && cfg.leisureAnnouncementText.trim()
        ? cfg.leisureAnnouncementText
        : DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
    leisureStartTime:
      typeof cfg?.leisureStartTime === 'string' && /^\d{2}:\d{2}$/.test(cfg.leisureStartTime.trim())
        ? cfg.leisureStartTime.trim()
        : '',
    leisureEndTime:
      typeof cfg?.leisureEndTime === 'string' && /^\d{2}:\d{2}$/.test(cfg.leisureEndTime.trim())
        ? cfg.leisureEndTime.trim()
        : '',
    dismissalAnnouncementEnabled:
      typeof cfg?.dismissalAnnouncementEnabled === 'boolean'
        ? cfg.dismissalAnnouncementEnabled
        : true,
    dismissalAnnouncementTime:
      typeof cfg?.dismissalAnnouncementTime === 'string' &&
      /^\d{2}:\d{2}$/.test(cfg.dismissalAnnouncementTime.trim())
        ? cfg.dismissalAnnouncementTime.trim()
        : '',
    dismissalAnnouncementChime:
      cfg?.dismissalAnnouncementChime === 'airport' ||
      cfg?.dismissalAnnouncementChime === 'announcement' ||
      cfg?.dismissalAnnouncementChime === 'none'
        ? cfg.dismissalAnnouncementChime
        : 'bell',
    dismissalAnnouncementText:
      typeof cfg?.dismissalAnnouncementText === 'string' && cfg.dismissalAnnouncementText.trim()
        ? cfg.dismissalAnnouncementText
        : DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
    dismissalRepeatCount:
      typeof cfg?.dismissalRepeatCount === 'number' && Number.isFinite(cfg.dismissalRepeatCount)
        ? Math.min(2, Math.max(1, Math.round(cfg.dismissalRepeatCount)))
        : 1,
    periodChangeAnnouncementEnabled:
      typeof cfg?.periodChangeAnnouncementEnabled === 'boolean'
        ? cfg.periodChangeAnnouncementEnabled
        : true,
    periodChangeAnnouncementChime:
      cfg?.periodChangeAnnouncementChime === 'airport' ||
      cfg?.periodChangeAnnouncementChime === 'announcement' ||
      cfg?.periodChangeAnnouncementChime === 'none'
        ? cfg.periodChangeAnnouncementChime
        : 'bell',
    periodChangeAnnouncementText:
      typeof cfg?.periodChangeAnnouncementText === 'string' && cfg.periodChangeAnnouncementText.trim()
        ? cfg.periodChangeAnnouncementText
        : DEFAULT_PERIOD_CHANGE_TEXT,
  };
}

export function normalizeTeacherKey(name?: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|dr|prof|md|smt|sri|shri)\.?\s+/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const ROMAN_TO_NUM: Record<string, string> = {
  xii: '12',
  xi: '11',
  ix: '9',
  viii: '8',
  vii: '7',
  vi: '6',
  iv: '4',
  iii: '3',
  ii: '2',
  x: '10',
  v: '5',
  i: '1',
};

export function normalizeClassKey(classId?: string): string {
  if (!classId) return '';
  const lower = classId.toLowerCase().trim();
  if (lower.includes('ankur') || lower.includes('nursery')) return 'nursery';
  if (lower.includes('prak') || lower.includes('prathomik') || lower === 'lkg' || lower === 'ukg') {
    return lower.includes('ukg') ? 'ukg' : lower.includes('lkg') ? 'lkg' : 'prak';
  }
  const numMatch = lower.match(/\b(1[0-2]|[1-9])\b/);
  if (numMatch) return `class_${numMatch[1]}`;
  const romanMatch = lower.match(/\b(xii|xi|ix|viii|vii|vi|iv|iii|ii|x|v|i)\b/);
  if (romanMatch && ROMAN_TO_NUM[romanMatch[1]]) {
    return `class_${ROMAN_TO_NUM[romanMatch[1]]}`;
  }
  return lower.replace(/[^a-z0-9]+/g, '_');
}

export function isUpperProtectedClass(
  classId: string,
  upperBlockedClasses: string[] = DEFAULT_UPPER_BLOCKED_CLASSES
): boolean {
  const targetKey = normalizeClassKey(classId);
  if (!targetKey) return false;
  return upperBlockedClasses.some((c) => normalizeClassKey(c) === targetKey);
}

export function isTeacherExcludedFromClass(
  teacher: Pick<ResolvedTeacherInfo, 'id' | 'name'>,
  classId: string,
  cfg: SubstituteDisplayConfig
): boolean {
  if (!cfg.enforceWingExclusion) return false;

  const tKey = normalizeTeacherKey(teacher.name);
  const classKey = normalizeClassKey(classId);

  // 1. Check explicit per-teacher excluded classes map
  const specificList =
    cfg.teacherExcludedClasses[tKey] ||
    cfg.teacherExcludedClasses[teacher.id] ||
    cfg.teacherExcludedClasses[teacher.name] ||
    [];
  if (Array.isArray(specificList) && specificList.some((c) => normalizeClassKey(c) === classKey)) {
    return true;
  }

  // 2. Check Primary-Only exclusion list against protected upper classes (VI–XII)
  if (isUpperProtectedClass(classId, cfg.upperBlockedClasses)) {
    const isPrimaryOnly = cfg.primaryMaxTeacherNames.some(
      (entry) => entry === teacher.id || normalizeTeacherKey(entry) === tKey
    );
    if (isPrimaryOnly) return true;
  }

  return false;
}

export function detectTeacherWingProfile(
  teacherName: string,
  slots: TimetableSlot[],
  upperBlockedClasses: string[] = DEFAULT_UPPER_BLOCKED_CLASSES
): { classes: string[]; teachesPrimary: boolean; teachesUpper: boolean; isPrimaryOnly: boolean } {
  const tKey = normalizeTeacherKey(teacherName);
  const classSet = new Set<string>();
  let teachesPrimary = false;
  let teachesUpper = false;

  slots.forEach((s) => {
    if (isBreakSlot(s)) return;
    if (normalizeTeacherKey(s.teacher) !== tKey) return;
    const c = (s.classId || '').trim();
    if (!c) return;
    classSet.add(c);
    if (isUpperProtectedClass(c, upperBlockedClasses)) {
      teachesUpper = true;
    } else {
      teachesPrimary = true;
    }
  });

  return {
    classes: Array.from(classSet).sort(),
    teachesPrimary,
    teachesUpper,
    isPrimaryOnly: teachesPrimary && !teachesUpper,
  };
}

export function getTodayDateStr(now: Date = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function getDayName(now: Date = new Date()): string {
  const day = format(now, 'EEEE');
  if (SCHOOL_DAYS.includes(day)) return day;
  return 'Monday';
}

export function parseTimeTokenToMinutes(token: string, fallbackMeridiem?: 'AM' | 'PM'): number | null {
  if (!token) return null;
  const cleaned = token.trim().toUpperCase().replace(/\./g, ':');
  const match = cleaned.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  let meridiem = (match[3] as 'AM' | 'PM' | undefined) || fallbackMeridiem;

  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes > 59 || hours > 23) {
    return null;
  }

  // Handle standard school hours heuristically when AM/PM is omitted (e.g. "01:00 - 01:40" => PM)
  if (!meridiem && hours >= 1 && hours <= 6) {
    meridiem = 'PM';
  }

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

export function parseTimeRange(timeStr?: string): { start: number | null; end: number | null } {
  if (!timeStr || !timeStr.trim()) return { start: null, end: null };
  const parts = timeStr.split(/\s*[–—\-to]+\s*/i).filter(Boolean);
  if (parts.length === 0) return { start: null, end: null };

  const start = parseTimeTokenToMinutes(parts[0]);
  if (parts.length === 1) {
    return { start, end: start !== null ? start + 40 : null };
  }

  const startMeridiemMatch = parts[0].toUpperCase().match(/\b(AM|PM)\b/);
  let end = parseTimeTokenToMinutes(
    parts[1],
    startMeridiemMatch ? (startMeridiemMatch[1] as 'AM' | 'PM') : undefined
  );

  // Fix common typo like "11:30 AM – 12:10 AM" -> 12:10 PM
  if (start !== null && end !== null && end <= start) {
    if (parts[1].toUpperCase().includes('AM') && end < 60 && start >= 660) {
      end += 720;
    } else if (end + 720 > start && end + 720 <= 1200) {
      end += 720;
    } else {
      end = start + 40;
    }
  }

  return { start, end };
}

export function formatMinutesTo12h(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${meridiem}`;
}

export function rangesOverlap(
  aStart: number | null,
  aEnd: number | null,
  bStart: number | null,
  bEnd: number | null,
  rawA?: string,
  rawB?: string
): boolean {
  if (aStart !== null && aEnd !== null && bStart !== null && bEnd !== null) {
    return aStart < bEnd && bStart < aEnd;
  }
  if (!rawA || !rawB) return false;
  return rawA.trim().toLowerCase() === rawB.trim().toLowerCase();
}

export function isBreakSlot(slot: Pick<TimetableSlot, 'type' | 'subject' | 'teacher'>): boolean {
  const typeLower = (slot.type || '').toLowerCase();
  const subjectLower = (slot.subject || '').toLowerCase();
  const teacherLower = (slot.teacher || '').trim().toLowerCase();
  return (
    typeLower === 'break' ||
    subjectLower.includes('break') ||
    subjectLower.includes('leisure') ||
    subjectLower.includes('tiffin') ||
    subjectLower.includes('recess') ||
    subjectLower.includes('assembly') ||
    subjectLower.includes('announcement') ||
    teacherLower === '-'
  );
}

export function isLeisureOrBreakSlot(
  slot: Pick<TimetableSlot, 'type' | 'subject' | 'period'>
): boolean {
  const typeLower = (slot.type || '').toLowerCase();
  const subjectLower = (slot.subject || '').toLowerCase();
  const periodLower = (slot.period || '').toLowerCase();
  const combined = `${subjectLower} ${periodLower}`;
  if (combined.includes('assembly') || combined.includes('prayer') || combined.includes('announcement')) {
    return false;
  }
  return (
    typeLower === 'break' ||
    combined.includes('leisure') ||
    combined.includes('tiffin') ||
    combined.includes('recess') ||
    combined.includes('lunch') ||
    combined.includes('interval') ||
    combined.includes('break') ||
    combined.includes('জিৰণি')
  );
}

export interface ActiveLeisureWindow {
  startMinutes: number;
  endMinutes: number;
  label: string;
  timeRange: string;
  source: 'timetable' | 'manual';
}

function parseHhMmToMinutes(value?: string): number | null {
  const m = String(value || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

function formatMinutesHhMm(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function findActiveLeisureWindow(
  slots: ResolvedScheduleSlot[],
  currentMinutes: number,
  manualStartTime?: string,
  manualEndTime?: string
): ActiveLeisureWindow | null {
  const mStart = parseHhMmToMinutes(manualStartTime);
  const mEnd = parseHhMmToMinutes(manualEndTime);

  // If admin configured an explicit leisure window, honor it directly
  if (mStart !== null && mEnd !== null && mEnd > mStart) {
    if (currentMinutes >= mStart && currentMinutes < mEnd) {
      return {
        startMinutes: mStart,
        endMinutes: mEnd,
        label: 'Leisure Break',
        timeRange: `${formatMinutesHhMm(mStart)} - ${formatMinutesHhMm(mEnd)}`,
        source: 'manual',
      };
    }
  }

  // Otherwise auto-detect active break/leisure/tiffin/recess slot from timetable
  let best: ActiveLeisureWindow | null = null;
  for (const s of slots || []) {
    if (s.startMinutes === null || s.endMinutes === null || s.endMinutes <= s.startMinutes) continue;
    if (!isLeisureOrBreakSlot({ type: s.isBreak ? 'break' : 'class', subject: s.subject, period: s.periodLabel })) {
      continue;
    }
    if (currentMinutes >= s.startMinutes && currentMinutes < s.endMinutes) {
      const candidate: ActiveLeisureWindow = {
        startMinutes: s.startMinutes,
        endMinutes: s.endMinutes,
        label: (s.subject || s.periodLabel || 'Leisure Break').trim(),
        timeRange: s.time || `${formatMinutesHhMm(s.startMinutes)} - ${formatMinutesHhMm(s.endMinutes)}`,
        source: 'timetable',
      };
      if (!best || candidate.endMinutes > best.endMinutes) {
        best = candidate;
      }
    }
  }
  return best;
}

export interface DismissalTarget {
  startMinutes: number;
  timeLabel: string;
  source: 'manual' | 'timetable';
}

export function findDismissalTarget(
  slots: ResolvedScheduleSlot[],
  manualTime?: string
): DismissalTarget | null {
  const manual = parseHhMmToMinutes(manualTime);
  if (manual !== null) {
    return {
      startMinutes: manual,
      timeLabel: formatMinutesHhMm(manual),
      source: 'manual',
    };
  }

  let latestEnd: number | null = null;
  for (const s of slots || []) {
    if (s.isBreak) continue;
    if (s.endMinutes === null || !Number.isFinite(s.endMinutes)) continue;
    if (latestEnd === null || s.endMinutes > latestEnd) {
      latestEnd = s.endMinutes;
    }
  }
  if (latestEnd === null) return null;
  return {
    startMinutes: latestEnd,
    timeLabel: formatMinutesHhMm(latestEnd),
    source: 'timetable',
  };
}

export interface PeriodChangeTransition {
  endMinutes: number;
  timeLabel: string;
  endedLabel: string;
  nextLabel: string;
}

export function findPeriodChangeTransitions(
  slots: ResolvedScheduleSlot[]
): PeriodChangeTransition[] {
  const byEnd = new Map<number, string>();
  const classStarts = new Map<number, string>();
  const leisureStarts = new Set<number>();

  for (const s of slots || []) {
    if (s.startMinutes === null || s.endMinutes === null || s.endMinutes <= s.startMinutes) continue;
    const isLeisure = isLeisureOrBreakSlot({
      type: s.isBreak ? 'break' : 'class',
      subject: s.subject,
      period: s.periodLabel,
    });
    if (isLeisure) {
      leisureStarts.add(s.startMinutes);
      continue;
    }
    if (s.isBreak) continue;

    if (!byEnd.has(s.endMinutes)) {
      byEnd.set(s.endMinutes, (s.periodLabel || 'Period').trim());
    }
    if (!classStarts.has(s.startMinutes)) {
      classStarts.set(s.startMinutes, (s.periodLabel || 'Next Period').trim());
    }
  }

  const endTimes = Array.from(byEnd.keys()).sort((a, b) => a - b);
  if (endTimes.length <= 1) return [];
  const finalEnd = endTimes[endTimes.length - 1];

  const transitions: PeriodChangeTransition[] = [];
  for (const endMin of endTimes) {
    // Skip final end of day (School Dismissal handles that)
    if (endMin >= finalEnd) continue;
    // Skip transitions that go straight into Leisure/Break (Leisure announcement handles that)
    const entersLeisure = Array.from(leisureStarts).some((ls) => Math.abs(ls - endMin) <= 2);
    if (entersLeisure) continue;

    // Only emit when there is a following teaching period within 10 minutes
    const nextStartEntry = Array.from(classStarts.entries())
      .filter(([sm]) => sm >= endMin - 1 && sm <= endMin + 10)
      .sort((a, b) => a[0] - b[0])[0];
    if (!nextStartEntry) continue;

    transitions.push({
      endMinutes: endMin,
      timeLabel: formatMinutesHhMm(endMin),
      endedLabel: byEnd.get(endMin) || 'Current',
      nextLabel: nextStartEntry[1] || 'Next',
    });
  }
  return transitions;
}

export function makeOverrideKey(dateStr: string, day: string, classId: string, time: string): string {
  return `${dateStr}__${day}__${classId}__${time}`
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_');
}

export function buildStandardClassRoutine(classId: string, day: string): TimetableSlot[] {
  const lower = classId.toLowerCase();
  const isAnkur = lower.includes('ankur') || lower.includes('nursery');
  const isPrak = lower.includes('prak') || lower.includes('prathomik') || lower === 'lkg' || lower === 'ukg';
  const isPrimary =
    !isAnkur &&
    !isPrak &&
    ['class 1', 'class 2', 'class 3', 'class 4', 'class 5', 'grade 1', 'grade 2', 'grade 3', 'grade 4', 'grade 5'].includes(lower);
  const isFriday = day === 'Friday';

  if (isAnkur) {
    if (isFriday) {
      return [
        { id: `${classId}-${day}-1`, classId, day, period: '1st', time: '9:30 AM – 10:10 AM', subject: 'Story & Rhymes', teacher: 'Mrs. Pinky Baruah', room: 'Ankur Room', type: 'Theory' },
        { id: `${classId}-${day}-2`, classId, day, period: '2nd', time: '10:10 AM – 10:50 AM', subject: 'Music & Actions', teacher: 'Mrs. Jonali Das', room: 'Ankur Room', type: 'Theory' },
        { id: `${classId}-${day}-3`, classId, day, period: '3rd', time: '10:50 AM – 11:30 AM', subject: 'Coloring & Drawing', teacher: 'Mrs. Ruby Roy', room: 'Playroom', type: 'Practical' },
        { id: `${classId}-${day}-4`, classId, day, period: '4th', time: '11:30 AM – 12:00 PM', subject: 'Play & Wrap-up', teacher: 'Mrs. Nabha Kakoti', room: 'Playroom', type: 'Theory' },
      ];
    }
    return [
      { id: `${classId}-${day}-1`, classId, day, period: '1st', time: '9:30 AM – 10:10 AM', subject: 'Shora & Rhymes', teacher: 'Mrs. Pinky Baruah', room: 'Ankur Room', type: 'Theory' },
      { id: `${classId}-${day}-2`, classId, day, period: '2nd', time: '10:10 AM – 10:50 AM', subject: 'Alphabet Tracing', teacher: 'Mrs. Jonali Das', room: 'Ankur Room', type: 'Theory' },
      { id: `${classId}-${day}-3`, classId, day, period: '3rd', time: '10:50 AM – 11:30 AM', subject: 'Picture Reading', teacher: 'Mrs. Ruby Roy', room: 'Ankur Room', type: 'Theory' },
      { id: `${classId}-${day}-4`, classId, day, period: '4th', time: '11:30 AM – 12:10 PM', subject: 'Numbers & Colors', teacher: 'Mrs. Nabha Kakoti', room: 'Ankur Room', type: 'Theory' },
      { id: `${classId}-${day}-b1`, classId, day, period: 'Break', time: '12:10 PM – 12:30 PM', subject: 'Short Break', teacher: '-', room: '-', type: 'Break' },
      { id: `${classId}-${day}-b2`, classId, day, period: 'Tiffin', time: '12:30 PM – 1:00 PM', subject: 'Tiffin / Leisure Break', teacher: '-', room: '-', type: 'Break' },
      { id: `${classId}-${day}-5`, classId, day, period: '5th', time: '1:00 PM – 1:40 PM', subject: 'Clay & Craft', teacher: 'Mrs. Nabha Kakoti', room: 'Playroom', type: 'Practical' },
    ];
  }

  if (isPrak) {
    if (isFriday) {
      return [
        { id: `${classId}-${day}-1`, classId, day, period: '1st', time: '9:30 AM – 10:10 AM', subject: 'Phonics Oral', teacher: 'Mrs. Runjun Phukan', room: 'Room P1', type: 'Theory' },
        { id: `${classId}-${day}-2`, classId, day, period: '2nd', time: '10:10 AM – 10:50 AM', subject: 'Numbers & Shapes', teacher: 'Mrs. Jonali Das', room: 'Room P1', type: 'Theory' },
        { id: `${classId}-${day}-3`, classId, day, period: '3rd', time: '10:50 AM – 11:30 AM', subject: 'Action Songs', teacher: 'Mrs. Pinky Baruah', room: 'Room P1', type: 'Theory' },
        { id: `${classId}-${day}-4`, classId, day, period: '4th', time: '11:30 AM – 12:00 PM', subject: 'Sketching', teacher: 'Mrs. Nabha Kakoti', room: 'Playroom', type: 'Practical' },
      ];
    }
    return [
      { id: `${classId}-${day}-1`, classId, day, period: '1st', time: '9:30 AM – 10:10 AM', subject: 'Phonics & Story', teacher: 'Mrs. Runjun Phukan', room: 'Room P1', type: 'Theory' },
      { id: `${classId}-${day}-2`, classId, day, period: '2nd', time: '10:10 AM – 10:50 AM', subject: 'Counting & Shapes', teacher: 'Mrs. Jonali Das', room: 'Room P1', type: 'Theory' },
      { id: `${classId}-${day}-3`, classId, day, period: '3rd', time: '10:50 AM – 11:30 AM', subject: 'Assamese Akhar', teacher: 'Mrs. Pinky Baruah', room: 'Room P1', type: 'Theory' },
      { id: `${classId}-${day}-4`, classId, day, period: '4th', time: '11:30 AM – 12:10 PM', subject: 'Alphabet Writing', teacher: 'Mrs. Ruby Roy', room: 'Room P1', type: 'Theory' },
      { id: `${classId}-${day}-b1`, classId, day, period: 'Break', time: '12:10 PM – 12:30 PM', subject: 'Short Break', teacher: '-', room: '-', type: 'Break' },
      { id: `${classId}-${day}-b2`, classId, day, period: 'Tiffin', time: '12:30 PM – 1:00 PM', subject: 'Tiffin / Leisure Break', teacher: '-', room: '-', type: 'Break' },
      { id: `${classId}-${day}-5`, classId, day, period: '5th', time: '1:00 PM – 1:40 PM', subject: 'Rhymes & GK', teacher: 'Mrs. Nabha Kakoti', room: 'Room P1', type: 'Theory' },
    ];
  }

  const basePeriods: TimetableSlot[] = [
    { id: `${classId}-${day}-1`, classId, day, period: '1st', time: '9:30 AM – 10:10 AM', subject: 'English', teacher: 'S. K. Baruah', room: 'Room 101', type: 'Theory' },
    { id: `${classId}-${day}-2`, classId, day, period: '2nd', time: '10:10 AM – 10:50 AM', subject: 'Mathematics', teacher: 'J. Dutta', room: 'Room 102', type: 'Theory' },
    { id: `${classId}-${day}-3`, classId, day, period: '3rd', time: '10:50 AM – 11:30 AM', subject: 'Science', teacher: 'M. Hazarika', room: 'Science Lab', type: 'Practical' },
    { id: `${classId}-${day}-4`, classId, day, period: '4th', time: '11:30 AM – 12:10 PM', subject: 'Social Science', teacher: 'R. Gogoi', room: 'Room 104', type: 'Theory' },
    { id: `${classId}-${day}-b1`, classId, day, period: 'Break', time: '12:10 PM – 12:30 PM', subject: 'Short Break', teacher: '-', room: '-', type: 'Break' },
    { id: `${classId}-${day}-b2`, classId, day, period: 'Tiffin', time: '12:30 PM – 1:00 PM', subject: 'Tiffin / Leisure Break', teacher: '-', room: '-', type: 'Break' },
    { id: `${classId}-${day}-5`, classId, day, period: '5th', time: '1:00 PM – 1:40 PM', subject: 'Assamese', teacher: 'P. Saikia', room: 'Room 105', type: 'Theory' },
    { id: `${classId}-${day}-6`, classId, day, period: '6th', time: '1:40 PM – 2:20 PM', subject: 'Computer', teacher: 'A. Chetia', room: 'Computer Lab', type: 'Practical' },
  ];

  if (isPrimary) {
    basePeriods[0].subject = 'English & Phonics'; basePeriods[0].teacher = 'Mrs. Ruby Roy'; basePeriods[0].room = `Room A${classId.split(' ').pop() || '1'}`;
    basePeriods[1].subject = 'Arithmetic'; basePeriods[1].teacher = 'Mrs. J. Kalita'; basePeriods[1].room = `Room A${classId.split(' ').pop() || '1'}`;
    basePeriods[2].subject = 'EVS / Nature Study'; basePeriods[2].teacher = 'Mr. B. Das'; basePeriods[2].room = `Room A${classId.split(' ').pop() || '1'}`;
    basePeriods[3].subject = 'Assamese'; basePeriods[3].teacher = 'Mrs. M. Bezbaruah'; basePeriods[3].room = `Room A${classId.split(' ').pop() || '1'}`;
    basePeriods[6].subject = 'Hindi Oral'; basePeriods[6].teacher = 'Mrs. S. Sharma'; basePeriods[6].room = `Room A${classId.split(' ').pop() || '1'}`;
    basePeriods[7].subject = 'Art & Craft'; basePeriods[7].teacher = 'Mrs. A. Kakoti'; basePeriods[7].room = 'Activity Room';
  } else if (classId === 'Class 10' || classId === 'Grade 10') {
    basePeriods[0].subject = 'Mathematics'; basePeriods[0].teacher = 'J. Dutta';
    basePeriods[1].subject = 'English'; basePeriods[1].teacher = 'S. K. Baruah';
    basePeriods[5].subject = 'Adv. Mathematics'; basePeriods[5].teacher = 'K. Bora';
  } else if (classId === 'Class 11' || classId === 'Class 12') {
    basePeriods[0].subject = 'Physics'; basePeriods[0].teacher = 'D. Sharma'; basePeriods[0].room = 'Physics Lab';
    basePeriods[1].subject = 'Chemistry'; basePeriods[1].teacher = 'N. Kalita'; basePeriods[1].room = 'Chem Lab';
    basePeriods[2].subject = 'Biology'; basePeriods[2].teacher = 'M. Das'; basePeriods[2].room = 'Bio Lab';
    basePeriods[3].subject = 'English'; basePeriods[3].teacher = 'S. K. Baruah';
    basePeriods[6].subject = 'Mathematics'; basePeriods[6].teacher = 'J. Dutta';
    basePeriods[7].subject = 'Alt. English'; basePeriods[7].teacher = 'B. Dev';
  } else if (classId === 'Class 6' || classId === 'Class 7' || classId === 'Class 8') {
    basePeriods[0].subject = 'Social Science'; basePeriods[0].teacher = 'R. Gogoi';
    basePeriods[1].subject = 'Mathematics'; basePeriods[1].teacher = 'M. Das';
    basePeriods[2].subject = 'English Grammar'; basePeriods[2].teacher = 'S. K. Baruah';
    basePeriods[3].subject = 'Assamese'; basePeriods[3].teacher = 'P. Saikia';
    basePeriods[6].subject = 'Drawing / Craft'; basePeriods[6].teacher = 'A. Kakoti';
    basePeriods[7].subject = 'Physical Ed.'; basePeriods[7].teacher = 'D. Bora';
  }

  if (isFriday) {
    return [
      { ...basePeriods[0] },
      { ...basePeriods[1] },
      { ...basePeriods[2] },
      { ...basePeriods[3], time: '11:30 AM – 12:00 PM' },
      { id: `${classId}-${day}-b1`, classId, day, period: 'Closing', time: '12:00 PM', subject: 'Friday Assembly', teacher: '-', room: '-', type: 'Break' },
    ];
  }

  return basePeriods;
}

export function buildAllAvailableTeachers(
  directoryTeachers: Teacher[],
  slots: TimetableSlot[]
): ResolvedTeacherInfo[] {
  const byKey = new Map<string, ResolvedTeacherInfo>();

  directoryTeachers.forEach((t) => {
    const key = normalizeTeacherKey(t.name);
    if (!key) return;
    byKey.set(key, {
      id: t.id,
      name: t.name,
      subject: t.subject || 'General',
      avatar: t.avatar,
      phone: t.phone,
      email: t.email,
      fromDirectory: true,
    });
  });

  slots.forEach((s) => {
    if (isBreakSlot(s)) return;
    const rawName = (s.teacher || '').trim();
    if (!rawName) return;
    const key = normalizeTeacherKey(rawName);
    if (!key || byKey.has(key)) return;
    byKey.set(key, {
      id: `tt_${key.replace(/\s+/g, '_')}`,
      name: rawName,
      subject: s.subject || 'Faculty',
      fromDirectory: false,
    });
  });

  return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function getAbsentTeacherSourceMap(params: {
  dateStr: string;
  allTeachers: ResolvedTeacherInfo[];
  attendanceMap: Record<string, { status: string; remarks?: string; inTime?: string; outTime?: string; earlyOutReason?: string }>;
  manualAbsentByDate: Record<string, string[]>;
}): Map<string, 'attendance' | 'manual' | 'both'> {
  const { dateStr, allTeachers, attendanceMap, manualAbsentByDate } = params;
  const sourceMap = new Map<string, 'attendance' | 'manual' | 'both'>();
  const manualList = new Set((manualAbsentByDate[dateStr] || []).map((x) => normalizeTeacherKey(x)));
  const manualRawIds = new Set(manualAbsentByDate[dateStr] || []);

  allTeachers.forEach((t) => {
    const key = normalizeTeacherKey(t.name);
    const attRecord = attendanceMap[`${dateStr}:${t.id}`];
    const isAttAbsent = !!attRecord && attRecord.status === 'Absent';
    const isManAbsent = manualRawIds.has(t.id) || manualList.has(key);

    if (isAttAbsent && isManAbsent) {
      sourceMap.set(key, 'both');
    } else if (isAttAbsent) {
      sourceMap.set(key, 'attendance');
    } else if (isManAbsent) {
      sourceMap.set(key, 'manual');
    }
  });

  return sourceMap;
}

export function analyzeDaySchedule(params: {
  now?: Date;
  dateStr?: string;
  dayName?: string;
  classes: string[];
  timetableSlots: TimetableSlot[];
  directoryTeachers: Teacher[];
  attendanceMap: Record<string, { status: string; remarks?: string; inTime?: string; outTime?: string; earlyOutReason?: string }>;
  substituteConfig?: Partial<SubstituteDisplayConfig>;
  previewTimeMinutes?: number | null;
  useFallbackForEmptyClasses?: boolean;
}): DayScheduleAnalysis {
  const now = params.now || new Date();
  const dateStr = params.dateStr || getTodayDateStr(now);
  const dayName = params.dayName || getDayName(now);
  const cfg = getEffectiveSubstituteConfig(params.substituteConfig);
  const useFallback = params.useFallbackForEmptyClasses ?? true;

  // Build ordered class list combining configured classes + any classes present in timetableSlots
  const classSet = new Set<string>();
  const orderedClasses: string[] = [];
  const pushClass = (c: string) => {
    const trimmed = (c || '').trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!classSet.has(key)) {
      classSet.add(key);
      orderedClasses.push(trimmed);
    }
  };
  (params.classes || []).forEach(pushClass);
  (params.timetableSlots || []).forEach((s) => pushClass(s.classId));

  // Build raw slots for this day across all classes
  const rawSlotsForDay: TimetableSlot[] = [];
  orderedClasses.forEach((cls) => {
    const dbSlots = (params.timetableSlots || []).filter(
      (s) =>
        s.classId?.trim().toLowerCase() === cls.trim().toLowerCase() &&
        s.day?.trim().toLowerCase() === dayName.trim().toLowerCase()
    );
    if (dbSlots.length > 0) {
      rawSlotsForDay.push(...dbSlots);
    } else if (useFallback) {
      rawSlotsForDay.push(...buildStandardClassRoutine(cls, dayName));
    }
  });

  // Collect full teacher directory (real SchoolContext teachers + timetable teacher names)
  const allTeachers = buildAllAvailableTeachers(params.directoryTeachers || [], [
    ...(params.timetableSlots || []),
    ...rawSlotsForDay,
  ]);
  const teacherByKey = new Map<string, ResolvedTeacherInfo>();
  allTeachers.forEach((t) => teacherByKey.set(normalizeTeacherKey(t.name), t));

  // Determine today's absent teachers
  const absentSourceMap = getAbsentTeacherSourceMap({
    dateStr,
    allTeachers,
    attendanceMap: params.attendanceMap || {},
    manualAbsentByDate: cfg.manualAbsentByDate,
  });

  const presentTeachers = allTeachers.filter(
    (t) => !absentSourceMap.has(normalizeTeacherKey(t.name))
  );

  // Build parsed period metadata first
  const parsedRaw = rawSlotsForDay.map((slot, idx) => {
    const { start, end } = parseTimeRange(slot.time);
    const breakFlag = isBreakSlot(slot);
    const origKey = normalizeTeacherKey(slot.teacher);
    const origInfo = teacherByKey.get(origKey);
    const overrideKey = makeOverrideKey(dateStr, dayName, slot.classId, slot.time);
    const periodLabel = slot.period?.trim() || (breakFlag ? 'Break' : `P${idx + 1}`);
    return {
      slot,
      periodLabel,
      startMinutes: start,
      endMinutes: end,
      isBreak: breakFlag,
      overrideKey,
      origKey,
      origInfo,
    };
  });

  // Sort by start time within the day
  const sortedParsed = [...parsedRaw].sort((a, b) => {
    if (a.startMinutes !== null && b.startMinutes !== null && a.startMinutes !== b.startMinutes) {
      return a.startMinutes - b.startMinutes;
    }
    return a.slot.classId.localeCompare(b.slot.classId);
  });

  // Collect unique non-break period time windows for live selector & fallback
  const periodTimeMap = new Map<string, { label: string; time: string; startMinutes: number; endMinutes: number }>();
  sortedParsed.forEach((p) => {
    if (p.isBreak || p.startMinutes === null || p.endMinutes === null) return;
    const key = `${p.startMinutes}-${p.endMinutes}`;
    if (!periodTimeMap.has(key)) {
      periodTimeMap.set(key, {
        label: p.periodLabel,
        time: `${formatMinutesTo12h(p.startMinutes)} – ${formatMinutesTo12h(p.endMinutes)}`,
        startMinutes: p.startMinutes,
        endMinutes: p.endMinutes,
      });
    }
  });
  const periodTimeOptions = Array.from(periodTimeMap.values()).sort(
    (a, b) => a.startMinutes - b.startMinutes
  );

  // Determine current active time slot
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes =
    typeof params.previewTimeMinutes === 'number' ? params.previewTimeMinutes : currentMinutes;

  let liveMode: DayScheduleAnalysis['liveMode'] =
    typeof params.previewTimeMinutes === 'number' ? 'manual_preview' : 'live';
  let activeStart: number | null = null;
  let activeEnd: number | null = null;
  let activePeriodLabel = '';
  let activePeriodTime = '';

  const exactMatch = periodTimeOptions.find(
    (opt) => targetMinutes >= opt.startMinutes && targetMinutes < opt.endMinutes
  );

  if (exactMatch) {
    activeStart = exactMatch.startMinutes;
    activeEnd = exactMatch.endMinutes;
    activePeriodLabel = exactMatch.label;
    activePeriodTime = exactMatch.time;
  } else if (periodTimeOptions.length > 0) {
    const upcoming = periodTimeOptions.find((opt) => opt.startMinutes > targetMinutes);
    if (upcoming) {
      liveMode = typeof params.previewTimeMinutes === 'number' ? 'manual_preview' : 'upcoming';
      activeStart = upcoming.startMinutes;
      activeEnd = upcoming.endMinutes;
      activePeriodLabel = upcoming.label;
      activePeriodTime = upcoming.time;
    } else {
      liveMode = typeof params.previewTimeMinutes === 'number' ? 'manual_preview' : 'after_hours';
      const firstOpt = periodTimeOptions[0];
      activeStart = firstOpt.startMinutes;
      activeEnd = firstOpt.endMinutes;
      activePeriodLabel = firstOpt.label;
      activePeriodTime = firstOpt.time;
    }
  }

  // Track daily teaching load (regular + substitute) for fair auto-assignment
  const teacherLoadCount = new Map<string, number>();
  presentTeachers.forEach((t) => teacherLoadCount.set(normalizeTeacherKey(t.name), 0));

  parsedRaw.forEach((p) => {
    if (p.isBreak) return;
    if (!absentSourceMap.has(p.origKey) && p.origKey) {
      teacherLoadCount.set(p.origKey, (teacherLoadCount.get(p.origKey) || 0) + 1);
    }
  });

  // Track already-assigned substitute intervals so one teacher is never double-booked
  const assignedSubIntervals: { teacherKey: string; start: number | null; end: number | null; rawTime: string }[] = [];

  // Pre-compute each teacher's wing profile from weekly/day slots so auto-substitute matches wing naturally
  const teacherWingMap = new Map<string, { teachesPrimary: boolean; teachesUpper: boolean }>();
  const allKnownSlots = [...(params.timetableSlots || []), ...rawSlotsForDay];
  presentTeachers.forEach((t) => {
    const profile = detectTeacherWingProfile(t.name, allKnownSlots, cfg.upperBlockedClasses);
    teacherWingMap.set(normalizeTeacherKey(t.name), {
      teachesPrimary: profile.teachesPrimary,
      teachesUpper: profile.teachesUpper,
    });
  });

  const getFreeTeachersForSlot = (
    target: typeof parsedRaw[number]
  ): { eligible: ResolvedTeacherInfo[]; blocked: ResolvedTeacherInfo[] } => {
    const targetIsUpper = isUpperProtectedClass(target.slot.classId, cfg.upperBlockedClasses);
    const freeRaw = presentTeachers.filter((candidate) => {
      const candKey = normalizeTeacherKey(candidate.name);
      // Never assign the absent teacher themselves
      if (candKey === target.origKey) return false;

      // Check regular schedule overlap
      const hasRegularOverlap = parsedRaw.some((other) => {
        if (other.isBreak) return false;
        if (other.origKey !== candKey) return false;
        return rangesOverlap(
          target.startMinutes,
          target.endMinutes,
          other.startMinutes,
          other.endMinutes,
          target.slot.time,
          other.slot.time
        );
      });
      if (hasRegularOverlap) return false;

      // Check substitute assignment overlap
      const hasSubOverlap = assignedSubIntervals.some((sub) => {
        if (sub.teacherKey !== candKey) return false;
        return rangesOverlap(
          target.startMinutes,
          target.endMinutes,
          sub.start,
          sub.end,
          target.slot.time,
          sub.rawTime
        );
      });
      if (hasSubOverlap) return false;

      return true;
    });

    const eligible: ResolvedTeacherInfo[] = [];
    const blocked: ResolvedTeacherInfo[] = [];

    freeRaw.forEach((candidate) => {
      if (isTeacherExcludedFromClass(candidate, target.slot.classId, cfg)) {
        blocked.push(candidate);
      } else {
        eligible.push(candidate);
      }
    });

    const sortCandidates = (list: ResolvedTeacherInfo[]) =>
      list.sort((a, b) => {
        // 1. Prefer matching wing (Upper teachers for VI-XII, Primary teachers for Nursery-V)
        const aWing = teacherWingMap.get(normalizeTeacherKey(a.name));
        const bWing = teacherWingMap.get(normalizeTeacherKey(b.name));
        const aWingMatch = targetIsUpper ? !!aWing?.teachesUpper : !!aWing?.teachesPrimary;
        const bWingMatch = targetIsUpper ? !!bWing?.teachesUpper : !!bWing?.teachesPrimary;
        if (aWingMatch && !bWingMatch) return -1;
        if (!aWingMatch && bWingMatch) return 1;

        // 2. Match subject first if enabled
        if (cfg.preferSameSubject) {
          const targetSubj = (target.slot.subject || '').toLowerCase();
          const aMatch =
            targetSubj &&
            a.subject &&
            (targetSubj.includes(a.subject.toLowerCase()) ||
              a.subject.toLowerCase().includes(targetSubj));
          const bMatch =
            targetSubj &&
            b.subject &&
            (targetSubj.includes(b.subject.toLowerCase()) ||
              b.subject.toLowerCase().includes(targetSubj));
          if (aMatch && !bMatch) return -1;
          if (!aMatch && bMatch) return 1;
        }

        // 3. Balance daily teaching load
        if (cfg.balanceWorkload) {
          const aLoad = teacherLoadCount.get(normalizeTeacherKey(a.name)) || 0;
          const bLoad = teacherLoadCount.get(normalizeTeacherKey(b.name)) || 0;
          if (aLoad !== bLoad) return aLoad - bLoad;
        }

        // 4. Prefer real directory teachers slightly if tied
        if (a.fromDirectory !== b.fromDirectory) return a.fromDirectory ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    return {
      eligible: sortCandidates(eligible),
      blocked: sortCandidates(blocked),
    };
  };

  // First honor manual substitute overrides so workload & conflicts respect admin choices
  const resolvedMap = new Map<string, ResolvedScheduleSlot>();
  const resolveOrder = sortedParsed;

  resolveOrder.forEach((p) => {
    const manualSubName = (cfg.substituteOverrides[p.overrideKey] || '').trim();
    const isOrigAbsent = !p.isBreak && !!p.origKey && absentSourceMap.has(p.origKey);
    if (isOrigAbsent && manualSubName) {
      const mKey = normalizeTeacherKey(manualSubName);
      assignedSubIntervals.push({
        teacherKey: mKey,
        start: p.startMinutes,
        end: p.endMinutes,
        rawTime: p.slot.time,
      });
      teacherLoadCount.set(mKey, (teacherLoadCount.get(mKey) || 0) + 1);
    }
  });

  // Resolve every slot chronologically
  let coveredSlotsCount = 0;
  let unassignedSlotsCount = 0;
  let totalTeachingSlots = 0;

  resolveOrder.forEach((p) => {
    const isActiveNow =
      !p.isBreak &&
      activeStart !== null &&
      activeEnd !== null &&
      rangesOverlap(activeStart, activeEnd, p.startMinutes, p.endMinutes, activePeriodTime, p.slot.time);

    if (p.isBreak) {
      resolvedMap.set(`${p.slot.classId}__${p.slot.id}__${p.slot.time}`, {
        ...p.slot,
        periodLabel: p.periodLabel,
        startMinutes: p.startMinutes,
        endMinutes: p.endMinutes,
        isBreak: true,
        isActiveNow: false,
        overrideKey: p.overrideKey,
        originalTeacherName: '-',
        originalTeacherKey: '',
        isOriginalAbsent: false,
        effectiveTeacherName: '-',
        isSubstitute: false,
        isManualOverride: false,
        substituteStatus: 'break',
        candidateFreeTeachers: [],
        blockedByExclusionTeachers: [],
      });
      return;
    }

    totalTeachingSlots++;
    const isOrigAbsent = !!p.origKey && absentSourceMap.has(p.origKey);
    const absentSource = isOrigAbsent ? absentSourceMap.get(p.origKey) : undefined;
    const candidateResult = isOrigAbsent
      ? getFreeTeachersForSlot(p)
      : { eligible: [], blocked: [] };
    const candidates = candidateResult.eligible;
    const blockedByExclusion = candidateResult.blocked;
    const manualSubName = (cfg.substituteOverrides[p.overrideKey] || '').trim();

    let effectiveName = p.slot.teacher || 'Unassigned';
    let effectiveAvatar = p.origInfo?.avatar;
    let isSubstitute = false;
    let isManualOverride = false;
    let substituteStatus: ResolvedScheduleSlot['substituteStatus'] = 'normal';

    if (isOrigAbsent) {
      if (manualSubName) {
        const subInfo = teacherByKey.get(normalizeTeacherKey(manualSubName));
        effectiveName = subInfo?.name || manualSubName;
        effectiveAvatar = subInfo?.avatar;
        isSubstitute = true;
        isManualOverride = true;
        substituteStatus = 'override';
        coveredSlotsCount++;
      } else if (cfg.autoAssignSubstitute && candidates.length > 0) {
        const picked = candidates[0];
        const pickedKey = normalizeTeacherKey(picked.name);
        effectiveName = picked.name;
        effectiveAvatar = picked.avatar;
        isSubstitute = true;
        substituteStatus = 'assigned';
        coveredSlotsCount++;
        assignedSubIntervals.push({
          teacherKey: pickedKey,
          start: p.startMinutes,
          end: p.endMinutes,
          rawTime: p.slot.time,
        });
        teacherLoadCount.set(pickedKey, (teacherLoadCount.get(pickedKey) || 0) + 1);
      } else {
        effectiveName = 'Needs Substitute';
        effectiveAvatar = undefined;
        isSubstitute = false;
        substituteStatus = 'unassigned';
        unassignedSlotsCount++;
      }
    }

    resolvedMap.set(`${p.slot.classId}__${p.slot.id}__${p.slot.time}`, {
      ...p.slot,
      periodLabel: p.periodLabel,
      startMinutes: p.startMinutes,
      endMinutes: p.endMinutes,
      isBreak: false,
      isActiveNow,
      overrideKey: p.overrideKey,
      originalTeacherName: p.slot.teacher || 'Unassigned',
      originalTeacherKey: p.origKey,
      originalTeacherAvatar: p.origInfo?.avatar,
      isOriginalAbsent: isOrigAbsent,
      absentSource,
      effectiveTeacherName: effectiveName,
      effectiveTeacherAvatar: effectiveAvatar,
      isSubstitute,
      isManualOverride,
      substituteStatus,
      candidateFreeTeachers: candidates,
      blockedByExclusionTeachers: blockedByExclusion,
    });
  });

  // Preserve clean per-class ordering
  const slotsByClass: Record<string, ResolvedScheduleSlot[]> = {};
  const allSlots: ResolvedScheduleSlot[] = [];

  parsedRaw.forEach((p) => {
    const resolved = resolvedMap.get(`${p.slot.classId}__${p.slot.id}__${p.slot.time}`);
    if (!resolved) return;
    if (!slotsByClass[resolved.classId]) slotsByClass[resolved.classId] = [];
    slotsByClass[resolved.classId].push(resolved);
    allSlots.push(resolved);
  });

  // Build active period list
  const activePeriodSlots = allSlots
    .filter((s) => s.isActiveNow)
    .sort((a, b) => a.classId.localeCompare(b.classId));

  // Free teachers during the active period
  const busyNowKeys = new Set<string>();
  activePeriodSlots.forEach((s) => {
    if (s.substituteStatus === 'normal') {
      busyNowKeys.add(s.originalTeacherKey);
    } else if (s.isSubstitute) {
      busyNowKeys.add(normalizeTeacherKey(s.effectiveTeacherName));
    }
  });
  const freeTeachersNow = presentTeachers.filter(
    (t) => !busyNowKeys.has(normalizeTeacherKey(t.name))
  );

  // Build Absent Teachers summary cards for slide animation & admin view
  const absentMap = new Map<string, AbsentTeacherEntry>();
  allTeachers.forEach((t) => {
    const key = normalizeTeacherKey(t.name);
    const src = absentSourceMap.get(key);
    if (!src) return;
    absentMap.set(key, {
      key,
      id: t.id,
      name: t.name,
      subject: t.subject,
      avatar: t.avatar,
      source: src,
      classes: [],
    });
  });

  allSlots.forEach((slot) => {
    if (!slot.isOriginalAbsent) return;
    const existing = absentMap.get(slot.originalTeacherKey);
    if (existing) {
      existing.classes.push(slot);
    } else {
      absentMap.set(slot.originalTeacherKey, {
        key: slot.originalTeacherKey,
        id: `abs_${slot.originalTeacherKey.replace(/\s+/g, '_')}`,
        name: slot.originalTeacherName,
        subject: slot.subject,
        avatar: slot.originalTeacherAvatar,
        source: slot.absentSource || 'attendance',
        classes: [slot],
      });
    }
  });

  const absentTeachers = Array.from(absentMap.values()).sort(
    (a, b) => b.classes.length - a.classes.length || a.name.localeCompare(b.name)
  );

  return {
    dateStr,
    dayName,
    allSlots,
    slotsByClass,
    activePeriodSlots,
    activePeriodLabel,
    activePeriodTime,
    liveMode,
    absentTeachers,
    presentTeachers,
    freeTeachersNow,
    totalTeachingSlots,
    coveredSlotsCount,
    unassignedSlotsCount,
    periodTimeOptions,
  };
}
