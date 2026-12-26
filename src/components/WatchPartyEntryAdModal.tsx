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
  resolveSponsorLink,
  WATCH_PARTY_ENTRY_AD_SECONDS,
  WATCH_PARTY_ENTRY_COIN_COST,
} from '../constants';

export const WATCH_PARTY_AD_EXITED_EARLY_MESSAGE =
  `Ad exited early — watch the ${WATCH_PARTY_ENTRY_AD_SECONDS}s sponsor ad to enter`;

const REQUIRED_AD_MS = WATCH_PARTY_ENTRY_AD_SECONDS * 1000;
const LOBBY_AD_PROGRESS_PREFIX = 'dramawin_lobby_ad_progress_v2_';

function getProgressKey(roomCode?: string): string {
  const clean = (roomCode || 'default').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return `${LOBBY_AD_PROGRESS_PREFIX}${clean || 'default'}`;
}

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
  const [statusNotice, setStatusNotice] = useState<{
    tone: 'success' | 'warning';
    text: string;
  } | null>(null);

  const onCompleteRef = useRef(onComplete);
  const onEnterWithCoinsRef = useRef(onEnterWithCoins);
  const openRef = useRef(open);
  const roomCodeRef = useRef(roomCode);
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
    onEnterWithCoinsRef.current = onEnterWithCoins;
  }, [onEnterWithCoins]);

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
    if (typeof document !== 'undefined') {
      document.title = 'DramaWin';
    }
  }, []);

  const finishAd = useCallback(() => {
    if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
    completedAllRef.current = true;
    resetCurrentAdTimer();
    setEntering(true);
    setStatusNotice({
      tone: 'success',
      text: `${WATCH_PARTY_ENTRY_AD_SECONDS}s Sponsor Ad Verified! Entering Watch Party...`,
    });

    if (typeof document !== 'undefined') {
      document.title = 'DramaWin';
    }

    void Promise.resolve(onCompleteRef.current()).catch(() => {
      if (!cancelledRef.current) {
        completedAllRef.current = false;
        setEntering(false);
        resetCurrentAdTimer();
      }
    });
  }, [resetCurrentAdTimer]);

  useEffect(() => {
    if (!open) {
      cancelledRef.current = true;
      completedAllRef.current = false;
      resetCurrentAdTimer();
      setEntering(false);
      setSpendingCoins(false);
      setStatusNotice(null);
      if (typeof document !== 'undefined') {
        document.title = 'DramaWin';
      }
      return;
    }

    cancelledRef.current = false;
    completedAllRef.current = false;
    resetCurrentAdTimer();
    setEntering(false);
    setSpendingCoins(false);
    setStatusNotice(null);
  }, [open, roomCode, resetCurrentAdTimer]);

  useEffect(() => {
    if (!open || entering || completedAllRef.current) return;

    const tickCountdown = () => {
      if (!openRef.current || cancelledRef.current || completedAllRef.current) return;
      if (typeof document === 'undefined') return;

      if (externalTabModeRef.current && document.hidden && awayStartedAtRef.current !== null) {
        const totalAwayMs =
          accumulatedAwayMsRef.current + Math.max(0, Date.now() - awayStartedAtRef.current);
        const elapsedSeconds = Math.floor(totalAwayMs / 1000);
        const remaining = Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
        setSecondsLeft(remaining);

        if (remaining > 0) {
          document.title = `⏳ ${remaining}s left — DramaWin`;
        } else {
          document.title = `✅ ${WATCH_PARTY_ENTRY_AD_SECONDS}s Done! Return to DramaWin`;
        }
        return;
      }

      if (!adStartedRef.current) return;

      if (document.hidden || document.visibilityState !== 'visible') {
        lastVisibleTickRef.current = null;
        return;
      }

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
      const remaining = Math.max(0, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
      setSecondsLeft(remaining);

      if (remaining > 0) {
        document.title = `⏳ ${remaining}s left — DramaWin`;
      } else {
        document.title = `✅ ${WATCH_PARTY_ENTRY_AD_SECONDS}s Done! Return to DramaWin`;
      }

      if (totalVisibleMs >= REQUIRED_AD_MS) {
        finishAd();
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
            text: `${WATCH_PARTY_ENTRY_AD_SECONDS}s Sponsor Ad paused while tab was minimized.`,
          });
        }
        return;
      }

      // User returned to the app
      setIsCountingAway(false);
      if (typeof document !== 'undefined') {
        document.title = 'DramaWin';
      }

      if (externalTabModeRef.current) {
        if (awayStartedAtRef.current === null) return;
        const sessionAwayMs = Math.max(0, now - awayStartedAtRef.current);
        awayStartedAtRef.current = null;

        const totalMs =
          accumulatedAwayMsRef.current + accumulatedVisibleMsRef.current + sessionAwayMs;
        accumulatedAwayMsRef.current += sessionAwayMs;

        if (totalMs >= REQUIRED_AD_MS) {
          finishAd();
          return;
        }

        const elapsedSeconds = Math.floor(totalMs / 1000);
        const remainingSeconds = Math.max(1, WATCH_PARTY_ENTRY_AD_SECONDS - elapsedSeconds);
        setSecondsLeft(remainingSeconds);
        setIsTabPaused(true);
        setStatusNotice({
          tone: 'warning',
          text: `Returned early (${elapsedSeconds}s/${WATCH_PARTY_ENTRY_AD_SECONDS}s) — stay on the sponsor offer for ${WATCH_PARTY_ENTRY_AD_SECONDS}s to enter free.`,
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
      if (typeof document !== 'undefined') {
        document.title = 'DramaWin';
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [open, entering, finishAd]);

  if (!open) return null;

  const activeSponsorHref = resolveSponsorLink(sponsorUrl);
  const canAffordCoins = playerCoins >= entryCoinCost;
  const progressPct = Math.min(
    100,
    Math.max(
      0,
      ((WATCH_PARTY_ENTRY_AD_SECONDS - secondsLeft) / WATCH_PARTY_ENTRY_AD_SECONDS) * 100
    )
  );

  const handleCloseEarly = () => {
    if (entering || spendingCoins) return;
    const exitedBeforeDone = !completedAllRef.current;
    cancelledRef.current = true;
    resetCurrentAdTimer();
    setStatusNotice(null);
    if (exitedBeforeDone) {
      onEarlyExit?.(WATCH_PARTY_AD_EXITED_EARLY_MESSAGE);
    }
    onCancel();
  };

  const handleCoinEntryClick = async (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (spendingCoins || entering) return;

    if (!canAffordCoins) {
      setStatusNotice({
        tone: 'warning',
        text: `Insufficient coins (${playerCoins.toLocaleString()} / ${entryCoinCost.toLocaleString()} required). Opening Coin Store...`,
      });
      onOpenCoinStore?.();
      return;
    }

    const enterFn = onEnterWithCoinsRef.current;
    if (!enterFn) return;
    cancelledRef.current = true;
    resetCurrentAdTimer();
    setStatusNotice(null);
    setSpendingCoins(true);
    try {
      const ok = await enterFn();
      if (!ok) {
        cancelledRef.current = false;
        setStatusNotice({
          tone: 'warning',
          text: `Unable to spend ${entryCoinCost.toLocaleString()} Coins right now. Please try again.`,
        });
      }
    } catch {
      cancelledRef.current = false;
      setStatusNotice({
        tone: 'warning',
        text: `Unable to spend ${entryCoinCost.toLocaleString()} Coins right now. Please try again.`,
      });
    } finally {
      setSpendingCoins(false);
    }
  };

  const handleStartAdCountdown = () => {
    if (cancelledRef.current || completedAllRef.current || entering || spendingCoins) return;
    try {
      window.open(activeSponsorHref, '_blank', 'noopener,noreferrer');
    } catch {
      // Fallback ignored if blocked by browser
    }
    adStartedRef.current = true;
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
      <div className="relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#2A0B14] via-[#1E080E] to-[#0D0B0E] border border-[#5C1D2E]/60 shadow-[0_0_70px_rgba(225,29,72,0.3)] p-4 sm:p-6 text-center space-y-3.5 my-auto">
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
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E11D48]/20 border border-[#5C1D2E]/50 text-[10px] font-black uppercase tracking-widest text-[#FDA4AF]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E11D48]" />
            <span>Unlock Free Lobby Pass</span>
          </div>

          <h2 className="text-lg sm:text-xl font-display font-extrabold text-white leading-tight">
            {entering
              ? 'Watch Party Unlocked!'
              : isTabPaused
                ? `Ad Paused (${secondsLeft}s left)`
                : adStarted || isCountingAway
                  ? `Watching ${WATCH_PARTY_ENTRY_AD_SECONDS}s Sponsor Ad (${secondsLeft}s)`
                  : `Watch 1 Ad (${WATCH_PARTY_ENTRY_AD_SECONDS}s) to Enter Free`}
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

        {/* Sponsor Ad Progress Card */}
        <div className="rounded-2xl border border-[#5C1D2E]/60 bg-gradient-to-br from-[#240A12] via-[#14060B] to-[#0D0B0E] p-3.5 sm:p-4 space-y-2.5 text-center shadow-inner">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
              <span>Sponsor Ad Verification</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E11D48]/20 border border-[#5C1D2E]/50 font-mono-num text-xs font-black text-[#FDA4AF]">
              {secondsLeft}s
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={Math.round(progressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${WATCH_PARTY_ENTRY_AD_SECONDS} second sponsor ad progress`}
            className="w-full h-2.5 bg-white/15 rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-[#FF6B00] rounded-full transition-all duration-300 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <p className="text-[11px] text-zinc-300 leading-relaxed">
            Stay on the opened sponsor offer tab for a full <strong className="text-white">{WATCH_PARTY_ENTRY_AD_SECONDS} seconds</strong> to unlock instant free entry.
          </p>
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
            <div className="relative w-full overflow-hidden min-h-[46px] px-4 rounded-2xl bg-[#1E080E] border border-[#E11D48]/60 text-white text-xs sm:text-sm font-extrabold font-mono-num flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(225,29,72,0.28)]">
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-cyan-400 to-[#FF6B00] opacity-85 transition-[width] duration-200 ease-linear"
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
                    <Play className="w-4 h-4 fill-current text-[#FDA4AF]" />
                    <span>Paused · {secondsLeft}s left (Stay {WATCH_PARTY_ENTRY_AD_SECONDS}s)</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#FDA4AF]" />
                    <span>Verifying Sponsor Ad · {secondsLeft}s</span>
                  </>
                )}
              </span>
            </div>
          )}

          {/* Option A: Pay Coins (separate handler from explicit Buy Coins button) */}
          {onEnterWithCoins && !entering && (
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                disabled={spendingCoins}
                onClick={(e) => void handleCoinEntryClick(e)}
                className={`flex-1 min-w-0 min-h-[46px] px-3.5 rounded-2xl border text-xs sm:text-sm font-black inline-flex items-center justify-between gap-2 transition cursor-pointer ${
                  canAffordCoins
                    ? 'bg-[#E11D48] hover:bg-[#BE123C] border-rose-300 text-[#FFFFFF] shadow-[0_8px_22px_rgba(225,29,72,0.35)] active:scale-[0.98]'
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
                      : `Pay ${entryCoinCost.toLocaleString()} Coins`}
                  </span>
                </span>
                <span className="font-mono-num text-[11px] opacity-90 shrink-0">
                  Bal: {playerCoins.toLocaleString()}
                </span>
              </button>

              {onOpenCoinStore && (
                <button
                  type="button"
                  disabled={spendingCoins}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenCoinStore();
                  }}
                  className="shrink-0 min-h-[46px] px-3.5 rounded-2xl bg-[#2E0D17] hover:bg-[#3A111D] border border-[#5C1D2E]/70 text-[#FDA4AF] hover:text-white text-xs font-extrabold whitespace-nowrap transition cursor-pointer disabled:opacity-50"
                >
                  Buy Coins
                </button>
              )}
            </div>
          )}

          {/* Option B: Watch 1 Sponsor Ad (20s) */}
          {!entering && (
            <button
              type="button"
              onClick={handleStartAdCountdown}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(225,29,72,0.35)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>
                {isTabPaused
                  ? `Resume Ad (${secondsLeft}s left) ↗`
                  : adStarted || isCountingAway
                    ? `Sponsor Open (${secondsLeft}s remaining) ↗`
                    : `Watch 1 Ad (${WATCH_PARTY_ENTRY_AD_SECONDS}s) to Enter Free ↗`}
              </span>
            </button>
          )}

          {!entering && !spendingCoins && (
            <button
              type="button"
              onClick={handleCloseEarly}
              className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-zinc-400 hover:text-[#FDA4AF] underline underline-offset-4 cursor-pointer pt-1"
            >
              <span>Cancel &amp; Go Back</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
