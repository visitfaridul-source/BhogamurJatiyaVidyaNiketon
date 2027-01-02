import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  ArrowLeft,
  Home,
  Clock,
  MapPin,
  Coffee,
  Sun,
  Bell,
  CalendarDays,
  Tv,
  ArrowRightLeft,
  AlertTriangle,
  Settings,
} from 'lucide-react';
import { useWebsite } from '@/context/WebsiteContext';
import { useSchool } from '@/context/SchoolContext';
import {
  SCHOOL_DAYS,
  analyzeDaySchedule,
  getDayName,
  getEffectiveSubstituteConfig,
  getTodayDateStr,
} from '@/lib/substituteEngine';
import {
  AbsentTeacherSlideShowcase,
  CurrentlyTeachingBoard,
  TeacherAvatar,
} from '@/components/timetable/LiveScheduleWidgets';
import { StationBoardTvMode } from '@/components/timetable/StationBoardTvMode';
import { unlockTvAudio } from '@/lib/tvAudioEngine';

export default function TimetablePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useWebsite();
  const { teachers, attendanceMap } = useSchool();

  const [now, setNow] = useState(() => new Date());
  const [previewTimeMinutes, setPreviewTimeMinutes] = useState<number | null>(null);

  const isTvMode = searchParams.get('tv') === '1';

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const subConfig = useMemo(
    () => getEffectiveSubstituteConfig(settings.substituteConfig),
    [settings.substituteConfig]
  );

  const todayDateStr = useMemo(() => getTodayDateStr(now), [now]);
  const todayDayName = useMemo(() => getDayName(now), [now]);

  const classes = useMemo(() => {
    const base =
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
    const seen = new Set(base.map((c) => c.toLowerCase()));
    const combined = [...base];
    (settings.timetableSlots || []).forEach((s) => {
      const c = (s.classId || '').trim();
      if (c && !seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        combined.push(c);
      }
    });
    return combined;
  }, [settings.timetableClasses, settings.timetableSlots]);

  const days = useMemo(
    () => (settings.timetableDays && settings.timetableDays.length > 0 ? settings.timetableDays : SCHOOL_DAYS),
    [settings.timetableDays]
  );

  const [selectedClass, setSelectedClass] = useState<string>(() => classes[0] || 'Class 1');
  const [selectedDay, setSelectedDay] = useState<string>(() => todayDayName);

  useEffect(() => {
    if (classes.length > 0 && !classes.includes(selectedClass)) {
      setSelectedClass(classes[0]);
    }
  }, [classes, selectedClass]);

  // Live analysis for TODAY (powers Currently Teaching Board + Absent Slide Animation)
  const liveAnalysis = useMemo(
    () =>
      analyzeDaySchedule({
        now,
        dateStr: todayDateStr,
        dayName: todayDayName,
        classes,
        timetableSlots: settings.timetableSlots || [],
        directoryTeachers: teachers || [],
        attendanceMap: attendanceMap || {},
        substituteConfig: subConfig,
        previewTimeMinutes,
        useFallbackForEmptyClasses: true,
      }),
    [
      now,
      todayDateStr,
      todayDayName,
      classes,
      settings.timetableSlots,
      teachers,
      attendanceMap,
      subConfig,
      previewTimeMinutes,
    ]
  );

  // Selected day routine analysis (shows substitutes if browsing today, or any chosen day with same absent map)
  const selectedDayAnalysis = useMemo(() => {
    if (selectedDay === todayDayName) return liveAnalysis;
    return analyzeDaySchedule({
      now,
      dateStr: todayDateStr,
      dayName: selectedDay,
      classes,
      timetableSlots: settings.timetableSlots || [],
      directoryTeachers: teachers || [],
      attendanceMap: attendanceMap || {},
      substituteConfig: subConfig,
      previewTimeMinutes: null,
      useFallbackForEmptyClasses: true,
    });
  }, [
    selectedDay,
    todayDayName,
    liveAnalysis,
    now,
    todayDateStr,
    classes,
    settings.timetableSlots,
    teachers,
    attendanceMap,
    subConfig,
  ]);

  const currentRoutine = useMemo(
    () => selectedDayAnalysis.slotsByClass[selectedClass] || [],
    [selectedDayAnalysis.slotsByClass, selectedClass]
  );

  const toggleTvMode = () => {
    if (isTvMode) {
      setSearchParams({});
    } else {
      unlockTvAudio().catch(() => {});
      setSearchParams({ tv: '1' });
    }
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/admin/website-pages');
    }
  };

  if (isTvMode) {
    return (
      <StationBoardTvMode
        schoolName={settings.schoolName || 'Bhogamur Jatiya Vidya Niketon'}
        logoUrl={settings.logoUrl}
        now={now}
        analysis={liveAnalysis}
        previewTimeMinutes={previewTimeMinutes}
        onSelectPreviewTime={setPreviewTimeMinutes}
        absentSlideIntervalSec={subConfig.absentSlideIntervalSec}
        showAbsentSlider={subConfig.showAbsentTeacherSlider}
        showFreeStrip={subConfig.showFreeTeachersStrip}
        principalAnnouncementEnabled={subConfig.principalAnnouncementEnabled}
        principalAnnouncementAutoSound={subConfig.principalAnnouncementAutoSound}
        principalAnnouncementTitle={subConfig.principalAnnouncementTitle}
        principalAnnouncements={subConfig.principalAnnouncements}
        announcementItems={subConfig.announcementItems}
        principalAnnouncementIntervalSec={subConfig.principalAnnouncementIntervalSec}
        proxyPaEnabled={subConfig.proxyPaEnabled}
        proxyPaRepeatCount={subConfig.proxyPaRepeatCount}
        proxyPaChime={subConfig.proxyPaChime}
        proxyPaAccent={subConfig.proxyPaAccent}
        proxyPaShowPopup={subConfig.proxyPaShowPopup}
        morningAssemblyEnabled={subConfig.morningAssemblyEnabled}
        morningAssemblyTime={subConfig.morningAssemblyTime}
        morningAssemblyChime={subConfig.morningAssemblyChime}
        morningAssemblyText={subConfig.morningAssemblyText}
        leisureAnnouncementEnabled={subConfig.leisureAnnouncementEnabled}
        leisureAnnouncementIntervalMin={subConfig.leisureAnnouncementIntervalMin}
        leisureAnnouncementChime={subConfig.leisureAnnouncementChime}
        leisureAnnouncementText={subConfig.leisureAnnouncementText}
        leisureStartTime={subConfig.leisureStartTime}
        leisureEndTime={subConfig.leisureEndTime}
        dismissalAnnouncementEnabled={subConfig.dismissalAnnouncementEnabled}
        dismissalAnnouncementTime={subConfig.dismissalAnnouncementTime}
        dismissalAnnouncementChime={subConfig.dismissalAnnouncementChime}
        dismissalAnnouncementText={subConfig.dismissalAnnouncementText}
        dismissalRepeatCount={subConfig.dismissalRepeatCount}
        periodChangeAnnouncementEnabled={subConfig.periodChangeAnnouncementEnabled}
        periodChangeAnnouncementChime={subConfig.periodChangeAnnouncementChime}
        periodChangeAnnouncementText={subConfig.periodChangeAnnouncementText}
        onExitTv={() => setSearchParams({})}
        onBack={handleBack}
      />
    );
  }

  return (
    <div id="timetable-page-container" className="min-h-screen bg-slate-100 text-slate-900 pb-10">
      {/* Compact Colorful Hero Header */}
      <div
        id="timetable-hero"
        className="bg-gradient-to-r from-indigo-800 via-blue-700 to-teal-600 text-white shadow-sm"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              id="back-button"
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 bg-white text-indigo-900 hover:bg-indigo-50 px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer shrink-0 shadow-sm"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              id="back-home-button"
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 text-sky-100 hover:text-white bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-lg border border-white/20 text-xs font-semibold transition cursor-pointer shrink-0"
              title="Home"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Home</span>
            </button>
            <div className="min-w-0">
              <h1 id="timetable-title" className="text-base sm:text-xl font-extrabold tracking-tight leading-tight truncate">
                {settings.schoolName || 'School'} · Live Routine Display
              </h1>
              <p id="timetable-subtitle" className="text-xs text-sky-100 truncate">
                {todayDayName}, {format(now, 'dd MMM yyyy')} · Real-time classes, absent alerts & auto-substitutes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-slate-950/30 border border-white/20 text-right leading-none">
              <div className="text-sm sm:text-base font-extrabold tracking-tight tabular-nums text-white">
                {format(now, 'hh:mm:ss a')}
              </div>
              <div className="text-[10px] text-sky-200 font-medium mt-0.5 tabular-nums">
                {liveAnalysis.activePeriodLabel
                  ? `${liveAnalysis.activePeriodLabel} Period`
                  : 'Outside Hours'}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTvMode}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Tv className="w-3.5 h-3.5" />
              TV Mode
            </button>

            <button
              type="button"
              onClick={() => navigate('/admin/website-pages')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              Manage
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div id="timetable-content-wrapper" className="max-w-7xl mx-auto px-3 sm:px-6 mt-4 space-y-4">
        {/* 1. Absent Teachers Slide Animation */}
        {subConfig.showAbsentTeacherSlider && (
          <AbsentTeacherSlideShowcase
            absentTeachers={liveAnalysis.absentTeachers}
            intervalSec={subConfig.absentSlideIntervalSec}
            dayName={todayDayName}
            compact={false}
          />
        )}

        {/* 2. Live "Currently Teaching Now" Display Board */}
        {subConfig.showLiveTeacherDisplay && (
          <CurrentlyTeachingBoard
            analysis={liveAnalysis}
            previewTimeMinutes={previewTimeMinutes}
            onSelectPreviewTime={setPreviewTimeMinutes}
            showFreeStrip={subConfig.showFreeTeachersStrip}
          />
        )}

        {/* Compact Info Strip & Routine Explorer (hidden in TV Mode unless admin wants full board) */}
        {!isTvMode && (
          <>
            {/* Compact Colorful Timing Strip */}
            <div id="school-timing-bento" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-indigo-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                    Morning Assembly
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    9:00 AM – 9:30 AM
                  </div>
                </div>
                <Sun className="w-5 h-5 text-amber-500 shrink-0" />
              </div>

              <div className="bg-white rounded-xl border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                    Tiffin / Lunch
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    12:30 PM – 1:00 PM
                  </div>
                </div>
                <Coffee className="w-5 h-5 text-emerald-600 shrink-0" />
              </div>

              <div className="bg-white rounded-xl border border-blue-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                    Daily Closing
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    2:20 PM – 2:30 PM
                  </div>
                </div>
                <Bell className="w-5 h-5 text-blue-600 shrink-0" />
              </div>

              <div className="bg-rose-50 rounded-xl border border-rose-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">
                    Friday Special
                  </span>
                  <div className="text-sm font-extrabold text-rose-950 tabular-nums mt-0.5">
                    12:00 PM Closing
                  </div>
                </div>
                <CalendarDays className="w-5 h-5 text-rose-600 shrink-0" />
              </div>
            </div>

            {/* Dual Column Routine Layout */}
            <div id="timetable-layout-grid" className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Compact Normal Day Schedule */}
              <div
                id="normal-day-timeline-col"
                className="lg:col-span-3 bg-white rounded-xl border border-slate-200 overflow-hidden"
              >
                <div className="bg-slate-900 text-white px-3.5 py-2.5 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <h2 className="text-xs font-bold uppercase tracking-wider">Daily Bell Schedule</h2>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {[
                    { time: '09:00 – 09:30', label: 'Morning Assembly', tone: 'text-indigo-700 bg-indigo-50/60' },
                    { time: '09:30 – 10:10', label: '1st Period', tone: 'text-slate-700' },
                    { time: '10:10 – 10:50', label: '2nd Period', tone: 'text-slate-700' },
                    { time: '10:50 – 11:30', label: '3rd Period', tone: 'text-slate-700' },
                    { time: '11:30 – 12:10', label: '4th Period', tone: 'text-slate-700' },
                    { time: '12:10 – 12:30', label: 'Short Break', tone: 'text-amber-800 bg-amber-50/70' },
                    { time: '12:30 – 01:00', label: 'Tiffin / Leisure', tone: 'text-emerald-800 bg-emerald-50/70' },
                    { time: '01:00 – 01:40', label: '5th Period', tone: 'text-slate-700' },
                    { time: '01:40 – 02:20', label: '6th Period', tone: 'text-slate-700' },
                    { time: '02:20 – 02:30', label: 'Closing Activities', tone: 'text-indigo-700 bg-indigo-50/60' },
                  ].map((item) => (
                    <div
                      key={item.time}
                      className={`px-3.5 py-2 flex items-center justify-between gap-2 ${item.tone}`}
                    >
                      <span className="font-bold truncate">{item.label}</span>
                      <span className="text-[11px] font-semibold tabular-nums shrink-0 opacity-85">
                        {item.time}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Class-wise Routine Explorer */}
              <div
                id="class-routine-explorer-col"
                className="lg:col-span-9 bg-white rounded-xl border border-slate-200 overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Class-wise Weekly Routine ·{' '}
                      <span className="text-indigo-700">
                        {selectedClass} ({selectedDay})
                      </span>
                    </h2>
                    <div className="flex flex-wrap gap-1">
                      {days.map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                            selectedDay === day
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {day.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Class Selector */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {classes.map((cls) => (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setSelectedClass(cls)}
                        className={`whitespace-nowrap px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer border ${
                          selectedClass === cls
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                        }`}
                      >
                        {cls}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3 font-bold">Period</th>
                        <th className="py-2 px-3 font-bold">Time</th>
                        <th className="py-2 px-3 font-bold">Subject</th>
                        <th className="py-2 px-3 font-bold">Teacher (Live / Substitute)</th>
                        <th className="py-2 px-3 font-bold">Room</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {currentRoutine.map((slot, index) => {
                        const rowBg = slot.isBreak
                          ? 'bg-amber-50/40 italic text-slate-600'
                          : slot.isActiveNow && selectedDay === todayDayName
                            ? 'bg-indigo-50/80'
                            : slot.isSubstitute
                              ? 'bg-emerald-50/50'
                              : slot.substituteStatus === 'unassigned'
                                ? 'bg-rose-50/50'
                                : 'hover:bg-slate-50';

                        return (
                          <tr key={`${slot.id}-${index}`} className={rowBg}>
                            <td className="py-2.5 px-3 whitespace-nowrap font-extrabold text-indigo-800">
                              <div className="flex items-center gap-1.5">
                                {slot.isActiveNow && selectedDay === todayDayName && (
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                                )}
                                {slot.periodLabel}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 font-semibold tabular-nums">
                              {slot.time}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              {slot.subject}
                            </td>
                            <td className="py-2.5 px-3">
                              {slot.isBreak ? (
                                <span className="text-slate-400">—</span>
                              ) : slot.isSubstitute ? (
                                <div className="flex items-center gap-2">
                                  <TeacherAvatar
                                    name={slot.effectiveTeacherName}
                                    avatar={slot.effectiveTeacherAvatar}
                                    size="sm"
                                    toneOverride="bg-emerald-600 text-white"
                                  />
                                  <div className="min-w-0 leading-tight">
                                    <div className="font-extrabold text-emerald-900 flex items-center gap-1">
                                      <ArrowRightLeft className="w-3 h-3 text-emerald-600 shrink-0" />
                                      <span className="truncate">{slot.effectiveTeacherName}</span>
                                    </div>
                                    <div className="text-[10px] text-rose-700 font-medium line-through truncate">
                                      {slot.originalTeacherName} (Absent)
                                    </div>
                                  </div>
                                </div>
                              ) : slot.substituteStatus === 'unassigned' ? (
                                <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  <span className="line-through">{slot.originalTeacherName}</span>
                                  <span className="text-[10px] text-amber-800">(Needs Sub)</span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <TeacherAvatar
                                    name={slot.effectiveTeacherName}
                                    avatar={slot.effectiveTeacherAvatar}
                                    size="sm"
                                  />
                                  <span className="font-semibold text-slate-800">
                                    {slot.effectiveTeacherName}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                              {slot.isBreak ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-slate-400" />
                                  {slot.room || 'Room'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {currentRoutine.length === 0 && (
                    <div className="py-8 text-center text-xs text-slate-500">
                      No routine configured for {selectedClass} on {selectedDay}.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
