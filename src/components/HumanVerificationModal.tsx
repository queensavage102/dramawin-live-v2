import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Fingerprint, ShieldCheck, X } from 'lucide-react';

export const HUMAN_VERIFIED_STORAGE_KEY = 'dramawin_v2_verified';
const LEGACY_HUMAN_VERIFIED_STORAGE_KEY = 'dramawin_human_verified';
const OLD_LEGACY_KEY = 'isHumanVerified';
const HOLD_DURATION_MS = 2000;

export function getIsHumanVerified(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return (
      window.localStorage.getItem(HUMAN_VERIFIED_STORAGE_KEY) === 'true' ||
      window.localStorage.getItem(LEGACY_HUMAN_VERIFIED_STORAGE_KEY) === 'true' ||
      window.localStorage.getItem(OLD_LEGACY_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function markHumanVerified(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(HUMAN_VERIFIED_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function resetHumanVerified(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(HUMAN_VERIFIED_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_HUMAN_VERIFIED_STORAGE_KEY);
    window.localStorage.removeItem(OLD_LEGACY_KEY);
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

interface HumanVerificationModalProps {
  open: boolean;
  contextLabel?: string;
  fullScreenGate?: boolean;
  onVerified: () => void;
  onCancel?: () => void;
}

export const HumanVerificationModal: React.FC<HumanVerificationModalProps> = ({
  open,
  contextLabel,
  fullScreenGate = false,
  onVerified,
  onCancel,
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [verified, setVerified] = useState(false);
  const [releasedEarly, setReleasedEarly] = useState(false);

  const holdStartMsRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const completeTimeoutRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const onVerifiedRef = useRef(onVerified);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  const clearAnimations = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (completeTimeoutRef.current !== null) {
      window.clearTimeout(completeTimeoutRef.current);
      completeTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      clearAnimations();
      holdStartMsRef.current = null;
      completedRef.current = false;
      setHolding(false);
      setProgress(0);
      setVerified(false);
      setReleasedEarly(false);
      return;
    }

    clearAnimations();
    holdStartMsRef.current = null;
    completedRef.current = false;
    setHolding(false);
    setProgress(0);
    setVerified(false);
    setReleasedEarly(false);

    return () => {
      clearAnimations();
    };
  }, [open, clearAnimations]);

  const finishVerification = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    holdStartMsRef.current = null;
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    markHumanVerified();
    setHolding(false);
    setProgress(100);
    setReleasedEarly(false);
    setVerified(true);

    completeTimeoutRef.current = window.setTimeout(() => {
      onVerifiedRef.current();
    }, 550);
  }, []);

  const stopHoldEarly = useCallback(() => {
    if (completedRef.current || holdStartMsRef.current === null) return;
    holdStartMsRef.current = null;
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setHolding(false);
    setProgress(0);
    setReleasedEarly(true);
  }, []);

  const startHold = useCallback(() => {
    if (!open || completedRef.current || holdStartMsRef.current !== null) return;
    setReleasedEarly(false);
    setHolding(true);
    holdStartMsRef.current = Date.now();

    const step = () => {
      if (completedRef.current || holdStartMsRef.current === null) return;
      const elapsedMs = Math.max(0, Date.now() - holdStartMsRef.current);
      const pct = Math.min(100, (elapsedMs / HOLD_DURATION_MS) * 100);
      setProgress(pct);

      if (elapsedMs >= HOLD_DURATION_MS) {
        finishVerification();
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(step);
    };

    rafIdRef.current = window.requestAnimationFrame(step);
  }, [open, finishVerification]);

  useEffect(() => {
    if (!open || !holding) return;

    const handleGlobalRelease = () => {
      stopHoldEarly();
    };

    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('pointercancel', handleGlobalRelease);
    window.addEventListener('blur', handleGlobalRelease);

    return () => {
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('pointercancel', handleGlobalRelease);
      window.removeEventListener('blur', handleGlobalRelease);
    };
  }, [open, holding, stopHoldEarly]);

  if (!open) return null;

  const remainingSeconds = Math.max(
    0.1,
    (HOLD_DURATION_MS * (1 - progress / 100)) / 1000
  ).toFixed(1);

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - ((verified ? 100 : progress) / 100) * ringCircumference;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-human-check-title"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-[#02040A]"
      onClick={() => {
        if (!fullScreenGate && !verified && !holding) {
          onCancel?.();
        }
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(124,58,237,0.28),transparent_65%)]"
      />

      <div
        className="relative w-full max-w-sm rounded-3xl bg-[#090E1C] border-2 border-violet-500 p-5 sm:p-6 text-center space-y-4 shadow-[0_25px_70px_rgba(0,0,0,0.95),0_0_45px_rgba(124,58,237,0.45)] ring-1 ring-inset ring-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {!fullScreenGate && !verified && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close Quick Human Check"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg bg-slate-900/80 hover:bg-slate-800/80 border border-slate-700/70 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Top Security Badge matching Boost screen style */}
        <div
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-[11px] font-bold uppercase tracking-wider transition-colors ${
            verified
              ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#10B981]'
              : 'bg-[#7C3AED]/20 border-violet-400/60 text-violet-200'
          }`}
        >
          <ShieldCheck
            className={`w-3.5 h-3.5 ${verified ? 'text-[#10B981]' : 'text-violet-300'}`}
          />
          <span>{verified ? 'Verified Human' : 'Security Check'}</span>
        </div>

        {/* Central Interactive Electric Violet Progress Ring + Emblem */}
        <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
          <svg
            viewBox="0 0 88 88"
            className="w-24 h-24 -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="44"
              cy="44"
              r={ringRadius}
              fill="none"
              stroke="rgba(124, 58, 237, 0.25)"
              strokeWidth="5"
            />
            <circle
              cx="44"
              cy="44"
              r={ringRadius}
              fill="none"
              stroke={verified ? '#10B981' : '#00D4FF'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              className="transition-colors duration-200 shadow-[0_0_12px_rgba(0,212,255,0.75)]"
            />
          </svg>

          <div
            className={`absolute w-16 h-16 rounded-2xl border flex items-center justify-center transition-all duration-300 ${
              verified
                ? 'bg-[#10B981]/25 border-[#10B981] text-[#10B981] shadow-[0_0_32px_rgba(16,185,129,0.5)] scale-105'
                : holding
                  ? 'bg-violet-600/40 border-[#00D4FF] text-white shadow-[0_0_32px_rgba(0,212,255,0.65)] scale-105'
                  : 'bg-violet-950/50 border-violet-400/50 text-violet-200 shadow-[0_0_24px_rgba(124,58,237,0.3)]'
            }`}
          >
            {verified ? (
              <CheckCircle2 className="w-8 h-8" />
            ) : (
              <Fingerprint className={`w-8 h-8 ${holding ? 'animate-pulse text-[#00D4FF]' : ''}`} />
            )}
          </div>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-1.5">
          <h2
            id="quick-human-check-title"
            className="text-lg sm:text-xl font-display font-bold text-white tracking-tight"
          >
            Quick Human Check
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {verified
              ? 'Verified! Entering Drama Win now...'
              : contextLabel
                ? `Verify once on this device to continue to ${contextLabel}.`
                : 'Quick one-time check on this device before entering the Home feed.'}
          </p>
        </div>

        {/* Raised 3D Glowing Violet Button */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={verified}
            onPointerDown={(e) => {
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              try {
                e.currentTarget.setPointerCapture?.(e.pointerId);
              } catch {
                // Ignore if pointer capture is unsupported
              }
              startHold();
            }}
            onPointerUp={stopHoldEarly}
            onPointerCancel={stopHoldEarly}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                startHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                stopHoldEarly();
              }
            }}
            aria-label="Press and hold for 2 seconds to verify"
            className={`relative w-full min-h-[58px] px-4 rounded-2xl border overflow-hidden select-none touch-none transition-all cursor-pointer flex items-center justify-center gap-2 text-xs sm:text-sm font-black ${
              verified
                ? 'bg-[#10B981]/25 border-[#10B981] text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] cursor-default'
                : holding
                  ? 'bg-gradient-to-r from-violet-700 via-indigo-700 to-violet-800 border-[#00D4FF] text-white shadow-[0_0_35px_rgba(0,212,255,0.7),0_8px_25px_rgba(124,58,237,0.6)] scale-[0.98]'
                  : 'bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 border-violet-300/80 text-white shadow-[0_8px_30px_rgba(124,58,237,0.65),0_0_20px_rgba(0,212,255,0.3)]'
            }`}
          >
            {/* Dynamic Hold Progress Fill */}
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 transition-colors duration-150 ${
                verified
                  ? 'bg-[#10B981]'
                  : 'bg-gradient-to-r from-[#00D4FF]/40 to-[#7C3AED]/60'
              }`}
              style={{ width: `${verified ? 100 : progress}%` }}
            />

            <span className="relative z-10 inline-flex items-center justify-center gap-2">
              {verified ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
                  <span>Verified! Entering App...</span>
                </>
              ) : holding ? (
                <>
                  <Fingerprint className="w-4 h-4 text-[#00D4FF] animate-pulse shrink-0" />
                  <span className="font-mono-num tracking-wide">
                    Keep Holding... {remainingSeconds}s
                  </span>
                </>
              ) : (
                <>
                  <Fingerprint className="w-4 h-4 text-[#00D4FF] shrink-0" />
                  <span className="tracking-wide">Press &amp; Hold for 2 Seconds to Verify</span>
                </>
              )}
            </span>
          </button>

          {releasedEarly && !verified && (
            <p role="status" className="text-[11px] font-medium text-violet-300">
              Released too soon — hold continuously for 2 seconds.
            </p>
          )}
        </div>

        {/* Footer Security Note matching Boost screen badge */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span>One-time device check • Saved automatically</span>
        </div>
      </div>
    </div>
  );
};
