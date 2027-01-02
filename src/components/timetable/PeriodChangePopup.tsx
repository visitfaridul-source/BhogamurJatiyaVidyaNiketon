import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, BellRing, Volume2, X } from 'lucide-react';

interface PeriodChangePopupProps {
  open: boolean;
  schoolName: string;
  endedLabel: string;
  nextLabel: string;
  timeLabel: string;
  phase: 'chime' | 'speaking';
  text: string;
  onClose: () => void;
}

export function PeriodChangePopup({
  open,
  schoolName,
  endedLabel,
  nextLabel,
  timeLabel,
  phase,
  text,
  onClose,
}: PeriodChangePopupProps) {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="period-change-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
          onClick={onClose}
          className="fixed inset-0 z-[1008] flex items-center justify-center p-3 sm:p-6 bg-[#040a18]/82 backdrop-blur-md"
        >
          {/* Crisp sky-indigo ambient glow */}
          {!shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: [0.95, 1.07, 0.95], opacity: [0.22, 0.34, 0.22] }}
              transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none fixed w-[500px] h-[500px] rounded-full bg-gradient-to-tr from-sky-500/35 via-indigo-500/25 to-violet-400/25 blur-[90px]"
            />
          )}

          <motion.div
            key="period-change-popup-card"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 18 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-2xl overflow-hidden border border-sky-300/40 bg-gradient-to-br from-[#071836]/96 via-[#0c1a3c]/98 to-[#070f24]/98 shadow-[0_24px_80px_rgba(56,189,248,0.22)] text-sky-50"
          >
            {/* Top gradient bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 via-blue-400 to-indigo-400" />

            {/* Header */}
            <div className="px-5 sm:px-7 pt-5 pb-3 flex items-start justify-between gap-4 border-b border-sky-300/15">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.4)] shrink-0">
                  <BellRing
                    className={`w-7 h-7 sm:w-8 sm:h-8 text-white ${phase === 'chime' && !shouldReduceMotion ? 'animate-bounce' : ''}`}
                    strokeWidth={2.3}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.2em] text-sky-300">
                      Period Change
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.12em] px-2 py-0.5 rounded bg-sky-400/20 text-sky-100 border border-sky-300/35">
                      {endedLabel || 'Previous'}
                      <ArrowRight className="w-3 h-3" />
                      {nextLabel || 'Next'}
                    </span>
                    {timeLabel && (
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-indigo-950/90 text-indigo-200 border border-indigo-400/30 tabular-nums">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate mt-0.5 font-tiro">
                    ঘণ্টা পৰিৱৰ্তন · পৰৱৰ্তী পাঠদানৰ বাবে সাজু হওক
                  </h2>
                  {schoolName && (
                    <p className="text-xs text-sky-200/80 font-semibold truncate">
                      {schoolName}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close period change popup"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-sky-200/20 text-sky-100 hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pure Assamese Period Change Message */}
            <div className="px-5 sm:px-7 py-5 sm:py-6">
              <div className="rounded-xl bg-sky-950/45 border border-sky-300/20 px-4 sm:px-6 py-4 sm:py-5">
                <p className="font-tiro text-lg sm:text-2xl leading-[1.75] text-sky-50/95 tracking-normal">
                  {text}
                </p>
              </div>
            </div>

            {/* Footer status + calm audio bars */}
            <div className="px-5 sm:px-7 pb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-sky-200/90 text-xs sm:text-sm font-bold">
                <Volume2 className="w-4 h-4 text-sky-300 shrink-0" />
                <span>
                  {phase === 'chime'
                    ? 'Playing period change bell...'
                    : 'Pure Assamese next-period readiness announcement'}
                </span>
              </div>

              <div className="inline-flex items-end gap-1 h-5" aria-hidden="true">
                {[0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.45].map((h, i) => (
                  <motion.span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-sky-400 to-indigo-200"
                    initial={{ scaleY: h }}
                    animate={
                      !shouldReduceMotion
                        ? { scaleY: [h, 0.2, 1, h * 0.55, h] }
                        : { scaleY: h }
                    }
                    transition={{
                      repeat: Infinity,
                      duration: 0.95 + i * 0.12,
                      ease: 'easeInOut',
                    }}
                    style={{ height: '100%', transformOrigin: 'bottom center' }}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
