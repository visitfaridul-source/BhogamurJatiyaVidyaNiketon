import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  Plus,
  Trash2,
  Check,
  CalendarClock,
  UserX,
  UserCheck,
  Video,
  IndianRupee,
  ExternalLink,
  Tv,
  ArrowRightLeft,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Search,
  Copy,
  Radio,
  AlertTriangle,
  ShieldBan,
  Wand2,
  Megaphone,
  Volume2,
  VolumeX,
  Sun,
  Play,
  Square,
  Clock,
  Coffee,
  Sunset,
  BellRing,
} from 'lucide-react';
import {
  useWebsite,
  TimetableSlot,
  OnlineClassEvent,
  FeeStructureTier,
  SubstituteDisplayConfig,
  AnnouncementAudioItem,
  DEFAULT_UPPER_BLOCKED_CLASSES,
  DEFAULT_MORNING_ASSEMBLY_TEXT,
  DEFAULT_LEISURE_ANNOUNCEMENT_TEXT,
  DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT,
  DEFAULT_PERIOD_CHANGE_TEXT,
} from '@/context/WebsiteContext';
import { useSchool } from '@/context/SchoolContext';
import {
  SCHOOL_DAYS,
  analyzeDaySchedule,
  buildAllAvailableTeachers,
  buildStandardClassRoutine,
  detectTeacherWingProfile,
  getDayName,
  getEffectiveSubstituteConfig,
  getTodayDateStr,
  normalizeClassKey,
  normalizeTeacherKey,
} from '@/lib/substituteEngine';
import {
  AbsentTeacherSlideShowcase,
  CurrentlyTeachingBoard,
  TeacherAvatar,
} from '@/components/timetable/LiveScheduleWidgets';
import { AnnouncementAudioManager } from '@/components/timetable/AnnouncementAudioManager';
import {
  playDismissalAnnouncement,
  playLeisureBreakAnnouncement,
  playMorningAssemblyAnnouncement,
  playPeriodChangeAnnouncement,
  stopTvAudio,
} from '@/lib/tvAudioEngine';

type TabKey = 'substitute' | 'timetable' | 'onlineClasses' | 'fees';

const TIER_ACCENTS = [
  'from-indigo-600 to-blue-600',
  'from-emerald-600 to-teal-600',
  'from-violet-600 to-purple-600',
  'from-amber-600 to-orange-500',
];

const ONLINE_TOP_ACCENTS = [
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-sky-600',
  'bg-violet-600',
  'bg-amber-500',
  'bg-rose-500',
];

