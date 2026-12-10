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

const REQUIRED_AD_MS = WATCH_PARTY_ENTRY_AD_SECONDS * 1000;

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
  sponsorUrl,
  playerCoins = 0,
  entryCoinCost = WATCH_PARTY_ENTRY_COIN_COST,
  onComplete,
  onEnterWithCoins,
  onOpenCoinStore,
  onEarlyExit,
  onCancel,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(WATCH_PARTY_ENTRY_AD_SECONDS);
  const [adStarted, setAdStarted] = useState(false);
  const [isCountingAway, setIsCountingAway] = useState(false);
  const [isTabPaused, setIsTabPaused] = useState(false);
  const [entering, setEntering] = useState(false);
  const [spendingCoins, setSpendingCoins] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const cancelledRef = useRef(false);
  const completedRef = useRef(false);
  const adStartedRef = useRef(false);
  const externalTabModeRef = useRef(false);
  const adClickedAtRef = useRef<number | null>(null);
  const accumulatedAwayMsRef = useRef(0);
  const awayStartedAtRef = useRef<number | null>(null);
  const accumulatedVisibleMsRef = useRef(0);
  const lastVisibleTickRef = useRef<number | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const completeAdGate = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedRef.current) return;
    completedRef.current = true;
    adStartedRef.current = false;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
    setIsCountingAway(false);
    setIsTabPaused(false);
    setSecondsLeft(0);
    setEntering(true);
    setStatusNotice(null);

    void Promise.resolve(onCompleteRef.current()).catch(() => {
      if (!cancelledRef.current) {
        completedRef.current = false;
        adStartedRef.current = false;
        externalTabModeRef.current = false;
        accumulatedAwayMsRef.current = 0;
        accumulatedVisibleMsRef.current = 0;
        setAdStarted(false);
        setEntering(false);
        setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      }
    });
  }, []);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedRef.current = false;
      adStartedRef.current = false;
      externalTabModeRef.current = false;
      adClickedAtRef.current = null;
      accumulatedAwayMsRef.current = 0;
      awayStartedAtRef.current = null;
      accumulatedVisibleMsRef.current = 0;
      lastVisibleTickRef.current = null;
      setAdStarted(false);
      setIsCountingAway(false);
      setIsTabPaused(false);
      setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
      setEntering(false);
      setSpendingCoins(false);
      setStatusNotice(null);
      return;
    }

    cancelledRef.current = false;
    completedRef.current = false;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    adClickedAtRef.current = null;
    accumulatedAwayMsRef.current = 0;
    awayStartedAtRef.current = null;
    accumulatedVisibleMsRef.current = 0;
    lastVisibleTickRef.current = null;
    setAdStarted(false);
    setIsCountingAway(false);
    setIsTabPaused(false);
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    setEntering(false);
    setSpendingCoins(false);
    setStatusNotice(null);
  }, [open]);

  useEffect(() => {
    if (!open || entering || completedRef.current) return;

    const tickCountdown = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      if (typeof document === 'undefined') return;

      if (externalTabModeRef.current) {
        if (!document.hidden || awayStartedAtRef.current === null) return;
        const totalAwayMs =
          accumulatedAwayMsRef.current + Math.max(0, Date.now() - awayStartedAtRef.current);
        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        const nextSeconds = Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
        setSecondsLeft(nextSeconds);
        return;
      }

      if (!adStartedRef.current) return;

      if (document.hidden || document.visibilityState !== 'visible') {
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

      const totalVisibleMs = accumulatedVisibleMsRef.current;
      const elapsedSeconds = Math.floor(totalVisibleMs / 1000);
      const nextSeconds = Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
      setSecondsLeft(nextSeconds);

      if (totalVisibleMs >= REQUIRED_AD_MS) {
        completeAdGate();
      }
    };

    const handleVisibilityChange = () => {
      if (!openRef.current || cancelledRef.current || completedRef.current) return;
      if (typeof document === 'undefined') return;

      const now = Date.now();

      if (document.hidden) {
        lastVisibleTickRef.current = null;

        // If user clicked the ad link and the browser immediately focused the external sponsor tab (<1.5s),
        // track away duration in external sponsor tab mode.
        const justClickedAd =
          adClickedAtRef.current !== null && now - adClickedAtRef.current <= 1500;
        if (justClickedAd) {
          externalTabModeRef.current = true;
        }

        if (externalTabModeRef.current) {
          if (awayStartedAtRef.current === null) {
            awayStartedAtRef.current = now;
          }
          setIsCountingAway(true);
          setIsTabPaused(false);
          setStatusNotice(null);
          tickCountdown();
          return;
        }

        // Anti-cheat pause for in-modal 10s ad countdown when user switches tabs / minimizes
        if (adStartedRef.current) {
          setIsTabPaused(true);
          setStatusNotice('Ad countdown paused while tab was minimized or inactive');
        }
        return;
      }

      // User returned to the app (document.hidden === false)
      setIsCountingAway(false);

      if (externalTabModeRef.current) {
        if (awayStartedAtRef.current === null) return;
        const sessionAwayMs = Math.max(0, now - awayStartedAtRef.current);
        awayStartedAtRef.current = null;

        const totalAwayMs = accumulatedAwayMsRef.current + sessionAwayMs;
        accumulatedAwayMsRef.current = totalAwayMs;

        if (totalAwayMs >= REQUIRED_AD_MS) {
          completeAdGate();
          return;
        }

        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        const remainingSeconds = Math.max(1, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
        setSecondsLeft(remainingSeconds);
        setIsTabPaused(true);
        setStatusNotice(
          `Ad paused — stay on the sponsor page for ${remainingSeconds}s more`
        );
        return;
      }

      if (adStartedRef.current) {
        lastVisibleTickRef.current = now;
        setIsTabPaused(false);
      }
    };

    const intervalId = window.setInterval(tickCountdown, 200);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, entering, completeAdGate]);

  if (!open) return null;

  const activeSponsorHref = MONETAG_AD_URL;
  const canAffordCoins = playerCoins >= entryCoinCost;

  const handleCloseEarly = () => {
    if (entering || spendingCoins) return;
    const exitedBeforeZero = !completedRef.current;
    cancelledRef.current = true;
    completedRef.current = false;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
    setAdStarted(false);
    setIsCountingAway(false);
    setIsTabPaused(false);
    setSecondsLeft(WATCH_PARTY_ENTRY_AD_SECONDS);
    if (exitedBeforeZero) {
      onEarlyExit?.(
        `Ad exited early — watch the full ${WATCH_PARTY_ENTRY_AD_SECONDS}s to enter`
      );
    }
    onCancel();
  };

  const handleCoinEntryClick = async () => {
    if (spendingCoins || entering) return;

    if (!canAffordCoins) {
      setStatusNotice(
        `Insufficient coins (${playerCoins.toLocaleString()} / ${entryCoinCost.toLocaleString()} required). Opening Coin Store...`
      );
      onOpenCoinStore?.();
      return;
    }

    if (!onEnterWithCoins) return;
    cancelledRef.current = true;
    adStartedRef.current = false;
    externalTabModeRef.current = false;
    awayStartedAtRef.current = null;
    lastVisibleTickRef.current = null;
    setIsCountingAway(false);
    setIsTabPaused(false);
    setStatusNotice(null);
    setSpendingCoins(true);
    try {
      const ok = await onEnterWithCoins();
      if (!ok) {
        cancelledRef.current = false;
        setStatusNotice(
          `Unable to spend ${entryCoinCost.toLocaleString()} Coins. Please top up in Coin Store.`
        );
      }
    } finally {
      setSpendingCoins(false);
    }
  };

  const handleStartAdCountdown = () => {
    if (cancelledRef.current || completedRef.current || entering || spendingCoins) return;
    adStartedRef.current = true;
    adClickedAtRef.current = Date.now();
    lastVisibleTickRef.current = Date.now();
    setAdStarted(true);
    setIsTabPaused(false);
    setStatusNotice(null);
  };

  const progressPct = Math.min(
    100,
    Math.max(
      0,
      ((WATCH_PARTY_ENTRY_AD_SECONDS - secondsLeft) / WATCH_PARTY_ENTRY_AD_SECONDS) * 100
    )
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Party Lobby Entry Gate"
      className="fixed inset-0 z-[95] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#171236] via-[#0E0D1D] to-[#08080E] border border-indigo-400/50 shadow-[0_0_70px_rgba(99,102,241,0.32)] p-5 sm:p-6 text-center space-y-4 overflow-hidden">
        {!entering && !spendingCoins && (
          <button
            type="button"
            onClick={handleCloseEarly}
            aria-label="Close Lobby Entry Gate"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-1.5 pt-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/45 text-[10px] font-black uppercase tracking-widest text-indigo-200">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
            <span>Lobby Entry Gate</span>
          </div>

          <h2 className="text-lg sm:text-xl font-display font-extrabold text-white leading-tight">
            {entering
              ? 'Watch Party Unlocked!'
              : isTabPaused
                ? `Ad Paused (${secondsLeft}s left)`
                : adStarted || isCountingAway
                  ? `Ad Countdown (${secondsLeft}s left)`
                  : 'Unlock Watch Party Lobby'}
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

        {/* Info Banner */}
        <div className="rounded-2xl border border-indigo-400/30 bg-gradient-to-br from-indigo-950/75 via-[#111022] to-[#0A0A12] p-4 space-y-2 text-center shadow-inner">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.4)]">
            <Sparkles className="w-5 h-5" />
          </div>
          <p className="text-sm font-display font-extrabold text-white">
            Choose How to Enter Lobby
          </p>
          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Pay {entryCoinCost.toLocaleString()} Coins for instant admission or watch a quick{' '}
            {WATCH_PARTY_ENTRY_AD_SECONDS}-second ad to enter free.
          </p>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-white/10 text-[10px] font-semibold text-indigo-200">
            <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Anti-cheat active · countdown pauses if you switch tabs</span>
          </div>
        </div>

        {statusNotice && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/80 border border-rose-400/65 px-3.5 py-2.5 text-xs font-bold text-rose-200 flex items-center justify-center gap-2 text-left"
          >
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Option A (Pay 2,000 Coins) + Option B (Watch 10-Second Ad with Anti-Cheat Timer) */}
        <div className="space-y-2.5">
          {/* Countdown Progress Bar */}
          {(adStarted || isCountingAway || entering) && (
            <div className="relative w-full overflow-hidden min-h-[48px] px-4 rounded-2xl bg-[#0D1024] border border-cyan-400/55 text-white text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.28)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-500 via-indigo-500 to-amber-400 opacity-85 transition-[width] duration-200 ease-linear"
                style={{ width: `${entering ? 100 : progressPct}%` }}
              />
              <span className="relative z-10 inline-flex items-center gap-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {entering ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Entering Watch Party...</span>
                  </>
                ) : isTabPaused ? (
                  <>
                    <Play className="w-4 h-4 fill-current text-amber-200" />
                    <span>Paused · {secondsLeft}s Remaining</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-cyan-200" />
                    <span>Unlocking Room in {secondsLeft}s...</span>
                  </>
                )}
              </span>
            </div>
          )}

          {/* Option A: Pay 2,000 Coins */}
          {onEnterWithCoins && !entering && (
            <button
              type="button"
              disabled={spendingCoins}
              onClick={() => void handleCoinEntryClick()}
              className={`w-full min-h-[48px] px-4 rounded-2xl border text-xs sm:text-sm font-black inline-flex items-center justify-between gap-2 transition cursor-pointer ${
                canAffordCoins
                  ? 'gold-gradient-bg border-amber-200 text-[#181307] shadow-[0_8px_22px_rgba(212,175,55,0.35)] hover:brightness-105 active:scale-[0.98]'
                  : 'bg-amber-400/10 hover:bg-amber-400/20 border-amber-400/45 text-[#FCE7A2]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {spendingCoins ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Coins className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {spendingCoins
                    ? 'Unlocking with Coins...'
                    : `Pay ${entryCoinCost.toLocaleString()} Coins to Enter`}
                </span>
              </span>
              <span className="font-mono-num text-[11px] opacity-90 shrink-0">
                {canAffordCoins
                  ? `Bal: ${playerCoins.toLocaleString()}`
                  : 'Buy Coins'}
              </span>
            </button>
          )}

          {/* Option B: Watch 10-Second Ad */}
          {!entering && (
            <a
              href={activeSponsorHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleStartAdCountdown}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(34,211,238,0.32)] hover:brightness-110 active:scale-[0.98] transition"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>
                {adStarted || isCountingAway
                  ? `Watch 10s Ad (${secondsLeft}s left)`
                  : `Watch ${WATCH_PARTY_ENTRY_AD_SECONDS}-Second Ad to Enter Free`}
              </span>
            </a>
          )}

          {!entering && !spendingCoins && (
            <button
              type="button"
              onClick={handleCloseEarly}
              className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-zinc-400 hover:text-rose-300 underline underline-offset-4 cursor-pointer pt-1"
            >
              <span>Cancel &amp; Go Back</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
