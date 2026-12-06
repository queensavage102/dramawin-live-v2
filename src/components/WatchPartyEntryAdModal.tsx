import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Coins,
  ExternalLink,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MONETAG_AD_URL,
  WATCH_PARTY_ENTRY_AD_SECONDS,
  WATCH_PARTY_ENTRY_COIN_COST,
} from '../constants';

export const WATCH_PARTY_AD_EXITED_EARLY_MESSAGE =
  'Ad exited early — watch the full 10s to enter';

const REQUIRED_AWAY_MS = WATCH_PARTY_ENTRY_AD_SECONDS * 1000;

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  sponsorUrl?: string;
  playerCoins?: number;
  entryCoinCost?: number;
  onComplete: () => Promise<void> | void;
  onEnterWithCoins?: () => Promise<boolean> | boolean;
  onOpenCoinStore?: () => void;
  onEarlyExit?: (message: string) => void;
  onCancel: () => void;
}

export const WatchPartyEntryAdModal: React.FC<WatchPartyEntryAdModalProps> = ({
  open,
  roomCode,
  roomTitle,
  playerCoins = 0,
  entryCoinCost = WATCH_PARTY_ENTRY_COIN_COST,
  onComplete,
  onEnterWithCoins,
  onOpenCoinStore,
  onEarlyExit,
  onCancel,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(WATCH_PARTY_ENTRY_AD_SECONDS);
  const [isCountingAway, setIsCountingAway] = useState(false);
  const [entering, setEntering] = useState(false);
  const [spendingCoins, setSpendingCoins] = useState(false);
  const [earlyExitError, setEarlyExitError] = useState<string | null>(null);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);
  const accumulatedAwayMsRef = useRef(0);
  const awayStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const completeAdGate = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedRef.current) return;
    completedRef.current = true;
    awayStartedAtRef.current = null;
    setIsCountingAway(false);
    setSecondsLeft(0);
    setEntering(true);
    setEarlyExitError(null);

    void Promise.resolve(onCompleteRef.current()).catch(() => {
      if (!cancelledRef.current) {
        completedRef.current = false;
        setEntering(false);
        accumulatedAwayMsRef.current = 0;
        setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      }
    });
  }, []);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedRef.current = false;
      accumulatedAwayMsRef.current = 0;
      awayStartedAtRef.current = null;
      setIsCountingAway(false);
      setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      setEntering(false);
      setSpendingCoins(false);
      setEarlyExitError(null);
      return;
    }

    cancelledRef.current = false;
    completedRef.current = false;
    accumulatedAwayMsRef.current = 0;
    awayStartedAtRef.current =
      typeof document !== 'undefined' && document.hidden ? Date.now() : null;
    setIsCountingAway(Boolean(awayStartedAtRef.current !== null));
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    setEntering(false);
    setSpendingCoins(false);
    setEarlyExitError(null);
  }, [open]);

  useEffect(() => {
    if (!open || entering || completedRef.current) return;

    const syncAwayProgress = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      if (typeof document === 'undefined' || !document.hidden || awayStartedAtRef.current === null) {
        return;
      }
      const totalAwayMs =
        accumulatedAwayMsRef.current + Math.max(0, Date.now() - awayStartedAtRef.current);
      const elapsedSeconds = Math.floor(totalAwayMs / 1000);
      const nextSeconds = Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
      setSecondsLeft(nextSeconds);
    };

    const handleVisibilityChange = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      if (typeof document === 'undefined') return;

      if (document.hidden) {
        if (awayStartedAtRef.current === null) {
          awayStartedAtRef.current = Date.now();
        }
        setIsCountingAway(true);
        setEarlyExitError(null);
        syncAwayProgress();
        return;
      }

      // User returned to the app (document.hidden === false)
      setIsCountingAway(false);

      if (awayStartedAtRef.current === null) {
        return;
      }

      const sessionAwayMs = Math.max(0, Date.now() - awayStartedAtRef.current);
      awayStartedAtRef.current = null;

      const totalAwayMs = accumulatedAwayMsRef.current + sessionAwayMs;
      accumulatedAwayMsRef.current = totalAwayMs;

      if (totalAwayMs >= REQUIRED_AWAY_MS) {
        completeAdGate();
        return;
      }

      const elapsedSeconds = Math.floor(totalAwayMs / 1000);
      const remainingSeconds = Math.max(1, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
      setSecondsLeft(remainingSeconds);
      setEarlyExitError(
        `You returned too early! Stay on the sponsor page for ${remainingSeconds}s more`
      );
    };

    const intervalId = window.setInterval(syncAwayProgress, 250);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, entering, completeAdGate]);

  if (!open) return null;

  const handleCloseEarly = () => {
    if (entering || spendingCoins) return;
    const exitedBeforeZero = !completedRef.current;
    cancelledRef.current = true;
    completedRef.current = false;
    awayStartedAtRef.current = null;
    setIsCountingAway(false);
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    if (exitedBeforeZero) {
      onEarlyExit?.(
        `Ad exited early — stay on the sponsor page for ${WATCH_PARTY_ENTRY_AD_SECONDS}s to enter`
      );
    }
    onCancel();
  };

  const handleCoinEntryClick = async () => {
    if (!onEnterWithCoins || playerCoins < entryCoinCost || spendingCoins || entering) return;
    cancelledRef.current = true;
    awayStartedAtRef.current = null;
    setIsCountingAway(false);
    setEarlyExitError(null);
    setSpendingCoins(true);
    try {
      const ok = await onEnterWithCoins();
      if (!ok) {
        cancelledRef.current = false;
        accumulatedAwayMsRef.current = 0;
        setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      }
    } finally {
      setSpendingCoins(false);
    }
  };

  const progressPct = Math.min(
    100,
    Math.max(
      0,
      ((WATCH_PARTY_ENTRY_AD_SECONDS - secondsLeft) / WATCH_PARTY_ENTRY_AD_SECONDS) * 100
    )
  );
  const canAffordCoins = playerCoins >= entryCoinCost;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Watch ${WATCH_PARTY_ENTRY_AD_SECONDS}s Ad to Enter Watch Party`}
      className="fixed inset-0 z-[2147483600] bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/55 shadow-[0_0_75px_rgba(212,175,55,0.28)] p-5 sm:p-6 text-center space-y-4 overflow-hidden">
        {!entering && !spendingCoins && (
          <button
            type="button"
            onClick={handleCloseEarly}
            aria-label="Exit early and cancel lobby unlock"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-1.5 pt-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>Sponsored Lobby Pass · {WATCH_PARTY_ENTRY_AD_SECONDS}s</span>
          </div>

          <h2 className="text-lg sm:text-xl font-display font-extrabold text-white leading-tight">
            {entering
              ? 'Watch Party Unlocked!'
              : earlyExitError
                ? `Paused (${secondsLeft}s left)`
                : isCountingAway
                  ? `Sponsored Ad (${secondsLeft}s)`
                  : `Stay ${secondsLeft}s on Partner Offer`}
          </h2>

          {(roomCode || roomTitle) && (
            <p className="text-xs text-zinc-300 line-clamp-1">
              {roomCode ? (
                <span className="font-mono-num font-bold text-[#FCE7A2] mr-1.5">{roomCode}</span>
              ) : null}
              {roomTitle ? <span>· {roomTitle}</span> : null}
            </p>
          )}
        </div>

        {/* Sponsored Ad Card */}
        <div className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#231908] via-[#121015] to-[#0A0A0E] p-4 space-y-2.5 text-center shadow-inner">
          <div className="mx-auto w-11 h-11 rounded-2xl gold-gradient-bg text-[#181307] flex items-center justify-center shadow-[0_0_20px_rgba(212,175,55,0.45)]">
            <Sparkles className="w-5 h-5" />
          </div>
          <p className="text-sm font-display font-extrabold text-[#FFF7D6]">
            DRAMA WIN Featured Partner
          </p>
          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Open our partner offer and stay on the sponsor page for{' '}
            {WATCH_PARTY_ENTRY_AD_SECONDS} seconds before returning to unlock this Watch Party lobby.
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-white/10 text-[10px] font-semibold text-amber-200/90">
            <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Timer only counts while viewing the sponsor page</span>
          </div>
        </div>

        {earlyExitError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/80 border border-rose-400/65 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-center justify-center gap-2 text-left"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>{earlyExitError}</span>
          </div>
        )}

        {/* Progress Countdown & Partner Offer Button */}
        <div className="space-y-2.5">
          <div className="relative w-full overflow-hidden min-h-[52px] px-4 rounded-2xl bg-[#151109] border border-[#D4AF37]/80 text-[#FFF8E7] text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 gold-gradient-bg opacity-85 transition-[width] duration-300 ease-linear"
              style={{ width: `${entering ? 100 : progressPct}%` }}
            />
            <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {entering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                  <span>Entering Watch Party...</span>
                </>
              ) : earlyExitError ? (
                <>
                  <Play className="w-4 h-4 fill-current text-[#FFF3B0]" />
                  <span>Paused · {secondsLeft}s Remaining</span>
                </>
              ) : isCountingAway ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                  <span>Unlocking Room in {secondsLeft}s...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current text-[#FFF3B0]" />
                  <span>Open Partner Offer ({secondsLeft}s required)</span>
                </>
              )}
            </span>
          </div>

          <a
            href={MONETAG_AD_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (!cancelledRef.current && !completedRef.current) {
                setEarlyExitError(null);
              }
            }}
            className="w-full min-h-[46px] px-4 rounded-2xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(212,175,55,0.38)] hover:brightness-105 active:scale-[0.98] transition"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Open Partner Offer</span>
          </a>

          {onEnterWithCoins && !entering && (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={!canAffordCoins || spendingCoins}
                onClick={() => void handleCoinEntryClick()}
                className={`w-full min-h-[44px] px-4 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                  canAffordCoins
                    ? 'bg-[#1A160B] hover:bg-[#241E0F] border-[#D4AF37]/65 text-[#FCE7A2] cursor-pointer'
                    : 'bg-white/[0.04] border-white/10 text-zinc-500 cursor-not-allowed'
                }`}
              >
                {spendingCoins ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FBBF24]" />
                ) : (
                  <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                )}
                <span>
                  {spendingCoins
                    ? 'Unlocking with Coins...'
                    : `Skip Ad · Spend ${entryCoinCost.toLocaleString()} Coins`}
                </span>
              </button>
              {!canAffordCoins && onOpenCoinStore && (
                <button
                  type="button"
                  onClick={() => {
                    onCancel();
                    onOpenCoinStore();
                  }}
                  className="w-full min-h-[38px] px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-xs font-extrabold text-[#FCE7A2] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>Get Coins</span>
                </button>
              )}
            </div>
          )}

          {!entering && !spendingCoins && (
            <button
              type="button"
              onClick={handleCloseEarly}
              className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-zinc-400 hover:text-rose-300 underline underline-offset-4 cursor-pointer pt-1"
            >
              <span>✕ Exit Early (Cancels Unlock)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
