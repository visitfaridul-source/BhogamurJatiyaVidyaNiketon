import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRightLeft,
  BellRing,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  GraduationCap,
  X,
} from 'lucide-react';

export interface ProxyBroadcastCardData {
  id: string;
  teacherName: string;
  teacherAvatar?: string;
  originalTeacherName?: string;
  classId: string;
  subject?: string;
  room?: string;
  periodTime?: string;
  isManualOverride?: boolean;
}

interface ProxyBroadcastPopupProps {
  open: boolean;
  phase: 'chime' | 'speaking';
  callNumber?: number;
  totalCalls?: number;
  periodLabel: string;
  periodTime?: string;
  entries: ProxyBroadcastCardData[];
  announcementText: string;
  onClose: () => void;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .replace(/\b(mr|mrs|ms|miss|dr|prof|md|smt|sri|shri)\.?\s+/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'T';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProxyBroadcastPopup({
  open,
  phase,
  callNumber,
  totalCalls = 2,
  periodLabel,
  periodTime,
  entries,
  announcementText,
  onClose,
}: ProxyBroadcastPopupProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const [imgFailedMap, setImgFailedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      setActiveIdx(0);
    }
  }, [open, periodLabel, entries.length]);

  // Smoothly cycle through multiple proxy teachers while the PA callout plays
  useEffect(() => {
    if (!open || entries.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % entries.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [open, entries.length]);

  // Allow Escape key to dismiss cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const currentEntry = entries.length > 0 ? entries[activeIdx % entries.length] : null;
  const currentHasImage =
    !!currentEntry?.teacherAvatar && !imgFailedMap[currentEntry.id || currentEntry.teacherName];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="proxy-sports-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-6 bg-[#020814]/78 backdrop-blur-md"
        >
          {/* Animated diagonal sports broadcast wipe streaks behind the card */}
          {!shouldReduceMotion && (
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
              <motion.div
                initial={{ x: '-120%', skewX: -22 }}
                animate={{ x: '130%', skewX: -22 }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent"
              />
              <motion.div
                initial={{ x: '-140%', skewX: -22 }}
                animate={{ x: '140%', skewX: -22 }}
                transition={{ duration: 1.0, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-y-0 left-0 w-1/5 bg-gradient-to-r from-transparent via-amber-400/18 to-transparent"
              />
            </div>
          )}

          {/* Main Broadcast Graphic Card */}
          <motion.div
            key="proxy-sports-popup-card"
            initial={
              shouldReduceMotion
                ? { opacity: 0, scale: 0.96 }
                : { opacity: 0, scale: 0.88, y: 42 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0, scale: 0.96 }
                : { opacity: 0, scale: 0.92, y: 28 }
            }
            transition={{ type: 'spring', stiffness: 320, damping: 26, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-cyan-300/45 bg-gradient-to-br from-[#06132B] via-[#0B224A] to-[#050F22] shadow-[0_28px_90px_rgba(0,0,0,0.72),0_0_55px_rgba(34,211,238,0.22)]"
          >
            {/* Subtle stadium light beams & diagonal grid accent */}
            <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-cyan-400/18 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full bg-amber-400/16 blur-3xl" />
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'linear-gradient(125deg, transparent 48%, #22d3ee 49%, transparent 50%), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px)',
                backgroundSize: '120px 120px, 48px 48px',
              }}
            />

            {/* Top Sports Broadcast Ticker Header */}
            <div className="relative flex items-center justify-between gap-2 px-4 sm:px-6 py-2.5 bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 text-slate-950 border-b border-white/25">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-slate-950 text-amber-300 font-mono text-[11px] font-black uppercase tracking-[0.16em] shrink-0 shadow">
                  <BellRing className={`w-3.5 h-3.5 ${phase === 'chime' ? 'animate-bounce' : 'animate-pulse'}`} />
                  {phase === 'chime'
                    ? callNumber && callNumber > 1
                      ? `PA CHIME · ${callNumber}/${totalCalls}`
                      : 'PA CHIME'
                    : totalCalls <= 1
                      ? 'PROXY CALL'
                      : callNumber === totalCalls
                        ? `FINAL CALL ${callNumber}/${totalCalls}`
                        : `PROXY CALL ${callNumber || 1}/${totalCalls}`}
                </span>
                <span className="font-black italic uppercase tracking-wider text-xs sm:text-sm text-white drop-shadow truncate">
                  {periodLabel} Period{periodTime ? ` · ${periodTime}` : ''}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Animated Broadcast Audio Bars */}
                <div className="hidden sm:flex items-end gap-0.5 h-4 px-1" aria-hidden="true">
                  {[0.5, 1, 0.7, 0.95, 0.55].map((h, i) => (
                    <motion.span
                      key={i}
                      animate={
                        shouldReduceMotion
                          ? { scaleY: h }
                          : { scaleY: [0.35, h, 0.45, h * 0.85, 0.35] }
                      }
                      transition={{
                        duration: 0.9,
                        repeat: Infinity,
                        delay: i * 0.12,
                        ease: 'easeInOut',
                      }}
                      className="w-1 h-4 origin-bottom rounded-full bg-white/95"
                    />
                  ))}
                </div>

                {entries.length > 1 && (
                  <span className="font-mono text-[11px] font-black bg-slate-950/35 text-white px-2 py-0.5 rounded tabular-nums">
                    {activeIdx + 1} / {entries.length}
                  </span>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  title="Close popup (Esc)"
                  className="p-1.5 rounded-lg bg-slate-950/25 hover:bg-slate-950/45 text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Content */}
            <div className="relative p-5 sm:p-7">
              {currentEntry ? (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentEntry.id || `${currentEntry.teacherName}-${activeIdx}`}
                    initial={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 48, skewX: -3 }
                    }
                    animate={{ opacity: 1, x: 0, skewX: 0 }}
                    exit={
                      shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: -48, skewX: 3 }
                    }
                    transition={{ type: 'spring', stiffness: 300, damping: 26 }}
                    className="flex flex-col sm:flex-row items-center sm:items-stretch gap-5 sm:gap-7"
                  >
                    {/* Left: Hero Sports-Card Teacher Portrait */}
                    <div className="relative shrink-0">
                      <motion.div
                        initial={shouldReduceMotion ? {} : { scale: 0.85, rotate: -3 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.05 }}
                        className="relative w-36 h-40 sm:w-44 sm:h-52 rounded-xl p-[3px] bg-gradient-to-br from-amber-300 via-cyan-300 to-blue-600 shadow-[0_0_32px_rgba(34,211,238,0.38)] overflow-hidden"
                      >
                        <div className="relative w-full h-full rounded-[9px] overflow-hidden bg-gradient-to-b from-slate-800 to-slate-950 flex items-center justify-center">
                          {currentHasImage ? (
                            <img
                              src={currentEntry.teacherAvatar}
                              alt={currentEntry.teacherName}
                              onError={() =>
                                setImgFailedMap((prev) => ({
                                  ...prev,
                                  [currentEntry.id || currentEntry.teacherName]: true,
                                }))
                              }
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-1 text-cyan-100 select-none">
                              <span className="font-mono text-4xl sm:text-5xl font-black tracking-tight">
                                {getInitials(currentEntry.teacherName)}
                              </span>
                            </div>
                          )}

                          {/* Diagonal light sheen sweep across photo */}
                          {!shouldReduceMotion && (
                            <motion.div
                              initial={{ x: '-140%' }}
                              animate={{ x: '220%' }}
                              transition={{
                                duration: 1.1,
                                delay: 0.2,
                                repeat: Infinity,
                                repeatDelay: 2.6,
                                ease: 'easeInOut',
                              }}
                              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                            />
                          )}

                          {/* Subtle bottom gradient for badge contrast */}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/90 to-transparent" />
                          <span className="absolute bottom-2 inset-x-2 text-center font-mono text-[10px] font-black uppercase tracking-[0.16em] px-2 py-0.5 rounded bg-emerald-400 text-slate-950 shadow">
                            {currentEntry.isManualOverride ? 'OVERRIDE IN' : 'SUBSTITUTE IN'}
                          </span>
                        </div>
                      </motion.div>
                    </div>

                    {/* Right: Nameplate + Class Details Sports Graphic */}
                    <div className="flex-1 min-w-0 flex flex-col justify-center text-center sm:text-left space-y-3.5">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-black uppercase tracking-[0.2em] text-amber-300 mb-1">
                          <span className="w-5 h-0.5 bg-amber-300 inline-block" />
                          Now Called To Duty
                          <span className="w-5 h-0.5 bg-amber-300 inline-block sm:hidden" />
                        </div>

                        <motion.h2
                          initial={shouldReduceMotion ? {} : { y: 14, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ delay: 0.08, duration: 0.28 }}
                          className="text-3xl sm:text-4xl lg:text-[42px] font-black italic uppercase tracking-tight text-white leading-[1.05] drop-shadow-[0_4px_16px_rgba(34,211,238,0.28)] break-words"
                        >
                          {currentEntry.teacherName}
                        </motion.h2>

                        {currentEntry.originalTeacherName && (
                          <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-rose-200/95 bg-rose-500/15 border border-rose-400/30 rounded-lg px-2.5 py-1">
                            <ArrowRightLeft className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                            <span className="truncate">
                              Covering for{' '}
                              <span className="text-white font-extrabold">
                                {currentEntry.originalTeacherName}
                              </span>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Skewed Class Details Stat Tiles */}
                      <motion.div
                        initial={shouldReduceMotion ? {} : { y: 18, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.14, duration: 0.3 }}
                        className="grid grid-cols-2 gap-2.5"
                      >
                        <div className="rounded-xl bg-gradient-to-r from-amber-400/20 to-amber-500/10 border border-amber-300/45 px-3.5 py-2.5 text-left">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono font-black uppercase tracking-widest text-amber-300">
                            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                            Class
                          </div>
                          <div className="text-lg sm:text-2xl font-black italic text-white leading-tight mt-0.5 truncate">
                            {currentEntry.classId}
                          </div>
                        </div>

                        <div className="rounded-xl bg-gradient-to-r from-cyan-400/18 to-sky-500/10 border border-cyan-300/40 px-3.5 py-2.5 text-left">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono font-black uppercase tracking-widest text-cyan-300">
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            Subject
                          </div>
                          <div className="text-base sm:text-xl font-black text-white leading-tight mt-0.5 truncate">
                            {currentEntry.subject || 'Proxy Class'}
                          </div>
                        </div>

                        {currentEntry.room && (
                          <div className="rounded-xl bg-slate-900/75 border border-white/15 px-3.5 py-2 text-left">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-300">
                              <DoorOpen className="w-3.5 h-3.5 shrink-0" />
                              Room
                            </div>
                            <div className="text-sm sm:text-base font-extrabold text-white mt-0.5 truncate">
                              {currentEntry.room}
                            </div>
                          </div>
                        )}

                        <div
                          className={`rounded-xl bg-slate-900/75 border border-white/15 px-3.5 py-2 text-left ${
                            currentEntry.room ? '' : 'col-span-2'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-widest text-sky-300">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Period Time
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-white mt-0.5 tabular-nums truncate">
                            {currentEntry.periodTime || periodTime || `${periodLabel} Period`}
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              ) : (
                <div className="flex flex-col items-center justify-center text-center py-5 gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-cyan-400/15 border border-cyan-300/40 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.28)]">
                    <BellRing className="w-8 h-8 text-amber-300 animate-pulse" />
                  </div>
                  <div>
                    <div className="font-mono text-[11px] font-black uppercase tracking-[0.2em] text-amber-300">
                      {periodLabel} Period Starting
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black italic uppercase tracking-tight text-white mt-1">
                      All Regular Classes Active
                    </h2>
                    <p className="text-xs sm:text-sm text-sky-100/85 mt-1.5 max-w-lg">
                      {announcementText}
                    </p>
                  </div>
                </div>
              )}

              {/* Bottom Caption + Multi-Proxy Navigation Dots */}
              <div className="mt-5 pt-3 border-t border-white/12 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-medium text-sky-100/85 flex-1 min-w-[200px] truncate">
                  {announcementText}
                </p>

                {entries.length > 1 && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIdx((prev) => (prev - 1 + entries.length) % entries.length)
                      }
                      className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-cyan-500/20 border border-cyan-300/30 text-cyan-200 cursor-pointer transition"
                      title="Previous proxy teacher"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1 px-1">
                      {entries.map((entry, idx) => (
                        <button
                          key={entry.id || idx}
                          type="button"
                          onClick={() => setActiveIdx(idx)}
                          aria-label={`View proxy teacher ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === activeIdx % entries.length
                              ? 'w-5 bg-amber-300'
                              : 'w-1.5 bg-white/30 hover:bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveIdx((prev) => (prev + 1) % entries.length)}
                      className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-cyan-500/20 border border-cyan-300/30 text-cyan-200 cursor-pointer transition"
                      title="Next proxy teacher"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Racing Progress Bar */}
            <div className="h-1.5 w-full bg-slate-950/90 overflow-hidden">
              <motion.div
                key={`progress-${activeIdx}-${phase}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: entries.length > 1 ? 3.6 : 10,
                  ease: 'linear',
                }}
                className="h-full origin-left bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
