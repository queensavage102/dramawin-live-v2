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

  const settledRef = useRef(false);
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
    onAbortEarlyRef.current();
  }, []);

  useEffect(() => {
    if (!open) {
      settledRef.current = false;
      setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
      setCompleting(false);
      return;
    }

    settledRef.current = false;
    setTimeLeft(SPONSOR_AD_DURATION_SECONDS);
    setCompleting(false);

    const startedAtMs = Date.now();
    const targetEndMs = startedAtMs + SPONSOR_AD_DURATION_SECONDS * 1000;

    const evaluateCountdown = () => {
      if (settledRef.current) return;
      const remainingMs = Math.max(0, targetEndMs - Date.now());
      const nextSeconds = Math.ceil(remainingMs / 1000);
      setTimeLeft(nextSeconds);

      const isVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      if (nextSeconds <= 0 && isVisible) {
        settledRef.current = true;
        setCompleting(true);
        void Promise.resolve(onCompleteRef.current()).finally(() => {
          setCompleting(false);
        });
      }
    };

    const intervalId = window.setInterval(evaluateCountdown, 250);
    const handleFocusOrVisibility = () => {
      evaluateCountdown();
    };

    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    window.addEventListener('focus', handleFocusOrVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      window.removeEventListener('focus', handleFocusOrVisibility);
    };
  }, [open]);

  if (!open) return null;

  const progressPct = Math.min(
    100,
    Math.max(0, ((SPONSOR_AD_DURATION_SECONDS - timeLeft) / SPONSOR_AD_DURATION_SECONDS) * 100)
  );
  const nextStepNumber = Math.min(5, Math.max(1, adWatchCount + 1));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsor Ad Verification"
      className="fixed inset-0 z-[2147483600] bg-[#07080F] text-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden"
    >
      {/* Top Countdown Bar */}
      <header className="shrink-0 w-full bg-[#111322] border-b border-indigo-500/30 shadow-xl shadow-black/60">
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 max-w-2xl mx-auto">
          <div className="min-w-0 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-white font-mono-num truncate">
              {completing
                ? 'Verifying Ad...'
                : timeLeft === 0
                  ? `Sponsor Ad (${nextStepNumber}/5) · Return to Verify`
                  : `Sponsor Ad (${nextStepNumber}/5) · ${timeLeft}s left`}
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

        <div className="relative w-full max-w-sm rounded-2xl bg-[#111322] border border-indigo-500/30 p-5 text-center space-y-4 shadow-2xl shadow-black/70">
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
              Check out the partner offer in the new tab, then return to this screen once the{' '}
              <strong className="text-white">20s</strong> countdown finishes to credit{' '}
              <strong className="text-indigo-300">+1 / 5</strong> toward your{' '}
              <strong className="text-white">+2,000 Coins</strong> bonus.
            </p>
          </div>

          <div className="rounded-xl bg-[#07080F] border border-indigo-500/30 p-3.5 space-y-2">
            <div className="flex items-center justify-center gap-2 font-mono-num">
              <Clock className="w-4 h-4 text-indigo-400" />
              <span className="text-2xl font-extrabold text-white tabular-nums">
                {timeLeft}s
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {completing
                ? 'Crediting progress...'
                : timeLeft === 0
                  ? 'Viewing app verified — completing...'
                  : 'Timer keeps running while you view the partner tab'}
            </div>
          </div>

          <a
            href={MONETAG_AD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 transition-all"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Open Partner Offer</span>
          </a>

          <div className="rounded-xl bg-rose-950/35 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-200 flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>Tapping Exit Early before 0s cancels this view without credit.</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Active-return verified 20s timer</span>
          </div>
        </div>
      </main>
    </div>
  );
};
