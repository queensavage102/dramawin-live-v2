import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Coins,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { MONETAG_LINK, WATCH_PARTY_ENTRY_COIN_COST } from '../constants';
import { AD_CLOSED_EARLY_MESSAGE } from '../utils/useSponsorVisibilityTimer';

const ENTRY_AD_DURATION_MS = 10_000;

function isUserAwayFromApp(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.visibilityState === 'hidden') return true;
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) return true;
  return false;
}

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  mode?: 'create' | 'join' | 'rejoin';
  playerCoins?: number;
  entryCoinCost?: number;
  onComplete: () => Promise<void> | void;
  onEnterWithCoins?: () => Promise<boolean> | boolean;
  onCancel: () => void;
}

export const WatchPartyEntryAdModal: React.FC<WatchPartyEntryAdModalProps> = ({
  open,
  roomCode,
  roomTitle,
  mode = 'join',
  playerCoins = 0,
  entryCoinCost = WATCH_PARTY_ENTRY_COIN_COST,
  onComplete,
  onEnterWithCoins,
  onCancel,
}) => {
  const [hasStarted, setHasStarted] = useState(false);
  const [remainingMs, setRemainingMs] = useState(ENTRY_AD_DURATION_MS);
  const [entering, setEntering] = useState(false);
  const [spendingCoins, setSpendingCoins] = useState(false);
  const [earlyReturnError, setEarlyReturnError] = useState<string | null>(null);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);
  const hasStartedRef = useRef(false);
  const clickedAtRef = useRef(0);
  const awayStartedAtRef = useRef<number | null>(null);
  const everLeftAppRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const resetTimerState = useCallback((earlyError: string | null = null) => {
    cancelledRef.current = false;
    completedRef.current = false;
    hasStartedRef.current = false;
    clickedAtRef.current = 0;
    awayStartedAtRef.current = null;
    everLeftAppRef.current = false;
    setHasStarted(false);
    setRemainingMs(ENTRY_AD_DURATION_MS);
    setEntering(false);
    setSpendingCoins(false);
    setEarlyReturnError(earlyError);
  }, []);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedRef.current = false;
      hasStartedRef.current = false;
      clickedAtRef.current = 0;
      awayStartedAtRef.current = null;
      everLeftAppRef.current = false;
      setHasStarted(false);
      setRemainingMs(ENTRY_AD_DURATION_MS);
      setEntering(false);
      setSpendingCoins(false);
      setEarlyReturnError(null);
    } else {
      resetTimerState(null);
    }
  }, [open, resetTimerState]);

  const handleCancelClick = useCallback(() => {
    cancelledRef.current = true;
    completedRef.current = false;
    hasStartedRef.current = false;
    clickedAtRef.current = 0;
    awayStartedAtRef.current = null;
    everLeftAppRef.current = false;
    setHasStarted(false);
    setRemainingMs(ENTRY_AD_DURATION_MS);
    setEntering(false);
    setSpendingCoins(false);
    setEarlyReturnError(null);
    onCancel();
  }, [onCancel]);

  useEffect(() => {
    if (!open || !hasStarted || entering || completedRef.current) return;

    const completeEntry = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      completedRef.current = true;
      hasStartedRef.current = false;
      setRemainingMs(0);
      setEntering(true);
      void Promise.resolve(onCompleteRef.current())
        .catch(() => {})
        .finally(() => {
          if (!cancelledRef.current) {
            setEntering(false);
          }
        });
    };

    const evaluateAdProgress = () => {
      if (
        !openRef.current ||
        cancelledRef.current ||
        completedRef.current ||
        !hasStartedRef.current
      ) {
        return;
      }

      const now = Date.now();
      const awayNow = isUserAwayFromApp();

      if (awayNow) {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        everLeftAppRef.current = true;
        const awayElapsedMs = Math.max(0, now - awayStartedAtRef.current);
        const nextRemaining = Math.max(0, ENTRY_AD_DURATION_MS - awayElapsedMs);
        setRemainingMs(nextRemaining);
        if (awayElapsedMs >= ENTRY_AD_DURATION_MS) {
          completeEntry();
        }
        return;
      }

      // User is visible/focused inside the app.
      const sinceClickMs = now - clickedAtRef.current;
      const inLaunchGrace = !everLeftAppRef.current && sinceClickMs < 1200;
      if (inLaunchGrace || (everLeftAppRef.current && sinceClickMs < 450)) {
        return;
      }

      const awayElapsedMs =
        awayStartedAtRef.current !== null ? Math.max(0, now - awayStartedAtRef.current) : 0;

      if (awayElapsedMs >= ENTRY_AD_DURATION_MS) {
        completeEntry();
      } else {
        // User came back before 10 full seconds elapsed on the sponsor ad tab -> reset immediately!
        resetTimerState(AD_CLOSED_EARLY_MESSAGE);
      }
    };

    const handleVisibilityChange = () => {
      if (!hasStartedRef.current || completedRef.current) return;
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = now;
        }
        everLeftAppRef.current = true;
      }
      evaluateAdProgress();
    };

    const handleWindowBlur = () => {
      if (!hasStartedRef.current || completedRef.current) return;
      if (awayStartedAtRef.current === null) {
        awayStartedAtRef.current = Date.now();
      }
      everLeftAppRef.current = true;
    };

    const handleWindowFocus = () => {
      evaluateAdProgress();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    const intervalId = window.setInterval(() => {
      evaluateAdProgress();
    }, 150);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [open, hasStarted, entering, resetTimerState]);

  if (!open) return null;

  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));
  const progressPct = Math.min(
    100,
    Math.max(0, ((ENTRY_AD_DURATION_MS - remainingMs) / ENTRY_AD_DURATION_MS) * 100)
  );
  const canAffordCoins = playerCoins >= entryCoinCost;
  const shortfall = Math.max(0, entryCoinCost - playerCoins);

  const actionLabel =
    mode === 'create'
      ? 'Create & Enter Watch Party'
      : mode === 'rejoin'
        ? 'Re-join Watch Party'
        : 'Join Watch Party';

  const handleCoinEntryClick = async () => {
    if (!onEnterWithCoins || !canAffordCoins || spendingCoins || hasStarted || entering) return;
    setEarlyReturnError(null);
    setSpendingCoins(true);
    try {
      await onEnterWithCoins();
    } finally {
      if (!cancelledRef.current) {
        setSpendingCoins(false);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Party Entry Pass"
      className="fixed inset-0 z-[2147483600] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/55 shadow-[0_0_75px_rgba(212,175,55,0.28)] p-6 sm:p-7 text-center space-y-4 overflow-hidden">
        {!entering && !spendingCoins && (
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
            <span>Watch Party Entry Gate</span>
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

          <p className="text-xs text-zinc-400 leading-relaxed pt-0.5">
            Enter with 1 quick 10-second sponsor ad or spend {entryCoinCost.toLocaleString()} Coins from your wallet.
          </p>
        </div>

        {/* Wallet Summary */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-zinc-400 font-medium">Your Wallet</span>
          <span className="inline-flex items-center gap-1.5 font-mono-num font-extrabold text-[#FCE7A2]">
            <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>{playerCoins.toLocaleString()} Coins</span>
          </span>
        </div>

        {earlyReturnError && !hasStarted && (
          <div
            role="status"
            className="rounded-xl bg-rose-950/75 border border-rose-400/60 px-3 py-2.5 text-xs font-bold text-rose-200 flex items-center justify-center gap-2 text-left"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>{earlyReturnError}</span>
          </div>
        )}

        {hasStarted || entering ? (
          <div className="space-y-3">
            <div className="relative w-full overflow-hidden min-h-[52px] px-4 rounded-2xl bg-[#151109] border border-[#D4AF37]/80 text-[#FFF8E7] text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 gold-gradient-bg opacity-85 transition-[width] duration-150 ease-linear"
                style={{ width: `${entering ? 100 : progressPct}%` }}
              />
              <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                <span>
                  {entering
                    ? 'Entering Watch Party...'
                    : `Unlocking Room... ${secondsLeft}s`}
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
            {/* Option 1: Watch 10s Sponsor Ad to Enter */}
            <a
              href={MONETAG_LINK}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const now = Date.now();
                const awayNow = isUserAwayFromApp();
                cancelledRef.current = false;
                completedRef.current = false;
                hasStartedRef.current = true;
                clickedAtRef.current = now;
                awayStartedAtRef.current = awayNow ? now : null;
                everLeftAppRef.current = awayNow;
                setEarlyReturnError(null);
                setRemainingMs(ENTRY_AD_DURATION_MS);
                setHasStarted(true);
              }}
              className="w-full min-h-[50px] px-4 rounded-2xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Watch 10s Sponsor Ad to Enter</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            {/* Option 2: Spend 1,000 Coins · Enter Room */}
            {onEnterWithCoins && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  disabled={!canAffordCoins || spendingCoins}
                  onClick={() => void handleCoinEntryClick()}
                  className={`w-full min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold inline-flex items-center justify-center gap-2 transition ${
                    canAffordCoins
                      ? 'bg-[#1A160B] hover:bg-[#241E0F] border-[#D4AF37]/70 text-[#FCE7A2] cursor-pointer active:scale-[0.98]'
                      : 'bg-white/[0.04] border-white/10 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {spendingCoins ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#FBBF24]" />
                  ) : (
                    <Coins className="w-4 h-4 text-[#FBBF24] shrink-0" />
                  )}
                  <span>
                    {spendingCoins
                      ? 'Unlocking Room...'
                      : `Spend ${entryCoinCost.toLocaleString()} Coins · Enter Room`}
                  </span>
                </button>
                {!canAffordCoins && (
                  <p className="text-[11px] font-medium text-amber-200/80">
                    Need {shortfall.toLocaleString()} more Coins — or tap Watch 10s Sponsor Ad above
                  </p>
                )}
              </div>
            )}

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
