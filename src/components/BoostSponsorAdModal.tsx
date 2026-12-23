import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { MONETAG_AD_URL } from '../constants';

const SPONSOR_AD_DURATION_SECONDS = 20;
const REQUIRED_AWAY_MS = SPONSOR_AD_DURATION_SECONDS * 1000;

interface BoostSponsorAdModalProps {
  open: boolean;
  adWatchCount: number;
  sponsorUrl?: string;
  onComplete: () => Promise<void> | void;
  onAbortEarly: () => void;
}

export const BoostSponsorAdModal: React.FC<BoostSponsorAdModalProps> = ({
  open,
  adWatchCount,
  onComplete,
  onAbortEarly,
}) => {
  const [timeLeft, setTimeLeft] = useState(SPONSOR_AD_DURATION_SECONDS);
  const [completing, setCompleting] = useState(false);
  const [isCountingAway, setIsCountingAway] = useState(false);
  const [earlyReturnWarning, setEarlyReturnWarning] = useState<string | null>(null);

  const settledRef = useRef(false);
  const adStartedRef = useRef(false);
  const externalTabModeRef = useRef(false);
  const clickedAtRef = useRef<number | null>(null);
  const accumulatedAwayMsRef = useRef(0);
  const accumulatedVisibleMsRef = useRef(0);
  const awayStartedAtRef = useRef<number | null>(null);
  const lastVisibleTickRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  const onAbortEarlyRef = useRef(onAbortEarly);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onAbortEarlyRef.current = onAbortEarly;
  }, [onAbortEarly]);

  const abortEarly = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
    setEarlyReturnWarning(null);
    setIsCountingAway(false);
    onAbortEarlyRef.current();
  }, []);

  const triggerVerifiedCompletion = useCallback(() => {
    if (settledRef.current) return;
    settledRef.current = true;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
    setIsCountingAway(false);
    setEarlyReturnWarning(null);
    setTimeLeft(0);
    setCompleting(true);
    void Promise.resolve(onCompleteRef.current()).finally(() => {
      setCompleting(false);
    });
  }, []);

  useEffect(() => {
    if (!open) {
      settledRef.current = false;
      adStartedRef.current = false;
      externalTabModeRef.current = false;
      clickedAtRef.current = null;
      accumulatedAwayMsRef.current = 0;
      accumulatedVisibleMsRef.current = 0;
      awayStartedAtRef.current = null;
      lastVisibleTickRef.current = null;
      setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
      setCompleting(false);
      setIsCountingAway(false);
      setEarlyReturnWarning(null);
      return;
    }

    settledRef.current = false;
    adStartedRef.current = true;
    externalTabModeRef.current = false;
    clickedAtRef.current = Date.now();
    accumulatedAwayMsRef.current = 0;
    accumulatedVisibleMsRef.current = 0;
    const hiddenNow = typeof document !== 'undefined' && document.hidden;
    awayStartedAtRef.current = hiddenNow ? Date.now() : null;
    if (hiddenNow) {
      externalTabModeRef.current = true;
    }
    lastVisibleTickRef.current = hiddenNow ? null : Date.now();
    setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
    setCompleting(false);
    setIsCountingAway(hiddenNow);
    setEarlyReturnWarning(null);

    const syncProgress = () => {
      if (settledRef.current || typeof document === 'undefined') return;

      if (document.hidden && awayStartedAtRef.current !== null) {
        const totalAwayMs =
          accumulatedAwayMsRef.current +
          accumulatedVisibleMsRef.current +
          Math.max(0, Date.now() - awayStartedAtRef.current);
        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        setTimeLeft(Math.max(0, SPONSOR_AD_DURATION_SECONDS - elapsedSeconds));
        return;
      }

      if (!adStartedRef.current || externalTabModeRef.current || document.visibilityState !== 'visible') {
        lastVisibleTickRef.current = null;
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

      const totalMs = accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current;
      const elapsedSeconds = Math.floor(totalMs / 1000);
      setTimeLeft(Math.max(0, SPONSOR_AD_DURATION_SECONDS - elapsedSeconds));

      if (totalMs >= REQUIRED_AWAY_MS) {
        triggerVerifiedCompletion();
      }
    };

    const handleVisibilityChange = () => {
      if (settledRef.current || typeof document === 'undefined') return;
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
        syncProgress();
        return;
      }

      setIsCountingAway(false);

      if (awayStartedAtRef.current === null) {
        return;
      }

      const sessionAwayMs = Math.max(0, now - awayStartedAtRef.current);
      awayStartedAtRef.current = null;
      accumulatedAwayMsRef.current += sessionAwayMs;

      const totalMs = accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current;
      if (totalMs >= REQUIRED_AWAY_MS) {
        triggerVerifiedCompletion();
        return;
      }

      const elapsedSeconds = Math.floor(totalMs / 1000);
      const remainingSeconds = Math.max(1, SPONSOR_AD_DURATION_SECONDS - elapsedSeconds);
      setTimeLeft(remainingSeconds);
      setEarlyReturnWarning(
        `Returned early! Tap Open Partner Offer to finish ${remainingSeconds}s more.`
      );
    };

    const intervalId = window.setInterval(syncProgress, 250);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, triggerVerifiedCompletion]);

  if (!open) return null;

  const activePartnerUrl = MONETAG_AD_URL;
  const progressPct = Math.min(
    100,
    Math.max(0, ((SPONSOR_AD_DURATION_SECONDS - timeLeft) / SPONSOR_AD_DURATION_SECONDS) * 100)
  );
  const nextStepNumber = Math.min(5, Math.max(1, adWatchCount + 1));

  const handlePartnerOfferClick = () => {
    if (settledRef.current) return;
    if (earlyReturnWarning) {
      externalTabModeRef.current = false;
    }
    adStartedRef.current = true;
    clickedAtRef.current = Date.now();
    lastVisibleTickRef.current = Date.now();
    setEarlyReturnWarning(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsor Ad Verification"
      className="fixed inset-0 z-[2147483600] bg-[#07080F] text-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Top Countdown Bar */}
      <header className="shrink-0 w-full bg-[#111322] border-b border-indigo-500/30 shadow-xl shadow-black/60">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 max-w-2xl mx-auto">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                earlyReturnWarning
                  ? 'bg-amber-400'
                  : isCountingAway
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-indigo-400 animate-pulse'
              }`}
            />
            <span className="text-xs sm:text-sm font-bold text-white font-mono-num truncate">
              {completing
                ? 'Verifying Ad...'
                : earlyReturnWarning
                  ? `Paused (${timeLeft}s left) · Open Offer`
                  : isCountingAway
                    ? `Sponsor Ad (${nextStepNumber}/5) · ${timeLeft}s left`
                    : `Sponsor Ad (${nextStepNumber}/5) · ${timeLeft}s`}
            </span>
          </div>

          <button
            type="button"
            disabled={completing || timeLeft === 0}
            onClick={abortEarly}
            className="shrink-0 min-h-[34px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Exit Early</span>
          </button>
        </div>

        <div className="h-1.5 w-full bg-black/70 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-400 transition-[width] duration-300 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Sponsor Spotlight Body */}
      <main className="flex-1 relative flex items-center justify-center p-4 overflow-y-auto">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(99,102,241,0.18),transparent_65%)]"
        />

        <div className="relative w-full max-w-sm rounded-2xl bg-[#111322] border border-indigo-500/30 p-5 text-center space-y-4 shadow-2xl shadow-black/70 my-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-[11px] font-semibold text-indigo-300 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>Sponsor Spotlight</span>
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <Zap className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-display font-bold text-white">
              Watch 5 Ads Challenge ({nextStepNumber}/5)
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Open the Monetag offer and stay for{' '}
              <strong className="text-white">20s</strong> to credit{' '}
              <strong className="text-indigo-300">+1 / 5</strong> toward your{' '}
              <strong className="text-white">+2,000 Coins</strong> bonus.
            </p>
          </div>

          {earlyReturnWarning && (
            <div
              role="alert"
              className="rounded-xl bg-amber-950/60 border border-amber-400/60 px-3 py-2.5 text-xs font-semibold text-amber-200 flex items-center gap-2 text-left"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{earlyReturnWarning}</span>
            </div>
          )}

          <div className="rounded-xl bg-[#07080F] border border-indigo-500/30 p-3.5 space-y-2">
            <div className="flex items-center justify-center gap-2 font-mono-num">
              <Clock className="w-4 h-4 text-indigo-400" />
              <span className="text-2xl font-extrabold text-white tabular-nums">
                {timeLeft}s
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {completing
                ? '20s verified — crediting progress...'
                : earlyReturnWarning
                  ? `Timer paused — tap Open Partner Offer for ${timeLeft}s more`
                  : isCountingAway
                    ? 'Timer running while you view the sponsor page...'
                    : 'Verifying sponsor view...'}
            </div>
          </div>

          <a
            href={activePartnerUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handlePartnerOfferClick}
            className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 transition-all"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>{earlyReturnWarning ? `Resume Offer (${timeLeft}s)` : 'Open Partner Offer'}</span>
          </a>

          <div className="rounded-xl bg-rose-950/35 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Tapping Exit Early cancels this view cleanly without credit.</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verified 20s Monetag timer</span>
          </div>
        </div>
      </main>
    </div>
  );
};
