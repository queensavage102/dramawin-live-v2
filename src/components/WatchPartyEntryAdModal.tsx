import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Coins,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_SPONSOR_URL,
  WATCH_PARTY_ENTRY_AD_SECONDS,
  WATCH_PARTY_ENTRY_COIN_COST,
  resolveSponsorLink,
} from '../constants';

export const WATCH_PARTY_AD_EXITED_EARLY_MESSAGE =
  'Ad exited early — watch the full 20s to enter';

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  sponsorUrl?: string;
  playerCoins?: number;
  entryCoinCost?: number;
  onComplete: () => Promise<void> | void;
  onEnterWithCoins?: () => Promise<boolean> | boolean;
  onEarlyExit?: (message: string) => void;
  onCancel: () => void;
}

export const WatchPartyEntryAdModal: React.FC<WatchPartyEntryAdModalProps> = ({
  open,
  roomCode,
  roomTitle,
  sponsorUrl,
  playerCoins = 0,
  entryCoinCost = WATCH_PARTY_ENTRY_COIN_COST,
  onComplete,
  onEnterWithCoins,
  onEarlyExit,
  onCancel,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(WATCH_PARTY_ENTRY_AD_SECONDS);
  const [isRunning, setIsRunning] = useState(false);
  const [entering, setEntering] = useState(false);
  const [spendingCoins, setSpendingCoins] = useState(false);
  const [earlyExitError, setEarlyExitError] = useState<string | null>(null);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const cancelAndResetToFull = useCallback((showEarlyMessage: boolean) => {
    completedRef.current = false;
    setIsRunning(false);
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    setEntering(false);
    setEarlyExitError(showEarlyMessage ? WATCH_PARTY_AD_EXITED_EARLY_MESSAGE : null);
  }, []);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedRef.current = false;
      setIsRunning(false);
      setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      setEntering(false);
      setSpendingCoins(false);
      setEarlyExitError(null);
      return;
    }

    cancelledRef.current = false;
    completedRef.current = false;
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    setEntering(false);
    setSpendingCoins(false);

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      setIsRunning(false);
      setEarlyExitError(WATCH_PARTY_AD_EXITED_EARLY_MESSAGE);
    } else {
      setEarlyExitError(null);
      setIsRunning(true);
    }
  }, [open]);

  const completeAdGate = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedRef.current) return;
    completedRef.current = true;
    setIsRunning(false);
    setSecondsLeft(0);
    setEntering(true);
    setEarlyExitError(null);

    void Promise.resolve(onCompleteRef.current())
      .catch(() => {
        if (!cancelledRef.current) {
          completedRef.current = false;
          setEntering(false);
          setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
        }
      });
  }, []);

  useEffect(() => {
    if (!open || !isRunning || entering || completedRef.current) return;

    const handleVisibilityChange = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      if (document.visibilityState === 'hidden') {
        cancelAndResetToFull(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const intervalId = window.setInterval(() => {
      if (!openRef.current || cancelledRef.current || completedRef.current) {
        window.clearInterval(intervalId);
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        window.clearInterval(intervalId);
        cancelAndResetToFull(true);
        return;
      }
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          completeAdGate();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, isRunning, entering, cancelAndResetToFull, completeAdGate]);

  if (!open) return null;

  const handleCloseEarly = () => {
    if (entering || spendingCoins) return;
    const exitedBeforeZero = !completedRef.current;
    cancelledRef.current = true;
    cancelAndResetToFull(false);
    if (exitedBeforeZero) {
      onEarlyExit?.(WATCH_PARTY_AD_EXITED_EARLY_MESSAGE);
    }
    onCancel();
  };

  const handleRestartCountdown = () => {
    if (entering || spendingCoins) return;
    cancelledRef.current = false;
    completedRef.current = false;
    setEarlyExitError(null);
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    setIsRunning(true);
  };

  const handleCoinEntryClick = async () => {
    if (!onEnterWithCoins || playerCoins < entryCoinCost || spendingCoins || entering) return;
    cancelledRef.current = true;
    setIsRunning(false);
    setEarlyExitError(null);
    setSpendingCoins(true);
    try {
      const ok = await onEnterWithCoins();
      if (!ok) {
        cancelledRef.current = false;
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
  const activeSponsorHref = resolveSponsorLink(sponsorUrl || DEFAULT_SPONSOR_URL);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch 20s Ad to Enter Watch Party"
      className="fixed inset-0 z-[2147483600] bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#1B150A] via-[#100D08] to-[#08080A] border border-[#D4AF37]/55 shadow-[0_0_75px_rgba(212,175,55,0.28)] p-5 sm:p-6 text-center space-y-4 overflow-hidden">
        {!entering && !spendingCoins && (
          <button
            type="button"
            onClick={handleCloseEarly}
            aria-label="Close ad modal"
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
              : isRunning
                ? `Sponsored Ad (${secondsLeft}s)`
                : 'Watch Full 20s Ad to Enter'}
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
            Keep this screen visible for the full {WATCH_PARTY_ENTRY_AD_SECONDS}-second countdown to unlock free access to this Watch Party lobby.
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-white/10 text-[10px] font-semibold text-amber-200/90">
            <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Switching tabs or closing early resets timer to {WATCH_PARTY_ENTRY_AD_SECONDS}s</span>
          </div>
          <p className="text-[10px] text-zinc-500 truncate">Sponsor: {activeSponsorHref}</p>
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

        {/* Strict 1000ms Progress Countdown */}
        <div className="space-y-2.5">
          <div className="relative w-full overflow-hidden min-h-[52px] px-4 rounded-2xl bg-[#151109] border border-[#D4AF37]/80 text-[#FFF8E7] text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 gold-gradient-bg opacity-85 transition-[width] duration-500 ease-linear"
              style={{ width: `${entering ? 100 : progressPct}%` }}
            />
            <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {entering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                  <span>Entering Watch Party...</span>
                </>
              ) : isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#FFF3B0]" />
                  <span>Unlocking Room in {secondsLeft}s...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current text-[#FFF3B0]" />
                  <span>Timer Reset · {secondsLeft}s Remaining</span>
                </>
              )}
            </span>
          </div>

          {!isRunning && !entering && (
            <button
              type="button"
              onClick={handleRestartCountdown}
              className="w-full min-h-[48px] px-4 rounded-2xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(212,175,55,0.45)] hover:brightness-105 cursor-pointer transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Watch Full {WATCH_PARTY_ENTRY_AD_SECONDS}s Ad</span>
            </button>
          )}

          {onEnterWithCoins && !entering && (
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
          )}

          {!entering && !spendingCoins && (
            <button
              type="button"
              onClick={handleCloseEarly}
              className="inline-block text-xs font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-4 cursor-pointer pt-1"
            >
              Exit Ad (Cancels Unlock)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
