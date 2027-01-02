import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sun, Volume2, X } from 'lucide-react';

interface MorningAssemblyPopupProps {
  open: boolean;
  schoolName: string;
  assemblyTime: string;
  phase: 'chime' | 'speaking';
  text: string;
  onClose: () => void;
}

export function MorningAssemblyPopup({
  open,
  schoolName,
  assemblyTime,
  phase,
  text,
  onClose,
}: MorningAssemblyPopupProps) {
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
          key="morning-assembly-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={onClose}
          className="fixed inset-0 z-[1010] flex items-center justify-center p-3 sm:p-6 bg-[#070503]/82 backdrop-blur-md"
        >
          {/* Warm sunrise aura behind the card */}
          {!shouldReduceMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.75, opacity: 0 }}
              animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.22, 0.36, 0.22] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none fixed w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-amber-500/40 via-orange-400/25 to-yellow-200/20 blur-[90px]"
            />
          )}

          <motion.div
            key="morning-assembly-popup-card"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 20 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 14 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-2xl overflow-hidden border border-amber-300/40 bg-gradient-to-br from-[#1f1306]/96 via-[#160e05]/98 to-[#0d0a06]/98 shadow-[0_24px_80px_rgba(245,158,11,0.22)] text-amber-50"
          >
            {/* Luminous sunrise top bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-yellow-200 to-orange-500" />

            {/* Header */}
            <div className="px-5 sm:px-7 pt-5 pb-3 flex items-start justify-between gap-4 border-b border-amber-300/15">
              <div className="flex items-center gap-3.5 min-w-0">
                <motion.div
                  animate={
                    !shouldReduceMotion
                      ? { rotate: [0, 360] }
                      : undefined
                  }
                  transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-[0_0_24px_rgba(251,191,36,0.45)] shrink-0"
                >
                  <Sun className="w-7 h-7 sm:w-8 sm:h-8 text-amber-950" strokeWidth={2.4} />
                </motion.div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
                      Morning Prayer Assembly
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-300/35">
                      Once Daily · {assemblyTime || '08:45'}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white truncate mt-0.5 font-tiro">
                    পুৱাৰ প্ৰাৰ্থনা সভা
                  </h2>
                  {schoolName && (
                    <p className="text-xs text-amber-200/80 font-semibold truncate">
                      {schoolName}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close morning assembly popup"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-amber-200/20 text-amber-100 hover:text-white transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pure Assamese Prayer Announcement Text */}
            <div className="px-5 sm:px-7 py-5 sm:py-6">
              <div className="rounded-xl bg-amber-950/45 border border-amber-300/20 px-4 sm:px-6 py-4 sm:py-5">
                <p className="font-tiro text-lg sm:text-2xl leading-[1.75] text-amber-50/95 tracking-normal">
                  {text}
                </p>
              </div>
            </div>

            {/* Footer status + calm audio bars */}
            <div className="px-5 sm:px-7 pb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-amber-200/90 text-xs sm:text-sm font-bold">
                <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {phase === 'chime'
                    ? 'Playing assembly chime...'
                    : 'Pure Assamese prayer announcement in progress'}
                </span>
              </div>

              <div className="inline-flex items-end gap-1 h-5" aria-hidden="true">
                {[0.4, 0.85, 0.6, 1, 0.5, 0.9, 0.45].map((h, i) => (
                  <motion.span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-orange-400 to-yellow-200"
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
