import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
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
  WATCH_PARTY_ENTRY_AD_COUNT,
  WATCH_PARTY_ENTRY_AD_SECONDS,
  WATCH_PARTY_ENTRY_COIN_COST,
} from '../constants';

export const WATCH_PARTY_AD_EXITED_EARLY_MESSAGE =
  'Ad exited early — watch all 5 ads to enter';

const REQUIRED_AD_MS = WATCH_PARTY_ENTRY_AD_SECONDS * 1000;
const LOBBY_AD_PROGRESS_PREFIX = 'dramawin_lobby_ad_progress_v1_';

function getProgressKey(roomCode?: string): string {
  const clean = (roomCode || 'default').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return `${LOBBY_AD_PROGRESS_PREFIX}${clean || 'default'}`;
}

function loadLobbyAdsWatched(roomCode?: string, maxCount = WATCH_PARTY_ENTRY_AD_COUNT): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getProgressKey(roomCode));
    const parsed = Number.parseInt(raw || '0', 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(maxCount, parsed);
  } catch {
    return 0;
  }
}

function saveLobbyAdsWatched(roomCode: string | undefined, count: number): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getProgressKey(roomCode);
    if (count <= 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, String(Math.floor(count)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface WatchPartyEntryAdModalProps {
  open: boolean;
  roomCode?: string;
  roomTitle?: string;
  sponsorUrl?: string;
  playerCoins?: number;
  entryCoinCost?: number;
  requiredAdCount?: number;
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
  requiredAdCount = WATCH_PARTY_ENTRY_AD_COUNT,
  onComplete,
  onEnterWithCoins,
  onOpenCoinStore,
  onEarlyExit,
  onCancel,
}) => {
  const safeRequiredAds = Math.max(1, Math.round(requiredAdCount || WATCH_PARTY_ENTRY_AD_COUNT));

  const [adsWatched, setAdsWatched] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(WATCH_PARTY_ENTRY_AD_SECONDS);
  const [adStarted, setAdStarted] = useState(false);
  const [isCountingAway, setIsCountingAway] = useState(false);
  const [isTabPaused, setIsTabPaused] = useState(false);
  const [entering, setEntering] = useState(false);
  const [spendingCoins, setSpendingCoins] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'success' | 'warning';
    text: string;
  } | null>(null);

  const onCompleteRef = useRef(onComplete);
  const openRef = useRef(open);
  const roomCodeRef = useRef(roomCode);
  const adsWatchedRef = useRef(0);
  const cancelledRef = useRef(false);
  const completedAllRef = useRef(false);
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

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  const resetCurrentAdTimer = useCallback(() => {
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
  }, []);

  const finishAllAds = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
    completedAllRef.current = true;
    saveLobbyAdsWatched(roomCodeRef.current, 0);
    resetCurrentAdTimer();
    setAdsWatched(safeRequiredAds);
    adsWatchedRef.current = safeRequiredAds;
    setEntering(true);
    setStatusNotice({
      tone: 'success',
      text: `${safeRequiredAds}/${safeRequiredAds} Ads Verified! Entering Watch Party...`,
    });

    void Promise.resolve(onCompleteRef.current()).catch(() => {
      if (!cancelledRef.current) {
        completedAllRef.current = false;
        setEntering(false);
        const fallbackCount = Math.max(0, safeRequiredAds - 1);
        adsWatchedRef.current = fallbackCount;
        setAdsWatched(fallbackCount);
        saveLobbyAdsWatched(roomCodeRef.current, fallbackCount);
        resetCurrentAdTimer();
      }
    });
  }, [resetCurrentAdTimer, safeRequiredAds]);

  const registerSingleAdComplete = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
    const nextCount = Math.min(safeRequiredAds, adsWatchedRef.current + 1);
    adsWatchedRef.current = nextCount;
    setAdsWatched(nextCount);
    saveLobbyAdsWatched(roomCodeRef.current, nextCount);
    resetCurrentAdTimer();

    if (nextCount >= safeRequiredAds) {
      finishAllAds();
      return;
    }

    setStatusNotice({
      tone: 'success',
      text: `Ad ${nextCount}/${safeRequiredAds} verified! Tap below to watch Ad ${nextCount + 1}/${safeRequiredAds}.`,
    });
  }, [finishAllAds, resetCurrentAdTimer, safeRequiredAds]);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedAllRef.current = false;
      resetCurrentAdTimer();
      setEntering(false);
      setSpendingCoins(false);
      setStatusNotice(null);
      return;
    }

    cancelledRef.current = false;
    completedAllRef.current = false;
    const storedCount = loadLobbyAdsWatched(roomCode, safeRequiredAds);
    const initialCount = storedCount >= safeRequiredAds ? 0 : storedCount;
    adsWatchedRef.current = initialCount;
    setAdsWatched(initialCount);
    resetCurrentAdTimer();
    setEntering(false);
    setSpendingCoins(false);
    setStatusNotice(
      initialCount > 0
        ? {
            tone: 'success',
            text: `Progress saved: ${initialCount}/${safeRequiredAds} ads completed. Watch ${safeRequiredAds - initialCount} more to enter free!`,
          }
        : null
    );
  }, [open, roomCode, safeRequiredAds, resetCurrentAdTimer]);

  useEffect(() => {
    if (!open || entering || completedAllRef.current) return;

    const tickCountdown = () => {
      if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
      if (typeof document === 'undefined') return;

      if (externalTabModeRef.current && document.hidden && awayStartedAtRef.current !== null) {
        const totalAwayMs =
          accumulatedAwayMsRef.current + Math.max(0, Date.now() - awayStartedAtRef.current);
        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        setSecondsLeft(Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds));
        return;
      }

      if (!adStartedRef.current) return;

      if (document.hidden || document.visibilityState !== 'visible') {
        lastVisibleTickRef.current = null;
        return;
      }

      // If user is in external tab mode and returned early, pause cleanly rather than ticking silently.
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

      const totalVisibleMs = accumulatedVisibleMsRef.current + accumulatedAwayMsRef.current;
      const elapsedSeconds = Math.floor(totalVisibleMs / 1000);
      setSecondsLeft(Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds));

      if (totalVisibleMs >= REQUIRED_AD_MS) {
        registerSingleAdComplete();
      }
    };

    const handleVisibilityChange = () => {
      if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
      if (typeof document === 'undefined') return;

      const now = Date.now();

      if (document.hidden) {
        lastVisibleTickRef.current = null;

        const justClickedAd =
          adClickedAtRef.current !== null && now - adClickedAtRef.current <= 2000;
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

        if (adStartedRef.current) {
          setIsTabPaused(true);
          setStatusNotice({
            tone: 'warning',
            text: `Ad ${Math.min(safeRequiredAds, adsWatchedRef.current + 1)}/${safeRequiredAds} paused while tab was minimized.`,
          });
        }
        return;
      }

      // User returned to the app (document.hidden === false)
      setIsCountingAway(false);

      if (externalTabModeRef.current) {
        if (awayStartedAtRef.current === null) return;
        const sessionAwayMs = Math.max(0, now - awayStartedAtRef.current);
        awayStartedAtRef.current = null;

        const totalMs =
          accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current + sessionAwayMs;
        accumulatedAwayMsRef.current += sessionAwayMs;

        if (totalMs >= REQUIRED_AD_MS) {
          registerSingleAdComplete();
          return;
        }

        const elapsedSeconds = Math.floor(totalMs / 1000);
        const remainingSeconds = Math.max(1, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
        setSecondsLeft(remainingSeconds);
        setIsTabPaused(true);
        setStatusNotice({
          tone: 'warning',
          text: `Returned early — tap below to finish ${remainingSeconds}s on Ad ${Math.min(safeRequiredAds, adsWatchedRef.current + 1)}/${safeRequiredAds}.`,
        });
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
  }, [open, entering, registerSingleAdComplete, safeRequiredAds]);

  if (!open) return null;

  const activeSponsorHref = MONETAG_AD_URL;
  const canAffordCoins = playerCoins >= entryCoinCost;
  const currentAdNumber = Math.min(safeRequiredAds, adsWatched + 1);
  const progressPct = Math.min(
    100,
    Math.max(
      0,
      ((WATCH_PARTY_ENTRY_AD_SECONDS - secondsLeft) / WATCH_PARTY_ENTRY_AD_SECONDS) * 100
    )
  );

  const handleCloseEarly = () => {
    if (entering || spendingCoins) return;
    const exitedBeforeDone = !completedAllRef.current && adsWatchedRef.current < safeRequiredAds;
    cancelledRef.current = true;
    resetCurrentAdTimer();
    setStatusNotice(null);
    if (exitedBeforeDone) {
      onEarlyExit?.(
        `Lobby entry locked (${adsWatchedRef.current}/${safeRequiredAds} ads watched) — complete ${safeRequiredAds} ads to enter`
      );
    }
    onCancel();
  };

  const handleCoinEntryClick = async () => {
    if (spendingCoins || entering) return;

    if (!canAffordCoins) {
      setStatusNotice({
        tone: 'warning',
        text: `Insufficient coins (${playerCoins.toLocaleString()} / ${entryCoinCost.toLocaleString()} required). Opening Coin Store...`,
      });
      onOpenCoinStore?.();
      return;
    }

    if (!onEnterWithCoins) return;
    cancelledRef.current = true;
    resetCurrentAdTimer();
    setStatusNotice(null);
    setSpendingCoins(true);
    try {
      const ok = await onEnterWithCoins();
      if (ok) {
        saveLobbyAdsWatched(roomCodeRef.current, 0);
      } else {
        cancelledRef.current = false;
        setStatusNotice({
          tone: 'warning',
          text: `Unable to spend ${entryCoinCost.toLocaleString()} Coins. Please top up in Coin Store.`,
        });
      }
    } finally {
      setSpendingCoins(false);
    }
  };

  const handleStartAdCountdown = () => {
    if (cancelledRef.current || completedAllRef.current || entering || spendingCoins) return;
    adStartedRef.current = true;
    // Allow fallback visible countdown if user re-taps Resume after returning early
    if (isTabPaused) {
      externalTabModeRef.current = false;
    }
    adClickedAtRef.current = Date.now();
    lastVisibleTickRef.current = Date.now();
    setAdStarted(true);
    setIsTabPaused(false);
    setStatusNotice(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Watch Party Lobby Entry Gate"
      className="fixed inset-0 z-[95] bg-black/92 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] overflow-y-auto"
    >
      <div className="relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#171236] via-[#0E0D1D] to-[#08080E] border border-indigo-400/50 shadow-[0_0_70px_rgba(99,102,241,0.32)] p-4 sm:p-6 text-center space-y-3.5 my-auto">
        {!entering && !spendingCoins && (
          <button
            type="button"
            onClick={handleCloseEarly}
            aria-label="Close Lobby Entry Gate"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-[#5C1D2E]/50 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition z-10"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-1.5 pt-1 pr-6 pl-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/45 text-[10px] font-black uppercase tracking-widest text-indigo-200">
            <ShieldCheck className="w-3.5 h-3.5 text-rose-300" />
            <span>Lobby Entry Gate</span>
          </div>

          <h2 className="text-lg sm:text-xl font-display font-extrabold text-white leading-tight">
            {entering
              ? 'Watch Party Unlocked!'
              : isTabPaused
                ? `Ad ${currentAdNumber}/${safeRequiredAds} Paused (${secondsLeft}s)`
                : adStarted || isCountingAway
                  ? `Watching Ad ${currentAdNumber}/${safeRequiredAds} (${secondsLeft}s)`
                  : `Watch ${safeRequiredAds} Ads to Enter`}
          </h2>

          {(roomCode || roomTitle) && (
            <p className="text-xs text-zinc-300 line-clamp-1">
              {roomCode ? (
                <span className="font-mono-num font-bold text-[#FDA4AF] mr-1.5">{roomCode}</span>
              ) : null}
              {roomTitle ? <span>· {roomTitle}</span> : null}
            </p>
          )}
        </div>

        {/* 5-Ad Progress Tracker */}
        <div className="rounded-2xl border border-indigo-400/30 bg-gradient-to-br from-indigo-950/75 via-[#111022] to-[#0A0A12] p-3.5 sm:p-4 space-y-2.5 text-center shadow-inner">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-100">
              <Sparkles className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              <span>Free Lobby Pass Progress</span>
            </span>
            <span
              data-testid="lobby-ad-counter"
              className="px-2.5 py-0.5 rounded-full bg-rose-400/15 border border-rose-400/45 font-mono-num text-xs font-black text-[#FDA4AF]"
            >
              {adsWatched}/{safeRequiredAds}
            </span>
          </div>

          {/* 5 Segmented Bars */}
          <div className="grid grid-cols-5 gap-1.5" aria-label={`Ads watched: ${adsWatched} of ${safeRequiredAds}`}>
            {Array.from({ length: safeRequiredAds }, (_, idx) => {
              const step = idx + 1;
              const isDone = adsWatched >= step;
              const isCurrent = step === adsWatched + 1 && (adStarted || isCountingAway || isTabPaused);
              return (
                <div
                  key={step}
                  className="h-2 rounded-full bg-white/10 overflow-hidden border border-[#5C1D2E]/50"
                >
                  <div
                    className={`h-full transition-[width] duration-200 ${
                      isDone
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-300 w-full shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                        : isCurrent
                          ? 'bg-gradient-to-r from-rose-400 via-indigo-400 to-[#E11D48]'
                          : 'w-0'
                    }`}
                    style={isCurrent ? { width: `${progressPct}%` } : undefined}
                  />
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Pay <strong className="text-[#FDA4AF]">{entryCoinCost.toLocaleString()} Coins</strong> for instant entry or watch{' '}
            <strong className="text-rose-200">{safeRequiredAds} quick sponsor ads</strong> ({WATCH_PARTY_ENTRY_AD_SECONDS}s each) to enter free.
          </p>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-[#5C1D2E]/50 text-[10px] font-semibold text-indigo-200">
            <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" />
            <span>Progress saves automatically per room</span>
          </div>
        </div>

        {statusNotice && (
          <div
            role={statusNotice.tone === 'warning' ? 'alert' : 'status'}
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 text-left border ${
              statusNotice.tone === 'success'
                ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200'
                : 'bg-rose-950/80 border-rose-400/65 text-rose-200'
            }`}
          >
            {statusNotice.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            )}
            <span>{statusNotice.text}</span>
          </div>
        )}

        <div className="space-y-2.5">
          {/* Active Ad Countdown Progress Bar */}
          {(adStarted || isCountingAway || entering) && (
            <div className="relative w-full overflow-hidden min-h-[46px] px-4 rounded-2xl bg-[#0D1024] border border-rose-400/55 text-white text-xs sm:text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(253,164,175,0.28)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500 via-indigo-500 to-[#E11D48] opacity-85 transition-[width] duration-200 ease-linear"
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
                    <Play className="w-4 h-4 fill-current text-rose-200" />
                    <span>Paused · {secondsLeft}s left (Ad {currentAdNumber}/{safeRequiredAds})</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-rose-200" />
                    <span>Verifying Ad {currentAdNumber}/{safeRequiredAds} · {secondsLeft}s</span>
                  </>
                )}
              </span>
            </div>
          )}

          {/* Option A: Pay Coins */}
          {onEnterWithCoins && !entering && (
            <button
              type="button"
              disabled={spendingCoins}
              onClick={() => void handleCoinEntryClick()}
              className={`w-full min-h-[46px] px-4 rounded-2xl border text-xs sm:text-sm font-black inline-flex items-center justify-between gap-2 transition cursor-pointer ${
                canAffordCoins
                  ? 'gold-gradient-bg border-rose-200 text-[#FFFFFF] shadow-[0_8px_22px_rgba(225,29,72,0.35)] hover:brightness-105 active:scale-[0.98]'
                  : 'bg-rose-400/10 hover:bg-rose-400/20 border-rose-400/45 text-[#FDA4AF]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                {spendingCoins ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Coins className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {spendingCoins
                    ? 'Unlocking...'
                    : `Pay ${entryCoinCost.toLocaleString()} Coins (Instant)`}
                </span>
              </span>
              <span className="font-mono-num text-[11px] opacity-90 shrink-0">
                {canAffordCoins
                  ? `Bal: ${playerCoins.toLocaleString()}`
                  : 'Buy Coins'}
              </span>
            </button>
          )}

          {/* Option B: Watch 5 Ads */}
          {!entering && (
            <a
              href={activeSponsorHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleStartAdCountdown}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-rose-400 to-blue-500 text-slate-950 text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(253,164,175,0.32)] hover:brightness-110 active:scale-[0.98] transition"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>
                {isTabPaused
                  ? `Resume Ad ${currentAdNumber}/${safeRequiredAds} (${secondsLeft}s left)`
                  : adStarted || isCountingAway
                    ? `Sponsor Open · Ad ${currentAdNumber}/${safeRequiredAds} (${secondsLeft}s)`
                    : `Watch Ad (${currentAdNumber}/${safeRequiredAds}) to Enter Free`}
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
