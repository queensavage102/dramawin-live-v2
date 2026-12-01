import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Pause, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { MONETAG_LINK } from '../constants';

const ENTRY_AD_DURATION_MS = 10_000;

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  mode?: 'create' | 'join' | 'rejoin';
  onComplete: () => Promise<void> | void;
  onCancel: () => void;
}

export const WatchPartyEntryAdModal: React.FC<WatchPartyEntryAdModalProps> = ({
  open,
  roomCode,
  roomTitle,
  mode = 'join',
  onComplete,
  onCancel,
}) => {
  const [hasStarted, setHasStarted] = useState(false);
  const [remainingMs, setRemainingMs] = useState(ENTRY_AD_DURATION_MS);
  const [isPaused, setIsPaused] = useState(false);
  const [entering, setEntering] = useState(false);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);
  const remainingMsRef = useRef(ENTRY_AD_DURATION_MS);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const resetTimerState = useCallback(() => {
    cancelledRef.current = false;
    completedRef.current = false;
    remainingMsRef.current = ENTRY_AD_DURATION_MS;
    setHasStarted(false);
    setRemainingMs(ENTRY_AD_DURATION_MS);
    setIsPaused(false);
    setEntering(false);
  }, []);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedRef.current = false;
      remainingMsRef.current = ENTRY_AD_DURATION_MS;
      setHasStarted(false);
      setRemainingMs(ENTRY_AD_DURATION_MS);
      setIsPaused(false);
      setEntering(false);
    } else {
      resetTimerState();
    }
  }, [open, resetTimerState]);

  const handleCancelClick = useCallback(() => {
    cancelledRef.current = true;
    completedRef.current = false;
    remainingMsRef.current = ENTRY_AD_DURATION_MS;
    setHasStarted(false);
    setRemainingMs(ENTRY_AD_DURATION_MS);
    setIsPaused(false);
    setEntering(false);
    onCancel();
  }, [onCancel]);

  useEffect(() => {
    if (!open || !hasStarted || entering || completedRef.current) return;

    let lastTickMs = Date.now();

    const isScreenVisible = () =>
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      !document.hidden;

    const updatePauseUi = () => {
      if (!isScreenVisible()) {
        setIsPaused(true);
      } else {
        lastTickMs = Date.now();
        setIsPaused(false);
      }
    };

    const handleVisibilityOrHide = () => {
      updatePauseUi();
    };

    const handlePageHide = () => {
      setIsPaused(true);
    };

    updatePauseUi();

    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handleVisibilityOrHide);
    window.addEventListener('focus', handleVisibilityOrHide);

    const intervalId = window.setInterval(() => {
      if (!openRef.current || cancelledRef.current || completedRef.current) {
        window.clearInterval(intervalId);
        return;
      }

      if (!isScreenVisible()) {
        setIsPaused(true);
        lastTickMs = Date.now();
        return;
      }

      setIsPaused(false);
      const now = Date.now();
      const delta = Math.min(250, Math.max(0, now - lastTickMs));
      lastTickMs = now;

      const nextRemaining = Math.max(0, remainingMsRef.current - delta);
      remainingMsRef.current = nextRemaining;
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        if (!openRef.current || cancelledRef.current || !isScreenVisible()) {
          return;
        }
        completedRef.current = true;
        window.clearInterval(intervalId);
        setEntering(true);
        void Promise.resolve(onCompleteRef.current())
          .catch(() => {})
          .finally(() => {
            if (!cancelledRef.current) {
              setEntering(false);
            }
          });
      }
    }, 100);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handleVisibilityOrHide);
      window.removeEventListener('focus', handleVisibilityOrHide);
    };
  }, [open, hasStarted, entering]);

  if (!open) return null;

  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
  const progressPct = Math.min(
    100,
    Math.max(0, ((ENTRY_AD_DURATION_MS - remainingMs) / ENTRY_AD_DURATION_MS) * 100)
  );
  const actionLabel =
    mode === 'create'
      ? 'Create & Enter Watch Party'
      : mode === 'rejoin'
        ? 'Re-join Watch Party'
        : 'Join Watch Party';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Party Entry Sponsor Pass"
      className="fixed inset-0 z-[2147483600] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/55 shadow-[0_0_75px_rgba(212,175,55,0.28)] p-6 sm:p-7 text-center space-y-5 overflow-hidden">
        {!entering && (
          <button
            type="button"
            onClick={handleCancelClick}
            aria-label="Cancel Watch Party entry"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="mx-auto w-14 h-14 rounded-2xl gold-gradient-bg text-[#181307] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.45)]">
          <Users className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>1-Ad Room Entry Pass · 10s</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-display font-extrabold text-white leading-tight">
            {actionLabel}
          </h2>

          {(roomCode || roomTitle) && (
            <p className="text-xs text-zinc-300 line-clamp-2">
              {roomCode ? (
                <span className="font-mono-num font-bold text-[#FCE7A2] mr-1.5">
                  {roomCode}
                </span>
              ) : null}
              {roomTitle ? <span>· {roomTitle}</span> : null}
            </p>
          )}

          <p className="text-xs text-zinc-400 leading-relaxed pt-1">
            Watch 1 quick 10-second sponsor ad to unlock the synchronized Watch Party lobby with zero mid-video interruptions.
          </p>
        </div>

        {hasStarted || entering ? (
          <div className="space-y-3">
            <div className="relative w-full overflow-hidden min-h-[52px] px-4 rounded-2xl bg-[#151109] border border-[#D4AF37]/80 text-[#FFF8E7] text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 gold-gradient-bg opacity-85 transition-[width] duration-150 ease-linear"
                style={{ width: `${entering ? 100 : progressPct}%` }}
              />
              <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {entering ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                ) : isPaused ? (
                  <Pause className="w-4 h-4 text-[#FFF3B0]" />
                ) : (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                )}
                <span>
                  {entering
                    ? 'Entering Watch Party...'
                    : isPaused
                      ? `Paused · Keep screen open (${secondsLeft}s)`
                      : `Unlocking Room in ${secondsLeft}s...`}
                </span>
              </span>
            </div>

            {!entering && (
              <button
                type="button"
                onClick={handleCancelClick}
                className="text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <a
              href={MONETAG_LINK}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                cancelledRef.current = false;
                completedRef.current = false;
                remainingMsRef.current = ENTRY_AD_DURATION_MS;
                setRemainingMs(ENTRY_AD_DURATION_MS);
                setIsPaused(false);
                setHasStarted(true);
              }}
              className="w-full min-h-[52px] px-5 rounded-2xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Watch 10s Sponsor Ad to Enter</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <button
              type="button"
              onClick={handleCancelClick}
              className="inline-block text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer pt-1"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
