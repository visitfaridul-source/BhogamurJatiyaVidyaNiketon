import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BellRing, Sunset, Volume2, X } from 'lucide-react';

interface DismissalPopupProps {
  open: boolean;
  schoolName: string;
  timeLabel: string;
  phase: 'chime' | 'speaking';
  callNumber?: number;
  totalCalls?: number;
  text: string;
  onClose: () => void;
}

export function DismissalPopup({
  open,
  schoolName,
  timeLabel,
  phase,
  callNumber = 1,
  totalCalls = 1,
  text,
  onClose,
}: DismissalPopupProps) {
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
          key="school-dismissal-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={onClose}
          className="fixed inset-0 z-[1012] flex items-center justify-center p-3 sm:p-6 bg-[#0d0618]/84 backdrop-blur-md"
        >
          {/* Warm dusk/sunset ambient aura */}
          {!shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: [0.95, 1.07, 0.95], opacity: [0.22, 0.35, 0.22] }}
              transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none fixed w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-rose-500/35 via-purple-500/25 to-indigo-400/25 blur-[90px]"
            />
          )}

          <motion.div
            key="school-dismissal-popup-card"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 20 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-2xl overflow-hidden border border-rose-300/40 bg-gradient-to-br from-[#23102b]/96 via-[#170c26]/98 to-[#0c0a1d]/98 shadow-[0_24px_80px_rgba(244,63,94,0.22)] text-rose-50"
          >
            {/* Dusk gradient top bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-indigo-400 via-purple-400 to-rose-400" />

            {/* Header */}
            <div className="px-5 sm:px-7 pt-5 pb-3 flex items-start justify-between gap-4 border-b border-rose-300/15">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-rose-400 via-fuchsia-500 to-indigo-500 flex items-center justify-center shadow-[0_0_24px_rgba(244,63,94,0.4)] shrink-0">
                  <Sunset className="w-7 h-7 sm:w-8 sm:h-8 text-white" strokeWidth={2.2} />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] text-rose-300">
                      School Dismissal
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded bg-rose-400/20 text-rose-100 border border-rose-300/35">
                      <BellRing className="w-3 h-3" />
                      {timeLabel || 'Closing'}
                    </span>
                    {totalCalls > 1 && (
                      <span className="text-[10px] font-black uppercase tracking-[0.12em] px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-100 border border-indigo-300/35">
                        Call {callNumber}/{totalCalls}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate mt-0.5 font-tiro">
                    বিদ্যালয় ছুটিৰ ঘোষণা
                  </h2>
                  {schoolName && (
                    <p className="text-xs text-rose-200/80 font-semibold truncate">
                      {schoolName}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close school dismissal popup"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-rose-200/20 text-rose-100 hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pure Assamese Dismissal Announcement Text */}
            <div className="px-5 sm:px-7 py-5 sm:py-6">
              <div className="rounded-xl bg-indigo-950/45 border border-rose-300/20 px-4 sm:px-6 py-4 sm:py-5">
                <p className="font-tiro text-lg sm:text-2xl leading-[1.75] text-rose-50/95 tracking-normal">
                  {text}
                </p>
              </div>
            </div>

            {/* Footer status + calm audio bars */}
            <div className="px-5 sm:px-7 pb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-rose-200/90 text-xs sm:text-sm font-bold">
                <Volume2 className="w-4 h-4 text-rose-300 shrink-0" />
                <span>
                  {phase === 'chime'
                    ? 'Playing dismissal bell chime...'
                    : 'Pure Assamese safe dismissal announcement in progress'}
                </span>
              </div>

              <div className="inline-flex items-end gap-1 h-5" aria-hidden="true">
                {[0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.45].map((h, i) => (
                  <motion.span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-indigo-400 via-purple-300 to-rose-200"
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