function ToggleSwitch({
  checked,
  onChange,
  label,
  hint,
  accentClass = 'bg-indigo-600',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
  accentClass?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-full text-left flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border transition cursor-pointer ${
        checked ? 'border-slate-300 bg-white' : 'border-slate-200 bg-slate-50/70'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs font-bold text-slate-900 leading-tight">{label}</div>
        <div className="text-[11px] text-slate-500 leading-tight mt-0.5">{hint}</div>
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? accentClass : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
            checked ? 'translate-x-4.5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export default function WebsitePagesSettings() {
  const navigate = useNavigate();
  const { settings, updateSettings } = useWebsite();
  const { teachers, attendanceMap } = useSchool();

  const [activeTab, setActiveTab] = useState<TabKey>('substitute');
  const [now, setNow] = useState(() => new Date());
  const [previewTimeMinutes, setPreviewTimeMinutes] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>(settings.timetableSlots || []);
  const [onlineClasses, setOnlineClasses] = useState<OnlineClassEvent[]>(settings.onlineClasses || []);
  const [feeStructures, setFeeStructures] = useState<FeeStructureTier[]>(settings.feeStructures || []);
  const [substituteConfig, setSubstituteConfig] = useState<SubstituteDisplayConfig>(() =>
    getEffectiveSubstituteConfig(settings.substituteConfig)
  );

  // Tick live clock every 30s inside settings preview
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const lastSettingsRef = useRef({
    timetableSlots: settings.timetableSlots || [],
    onlineClasses: settings.onlineClasses || [],
    feeStructures: settings.feeStructures || [],
    substituteConfig: getEffectiveSubstituteConfig(settings.substituteConfig),
  });
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (!isDirtyRef.current) {
      const nextSub = getEffectiveSubstituteConfig(settings.substituteConfig);
      lastSettingsRef.current = {
        timetableSlots: settings.timetableSlots || [],
        onlineClasses: settings.onlineClasses || [],
        feeStructures: settings.feeStructures || [],
        substituteConfig: nextSub,
      };
      setTimetableSlots(settings.timetableSlots || []);
      setOnlineClasses(settings.onlineClasses || []);
      setFeeStructures(settings.feeStructures || []);
      setSubstituteConfig(nextSub);
    }
  }, [settings]);

  useEffect(() => {
    const baseline = lastSettingsRef.current;
    const isDifferent =
      JSON.stringify(timetableSlots) !== JSON.stringify(baseline.timetableSlots) ||
      JSON.stringify(onlineClasses) !== JSON.stringify(baseline.onlineClasses) ||
      JSON.stringify(feeStructures) !== JSON.stringify(baseline.feeStructures) ||
      JSON.stringify(substituteConfig) !== JSON.stringify(baseline.substituteConfig);

    if (isDifferent) {
      isDirtyRef.current = true;
      const timer = setTimeout(() => {
        updateSettings({
          timetableSlots,
          onlineClasses,
          feeStructures,
          substituteConfig,
        });
        lastSettingsRef.current = {
          timetableSlots,
          onlineClasses,
          feeStructures,
          substituteConfig,
        };
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [timetableSlots, onlineClasses, feeStructures, substituteConfig, updateSettings]);

  const handleSave = () => {
    isDirtyRef.current = false;
    const nextVal = {
      timetableSlots,
      onlineClasses,
      feeStructures,
      substituteConfig,
    };
    updateSettings(nextVal);
    lastSettingsRef.current = nextVal;
    setSaved(true);
    setTimeout(() => setSaved(false), 2600);
  };

  const todayDateStr = useMemo(() => getTodayDateStr(now), [now]);
  const todayDayName = useMemo(() => getDayName(now), [now]);

  const configuredClasses = useMemo(() => {
    const list =
      settings.timetableClasses && settings.timetableClasses.length > 0
        ? settings.timetableClasses
        : [
            'Ankur (Nursery)',
            'Prak-Prathomik',
            'Class 1',
            'Class 2',
            'Class 3',
            'Class 4',
            'Class 5',
            'Class 6',
            'Class 7',
            'Class 8',
            'Class 9',
            'Class 10',
            'Class 11',
            'Class 12',
          ];
    return list;
  }, [settings.timetableClasses]);

  const configuredDays = useMemo(
    () => (settings.timetableDays && settings.timetableDays.length > 0 ? settings.timetableDays : SCHOOL_DAYS),
    [settings.timetableDays]
  );

  const allTeachers = useMemo(
    () => buildAllAvailableTeachers(teachers || [], timetableSlots),
    [teachers, timetableSlots]
  );

  const analysis = useMemo(
    () =>
      analyzeDaySchedule({
        now,
        dateStr: todayDateStr,
        dayName: todayDayName,
        classes: configuredClasses,
        timetableSlots,
        directoryTeachers: teachers || [],
        attendanceMap: attendanceMap || {},
        substituteConfig,
        previewTimeMinutes,
        useFallbackForEmptyClasses: true,
      }),
    [
      now,
      todayDateStr,
      todayDayName,
      configuredClasses,
      timetableSlots,
      teachers,
      attendanceMap,
      substituteConfig,
      previewTimeMinutes,
    ]
  );

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; activeClass: string; badge?: number }[] = [
    {
      key: 'substitute',
      label: 'Substitute & Live',
      icon: <ArrowRightLeft className="w-3.5 h-3.5" />,
      activeClass: 'bg-rose-600 text-white border-rose-600',
      badge: analysis.absentTeachers.length || undefined,
    },
    {
      key: 'timetable',
      label: 'Timetable',
      icon: <CalendarClock className="w-3.5 h-3.5" />,
      activeClass: 'bg-indigo-600 text-white border-indigo-600',
      badge: timetableSlots.length || undefined,
    },
    {
      key: 'onlineClasses',
      label: 'Online Classes',
      icon: <Video className="w-3.5 h-3.5" />,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
      badge: onlineClasses.length || undefined,
    },
    {
      key: 'fees',
      label: 'Fee Structure',
      icon: <IndianRupee className="w-3.5 h-3.5" />,
      activeClass: 'bg-amber-600 text-white border-amber-600',
      badge: feeStructures.length || undefined,
    },
  ];

  const updateSubConfig = (patch: Partial<SubstituteDisplayConfig>) => {
    setSubstituteConfig((prev) => ({ ...prev, ...patch }));
  };

  return (
    <div className="space-y-4">
      {/* Compact Colorful Header */}
      <div className="rounded-xl bg-gradient-to-r from-indigo-700 via-blue-700 to-teal-600 text-white px-4 py-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
            Custom Pages & Live Routine Control
          </h1>
          <p className="text-xs text-blue-100 mt-0.5">
            {todayDayName} · {todayDateStr} · Manage Timetable, Auto-Substitute Teachers, Live Display, Online Classes & Fees
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/timetable')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Live Display
          </button>
          <button
            type="button"
            onClick={() => navigate('/timetable?tv=1')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition cursor-pointer whitespace-nowrap"
          >
            <Tv className="w-3.5 h-3.5" />
            TV Mode
          </button>
          <button
            type="button"
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              saved
                ? 'bg-emerald-400 text-emerald-950'
                : 'bg-white text-indigo-800 hover:bg-indigo-50'
            }`}
          >
            {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {saved ? 'Saved' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Economical Colorful Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-indigo-700">Teaching Now</div>
            <div className="text-lg font-extrabold text-indigo-950 tabular-nums leading-tight">
              {analysis.activePeriodSlots.length}
            </div>
          </div>
          <Radio className="w-5 h-5 text-indigo-600 shrink-0" />
        </div>

        <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-rose-700">Absent Today</div>
            <div className="text-lg font-extrabold text-rose-950 tabular-nums leading-tight">
              {analysis.absentTeachers.length}
            </div>
          </div>
          <UserX className="w-5 h-5 text-rose-600 shrink-0" />
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-emerald-700">Substitutes Assigned</div>
            <div className="text-lg font-extrabold text-emerald-950 tabular-nums leading-tight">
              {analysis.coveredSlotsCount}
              {analysis.unassignedSlotsCount > 0 && (
                <span className="text-xs font-bold text-amber-700 ml-1">
                  ({analysis.unassignedSlotsCount} open)
                </span>
              )}
            </div>
          </div>
          <ArrowRightLeft className="w-5 h-5 text-emerald-600 shrink-0" />
        </div>

        <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-teal-700">Free Teachers Now</div>
            <div className="text-lg font-extrabold text-teal-950 tabular-nums leading-tight">
              {analysis.freeTeachersNow.length}
            </div>
          </div>
          <UserCheck className="w-5 h-5 text-teal-600 shrink-0" />
        </div>
      </div>

      {/* Main Tabbed Workspace */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  isActive
                    ? tab.activeClass
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                {tab.label}
                {typeof tab.badge === 'number' && (
                  <span
                    className={`ml-0.5 text-[10px] font-bold tabular-nums ${
                      isActive ? 'text-white/90' : 'text-slate-500'
                    }`}
                  >
                    ({tab.badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-3.5 sm:p-4">
          {activeTab === 'substitute' && (
            <SubstituteAndDisplayPanel
              todayDateStr={todayDateStr}
              todayDayName={todayDayName}
              allTeachers={allTeachers}
              attendanceMap={attendanceMap || {}}
              config={substituteConfig}
              updateConfig={updateSubConfig}
              analysis={analysis}
              previewTimeMinutes={previewTimeMinutes}
              setPreviewTimeMinutes={setPreviewTimeMinutes}
              timetableSlots={timetableSlots}
              configuredClasses={configuredClasses}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableSettings
              slots={timetableSlots}
              setSlots={setTimetableSlots}
              classes={configuredClasses}
              days={configuredDays}
              teacherNames={allTeachers.map((t) => t.name)}
            />
          )}

          {activeTab === 'onlineClasses' && (
            <OnlineClassesSettings
              classes={onlineClasses}
              setClasses={setOnlineClasses}
              teacherNames={allTeachers.map((t) => t.name)}
            />
          )}

          {activeTab === 'fees' && (
            <FeeStructureSettings
              tiers={feeStructures}
              setTiers={setFeeStructures}
            />
          )}
        </div>
      </div>

      {/* Shared teacher autocomplete datalist */}
      <datalist id="school-teachers-datalist">
        {allTeachers.map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>
    </div>
  );
}

function SubstituteAndDisplayPanel({
  todayDateStr,
  todayDayName,
  allTeachers,
  attendanceMap,
  config,
  updateConfig,
  analysis,
  previewTimeMinutes,
  setPreviewTimeMinutes,
  timetableSlots,
  configuredClasses,
}: {
  todayDateStr: string;
  todayDayName: string;
  allTeachers: ReturnType<typeof buildAllAvailableTeachers>;
  attendanceMap: Record<string, { status: string; remarks?: string }>;
  config: SubstituteDisplayConfig;
  updateConfig: (patch: Partial<SubstituteDisplayConfig>) => void;
  analysis: ReturnType<typeof analyzeDaySchedule>;
  previewTimeMinutes: number | null;
  setPreviewTimeMinutes: (m: number | null) => void;
  timetableSlots: TimetableSlot[];
  configuredClasses: string[];
}) {
  const [teacherSearch, setTeacherSearch] = useState('');
  const [exclSearch, setExclSearch] = useState('');
  const [expandedExclTeacherKey, setExpandedExclTeacherKey] = useState<string | null>(null);
  const [autoDetectMsg, setAutoDetectMsg] = useState('');
  const [assemblyTesting, setAssemblyTesting] = useState(false);
  const [assemblyTestError, setAssemblyTestError] = useState<string | null>(null);
  const assemblyTestTokenRef = useRef(0);
  const assemblyStorageKey = `bjvn_morning_assembly_played_${todayDateStr}`;
  const [assemblyPlayedToday, setAssemblyPlayedToday] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(assemblyStorageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setAssemblyPlayedToday(
        typeof window !== 'undefined' && window.localStorage.getItem(assemblyStorageKey) === '1'
      );
    } catch {
      setAssemblyPlayedToday(false);
    }
  }, [assemblyStorageKey]);

  useEffect(() => {
    return () => {
      assemblyTestTokenRef.current += 1;
      stopTvAudio();
    };
  }, []);

  const handleStopAssemblyTest = () => {
    assemblyTestTokenRef.current += 1;
    stopTvAudio();
    setAssemblyTesting(false);
  };

  const handleTestMorningAssembly = async () => {
    if (assemblyTesting) {
      handleStopAssemblyTest();
      return;
    }
    const text = (config.morningAssemblyText || DEFAULT_MORNING_ASSEMBLY_TEXT).trim();
    if (!text) return;
    setAssemblyTestError(null);
    setAssemblyTesting(true);
    assemblyTestTokenRef.current += 1;
    const myToken = assemblyTestTokenRef.current;
    const isCancelled = () => assemblyTestTokenRef.current !== myToken;

    const status = await playMorningAssemblyAnnouncement(text, {
      chime: config.morningAssemblyChime || 'airport',
      isCancelled,
      onEnd: () => {
        if (!isCancelled()) setAssemblyTesting(false);
      },
    });
    if (!isCancelled() && (status === 'error' || status === 'blocked')) {
      setAssemblyTesting(false);
      setAssemblyTestError(
        status === 'blocked'
          ? 'Browser blocked sound — tap Test again.'
          : 'Could not play assembly audio right now.'
      );
    }
  };

  const handleResetAssemblyToday = () => {
    try {
      window.localStorage.removeItem(assemblyStorageKey);
    } catch {
      // Ignore storage access errors
    }
    setAssemblyPlayedToday(false);
  };

  const [leisureTesting, setLeisureTesting] = useState(false);
  const [leisureTestError, setLeisureTestError] = useState<string | null>(null);
  const leisureTestTokenRef = useRef(0);

  useEffect(() => {
    return () => {
      leisureTestTokenRef.current += 1;
    };
  }, []);

  const handleStopLeisureTest = () => {
    leisureTestTokenRef.current += 1;
    stopTvAudio();
    setLeisureTesting(false);
  };

  const handleTestLeisureAnnouncement = async () => {
    if (leisureTesting) {
      handleStopLeisureTest();
      return;
    }
    const text = (config.leisureAnnouncementText || DEFAULT_LEISURE_ANNOUNCEMENT_TEXT).trim();
    if (!text) return;
    handleStopAssemblyTest();
    handleStopDismissalTest();
    setLeisureTestError(null);
    setLeisureTesting(true);
    leisureTestTokenRef.current += 1;
    const myToken = leisureTestTokenRef.current;
    const isCancelled = () => leisureTestTokenRef.current !== myToken;

    const status = await playLeisureBreakAnnouncement(text, {
      chime: config.leisureAnnouncementChime || 'bell',
      isCancelled,
      onEnd: () => {
        if (!isCancelled()) setLeisureTesting(false);
      },
    });
    if (!isCancelled() && (status === 'error' || status === 'blocked')) {
      setLeisureTesting(false);
      setLeisureTestError(
        status === 'blocked'
          ? 'Browser blocked sound — tap Test again.'
          : 'Could not play leisure audio right now.'
      );
    }
  };

  const [dismissalTesting, setDismissalTesting] = useState(false);
  const [dismissalTestError, setDismissalTestError] = useState<string | null>(null);
  const dismissalTestTokenRef = useRef(0);
  const dismissalStorageKey = `bjvn_dismissal_played_${todayDateStr}`;
  const [dismissalPlayedToday, setDismissalPlayedToday] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(dismissalStorageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setDismissalPlayedToday(
        typeof window !== 'undefined' && window.localStorage.getItem(dismissalStorageKey) === '1'
      );
    } catch {
      setDismissalPlayedToday(false);
    }
  }, [dismissalStorageKey]);

  useEffect(() => {
    return () => {
      dismissalTestTokenRef.current += 1;
    };
  }, []);

  const handleStopDismissalTest = () => {
    dismissalTestTokenRef.current += 1;
    stopTvAudio();
    setDismissalTesting(false);
  };

  const handleTestDismissalAnnouncement = async () => {
    if (dismissalTesting) {
      handleStopDismissalTest();
      return;
    }
    const text = (config.dismissalAnnouncementText || DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT).trim();
    if (!text) return;
    handleStopAssemblyTest();
    handleStopLeisureTest();
    setDismissalTestError(null);
    setDismissalTesting(true);
    dismissalTestTokenRef.current += 1;
    const myToken = dismissalTestTokenRef.current;
    const isCancelled = () => dismissalTestTokenRef.current !== myToken;

    const status = await playDismissalAnnouncement(text, {
      chime: config.dismissalAnnouncementChime || 'bell',
      isCancelled,
      onEnd: () => {
        if (!isCancelled()) setDismissalTesting(false);
      },
    });
    if (!isCancelled() && (status === 'error' || status === 'blocked')) {
      setDismissalTesting(false);
      setDismissalTestError(
        status === 'blocked'
          ? 'Browser blocked sound — tap Test again.'
          : 'Could not play dismissal audio right now.'
      );
    }
  };

  const handleResetDismissalToday = () => {
    try {
      window.localStorage.removeItem(dismissalStorageKey);
    } catch {
      // Ignore storage access errors
    }
    setDismissalPlayedToday(false);
  };

  const [periodChangeTesting, setPeriodChangeTesting] = useState(false);
  const [periodChangeTestError, setPeriodChangeTestError] = useState<string | null>(null);
  const periodChangeTestTokenRef = useRef(0);

  useEffect(() => {
    return () => {
      periodChangeTestTokenRef.current += 1;
    };
  }, []);

  const handleStopPeriodChangeTest = () => {
    periodChangeTestTokenRef.current += 1;
    stopTvAudio();
    setPeriodChangeTesting(false);
  };

  const handleTestPeriodChangeAnnouncement = async () => {
    if (periodChangeTesting) {
      handleStopPeriodChangeTest();
      return;
    }
    const text = (config.periodChangeAnnouncementText || DEFAULT_PERIOD_CHANGE_TEXT).trim();
    if (!text) return;
    handleStopAssemblyTest();
    handleStopLeisureTest();
    handleStopDismissalTest();
    setPeriodChangeTestError(null);
    setPeriodChangeTesting(true);
    periodChangeTestTokenRef.current += 1;
    const myToken = periodChangeTestTokenRef.current;
    const isCancelled = () => periodChangeTestTokenRef.current !== myToken;

    const status = await playPeriodChangeAnnouncement(text, {
      chime: config.periodChangeAnnouncementChime || 'bell',
      isCancelled,
      onEnd: () => {
        if (!isCancelled()) setPeriodChangeTesting(false);
      },
    });
    if (!isCancelled() && (status === 'error' || status === 'blocked')) {
      setPeriodChangeTesting(false);
      setPeriodChangeTestError(
        status === 'blocked'
          ? 'Browser blocked sound — tap Test again.'
          : 'Could not play period change audio right now.'
      );
    }
  };

  const manualToday = config.manualAbsentByDate[todayDateStr] || [];
  const manualSet = useMemo(() => new Set(manualToday), [manualToday]);
  const manualKeys = useMemo(
    () => new Set(manualToday.map((x) => normalizeTeacherKey(x))),
    [manualToday]
  );

  // Wing profile per teacher based on saved timetable + resolved day slots
  const wingProfiles = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof detectTeacherWingProfile>
    >();
    const combinedSlots = [...timetableSlots, ...analysis.allSlots];
    allTeachers.forEach((t) => {
      const key = normalizeTeacherKey(t.name);
      map.set(key, detectTeacherWingProfile(t.name, combinedSlots, config.upperBlockedClasses));
    });
    return map;
  }, [allTeachers, timetableSlots, analysis.allSlots, config.upperBlockedClasses]);

  const primaryExclKeys = useMemo(
    () => new Set((config.primaryMaxTeacherNames || []).map((x) => normalizeTeacherKey(x))),
    [config.primaryMaxTeacherNames]
  );

  const togglePrimaryExcluded = (teacherId: string, teacherName: string) => {
    const key = normalizeTeacherKey(teacherName);
    const exists =
      config.primaryMaxTeacherNames.includes(teacherId) || primaryExclKeys.has(key);
    const next = exists
      ? config.primaryMaxTeacherNames.filter(
          (entry) => entry !== teacherId && normalizeTeacherKey(entry) !== key
        )
      : [...config.primaryMaxTeacherNames, teacherName];
    updateConfig({ primaryMaxTeacherNames: next });
  };

  const toggleProtectedUpperClass = (cls: string) => {
    const targetKey = normalizeClassKey(cls);
    const exists = config.upperBlockedClasses.some((c) => normalizeClassKey(c) === targetKey);
    const next = exists
      ? config.upperBlockedClasses.filter((c) => normalizeClassKey(c) !== targetKey)
      : [...config.upperBlockedClasses, cls];
    updateConfig({ upperBlockedClasses: next });
  };

  const toggleTeacherSpecificClassBlock = (teacherName: string, cls: string) => {
    const tKey = normalizeTeacherKey(teacherName);
    const clsKey = normalizeClassKey(cls);
    const current = config.teacherExcludedClasses[tKey] || [];
    const exists = current.some((c) => normalizeClassKey(c) === clsKey);
    const nextList = exists
      ? current.filter((c) => normalizeClassKey(c) !== clsKey)
      : [...current, cls];
    const nextMap = { ...config.teacherExcludedClasses };
    if (nextList.length === 0) {
      delete nextMap[tKey];
    } else {
      nextMap[tKey] = nextList;
    }
    updateConfig({ teacherExcludedClasses: nextMap });
  };

  const handleAutoDetectPrimary = () => {
    const detectedNames: string[] = [];
    allTeachers.forEach((t) => {
      const profile = wingProfiles.get(normalizeTeacherKey(t.name));
      if (profile?.isPrimaryOnly) {
        detectedNames.push(t.name);
      }
    });
    const mergedKeys = new Set(
      (config.primaryMaxTeacherNames || []).map((x) => normalizeTeacherKey(x))
    );
    const nextList = [...(config.primaryMaxTeacherNames || [])];
    let added = 0;
    detectedNames.forEach((name) => {
      const k = normalizeTeacherKey(name);
      if (!mergedKeys.has(k)) {
        mergedKeys.add(k);
        nextList.push(name);
        added++;
      }
    });
    updateConfig({
      enforceWingExclusion: true,
      primaryMaxTeacherNames: nextList,
    });
    setAutoDetectMsg(
      added > 0
        ? `Added ${added} Primary (I–V) teacher${added === 1 ? '' : 's'} to exclusion list`
        : detectedNames.length > 0
          ? 'All detected Primary teachers are already excluded'
          : 'No Primary-only teachers detected yet'
    );
    window.setTimeout(() => setAutoDetectMsg(''), 3500);
  };

  const filteredExclTeachers = useMemo(() => {
    const q = exclSearch.trim().toLowerCase();
    if (!q) return allTeachers;
    return allTeachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
    );
  }, [allTeachers, exclSearch]);

  const upperClassChipOptions = useMemo(() => {
    const base = [...DEFAULT_UPPER_BLOCKED_CLASSES];
    const seen = new Set(base.map((c) => normalizeClassKey(c)));
    (configuredClasses || []).forEach((c) => {
      const k = normalizeClassKey(c);
      if (k && !seen.has(k) && /^class_(6|7|8|9|10|11|12)$/.test(k)) {
        seen.add(k);
        base.push(c);
      }
    });
    return base;
  }, [configuredClasses]);

  const toggleManualAbsent = (teacherId: string, teacherName: string) => {
    const key = normalizeTeacherKey(teacherName);
    const isCurrentlyManual = manualSet.has(teacherId) || manualKeys.has(key);
    const nextList = isCurrentlyManual
      ? manualToday.filter((item) => item !== teacherId && normalizeTeacherKey(item) !== key)
      : [...manualToday, teacherName];
    updateConfig({
      manualAbsentByDate: {
        ...config.manualAbsentByDate,
        [todayDateStr]: nextList,
      },
    });
  };

  const setOverride = (overrideKey: string, teacherName: string) => {
    const nextOverrides = { ...config.substituteOverrides };
    if (!teacherName) {
      delete nextOverrides[overrideKey];
    } else {
      nextOverrides[overrideKey] = teacherName;
    }
    updateConfig({ substituteOverrides: nextOverrides });
  };

  const clearTodayManualAbsent = () => {
    const nextMap = { ...config.manualAbsentByDate };
    delete nextMap[todayDateStr];
    updateConfig({ manualAbsentByDate: nextMap });
  };

  const impactedSlots = useMemo(
    () => analysis.allSlots.filter((s) => s.isOriginalAbsent),
    [analysis.allSlots]
  );

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return allTeachers;
    return allTeachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
    );
  }, [allTeachers, teacherSearch]);

  return (
    <div className="space-y-4">
      {/* Row 1: Display & Auto-Substitute Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-8 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-700" />
            <h3 className="text-sm font-extrabold text-indigo-950">
              Auto-Substitute & Display Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <ToggleSwitch
              checked={config.autoAssignSubstitute}
              onChange={(v) => updateConfig({ autoAssignSubstitute: v })}
              label="Auto-Assign Free Teacher"
              hint="Replace absent teacher with free teacher"
              accentClass="bg-emerald-600"
            />
            <ToggleSwitch
              checked={config.preferSameSubject}
              onChange={(v) => updateConfig({ preferSameSubject: v })}
              label="Match Subject First"
              hint="Prefer free teacher of same subject"
              accentClass="bg-indigo-600"
            />
            <ToggleSwitch
              checked={config.balanceWorkload}
              onChange={(v) => updateConfig({ balanceWorkload: v })}
              label="Balance Daily Load"
              hint="Pick teacher with fewer periods today"
              accentClass="bg-sky-600"
            />
            <ToggleSwitch
              checked={config.showLiveTeacherDisplay}
              onChange={(v) => updateConfig({ showLiveTeacherDisplay: v })}
              label="Show Live Teaching Board"
              hint="Show who is taking each class now"
              accentClass="bg-blue-600"
            />
            <ToggleSwitch
              checked={config.showAbsentTeacherSlider}
              onChange={(v) => updateConfig({ showAbsentTeacherSlider: v })}
              label="Absent Slide Animation"
              hint="Slide carousel of absent teachers"
              accentClass="bg-rose-600"
            />
            <ToggleSwitch
              checked={config.showFreeTeachersStrip}
              onChange={(v) => updateConfig({ showFreeTeachersStrip: v })}
              label="Show Free Teachers Strip"
              hint="List teachers without class right now"
              accentClass="bg-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/70">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
              <span>Absent Slide Duration:</span>
              <input
                type="range"
                min={2}
                max={15}
                step={1}
                value={config.absentSlideIntervalSec}
                onChange={(e) =>
                  updateConfig({ absentSlideIntervalSec: Number(e.target.value) || 5 })
                }
                className="w-28 accent-rose-600 cursor-pointer"
              />
              <span className="font-extrabold text-rose-700 tabular-nums w-8">
                {config.absentSlideIntervalSec}s
              </span>
            </div>
            <span className="text-[11px] text-indigo-800/80">
              Syncs automatically with live Attendance & /timetable display
            </span>
          </div>
        </div>

        {/* Right: Quick Mark Absent Today */}
        <div className="lg:col-span-4 rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 flex flex-col max-h-[310px]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <UserX className="w-4 h-4 text-rose-700" />
              <h3 className="text-xs font-extrabold text-rose-950">
                Today's Absent Toggle
              </h3>
            </div>
            {manualToday.length > 0 && (
              <button
                type="button"
                onClick={clearTodayManualAbsent}
                className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
              >
                Clear Manual
              </button>
            )}
          </div>

          <div className="relative mb-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search teacher..."
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="overflow-y-auto space-y-1 pr-1 flex-1">
            {filteredTeachers.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-4">No teachers found.</div>
            ) : (
              filteredTeachers.map((t) => {
                const key = normalizeTeacherKey(t.name);
                const attRecord = attendanceMap[`${todayDateStr}:${t.id}`];
                const isAttAbsent = !!attRecord && attRecord.status === 'Absent';
                const isManAbsent = manualSet.has(t.id) || manualKeys.has(key);
                const isAbsent = isAttAbsent || isManAbsent;

                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-xs ${
                      isAbsent
                        ? 'bg-rose-100/80 border-rose-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <TeacherAvatar
                        name={t.name}
                        avatar={t.avatar}
                        size="sm"
                        toneOverride={isAbsent ? 'bg-rose-600 text-white' : undefined}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate text-[11px]">
                          {t.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {t.subject}
                          {isAttAbsent && (
                            <span className="text-rose-700 font-bold"> · Attendance Absent</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isAttAbsent && !isManAbsent}
                      onClick={() => toggleManualAbsent(t.id, t.name)}
                      title={
                        isAttAbsent && !isManAbsent
                          ? 'Marked Absent in Attendance module'
                          : isManAbsent
                            ? 'Mark Present (remove manual absent)'
                            : 'Mark Absent for today'
                      }
                      className={`px-2 py-1 rounded text-[10px] font-bold whitespace-nowrap shrink-0 transition ${
                        isAttAbsent && !isManAbsent
                          ? 'bg-rose-700 text-white opacity-80 cursor-not-allowed'
                          : isManAbsent
                            ? 'bg-rose-600 hover:bg-emerald-600 text-white cursor-pointer'
                            : 'bg-slate-100 hover:bg-rose-600 hover:text-white text-slate-700 cursor-pointer'
                      }`}
                    >
                      {isAbsent ? 'Absent' : 'Mark Absent'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Row 1.25: Live Announcement (TV Mode 3D Dissolve + Auto Voice) */}
      <div className="rounded-xl border border-cyan-300 bg-gradient-to-br from-sky-50/70 via-indigo-50/40 to-amber-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-cyan-600 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Megaphone className="w-4 h-4 shrink-0 text-amber-300" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Announcement &amp; Auto Voice (TV Mode)
            </h3>
            <span className="hidden sm:inline-block text-[10px] font-bold bg-white/15 px-2 py-0.5 rounded">
              Indian EN Male · Axomiya Female
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Explicit Auto Sound / Pause Sound Admin Setting Button */}
            <div className="inline-flex items-center rounded-lg bg-slate-950/25 p-0.5 border border-white/20">
              <button
                type="button"
                onClick={() => updateConfig({ principalAnnouncementAutoSound: true })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold transition cursor-pointer ${
                  config.principalAnnouncementAutoSound
                    ? 'bg-emerald-400 text-slate-950 shadow-sm'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Auto Sound</span>
              </button>
              <button
                type="button"
                onClick={() => updateConfig({ principalAnnouncementAutoSound: false })}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold transition cursor-pointer ${
                  !config.principalAnnouncementAutoSound
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>Pause Sound</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none pl-1">
              <span>{config.principalAnnouncementEnabled ? 'Enabled' : 'Disabled'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.principalAnnouncementEnabled}
                onClick={() =>
                  updateConfig({
                    principalAnnouncementEnabled: !config.principalAnnouncementEnabled,
                  })
                }
                className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                  config.principalAnnouncementEnabled ? 'bg-emerald-400' : 'bg-white/30'
                }`}
              >
                <span
                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform mt-[3px] ${
                    config.principalAnnouncementEnabled ? 'translate-x-[19px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Announcement Label
              </label>
              <input
                type="text"
                value={config.principalAnnouncementTitle || ''}
                onChange={(e) => updateConfig({ principalAnnouncementTitle: e.target.value })}
                placeholder="Announcement"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="md:col-span-6 flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-950">
                <span>Message Timer:</span>
                <input
                  type="range"
                  min={3}
                  max={20}
                  step={1}
                  value={config.principalAnnouncementIntervalSec}
                  onChange={(e) =>
                    updateConfig({
                      principalAnnouncementIntervalSec: Number(e.target.value) || 10,
                    })
                  }
                  className="w-28 accent-indigo-600 cursor-pointer"
                />
                <span className="font-extrabold text-indigo-700 tabular-nums w-8">
                  {config.principalAnnouncementIntervalSec}s
                </span>
              </div>
              <span className="text-[11px] text-slate-600">
                Message stays {config.principalAnnouncementIntervalSec}s; school name, date &amp; period stay 5s each
              </span>
            </div>
          </div>

          <AnnouncementAudioManager
            items={config.announcementItems || []}
            onChange={(nextItems: AnnouncementAudioItem[]) => {
              updateConfig({
                announcementItems: nextItems,
                principalAnnouncements: nextItems
                  .filter((item) => item.enabled !== false && (item.text || '').trim().length > 0)
                  .map((item) => item.text.trim()),
              });
            }}
          />
        </div>
      </div>

      {/* Row 1.35: Morning Assembly (Once Daily · Pure Assamese) */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-amber-600 via-orange-500 to-amber-500 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sun className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Morning Assembly Announcement (Pure Assamese · Once Daily)
            </h3>
            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white/20 text-white whitespace-nowrap">
              {assemblyPlayedToday ? 'Played Today' : 'Scheduled'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {assemblyPlayedToday && (
              <button
                type="button"
                onClick={handleResetAssemblyToday}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                title="Allow the morning assembly announcement to play again today on TV Mode"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Today
              </button>
            )}
            <button
              type="button"
              onClick={handleTestMorningAssembly}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition ${
                assemblyTesting
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-white text-amber-800 hover:bg-amber-50'
              }`}
            >
              {assemblyTesting ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {assemblyTesting ? 'Stop Test' : 'Test Voice'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>{config.morningAssemblyEnabled !== false ? 'ON' : 'OFF'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.morningAssemblyEnabled !== false}
                onClick={() =>
                  updateConfig({
                    morningAssemblyEnabled: !(config.morningAssemblyEnabled !== false),
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.morningAssemblyEnabled !== false ? 'bg-emerald-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.morningAssemblyEnabled !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          {assemblyTestError && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-800 text-xs font-semibold">
              {assemblyTestError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-600" />
                Assembly Start Time (Once/Day)
              </label>
              <input
                type="time"
                value={config.morningAssemblyTime || '08:45'}
                onChange={(e) => updateConfig({ morningAssemblyTime: e.target.value || '08:45' })}
                className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Opening Chime
              </label>
              <select
                value={config.morningAssemblyChime || 'airport'}
                onChange={(e) =>
                  updateConfig({
                    morningAssemblyChime: e.target.value as SubstituteDisplayConfig['morningAssemblyChime'],
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="airport">Airport Terminal Chime</option>
                <option value="bell">School Bell</option>
                <option value="announcement">Soft Announcement Ding</option>
                <option value="none">No Chime (Voice Only)</option>
              </select>
            </div>

            <div className="md:col-span-4 flex items-center justify-end pb-1">
              <span className="text-[11px] text-amber-900/80 font-medium">
                Plays strictly 1 time per day at {config.morningAssemblyTime || '08:45'} (within 2h window if TV opens slightly late).
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-bold text-slate-700">
                Assamese Prayer Assembly Message
              </label>
              <button
                type="button"
                onClick={() => updateConfig({ morningAssemblyText: DEFAULT_MORNING_ASSEMBLY_TEXT })}
                className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
              >
                Reset Default Assamese Text
              </button>
            </div>
            <textarea
              rows={4}
              value={config.morningAssemblyText ?? DEFAULT_MORNING_ASSEMBLY_TEXT}
              onChange={(e) => updateConfig({ morningAssemblyText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm sm:text-base font-tiro leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              The default message uses the bundled studio pure Assamese recording so it plays cleanly on all devices including static hosting.
            </p>
          </div>
        </div>
      </div>

      {/* Row 1.38: Leisure / Break Time Announcement (Pure Assamese · 2× Every 10 Min) */}
      <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-700 via-teal-600 to-emerald-600 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Coffee className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Leisure / Break Announcement (Pure Assamese)
            </h3>
            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white/20 text-white whitespace-nowrap">
              {(config.leisureAnnouncementIntervalMin ?? 5) === 5
                ? '2× in 10 min'
                : `Every ${config.leisureAnnouncementIntervalMin ?? 5} min`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTestLeisureAnnouncement}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition ${
                leisureTesting
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-white text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              {leisureTesting ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {leisureTesting ? 'Stop Test' : 'Test Voice'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>{config.leisureAnnouncementEnabled !== false ? 'ON' : 'OFF'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.leisureAnnouncementEnabled !== false}
                onClick={() =>
                  updateConfig({
                    leisureAnnouncementEnabled: !(config.leisureAnnouncementEnabled !== false),
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.leisureAnnouncementEnabled !== false ? 'bg-amber-300' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.leisureAnnouncementEnabled !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          {leisureTestError && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-800 text-xs font-semibold">
              {leisureTestError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Repeat Interval During Leisure
              </label>
              <select
                value={config.leisureAnnouncementIntervalMin ?? 5}
                onChange={(e) =>
                  updateConfig({ leisureAnnouncementIntervalMin: Number(e.target.value) || 5 })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value={5}>Every 5 min (2× per 10 min)</option>
                <option value={3}>Every 3 min</option>
                <option value={4}>Every 4 min</option>
                <option value={10}>Every 10 min (1× per 10 min)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Opening Chime
              </label>
              <select
                value={config.leisureAnnouncementChime || 'bell'}
                onChange={(e) =>
                  updateConfig({
                    leisureAnnouncementChime: e.target.value as SubstituteDisplayConfig['leisureAnnouncementChime'],
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="bell">School Bell</option>
                <option value="airport">Airport Terminal Chime</option>
                <option value="announcement">Soft Announcement Ding</option>
                <option value="none">No Chime (Voice Only)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Optional Start Time (Auto if empty)
              </label>
              <input
                type="time"
                value={config.leisureStartTime || ''}
                onChange={(e) => updateConfig({ leisureStartTime: e.target.value || '' })}
                className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Optional End Time (Auto if empty)
              </label>
              <input
                type="time"
                value={config.leisureEndTime || ''}
                onChange={(e) => updateConfig({ leisureEndTime: e.target.value || '' })}
                className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <p className="text-[11px] text-emerald-900/80 font-medium">
            Automatically detects Leisure / Break / Tiffin / Recess from your Timetable and stops immediately the moment leisure ends.
          </p>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-bold text-slate-700">
                Assamese Leisure Supervision Message
              </label>
              <button
                type="button"
                onClick={() => updateConfig({ leisureAnnouncementText: DEFAULT_LEISURE_ANNOUNCEMENT_TEXT })}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                Reset Default Assamese Text
              </button>
            </div>
            <textarea
              rows={3}
              value={config.leisureAnnouncementText ?? DEFAULT_LEISURE_ANNOUNCEMENT_TEXT}
              onChange={(e) => updateConfig({ leisureAnnouncementText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white text-sm sm:text-base font-tiro leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Row 1.39: School Dismissal / Chutti Announcement (Pure Assamese · Once Daily) */}
      <div className="rounded-xl border border-rose-300 bg-rose-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-700 via-purple-600 to-rose-600 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sunset className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              School Dismissal / Chutti Announcement (Pure Assamese)
            </h3>
            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white/20 text-white whitespace-nowrap">
              {dismissalPlayedToday ? 'Played Today' : 'Scheduled'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dismissalPlayedToday && (
              <button
                type="button"
                onClick={handleResetDismissalToday}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                title="Allow the school dismissal announcement to play again today on TV Mode"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Today
              </button>
            )}
            <button
              type="button"
              onClick={handleTestDismissalAnnouncement}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition ${
                dismissalTesting
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-white text-purple-800 hover:bg-rose-50'
              }`}
            >
              {dismissalTesting ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {dismissalTesting ? 'Stop Test' : 'Test Voice'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>{config.dismissalAnnouncementEnabled !== false ? 'ON' : 'OFF'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.dismissalAnnouncementEnabled !== false}
                onClick={() =>
                  updateConfig({
                    dismissalAnnouncementEnabled: !(config.dismissalAnnouncementEnabled !== false),
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.dismissalAnnouncementEnabled !== false ? 'bg-amber-300' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.dismissalAnnouncementEnabled !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          {dismissalTestError && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-800 text-xs font-semibold">
              {dismissalTestError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-rose-600" />
                Chutti Time (Auto if empty)
              </label>
              <input
                type="time"
                value={config.dismissalAnnouncementTime || ''}
                onChange={(e) => updateConfig({ dismissalAnnouncementTime: e.target.value || '' })}
                className="w-full px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Opening Chime
              </label>
              <select
                value={config.dismissalAnnouncementChime || 'bell'}
                onChange={(e) =>
                  updateConfig({
                    dismissalAnnouncementChime: e.target.value as SubstituteDisplayConfig['dismissalAnnouncementChime'],
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="bell">School Bell</option>
                <option value="airport">Airport Terminal Chime</option>
                <option value="announcement">Soft Announcement Ding</option>
                <option value="none">No Chime (Voice Only)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Repeat Count
              </label>
              <select
                value={config.dismissalRepeatCount ?? 1}
                onChange={(e) => updateConfig({ dismissalRepeatCount: Number(e.target.value) || 1 })}
                className="w-full px-3 py-1.5 rounded-lg border border-rose-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value={1}>1 time (Recommended)</option>
                <option value={2}>2 times</option>
              </select>
            </div>
          </div>

          <p className="text-[11px] text-purple-900/80 font-medium">
            Leave Chutti Time empty to play automatically right when the last teaching period ends in your Timetable (once per day).
          </p>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-bold text-slate-700">
                Assamese School Dismissal Message
              </label>
              <button
                type="button"
                onClick={() => updateConfig({ dismissalAnnouncementText: DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT })}
                className="text-[11px] font-bold text-purple-700 hover:underline cursor-pointer"
              >
                Reset Default Assamese Text
              </button>
            </div>
            <textarea
              rows={3}
              value={config.dismissalAnnouncementText ?? DEFAULT_DISMISSAL_ANNOUNCEMENT_TEXT}
              onChange={(e) => updateConfig({ dismissalAnnouncementText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-white text-sm sm:text-base font-tiro leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </div>
      </div>

      {/* Row 1.395: Period Change / Next Period Ready (Pure Assamese) */}
      <div className="rounded-xl border border-sky-300 bg-sky-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-sky-700 via-blue-600 to-indigo-600 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Period Change / Next Period Ready (Pure Assamese)
            </h3>
            <span className="text-[10px] font-bold text-sky-100 hidden sm:inline">
              · Auto at end of every teaching period
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTestPeriodChangeAnnouncement}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition ${
                periodChangeTesting
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-white text-sky-800 hover:bg-sky-50'
              }`}
            >
              {periodChangeTesting ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {periodChangeTesting ? 'Stop Test' : 'Test Voice'}
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>{config.periodChangeAnnouncementEnabled !== false ? 'ON' : 'OFF'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.periodChangeAnnouncementEnabled !== false}
                onClick={() =>
                  updateConfig({
                    periodChangeAnnouncementEnabled: !(config.periodChangeAnnouncementEnabled !== false),
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.periodChangeAnnouncementEnabled !== false ? 'bg-amber-300' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.periodChangeAnnouncementEnabled !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          {periodChangeTestError && (
            <div className="px-3 py-1.5 rounded-lg bg-rose-100 border border-rose-300 text-rose-800 text-xs font-semibold">
              {periodChangeTestError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Opening Chime
              </label>
              <select
                value={config.periodChangeAnnouncementChime || 'bell'}
                onChange={(e) =>
                  updateConfig({
                    periodChangeAnnouncementChime: e.target.value as SubstituteDisplayConfig['periodChangeAnnouncementChime'],
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-sky-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="bell">School Bell</option>
                <option value="airport">Airport Terminal Chime</option>
                <option value="announcement">Soft Announcement Ding</option>
                <option value="none">No Chime (Voice Only)</option>
              </select>
            </div>
            <div className="md:col-span-8 pb-1">
              <span className="text-[11px] text-sky-900/80 font-medium">
                Plays automatically after each teaching period (skips Leisure start and final School Dismissal so announcements never clash). If the next period has a proxy teacher, Proxy PA plays right after this finishes.
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-bold text-slate-700">
                Assamese Period Change Message
              </label>
              <button
                type="button"
                onClick={() => updateConfig({ periodChangeAnnouncementText: DEFAULT_PERIOD_CHANGE_TEXT })}
                className="text-[11px] font-bold text-sky-700 hover:underline cursor-pointer"
              >
                Reset Default Assamese Text
              </button>
            </div>
            <textarea
              rows={3}
              value={config.periodChangeAnnouncementText ?? DEFAULT_PERIOD_CHANGE_TEXT}
              onChange={(e) => updateConfig({ periodChangeAnnouncementText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-sky-300 bg-white text-sm sm:text-base font-tiro leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>
      </div>

      {/* Row 1.4: Auto Proxy Period PA Settings */}
      <div className="rounded-xl border border-cyan-300 bg-cyan-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-cyan-700 to-sky-600 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Automatic Proxy Period PA Settings
            </h3>
            <span className="text-[10px] font-bold text-cyan-100 hidden sm:inline">
              · Silent when no proxy is assigned
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>Sports Popup</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.proxyPaShowPopup !== false}
                onClick={() =>
                  updateConfig({ proxyPaShowPopup: !(config.proxyPaShowPopup !== false) })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.proxyPaShowPopup !== false ? 'bg-amber-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.proxyPaShowPopup !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer">
              <span>{config.proxyPaEnabled !== false ? 'PA ON' : 'PA OFF'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={config.proxyPaEnabled !== false}
                onClick={() =>
                  updateConfig({ proxyPaEnabled: !(config.proxyPaEnabled !== false) })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  config.proxyPaEnabled !== false ? 'bg-emerald-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    config.proxyPaEnabled !== false ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Repeat Count Per Period Start
            </label>
            <select
              value={config.proxyPaRepeatCount ?? 2}
              onChange={(e) => updateConfig({ proxyPaRepeatCount: Number(e.target.value) || 2 })}
              className="w-full px-3 py-1.5 rounded-lg border border-cyan-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value={1}>1 time</option>
              <option value={2}>2 times (Recommended)</option>
              <option value={3}>3 times</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              PA Chime Style
            </label>
            <select
              value={config.proxyPaChime || 'airport'}
              onChange={(e) =>
                updateConfig({
                  proxyPaChime: e.target.value as SubstituteDisplayConfig['proxyPaChime'],
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-cyan-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="airport">Airport Terminal Chime</option>
              <option value="bell">School Bell</option>
              <option value="announcement">Soft Announcement Ding</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Voice Accent
            </label>
            <select
              value={config.proxyPaAccent || 'en-us'}
              onChange={(e) =>
                updateConfig({
                  proxyPaAccent: e.target.value as SubstituteDisplayConfig['proxyPaAccent'],
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-cyan-300 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="en-us">Pure American English (US)</option>
              <option value="en">Indian English (IN)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Row 1.5: Persistent Wing & Class Exclusion List (Class I–V blocked from VI–XII) */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/40 overflow-hidden">
        <div className="bg-gradient-to-r from-amber-600 to-orange-500 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldBan className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-extrabold truncate">
              Wing Exclusion List (Class I–V Blocked from Class VI–XII)
            </h3>
            <span className="text-[11px] font-bold text-amber-100 tabular-nums shrink-0">
              · {config.primaryMaxTeacherNames.length} locked
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoDetectPrimary}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-800 hover:bg-amber-50 text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Auto-Detect Primary
            </button>
            {config.primaryMaxTeacherNames.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  updateConfig({ primaryMaxTeacherNames: [], teacherExcludedClasses: {} })
                }
                className="px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                updateConfig({ enforceWingExclusion: !config.enforceWingExclusion })
              }
              className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer transition ${
                config.enforceWingExclusion
                  ? 'bg-emerald-500 text-emerald-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              {config.enforceWingExclusion ? 'Rule ON' : 'Rule OFF'}
            </button>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          {autoDetectMsg && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold">
              {autoDetectMsg}
            </div>
          )}

          {/* Protected Upper Classes */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-amber-950 mr-1">
              Protected Upper Classes:
            </span>
            {upperClassChipOptions.map((cls) => {
              const isProtected = config.upperBlockedClasses.some(
                (c) => normalizeClassKey(c) === normalizeClassKey(cls)
              );
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => toggleProtectedUpperClass(cls)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition cursor-pointer ${
                    isProtected
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-amber-100'
                  }`}
                >
                  {cls}
                </button>
              );
            })}
          </div>

          {/* Search + Primary-Only Exclusion Teacher List */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="Search teacher to lock/unlock..."
                value={exclSearch}
                onChange={(e) => setExclSearch(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-amber-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <span className="text-[11px] text-amber-900/80 font-medium">
              Saved permanently · Once set, auto-substitute never assigns Primary-only teachers to Class VI–XII
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[260px] overflow-y-auto pr-1">
            {filteredExclTeachers.map((t) => {
              const key = normalizeTeacherKey(t.name);
              const isPrimaryExcluded =
                config.primaryMaxTeacherNames.includes(t.id) || primaryExclKeys.has(key);
              const specificBlocked = config.teacherExcludedClasses[key] || [];
              const profile = wingProfiles.get(key);
              const isExpanded = expandedExclTeacherKey === key;

              return (
                <div
                  key={`excl-${t.id}`}
                  className={`rounded-lg border p-2 transition ${
                    isPrimaryExcluded || specificBlocked.length > 0
                      ? 'bg-amber-100/70 border-amber-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeacherAvatar
                        name={t.name}
                        avatar={t.avatar}
                        size="sm"
                        toneOverride={
                          isPrimaryExcluded ? 'bg-amber-600 text-white' : undefined
                        }
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[11px] font-bold text-slate-900 truncate">
                          {t.name}
                        </div>
                        <div className="text-[10px] text-slate-600 truncate">
                          {profile?.isPrimaryOnly
                            ? 'Detected: I–V'
                            : profile?.teachesUpper
                              ? 'Teaches VI–XII'
                              : t.subject}
                          {specificBlocked.length > 0 && (
                            <span className="text-rose-700 font-bold">
                              {' '}
                              · {specificBlocked.length} custom block
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePrimaryExcluded(t.id, t.name)}
                        className={`px-2 py-1 rounded text-[10px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                          isPrimaryExcluded
                            ? 'bg-amber-600 text-white hover:bg-amber-700'
                            : 'bg-slate-100 text-slate-700 hover:bg-amber-200'
                        }`}
                        title="Toggle exclusion from protected upper classes (VI–XII)"
                      >
                        {isPrimaryExcluded ? 'No VI–XII' : 'All'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedExclTeacherKey(isExpanded ? null : key)
                        }
                        className="px-1.5 py-1 rounded text-[10px] font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Custom class exclusions"
                      >
                        {isExpanded ? '−' : '+'}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-2 pt-2 border-t border-amber-200/80 flex flex-wrap gap-1">
                      {configuredClasses.map((cls) => {
                        const blocked = specificBlocked.some(
                          (c) => normalizeClassKey(c) === normalizeClassKey(cls)
                        );
                        return (
                          <button
                            key={`${t.id}-${cls}`}
                            type="button"
                            onClick={() => toggleTeacherSpecificClassBlock(t.name, cls)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                              blocked
                                ? 'bg-rose-600 text-white border-rose-700'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
                            }`}
                          >
                            {blocked ? `✕ ${cls}` : cls}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: Proxy / Substitute Assignments Table */}
      <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-700 to-teal-600 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4" />
            <h3 className="text-xs sm:text-sm font-bold">
              Substitute / Proxy Class Assignments ({impactedSlots.length})
            </h3>
          </div>
          <span className="text-[11px] text-emerald-100">
            Free teachers matched by wing, subject & load (exclusion rules enforced)
          </span>
        </div>

        {impactedSlots.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            No classes affected by absent teachers on {todayDayName}. Toggle any teacher absent above (or mark them Absent in Attendance) to see automatic free-teacher proxy assignments.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2 px-3 font-bold">Class & Period</th>
                  <th className="py-2 px-3 font-bold">Time</th>
                  <th className="py-2 px-3 font-bold">Subject</th>
                  <th className="py-2 px-3 font-bold">Absent Teacher</th>
                  <th className="py-2 px-3 font-bold">Assigned Free Teacher (Override)</th>
                  <th className="py-2 px-3 font-bold text-right">Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {impactedSlots.map((slot) => {
                  const currentOverride = config.substituteOverrides[slot.overrideKey] || '';
                  const freeNames = new Set(
                    slot.candidateFreeTeachers.map((t) => normalizeTeacherKey(t.name))
                  );
                  const blockedNames = new Set(
                    slot.blockedByExclusionTeachers.map((t) => normalizeTeacherKey(t.name))
                  );
                  const otherTeachers = allTeachers.filter(
                    (t) =>
                      !freeNames.has(normalizeTeacherKey(t.name)) &&
                      !blockedNames.has(normalizeTeacherKey(t.name)) &&
                      normalizeTeacherKey(t.name) !== slot.originalTeacherKey
                  );

                  return (
                    <tr key={slot.overrideKey} className="hover:bg-slate-50/80">
                      <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {slot.classId}{' '}
                        <span className="text-indigo-700">· {slot.periodLabel}</span>
                      </td>
                      <td className="py-2 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                        {slot.time}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {slot.subject}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-semibold text-rose-700 line-through">
                          {slot.originalTeacherName}
                        </span>
                      </td>
                      <td className="py-2 px-3 min-w-[230px]">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={currentOverride}
                            onChange={(e) => setOverride(slot.overrideKey, e.target.value)}
                            className={`w-full px-2 py-1 rounded border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                              slot.substituteStatus === 'unassigned'
                                ? 'border-amber-400 bg-amber-50 text-amber-900'
                                : 'border-emerald-300 bg-emerald-50/60 text-emerald-950'
                            }`}
                          >
                            <option value="">
                              {config.autoAssignSubstitute && slot.candidateFreeTeachers.length > 0
                                ? `Auto: ${slot.candidateFreeTeachers[0].name} (Free)`
                                : '— Unassigned —'}
                            </option>
                            {slot.candidateFreeTeachers.length > 0 && (
                              <optgroup label="Eligible Free Teachers (Same Wing Priority)">
                                {slot.candidateFreeTeachers.map((t) => (
                                  <option key={t.id} value={t.name}>
                                    {t.name} ({t.subject}) · Free
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {slot.blockedByExclusionTeachers.length > 0 && (
                              <optgroup label="Blocked by Exclusion Rule (Primary-Only)">
                                {slot.blockedByExclusionTeachers.map((t) => (
                                  <option key={t.id} value={t.name}>
                                    {t.name} ({t.subject}) · Excluded
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherTeachers.length > 0 && (
                              <optgroup label="Other / Busy Teachers">
                                {otherTeachers.map((t) => (
                                  <option key={t.id} value={t.name}>
                                    {t.name} ({t.subject})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                          {currentOverride && (
                            <button
                              type="button"
                              onClick={() => setOverride(slot.overrideKey, '')}
                              title="Reset to Auto-Pick Free Teacher"
                              className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {slot.blockedByExclusionTeachers.length > 0 && (
                          <div className="text-[10px] font-semibold text-amber-800 mt-0.5 flex items-center gap-1">
                            <ShieldBan className="w-3 h-3 shrink-0" />
                            {slot.blockedByExclusionTeachers.length} teacher
                            {slot.blockedByExclusionTeachers.length === 1 ? '' : 's'} blocked by wing rule
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap font-bold">
                        {slot.isManualOverride ? (
                          <span className="text-indigo-700">Manual</span>
                        ) : slot.isSubstitute ? (
                          <span className="text-emerald-700">Auto Free</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <AlertTriangle className="w-3 h-3" /> Open
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row 3: Live Display & Absent Slide Preview */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
          Live Public Display Preview (/timetable)
        </div>

        {config.showAbsentTeacherSlider && (
          <AbsentTeacherSlideShowcase
            absentTeachers={analysis.absentTeachers}
            intervalSec={config.absentSlideIntervalSec}
            compact
            dayName={todayDayName}
          />
        )}

        {config.showLiveTeacherDisplay && (
          <CurrentlyTeachingBoard
            analysis={analysis}
            previewTimeMinutes={previewTimeMinutes}
            onSelectPreviewTime={setPreviewTimeMinutes}
            showFreeStrip={config.showFreeTeachersStrip}
            compact
          />
        )}
      </div>
    </div>
  );
}

function TimetableSettings({
  slots,
  setSlots,
  classes,
  days,
  teacherNames,
}: {
  slots: TimetableSlot[];
  setSlots: React.Dispatch<React.SetStateAction<TimetableSlot[]>>;
  classes: string[];
  days: string[];
  teacherNames: string[];
}) {
  const [filterClass, setFilterClass] = useState<string>('ALL');
  const [filterDay, setFilterDay] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const addSlot = () => {
    const defaultClass = filterClass !== 'ALL' ? filterClass : classes[0] || 'Class 1';
    const defaultDay = filterDay !== 'ALL' ? filterDay : days[0] || 'Monday';
    setSlots((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        classId: defaultClass,
        day: defaultDay,
        period: '1st',
        time: '9:30 AM – 10:10 AM',
        subject: '',
        teacher: teacherNames[0] || '',
        room: '',
        type: 'Theory',
      },
    ]);
  };

  const loadStandardRoutine = () => {
    const targetClass = filterClass !== 'ALL' ? filterClass : classes[0] || 'Class 1';
    const targetDay = filterDay !== 'ALL' ? filterDay : days[0] || 'Monday';
    const template = buildStandardClassRoutine(targetClass, targetDay).map((item, idx) => ({
      ...item,
      id: `${Date.now()}-${idx}`,
    }));
    setSlots((prev) => {
      const filtered = prev.filter(
        (s) =>
          !(
            s.classId?.toLowerCase() === targetClass.toLowerCase() &&
            s.day?.toLowerCase() === targetDay.toLowerCase()
          )
      );
      return [...filtered, ...template];
    });
  };

  const updateSlotById = (id: string, key: keyof TimetableSlot, value: string) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, [key]: value } : s)));
  };

  const removeSlotById = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const filteredSlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return slots.filter((s) => {
      if (filterClass !== 'ALL' && s.classId !== filterClass) return false;
      if (filterDay !== 'ALL' && s.day !== filterDay) return false;
      if (
        q &&
        !(
          (s.subject || '').toLowerCase().includes(q) ||
          (s.teacher || '').toLowerCase().includes(q) ||
          (s.classId || '').toLowerCase().includes(q) ||
          (s.room || '').toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [slots, filterClass, filterDay, search]);

  return (
    <div className="space-y-3">
      {/* Compact filter + action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/60 border border-indigo-200 rounded-lg p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-indigo-200 rounded-md"
          >
            <option value="ALL">All Classes</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterDay}
            onChange={(e) => setFilterDay(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-indigo-200 rounded-md"
          >
            <option value="ALL">All Days</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input
              type="text"
              placeholder="Search subject/teacher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-7 pr-2.5 py-1.5 text-xs bg-white border border-indigo-200 rounded-md w-44"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadStandardRoutine}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white border border-indigo-300 text-indigo-700 hover:bg-indigo-100 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            Fill Standard Day
          </button>
          <button
            type="button"
            onClick={addSlot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Slot
          </button>
        </div>
      </div>

      {/* Compact Dense Routine Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="p-2 border-b border-slate-200 font-bold">Class</th>
              <th className="p-2 border-b border-slate-200 font-bold">Day</th>
              <th className="p-2 border-b border-slate-200 font-bold w-20">Period</th>
              <th className="p-2 border-b border-slate-200 font-bold min-w-[140px]">Time</th>
              <th className="p-2 border-b border-slate-200 font-bold min-w-[120px]">Subject</th>
              <th className="p-2 border-b border-slate-200 font-bold">Type</th>
              <th className="p-2 border-b border-slate-200 font-bold min-w-[145px]">Teacher</th>
              <th className="p-2 border-b border-slate-200 font-bold w-24">Room</th>
              <th className="p-2 border-b border-slate-200 font-bold w-10 text-center">Del</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSlots.map((slot) => (
              <tr
                key={slot.id}
                className={slot.type === 'Break' ? 'bg-amber-50/40' : 'bg-white hover:bg-slate-50/70'}
              >
                <td className="p-1.5">
                  <select
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    value={slot.classId || ''}
                    onChange={(e) => updateSlotById(slot.id, 'classId', e.target.value)}
                  >
                    {!classes.includes(slot.classId) && slot.classId && (
                      <option value={slot.classId}>{slot.classId}</option>
                    )}
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-1.5">
                  <select
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    value={slot.day || ''}
                    onChange={(e) => updateSlotById(slot.id, 'day', e.target.value)}
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    placeholder="1st"
                    value={slot.period || ''}
                    onChange={(e) => updateSlotById(slot.id, 'period', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs tabular-nums"
                    placeholder="9:30 AM – 10:10 AM"
                    value={slot.time || ''}
                    onChange={(e) => updateSlotById(slot.id, 'time', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs font-medium"
                    placeholder="Subject"
                    value={slot.subject || ''}
                    onChange={(e) => updateSlotById(slot.id, 'subject', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <select
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    value={slot.type || 'Theory'}
                    onChange={(e) => updateSlotById(slot.id, 'type', e.target.value)}
                  >
                    <option value="Theory">Theory</option>
                    <option value="Practical">Practical</option>
                    <option value="Break">Break</option>
                  </select>
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    list="school-teachers-datalist"
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    placeholder="Select or type teacher"
                    value={slot.teacher || ''}
                    onChange={(e) => updateSlotById(slot.id, 'teacher', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <input
                    type="text"
                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs"
                    placeholder="Room 101"
                    value={slot.room || ''}
                    onChange={(e) => updateSlotById(slot.id, 'room', e.target.value)}
                  />
                </td>
                <td className="p-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => removeSlotById(slot.id)}
                    className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    title="Delete slot"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredSlots.length === 0 && (
          <div className="text-center text-slate-500 py-8 text-xs">
            No custom timetable slots match this filter. Click <strong>Add Slot</strong> or{' '}
            <strong>Fill Standard Day</strong> to populate quickly.
          </div>
        )}
      </div>
    </div>
  );
}

function OnlineClassesSettings({
  classes,
  setClasses,
  teacherNames,
}: {
  classes: OnlineClassEvent[];
  setClasses: React.Dispatch<React.SetStateAction<OnlineClassEvent[]>>;
  teacherNames: string[];
}) {
  const addClass = () =>
    setClasses((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        subject: '',
        class: '',
        teacher: teacherNames[0] || '',
        time: '',
        students: 0,
        meetLink: '',
      },
    ]);

  const updateClass = (index: number, key: keyof OnlineClassEvent, value: string | number) => {
    setClasses((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [key]: value };
      return updated;
    });
  };

  const removeClass = (index: number) => {
    setClasses((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2">
        <h3 className="text-sm font-extrabold text-emerald-950">
          Live Online Classes ({classes.length})
        </h3>
        <button
          type="button"
          onClick={addClass}
          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Class
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {classes.map((cls, idx) => (
          <div
            key={cls.id}
            className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
          >
            <div className={`h-1 w-full ${ONLINE_TOP_ACCENTS[idx % ONLINE_TOP_ACCENTS.length]}`} />
            <div className="p-3 space-y-2 relative">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Subject & Topic
                </label>
                <button
                  type="button"
                  onClick={() => removeClass(idx)}
                  className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                  title="Remove class"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs font-semibold"
                placeholder="e.g. Mathematics (Algebra)"
                value={cls.subject || ''}
                onChange={(e) => updateClass(idx, 'subject', e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Class</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                    value={cls.class || ''}
                    onChange={(e) => updateClass(idx, 'class', e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Students</label>
                  <input
                    type="number"
                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                    value={cls.students || 0}
                    onChange={(e) => updateClass(idx, 'students', parseInt(e.target.value, 10) || 0)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Teacher</label>
                  <input
                    type="text"
                    list="school-teachers-datalist"
                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                    value={cls.teacher || ''}
                    onChange={(e) => updateClass(idx, 'teacher', e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Time</label>
                  <input
                    type="text"
                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                    value={cls.time || ''}
                    onChange={(e) => updateClass(idx, 'time', e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                  Meeting Link
                </label>
                <input
                  type="text"
                  className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-blue-700"
                  placeholder="https://meet.google.com/..."
                  value={cls.meetLink || ''}
                  onChange={(e) => updateClass(idx, 'meetLink', e.target.value)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {classes.length === 0 && (
        <p className="text-center text-slate-500 py-6 text-xs">No online classes scheduled.</p>
      )}
    </div>
  );
}

function FeeStructureSettings({
  tiers,
  setTiers,
}: {
  tiers: FeeStructureTier[];
  setTiers: React.Dispatch<React.SetStateAction<FeeStructureTier[]>>;
}) {
  const addTier = () =>
    setTiers((prev) => [
      ...prev,
      { id: Date.now().toString(), tierName: 'New Section', tierSubtitle: '', items: [] },
    ]);

  const updateTier = (idx: number, key: 'tierName' | 'tierSubtitle', value: string) => {
    setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, [key]: value } : t)));
  };

  const removeTier = (idx: number) => {
    setTiers((prev) => prev.filter((_, i) => i !== idx));
  };

  const addItem = (tierIdx: number) => {
    setTiers((prev) =>
      prev.map((t, i) =>
        i === tierIdx
          ? {
              ...t,
              items: [
                ...t.items,
                {
                  id: Date.now().toString(),
                  class: '',
                  admissionFee: '',
                  tuitionFee: '',
                  annualFee: '',
                  totalAnnual: '',
                },
              ],
            }
          : t
      )
    );
  };

  const updateItem = (
    tierIdx: number,
    itemIdx: number,
    key: 'class' | 'admissionFee' | 'tuitionFee' | 'annualFee' | 'totalAnnual',
    value: string
  ) => {
    setTiers((prev) =>
      prev.map((t, i) =>
        i === tierIdx
          ? {
              ...t,
              items: t.items.map((item, j) => (j === itemIdx ? { ...item, [key]: value } : item)),
            }
          : t
      )
    );
  };

  const removeItem = (tierIdx: number, itemIdx: number) => {
    setTiers((prev) =>
      prev.map((t, i) =>
        i === tierIdx ? { ...t, items: t.items.filter((_, j) => j !== itemIdx) } : t
      )
    );
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2">
        <h3 className="text-sm font-extrabold text-amber-950">
          Fee Structure Tiers ({tiers.length})
        </h3>
        <button
          type="button"
          onClick={addTier}
          className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Section
        </button>
      </div>

      {tiers.map((tier, tierIdx) => (
        <div
          key={tier.id}
          className="border border-slate-200 rounded-xl overflow-hidden bg-white"
        >
          <div
            className={`bg-gradient-to-r ${TIER_ACCENTS[tierIdx % TIER_ACCENTS.length]} text-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2`}
          >
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <input
                type="text"
                className="bg-white/15 border border-white/25 placeholder-white/70 text-white rounded px-2 py-1 text-xs font-bold w-48"
                placeholder="Section Title"
                value={tier.tierName || ''}
                onChange={(e) => updateTier(tierIdx, 'tierName', e.target.value)}
              />
              <input
                type="text"
                className="bg-white/10 border border-white/20 placeholder-white/70 text-white rounded px-2 py-1 text-xs flex-1 min-w-[160px]"
                placeholder="Short subtitle..."
                value={tier.tierSubtitle || ''}
                onChange={(e) => updateTier(tierIdx, 'tierSubtitle', e.target.value)}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => addItem(tierIdx)}
                className="px-2.5 py-1 rounded bg-white text-slate-900 hover:bg-slate-100 text-[11px] font-bold cursor-pointer"
              >
                + Row
              </button>
              <button
                type="button"
                onClick={() => removeTier(tierIdx)}
                className="p-1.5 rounded bg-white/15 hover:bg-rose-600 text-white cursor-pointer"
                title="Remove section"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-1.5 px-2.5 font-bold">Class</th>
                  <th className="py-1.5 px-2.5 font-bold">Admission</th>
                  <th className="py-1.5 px-2.5 font-bold">Tuition</th>
                  <th className="py-1.5 px-2.5 font-bold">Annual</th>
                  <th className="py-1.5 px-2.5 font-bold">Total</th>
                  <th className="py-1.5 px-2 font-bold w-10 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tier.items.map((item, itemIdx) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="Class"
                        className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-semibold"
                        value={item.class || ''}
                        onChange={(e) => updateItem(tierIdx, itemIdx, 'class', e.target.value)}
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="₹0"
                        className="w-28 px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                        value={item.admissionFee || ''}
                        onChange={(e) => updateItem(tierIdx, itemIdx, 'admissionFee', e.target.value)}
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="₹0/mo"
                        className="w-28 px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                        value={item.tuitionFee || ''}
                        onChange={(e) => updateItem(tierIdx, itemIdx, 'tuitionFee', e.target.value)}
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="₹0/yr"
                        className="w-28 px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                        value={item.annualFee || ''}
                        onChange={(e) => updateItem(tierIdx, itemIdx, 'annualFee', e.target.value)}
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="₹0"
                        className="w-28 px-2 py-1 border border-amber-300 bg-amber-50 rounded text-xs font-bold tabular-nums text-amber-950"
                        value={item.totalAnnual || ''}
                        onChange={(e) => updateItem(tierIdx, itemIdx, 'totalAnnual', e.target.value)}
                      />
                    </td>
                    <td className="p-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(tierIdx, itemIdx)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tier.items.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-500">
                No fee rows yet. Click <strong>+ Row</strong> above to add a class.
              </div>
            )}
          </div>
        </div>
      ))}

      {tiers.length === 0 && (
        <p className="text-center text-slate-500 py-6 text-xs">No fee structures defined.</p>
      )}
    </div>
  );
}
