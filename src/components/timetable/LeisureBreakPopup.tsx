import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Coffee, Volume2, X, Clock } from 'lucide-react';

interface LeisureBreakPopupProps {
  open: boolean;
  schoolName: string;
  label: string;
  timeRange: string;
  remainingText: string;
  intervalMin: number;
  phase: 'chime' | 'speaking';
  text: string;
  onClose: () => void;
}

export function LeisureBreakPopup({
  open,
  schoolName,
  label,
  timeRange,
  remainingText,
  intervalMin,
  phase,
  text,
  onClose,
}: LeisureBreakPopupProps) {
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

  const badgeText =
    intervalMin === 5
      ? '2× Every 10 Min'
      : `Every ${intervalMin} Min`;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="leisure-break-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26 }}
          onClick={onClose}
          className="fixed inset-0 z-[1005] flex items-center justify-center p-3 sm:p-6 bg-[#03100e]/80 backdrop-blur-md"
        >
          {/* Soft teal/emerald ambient aura */}
          {!shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: [0.95, 1.07, 0.95], opacity: [0.22, 0.34, 0.22] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none fixed w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-emerald-500/35 via-teal-400/25 to-cyan-300/20 blur-[90px]"
            />
          )}

          <motion.div
            key="leisure-break-popup-card"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 20 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-2xl overflow-hidden border border-emerald-300/40 bg-gradient-to-br from-[#06211c]/96 via-[#051a18]/98 to-[#041112]/98 shadow-[0_24px_80px_rgba(16,185,129,0.22)] text-emerald-50"
          >
            {/* Luminous top bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-200 to-cyan-400" />

            {/* Header */}
            <div className="px-5 sm:px-7 pt-5 pb-3 flex items-start justify-between gap-4 border-b border-emerald-300/15">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-[0_0_24px_rgba(52,211,153,0.4)] shrink-0">
                  <Coffee className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-950" strokeWidth={2.4} />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] text-emerald-300">
                      {label || 'Leisure Break'}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded bg-emerald-400/20 text-emerald-100 border border-emerald-300/35">
                      {badgeText}
                    </span>
                    {remainingText && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-black px-2 py-0.5 rounded bg-teal-950/90 text-teal-200 border border-teal-400/30 tabular-nums">
                        <Clock className="w-3 h-3" />
                        Ends in {remainingText}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate mt-0.5 font-tiro">
                    জিৰণিৰ সময় · নিৰাপত্তা ঘোষণা
                  </h2>
                  {(schoolName || timeRange) && (
                    <p className="text-xs text-emerald-200/80 font-semibold truncate">
                      {schoolName}
                      {schoolName && timeRange ? ' · ' : ''}
                      {timeRange}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close leisure break popup"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-emerald-200/20 text-emerald-100 hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pure Assamese Leisure Safety Message */}
            <div className="px-5 sm:px-7 py-5 sm:py-6">
              <div className="rounded-xl bg-emerald-950/45 border border-emerald-300/20 px-4 sm:px-6 py-4 sm:py-5">
                <p className="font-tiro text-lg sm:text-2xl leading-[1.75] text-emerald-50/95 tracking-normal">
                  {text}
                </p>
              </div>
            </div>

            {/* Footer status + calm audio bars */}
            <div className="px-5 sm:px-7 pb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-emerald-200/90 text-xs sm:text-sm font-bold">
                <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {phase === 'chime'
                    ? 'Playing break bell chime...'
                    : 'Pure Assamese leisure supervision announcement in progress'}
                </span>
              </div>

              <div className="inline-flex items-end gap-1 h-5" aria-hidden="true">
                {[0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.45].map((h, i) => (
                  <motion.span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-emerald-400 to-cyan-200"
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
