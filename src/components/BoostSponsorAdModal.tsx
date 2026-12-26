import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { resolveSponsorLink } from '../constants';

const SPONSOR_AD_DURATION_SECONDS = 20;

interface BoostSponsorAdModalProps {
  open: boolean;
  adWatchCount: number;
  sponsorUrl?: string;
  offerLaunchedAt?: number | null;
  onComplete: () => Promise<void> | void;
  onAbortEarly: () => void;
}

export const BoostSponsorAdModal: React.FC<BoostSponsorAdModalProps> = ({
  open,
  adWatchCount,
  sponsorUrl,
  offerLaunchedAt = null,
  onComplete,
  onAbortEarly,
}) => {
  const [timeLeft, setTimeLeft] = useState(SPONSOR_AD_DURATION_SECONDS);
  const [progressPct, setProgressPct] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [isWaitingForReturn, setIsWaitingForReturn] = useState(false);
  const [leftTabConfirmed, setLeftTabConfirmed] = useState(false);
  const [cheatGateMessage, setCheatGateMessage] = useState<string | null>(null);

  const settledRef = useRef(false);
  const isAwayOnOfferRef = useRef(false);
  const leftTabRef = useRef(false);
  const offerStartTimestampRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  const onAbortEarlyRef = useRef(onAbortEarly);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onAbortEarlyRef.current = onAbortEarly;
  }, [onAbortEarly]);

  const resetOfferTracking = useCallback(() => {
    isAwayOnOfferRef.current = false;
    leftTabRef.current = false;
    offerStartTimestampRef.current = null;
    setIsWaitingForReturn(false);
    setLeftTabConfirmed(false);
    setProgressPct(0);
    setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
  }, []);

  const abortEarly = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    resetOfferTracking();
    setCheatGateMessage(null);
    setCompleting(false);
    onAbortEarlyRef.current();
  }, [resetOfferTracking]);

  const triggerVerifiedCompletion = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    isAwayOnOfferRef.current = false;
    leftTabRef.current = false;
    offerStartTimestampRef.current = null;
    setIsWaitingForReturn(false);
    setLeftTabConfirmed(false);
    setCheatGateMessage(null);
    setProgressPct(100);
    setTimeLeft(0);
    setCompleting(true);
    void Promise.resolve(onCompleteRef.current()).finally(() => {
      setCompleting(false);
    });
  }, []);

  const syncTimestampProgress = useCallback(() => {
    if (
      settledRef.current ||
      !isAwayOnOfferRef.current ||
      offerStartTimestampRef.current === null
    ) {
      return 0;
    }

    const elapsedMs = Math.max(0, Date.now() - offerStartTimestampRef.current);
    const secondsAway = Math.floor(elapsedMs / 1000);
    const remaining = Math.max(0, SPONSOR_AD_DURATION_SECONDS - secondsAway);
    const pct = leftTabRef.current
      ? Math.min(100, Math.max(0, (elapsedMs / (SPONSOR_AD_DURATION_SECONDS * 1000)) * 100))
      : 0;

    setTimeLeft(remaining);
    setProgressPct(pct);

    if (typeof document !== 'undefined' && leftTabRef.current) {
      if (remaining > 0) {
        document.title = `⏳ ${remaining}s left — DramaWin`;
      } else {
        document.title = `✅ 20s Done! Return to DramaWin`;
      }
    }

    return elapsedMs;
  }, []);

  const evaluateReturnToTab = useCallback(() => {
    if (settledRef.current) return;
    if (!isAwayOnOfferRef.current || offerStartTimestampRef.current === null) return;
    // Ignore return checks until the user genuinely left the DramaWin tab.
    if (!leftTabRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

    const elapsedMs = Math.max(0, Date.now() - offerStartTimestampRef.current);
    const secondsAway = Math.floor(elapsedMs / 1000);

    if (elapsedMs >= SPONSOR_AD_DURATION_SECONDS * 1000) {
      setProgressPct(100);
      setTimeLeft(0);
      triggerVerifiedCompletion();
      return;
    }

    isAwayOnOfferRef.current = false;
    leftTabRef.current = false;
    offerStartTimestampRef.current = null;
    setIsWaitingForReturn(false);
    setLeftTabConfirmed(false);
    setProgressPct(0);
    setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
    if (typeof document !== 'undefined') {
      document.title = 'DramaWin';
    }
    setCheatGateMessage(
      `Cheat Gate: You closed the sponsor ad after ${secondsAway}s. Stay on the ad for a full 20s to earn credit.`
    );
  }, [triggerVerifiedCompletion]);

  const markTabLeft = useCallback(() => {
    if (settledRef.current) return;
    if (!isAwayOnOfferRef.current || offerStartTimestampRef.current === null) return;
    if (!leftTabRef.current) {
      leftTabRef.current = true;
      setLeftTabConfirmed(true);
    }
    syncTimestampProgress();
  }, [syncTimestampProgress]);

  useEffect(() => {
    if (!open) {
      settledRef.current = false;
      resetOfferTracking();
      setCheatGateMessage(null);
      setCompleting(false);
      return;
    }

    settledRef.current = false;
    setCompleting(false);
    setCheatGateMessage(null);

    if (typeof offerLaunchedAt === 'number' && offerLaunchedAt > 0) {
      offerStartTimestampRef.current = offerLaunchedAt;
      isAwayOnOfferRef.current = true;
      const alreadyHidden =
        typeof document !== 'undefined' &&
        (document.hidden || document.visibilityState === 'hidden');
      leftTabRef.current = alreadyHidden;
      setLeftTabConfirmed(alreadyHidden);
      setIsWaitingForReturn(true);
      syncTimestampProgress();
    } else {
      resetOfferTracking();
    }

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden || document.visibilityState === 'hidden') {
        markTabLeft();
      } else if (document.visibilityState === 'visible') {
        syncTimestampProgress();
        evaluateReturnToTab();
      }
    };

    const handleWindowBlur = () => {
      markTabLeft();
    };

    const handleWindowFocus = () => {
      syncTimestampProgress();
      evaluateReturnToTab();
    };

    // Display live remaining seconds & smooth timestamp progress while away on partner ad;
    // NEVER auto-complete passively while the user stays on DramaWin.
    const intervalId = window.setInterval(() => {
      syncTimestampProgress();
    }, 250);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pageshow', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.title = 'DramaWin';
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pageshow', handleWindowFocus);
    };
  }, [open, offerLaunchedAt, markTabLeft, evaluateReturnToTab, resetOfferTracking, syncTimestampProgress]);

  if (!open) return null;

  const activePartnerUrl = resolveSponsorLink(sponsorUrl);
  const completedCount = Math.min(5, Math.max(0, Math.floor(adWatchCount)));
  const nextStepNumber = Math.min(5, completedCount + 1);
  const displayProgressPct = cheatGateMessage ? 0 : completing ? 100 : progressPct;

  const handlePartnerOfferClick = () => {
    if (settledRef.current) return;
    try {
      window.open(activePartnerUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // Fallback ignored if blocked by browser
    }
    offerStartTimestampRef.current = Date.now();
    isAwayOnOfferRef.current = true;
    leftTabRef.current = false;
    setCheatGateMessage(null);
    setLeftTabConfirmed(false);
    setIsWaitingForReturn(true);
    setProgressPct(0);
    setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsor Ad Verification"
      className="fixed inset-0 z-[2147483600] bg-[#0D0B0E] text-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Top Countdown Bar */}
      <header className="shrink-0 w-full bg-[#240A12] border-b border-[#5C1D2E]/50 shadow-xl shadow-black/60">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 max-w-2xl mx-auto">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                cheatGateMessage
                  ? 'bg-red-500 animate-pulse'
                  : completing
                    ? 'bg-emerald-400 animate-pulse'
                    : leftTabConfirmed
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-[#FDA4AF]'
              }`}
            />
            <span className="text-xs font-bold text-white font-mono-num truncate">
              {completing
                ? 'Verified · +1/5'
                : cheatGateMessage
                  ? 'Cheat Gate · 20s paused'
                  : isWaitingForReturn && leftTabConfirmed
                    ? `Sponsor Ad (${nextStepNumber}/5) · ${timeLeft}s`
                    : `Sponsor Ad (${nextStepNumber}/5) · Open Offer`}
            </span>
          </div>

          <button
            type="button"
            disabled={completing}
            onClick={abortEarly}
            className="shrink-0 min-h-[34px] px-3 rounded-lg bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/50 text-rose-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Exit Early</span>
          </button>
        </div>
      </header>

      {/* Main Sponsor Spotlight Body */}
      <main className="flex-1 relative flex items-center justify-center p-4 overflow-y-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(225,29,72,0.14),transparent_65%)]"
        />

        <div className="relative w-full max-w-sm rounded-2xl bg-gradient-to-b from-[#2E0D17] to-[#240A12] border border-[#5C1D2E]/50 p-5 text-center space-y-4 shadow-2xl shadow-black/70 my-auto">
          {/* 5-Step Ad Progress Badges (Ad 1 to Ad 5) */}
          <div className="grid grid-cols-5 gap-1.5" aria-label="Watch 5 Ads step progress">
            {[0, 1, 2, 3, 4].map((idx) => {
              const isCompleted = idx < completedCount;
              const isActive = idx === completedCount;
              return (
                <div
                  key={idx}
                  aria-current={isActive ? 'step' : undefined}
                  className={`rounded-lg py-1.5 px-1 border text-[10px] font-extrabold font-mono-num flex items-center justify-center gap-0.5 transition-all ${
                    isCompleted
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : isActive
                        ? 'bg-gradient-to-r from-[#E11D48] to-[#FF6B00] border-[#FDA4AF]/80 text-white shadow-md shadow-[#E11D48]/30'
                        : 'bg-[#16070B] border-[#5C1D2E]/45 text-zinc-400'
                  }`}
                >
                  <span>Ad {idx + 1}</span>
                  {isCompleted ? <span aria-hidden="true">✓</span> : null}
                </div>
              );
            })}
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#E11D48] to-[#BE123C] text-white flex items-center justify-center shadow-lg shadow-[#E11D48]/30">
            <Zap className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-display font-bold text-white">
              Watch 5 Ads Challenge ({nextStepNumber}/5)
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Tap <strong className="text-white">Open Partner Offer</strong> and stay on the sponsor tab for a full{' '}
              <strong className="text-white">20s</strong> before returning to earn{' '}
              <strong className="text-[#FDA4AF]">+1 / 5</strong>.
            </p>
          </div>

          {cheatGateMessage && (
            <div
              role="alert"
              className="rounded-xl bg-red-950/80 border border-red-500/65 px-3 py-2.5 text-xs font-semibold text-red-100 flex items-start gap-2 text-left shadow-lg"
            >
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-snug">{cheatGateMessage}</span>
            </div>
          )}

          <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-center gap-2 font-mono-num">
              <Clock className="w-4 h-4 text-[#FDA4AF]" />
              <span className="text-2xl font-extrabold text-white tabular-nums">
                {timeLeft}s
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.round(displayProgressPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="20 second sponsor ad progress"
              className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-[#FF6B00] rounded-full transition-all duration-200 ease-linear"
                style={{ width: `${displayProgressPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-400 leading-snug">
              {completing
                ? '20s verified — crediting +1/5 progress...'
                : cheatGateMessage
                  ? 'Timer reset to 20s (paused). Tap Open Partner Offer to try again.'
                  : isWaitingForReturn
                    ? leftTabConfirmed
                      ? 'Away on sponsor tab — return after 20s to verify.'
                      : 'Switch to the opened sponsor tab and stay for a full 20s.'
                    : 'Paused — tap Open Partner Offer to leave this tab and start.'}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePartnerOfferClick}
            className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#E11D48]/30 transition-all cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>
              {cheatGateMessage ? 'Open Partner Offer Again (20s)' : 'Open Partner Offer'}
            </span>
          </button>

          <div className="rounded-xl bg-rose-950/35 border border-[#5C1D2E]/50 px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Returning before 20s resets the timer with 0 credit.</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Strict 20s Cheat Gate active</span>
          </div>
        </div>
      </main>
    </div>
  );
};
