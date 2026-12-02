import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Sparkles } from 'lucide-react';
import { resolveSponsorLink } from '../constants';

const RETURNED_EARLY_WARNING =
  'Returned too early! Tap Visit Sponsor Page and stay for the full countdown to unlock.';

function isUserAwayFromApp(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState === 'hidden') return true;
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) return true;
  return false;
}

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
  sponsorUrl,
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
  const [hasVisitedSponsor, setHasVisitedSponsor] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(safeCountdownSeconds);
  const [adProgress, setAdProgress] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [returnedTooEarly, setReturnedTooEarly] = useState(false);

  const hasVisitedSponsorRef = useRef(false);
  const isCompleteRef = useRef(false);
  const clickedAtRef = useRef<number>(0);
  const awayStartedAtRef = useRef<number | null>(null);
  const everLeftAppRef = useRef<boolean>(false);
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

  const resetToInitialLocked = useCallback(
    (showEarlyWarning: boolean) => {
      hasVisitedSponsorRef.current = false;
      awayStartedAtRef.current = null;
      everLeftAppRef.current = false;
      clickedAtRef.current = 0;
      setHasVisitedSponsor(false);
      setSecondsLeft(safeCountdownSeconds);
      setAdProgress(0);
      setReturnedTooEarly(showEarlyWarning);
    },
    [safeCountdownSeconds]
  );

  useEffect(() => {
    if (open) {
      autoClaimTriggeredRef.current = false;
      setSubmitting(false);
      hasVisitedSponsorRef.current = initialVisited;
      isCompleteRef.current = initialVisited;
      awayStartedAtRef.current = null;
      everLeftAppRef.current = initialVisited;
      clickedAtRef.current = 0;
      setHasVisitedSponsor(initialVisited);
      setSecondsLeft(initialVisited ? 0 : safeCountdownSeconds);
      setAdProgress(initialVisited ? 100 : 0);
      setIsComplete(initialVisited);
      setReturnedTooEarly(false);
    } else {
      stopTimers();
      hasVisitedSponsorRef.current = false;
      isCompleteRef.current = false;
      awayStartedAtRef.current = null;
      everLeftAppRef.current = false;
      clickedAtRef.current = 0;
    }
  }, [open, initialVisited, safeCountdownSeconds, stopTimers]);

  useEffect(() => {
    if (!open || isComplete) return;

    const totalMs = safeCountdownSeconds * 1000;

    const completeOffer = () => {
      if (isCompleteRef.current) return;
      isCompleteRef.current = true;
      hasVisitedSponsorRef.current = false;
      stopTimers();
      setAdProgress(100);
      setSecondsLeft(0);
      setReturnedTooEarly(false);
      setIsComplete(true);
      if (autoClaimOnComplete) {
        void triggerClaim();
      }
    };

    const evaluateCountdown = () => {
      if (!hasVisitedSponsorRef.current || isCompleteRef.current) return;

      const now = Date.now();
      const awayNow = isUserAwayFromApp();

      if (awayNow) {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        everLeftAppRef.current = true;

        const awayElapsedMs = Math.max(0, now - awayStartedAtRef.current);
        const pct = Math.min(100, Math.max(0, (awayElapsedMs / totalMs) * 100));
        const remaining = Math.max(0, Math.ceil((totalMs - awayElapsedMs) / 1000));

        setAdProgress(pct);
        setSecondsLeft(remaining);

        if (awayElapsedMs >= totalMs) {
          completeOffer();
        }
        return;
      }

      // User is visible and focused back inside the app.
      // Give a brief grace window immediately after clicking the external sponsor link.
      const sinceClickMs = now - clickedAtRef.current;
      const inLaunchGrace = !everLeftAppRef.current && sinceClickMs < 1200;
      if (inLaunchGrace || (everLeftAppRef.current && sinceClickMs < 450)) {
        return;
      }

      const awayElapsedMs =
        awayStartedAtRef.current !== null ? Math.max(0, now - awayStartedAtRef.current) : 0;

      if (awayElapsedMs >= totalMs) {
        completeOffer();
        return;
      }

      // Returned before full countdown elapsed away -> pause/reset immediately and show warning.
      resetToInitialLocked(true);
    };

    const handleVisibilityChange = () => {
      if (!hasVisitedSponsorRef.current || isCompleteRef.current) return;
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        everLeftAppRef.current = true;
      }
      evaluateCountdown();
    };

    const handleWindowBlur = () => {
      if (!hasVisitedSponsorRef.current || isCompleteRef.current) return;
      if (awayStartedAtRef.current === null) {
        awayStartedAtRef.current = Date.now();
      }
      everLeftAppRef.current = true;
    };

    const handleWindowFocus = () => {
      evaluateCountdown();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    timerRef.current = window.setInterval(evaluateCountdown, 150);

    return () => {
      stopTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [open, isComplete, safeCountdownSeconds, autoClaimOnComplete, stopTimers, triggerClaim, resetToInitialLocked]);

  if (!open) return null;

  const activeMonetagUrl = resolveSponsorLink(sponsorUrl);
  const topBarMessage = isComplete
    ? readyHeadline || `Sponsor Ad • Ready! ${claimLabel} Unlocked`
    : returnedTooEarly
      ? `Returned too early — stay ${safeCountdownSeconds}s on sponsor page`
      : hasVisitedSponsor
        ? `Sponsor Countdown (${secondsLeft}s left)...`
        : `Sponsor Countdown (${secondsLeft}s left)...`;

  const handleVisitSponsorClick = () => {
    const now = Date.now();
    const awayNow = isUserAwayFromApp();
    clickedAtRef.current = now;
    awayStartedAtRef.current = awayNow ? now : null;
    everLeftAppRef.current = awayNow;
    hasVisitedSponsorRef.current = true;
    setReturnedTooEarly(false);
    setSecondsLeft(safeCountdownSeconds);
    setAdProgress(0);
    setHasVisitedSponsor(true);
  };

  const handleClaimClick = async () => {
    if (!isComplete || submitting) return;
    await triggerClaim();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isComplete ? claimLabel : 'Featured Partner Offer'}
      className="fixed inset-0 z-[2147483600] bg-[#09090b] flex flex-col w-full h-full overflow-hidden"
    >
      {/* 1) Top Status Bar with Sponsor Countdown, Progress Bar, and Locked Pill / Claim Button */}
      <header className="shrink-0 w-full bg-[#12100B] border-b border-[#D4AF37]/40 shadow-[0_6px_28px_rgba(0,0,0,0.8)]">
        <div className="px-3 sm:px-5 py-2 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#FCE7A2]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isComplete
                  ? 'bg-emerald-400'
                  : returnedTooEarly
                    ? 'bg-rose-400'
                    : 'bg-amber-400'
              }`}
            />
            <span className="truncate font-mono-num">{topBarMessage}</span>
          </div>

          <button
            type="button"
            disabled={!isComplete || submitting}
            onClick={() => void handleClaimClick()}
            className={`shrink-0 min-h-[36px] px-3.5 rounded-full font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all ${
              isComplete
                ? 'bg-gradient-to-r from-emerald-400 via-green-400 to-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.55)] hover:brightness-105 active:scale-[0.98] cursor-pointer'
                : 'bg-white/[0.06] border border-white/15 text-zinc-300 cursor-not-allowed'
            }`}
          >
            {isComplete ? (
              <span>{submitting ? 'Claiming...' : `✕ ${claimLabel}`}</span>
            ) : (
              <span className="font-mono-num">{`🔒 ${secondsLeft}s`}</span>
            )}
          </button>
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

        <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/50 shadow-[0_0_75px_rgba(212,175,55,0.28)] ring-1 ring-inset ring-[#FCE7A2]/15 p-6 sm:p-8 text-center space-y-5 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[radial-gradient(circle,rgba(252,231,162,0.28),transparent_70%)] blur-2xl"
          />

          <div className="relative inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[11px] font-bold uppercase tracking-widest text-[#FCE7A2]">
            <Sparkles className="w-3.5 h-3.5 text-[#FCE7A2]" />
            <span>FEATURED SPONSOR SPOTLIGHT</span>
          </div>

          <div className="relative space-y-2.5">
            <h3 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight bg-gradient-to-r from-[#FFF7D6] via-[#F3D37A] to-[#D4AF37] bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(251,191,36,0.45)]">
              Featured Partner Offer
            </h3>
            <p className="text-xs sm:text-sm text-[#D6CEBF] leading-relaxed max-w-sm mx-auto">
              {`Tap below to explore today's sponsor and stay on the sponsor page for the full ${safeCountdownSeconds}s countdown to unlock!`}
            </p>
          </div>

          {returnedTooEarly && !hasVisitedSponsor && !isComplete && (
            <div
              role="alert"
              className="relative rounded-2xl bg-rose-950/80 border border-rose-400/65 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-center gap-2 text-left shadow-[0_0_20px_rgba(244,63,94,0.25)]"
            >
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              <span>{RETURNED_EARLY_WARNING}</span>
            </div>
          )}

          <div className="relative pt-1">
            <a
              href={activeMonetagUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleVisitSponsorClick}
              className="w-full min-h-[54px] px-5 rounded-2xl bg-gradient-to-r from-[#FCE7A2] via-[#E8C96D] to-[#D4AF37] text-[#181307] font-extrabold text-sm sm:text-base shadow-[0_0_32px_rgba(212,175,55,0.5)] hover:brightness-105 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Visit Sponsor Page ↗</span>
            </a>
          </div>

          <p className="relative text-[11px] font-mono-num font-semibold text-[#A69F91]">
            {isComplete
              ? autoClaimOnComplete
                ? 'Crediting reward...'
                : `Reward ready — tap ✕ ${claimLabel} at the top right!`
              : hasVisitedSponsor
                ? `Timer running - ${secondsLeft}s remaining...`
                : `Tap Visit Sponsor Page to start ${safeCountdownSeconds}s timer`}
          </p>

          {onCancel && !isComplete && !submitting && (
            <button
              type="button"
              onClick={onCancel}
              className="relative inline-block text-[11px] font-medium text-zinc-500 hover:text-zinc-300 underline underline-offset-4 transition-colors cursor-pointer"
            >
              Cancel (No Reward)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
