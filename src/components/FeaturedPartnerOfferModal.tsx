import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Sparkles } from 'lucide-react';
import { MONETAG_AD_URL } from '../constants';

interface FeaturedPartnerOfferModalProps {
  open: boolean;
  sponsorUrl?: string;
  claimLabel: string;
  readyHeadline?: string;
  initialVisited?: boolean;
  countdownSeconds?: number;
  autoClaimOnComplete?: boolean;
  onClaim: () => Promise<void> | void;
  onCancel?: () => void;
}

export const FeaturedPartnerOfferModal: React.FC<FeaturedPartnerOfferModalProps> = ({
  open,
  claimLabel,
  readyHeadline,
  initialVisited = false,
  countdownSeconds = 10,
  autoClaimOnComplete = false,
  onClaim,
  onCancel,
}) => {
  const safeCountdownSeconds = Math.max(3, Math.round(countdownSeconds || 10));

  const [submitting, setSubmitting] = useState(false);
  const [adStarted, setAdStarted] = useState(false);
  const [isCountingAway, setIsCountingAway] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(safeCountdownSeconds);
  const [adProgress, setAdProgress] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [earlyReturnWarning, setEarlyReturnWarning] = useState<string | null>(null);

  const isCompleteRef = useRef(false);
  const adStartedRef = useRef(false);
  const externalTabModeRef = useRef(false);
  const clickedAtRef = useRef<number | null>(null);
  const accumulatedAwayMsRef = useRef<number>(0);
  const accumulatedVisibleMsRef = useRef<number>(0);
  const awayStartedAtRef = useRef<number | null>(null);
  const lastVisibleTickRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoClaimTriggeredRef = useRef(false);
  const onClaimRef = useRef(onClaim);

  useEffect(() => {
    onClaimRef.current = onClaim;
  }, [onClaim]);

  const stopTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetTrackingRefs = useCallback(() => {
    isCompleteRef.current = false;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    clickedAtRef.current = null;
    accumulatedAwayMsRef.current = 0;
    accumulatedVisibleMsRef.current = 0;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
  }, []);

  const triggerClaim = useCallback(async () => {
    if (autoClaimTriggeredRef.current) return;
    autoClaimTriggeredRef.current = true;
    setSubmitting(true);
    try {
      await onClaimRef.current();
    } catch {
      autoClaimTriggeredRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      autoClaimTriggeredRef.current = false;
      setSubmitting(false);
      resetTrackingRefs();
      isCompleteRef.current = initialVisited;
      accumulatedAwayMsRef.current = initialVisited ? safeCountdownSeconds * 1000 : 0;
      const hiddenNow = !initialVisited && typeof document !== 'undefined' && document.hidden;
      if (hiddenNow) {
        awayStartedAtRef.current = Date.now();
        externalTabModeRef.current = true;
      }
      setAdStarted(hiddenNow);
      setIsCountingAway(hiddenNow);
      setSecondsLeft(initialVisited ? 0 : safeCountdownSeconds);
      setAdProgress(initialVisited ? 100 : 0);
      setIsComplete(initialVisited);
      setEarlyReturnWarning(null);
    } else {
      stopTimers();
      resetTrackingRefs();
      setAdStarted(false);
      setIsCountingAway(false);
      setEarlyReturnWarning(null);
      setSubmitting(false);
    }
    return () => {
      stopTimers();
    };
  }, [open, initialVisited, safeCountdownSeconds, stopTimers, resetTrackingRefs]);

  useEffect(() => {
    if (!open || isComplete) return;

    const totalMs = safeCountdownSeconds * 1000;

    const completeOffer = () => {
      if (isCompleteRef.current) return;
      isCompleteRef.current = true;
      awayStartedAtRef.current = null;
      lastVisibleTickRef.current = null;
      stopTimers();
      setIsCountingAway(false);
      setAdProgress(100);
      setSecondsLeft(0);
      setEarlyReturnWarning(null);
      setIsComplete(true);
      if (autoClaimOnComplete) {
        void triggerClaim();
      }
    };

    const tickProgress = () => {
      if (isCompleteRef.current || typeof document === 'undefined') return;

      if (document.hidden && awayStartedAtRef.current !== null) {
        const totalAwayMs =
          accumulatedAwayMsRef.current +
          accumulatedVisibleMsRef.current +
          Math.max(0, Date.now() - awayStartedAtRef.current);
        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        setSecondsLeft(Math.max(0, safeCountdownSeconds - elapsedSeconds));
        setAdProgress(Math.min(100, Math.max(0, (totalAwayMs / totalMs) * 100)));
        return;
      }

      if (!adStartedRef.current || document.visibilityState !== 'visible') {
        lastVisibleTickRef.current = null;
        return;
      }

      // If user left to external tab and returned early, stay paused until they tap Resume / Visit again.
      if (externalTabModeRef.current) {
        return;
      }

      const now = Date.now();
      if (lastVisibleTickRef.current === null) {
        lastVisibleTickRef.current = now;
        return;
      }

      const delta = Math.min(500, Math.max(0, now - lastVisibleTickRef.current));
      lastVisibleTickRef.current = now;
      accumulatedVisibleMsRef.current += delta;

      const totalElapsedMs = accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current;
      const elapsedSeconds = Math.floor(totalElapsedMs / 1000);
      setSecondsLeft(Math.max(0, safeCountdownSeconds - elapsedSeconds));
      setAdProgress(Math.min(100, Math.max(0, (totalElapsedMs / totalMs) * 100)));

      if (totalElapsedMs >= totalMs) {
        completeOffer();
      }
    };

    const handleVisibilityChange = () => {
      if (isCompleteRef.current || typeof document === 'undefined') return;
      const now = Date.now();

      if (document.hidden) {
        lastVisibleTickRef.current = null;
        if (clickedAtRef.current !== null && now - clickedAtRef.current <= 2000) {
          externalTabModeRef.current = true;
        }
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        setIsCountingAway(true);
        setEarlyReturnWarning(null);
        tickProgress();
        return;
      }

      // User returned to our app (document.hidden === false)
      setIsCountingAway(false);

      if (awayStartedAtRef.current === null) {
        return;
      }

      const sessionAwayMs = Math.max(0, now - awayStartedAtRef.current);
      awayStartedAtRef.current = null;
      accumulatedAwayMsRef.current += sessionAwayMs;

      const totalMsElapsed = accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current;
      if (totalMsElapsed >= totalMs) {
        completeOffer();
        return;
      }

      const elapsedSeconds = Math.floor(totalMsElapsed / 1000);
      const remainingSeconds = Math.max(1, safeCountdownSeconds - elapsedSeconds);
      setSecondsLeft(remainingSeconds);
      setAdProgress(Math.min(99, Math.max(0, (totalMsElapsed / totalMs) * 100)));
      setEarlyReturnWarning(
        `Returned early — tap below to finish ${remainingSeconds}s more or cancel cleanly.`
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    timerRef.current = window.setInterval(tickProgress, 200);

    return () => {
      stopTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, isComplete, safeCountdownSeconds, autoClaimOnComplete, stopTimers, triggerClaim]);

  if (!open) return null;

  const activeMonetagUrl = MONETAG_AD_URL;
  const topBarMessage = isComplete
    ? readyHeadline || `Sponsor Ad • Ready! ${claimLabel} Unlocked`
    : earlyReturnWarning
      ? `Paused (${secondsLeft}s left)`
      : isCountingAway
        ? `Sponsor Ad (${secondsLeft}s left)...`
        : adStarted
          ? `Verifying Sponsor (${secondsLeft}s)...`
          : `Sponsor Ad (${secondsLeft}s required)`;

  const handleVisitSponsorClick = () => {
    if (isCompleteRef.current) return;
    // If resuming after early return, allow smooth visible fallback so user is never stuck
    if (earlyReturnWarning) {
      externalTabModeRef.current = false;
    }
    adStartedRef.current = true;
    clickedAtRef.current = Date.now();
    lastVisibleTickRef.current = Date.now();
    setAdStarted(true);
    setEarlyReturnWarning(null);
  };

  const handleClaimClick = async () => {
    if (!isComplete || submitting) return;
    await triggerClaim();
  };

  const handleCancelClean = () => {
    stopTimers();
    resetTrackingRefs();
    setAdStarted(false);
    setIsCountingAway(false);
    setEarlyReturnWarning(null);
    onCancel?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isComplete ? claimLabel : 'Featured Partner Offer'}
      className="fixed inset-0 z-[2147483600] bg-[#09090b] flex flex-col w-full h-[100dvh] overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* 1) Top Status Bar with Sponsor Countdown, Progress Bar, and Claim / Cancel Pill */}
      <header className="shrink-0 w-full bg-[#12100B] border-b border-[#D4AF37]/40 shadow-[0_6px_28px_rgba(0,0,0,0.8)]">
        <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#FCE7A2]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isComplete
                  ? 'bg-emerald-400'
                  : earlyReturnWarning
                    ? 'bg-rose-400'
                    : isCountingAway || adStarted
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-amber-400'
              }`}
            />
            <span className="truncate font-mono-num">{topBarMessage}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isComplete ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleClaimClick()}
                className="min-h-[34px] px-3 rounded-full font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gradient-to-r from-emerald-400 via-green-400 to-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.55)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition-all"
              >
                <span>{submitting ? 'Claiming...' : `✓ ${claimLabel}`}</span>
              </button>
            ) : (
              <>
                <span className="min-h-[32px] px-2.5 rounded-full bg-white/[0.06] border border-white/15 text-zinc-200 font-mono-num text-xs font-extrabold inline-flex items-center">
                  {`🔒 ${secondsLeft}s`}
                </span>
                {onCancel && !submitting && (
                  <button
                    type="button"
                    onClick={handleCancelClean}
                    aria-label="Close sponsor offer"
                    className="min-h-[32px] px-2.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center cursor-pointer transition"
                  >
                    ✕
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="h-1.5 w-full bg-black/80 overflow-hidden">
          <div
            className={`h-full will-change-[width] transition-[width] duration-150 ease-linear ${
              isComplete
                ? 'bg-gradient-to-r from-emerald-400 via-green-400 to-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.85)]'
                : 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 shadow-[0_0_12px_rgba(251,191,36,0.9)]'
            }`}
            style={{ width: `${isComplete ? 100 : Math.min(100, Math.max(0, adProgress))}%` }}
          />
        </div>
      </header>

      {/* 2) Dark-and-Gold Featured Sponsor Spotlight Card centered below top bar */}
      <div className="flex-1 w-full bg-[#09090b] relative overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(212,175,55,0.18),transparent_68%)]"
        />

        <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/50 shadow-[0_0_75px_rgba(212,175,55,0.28)] ring-1 ring-inset ring-[#FCE7A2]/15 p-5 sm:p-8 text-center space-y-4 overflow-hidden my-auto">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[radial-gradient(circle,rgba(252,231,162,0.28),transparent_70%)] blur-2xl"
          />

          <div className="relative inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#FCE7A2]">
            <Sparkles className="w-3.5 h-3.5 text-[#FCE7A2]" />
            <span>FEATURED SPONSOR SPOTLIGHT</span>
          </div>

          <div className="relative space-y-2">
            <h3 className="text-xl sm:text-3xl font-display font-extrabold tracking-tight bg-gradient-to-r from-[#FFF7D6] via-[#F3D37A] to-[#D4AF37] bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(251,191,36,0.45)]">
              Featured Partner Offer
            </h3>
            <p className="text-xs sm:text-sm text-[#D6CEBF] leading-relaxed max-w-sm mx-auto">
              {`Tap below to open today's Monetag sponsor (${safeCountdownSeconds}s) and unlock your reward automatically.`}
            </p>
          </div>

          {earlyReturnWarning && !isComplete && (
            <div
              role="alert"
              className="relative rounded-2xl bg-rose-950/80 border border-rose-400/65 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-center gap-2 text-left shadow-[0_0_20px_rgba(244,63,94,0.25)]"
            >
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{earlyReturnWarning}</span>
            </div>
          )}

          <div className="relative pt-1">
            <a
              href={activeMonetagUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleVisitSponsorClick}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-gradient-to-r from-[#FCE7A2] via-[#E8C96D] to-[#D4AF37] text-[#181307] font-extrabold text-sm sm:text-base shadow-[0_0_32px_rgba(212,175,55,0.5)] hover:brightness-105 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {earlyReturnWarning && !isComplete
                  ? `Resume Sponsor (${secondsLeft}s left) ↗`
                  : 'Visit Sponsor Page ↗'}
              </span>
            </a>
          </div>

          <p className="relative text-[11px] font-mono-num font-semibold text-[#A69F91]">
            {isComplete
              ? autoClaimOnComplete
                ? 'Crediting reward...'
                : `Reward ready — tap ✓ ${claimLabel} at the top right!`
              : earlyReturnWarning
                ? `Paused — tap Resume above for ${secondsLeft}s more`
                : isCountingAway || adStarted
                  ? `Sponsor active · ${secondsLeft}s remaining...`
                  : `Tap above to begin (${secondsLeft}s)`}
          </p>

          {onCancel && !isComplete && !submitting && (
            <button
              type="button"
              onClick={handleCancelClean}
              className="relative inline-block text-xs font-medium text-zinc-400 hover:text-zinc-200 underline underline-offset-4 transition-colors cursor-pointer"
            >
              Cancel (No Reward)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
