import React, { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { COIN_POT_CYCLE_SECONDS } from '../constants';
import { GoldenCoinPotWidget } from './GoldenCoinPotWidget';
import { RealisticGoldCoin } from './RealisticGoldCoin';

interface TournamentProgressBarProps {
  weeklyCoins: number;
  threshold: number;
  className?: string;
}

export const TournamentProgressBar: React.FC<TournamentProgressBarProps> = ({
  weeklyCoins,
  threshold,
  className = '',
}) => {
  const safeWeekly = Math.max(0, Number.isFinite(weeklyCoins) ? weeklyCoins : 0);
  const safeThreshold = Math.max(500000, threshold || 500000);
  const pct = Math.min(100, Math.max(0, (safeWeekly / safeThreshold) * 100));
  const isQualified = safeWeekly >= safeThreshold;

  return (
    <div
      aria-label={`Tournament progress: ${safeWeekly.toLocaleString()} of ${safeThreshold.toLocaleString()} coins`}
      className={`pointer-events-none select-none w-full max-w-[340px] rounded-full bg-black/68 backdrop-blur-md border border-[#D4AF37]/40 px-2.5 py-1 shadow-[0_4px_16px_rgba(0,0,0,0.65)] flex items-center gap-2 ${className}`}
    >
      <Trophy
        className={`w-3.5 h-3.5 shrink-0 ${
          isQualified ? 'text-emerald-300' : 'text-[#FBBF24]'
        }`}
      />
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[9.5px] leading-none font-bold">
          <span className="uppercase tracking-wider text-amber-200/90 truncate">
            {isQualified ? 'Qualified!' : 'Tournament'}
          </span>
          <span className="font-mono-num text-[#FFF8E7] tabular-nums whitespace-nowrap shrink-0">
            {safeWeekly.toLocaleString()} / {safeThreshold.toLocaleString()} Coins
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              isQualified
                ? 'bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                : 'bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
            }`}
            style={{ width: `${pct > 0 ? Math.max(2, pct) : 0}%` }}
          />
        </div>
      </div>
    </div>
  );
};

interface PlaybackCoinPotProps {
  isPlaying: boolean;
  rewardAmount?: number;
  cycleSeconds?: number;
  onClaimCoins?: () => Promise<void> | void;
  className?: string;
}

export const PlaybackCoinPot: React.FC<PlaybackCoinPotProps> = ({
  isPlaying,
  rewardAmount = 300,
  cycleSeconds = COIN_POT_CYCLE_SECONDS,
  onClaimCoins,
  className = '',
}) => {
  const safeCycle = Math.max(5, cycleSeconds || COIN_POT_CYCLE_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [burstId, setBurstId] = useState<number | null>(null);
  const lastTickMsRef = useRef<number | null>(null);
  const isReady = elapsedSec >= safeCycle;

  useEffect(() => {
    if (!isPlaying || isReady) {
      lastTickMsRef.current = null;
      return;
    }

    lastTickMsRef.current = performance.now();
    const timerId = window.setInterval(() => {
      const now = performance.now();
      const prev = lastTickMsRef.current ?? now;
      lastTickMsRef.current = now;
      const deltaSec = Math.min(1, Math.max(0, (now - prev) / 1000));
      if (deltaSec <= 0) return;
      setElapsedSec((curr) => Math.min(safeCycle, curr + deltaSec));
    }, 250);

    return () => {
      window.clearInterval(timerId);
      lastTickMsRef.current = null;
    };
  }, [isPlaying, isReady, safeCycle]);

  const progressPct = Math.min(100, Math.max(0, (elapsedSec / safeCycle) * 100));

  const handleClaim = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isReady || claiming) return;
    setClaiming(true);
    try {
      await onClaimCoins?.();
      const nextBurst = Date.now();
      setBurstId(nextBurst);
      window.setTimeout(() => {
        setBurstId((curr) => (curr === nextBurst ? null : curr));
      }, 1250);
    } finally {
      setElapsedSec(0);
      setClaiming(false);
    }
  };

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      {burstId !== null && (
        <div
          key={burstId}
          aria-hidden="true"
          className="coin-shoot-up pointer-events-none absolute -top-6 right-1 z-50 flex flex-col items-center gap-0.5"
        >
          <RealisticGoldCoin sizePx={34} emblem="$" />
          <span className="px-2 py-0.5 rounded-full gold-gradient-bg text-[#181307] font-mono-num text-[10px] font-extrabold shadow-lg whitespace-nowrap">
            +{rewardAmount.toLocaleString()}
          </span>
        </div>
      )}

      {isReady && onClaimCoins ? (
        <button
          type="button"
          onClick={(e) => void handleClaim(e)}
          disabled={claiming}
          aria-label={`Claim +${rewardAmount.toLocaleString()} Coins`}
          className="pointer-events-auto relative flex flex-col items-center cursor-pointer active:scale-95 transition focus:outline-none disabled:opacity-70 animate-pulse"
        >
          <GoldenCoinPotWidget
            progress={100}
            rewardAmount={rewardAmount}
            isActive
            isInWatchLobby={false}
            activeLobby={false}
          />
          <span className="mt-0.5 px-2 py-0.5 rounded-full gold-gradient-bg text-[#181307] text-[9px] font-black uppercase tracking-wider shadow-lg whitespace-nowrap">
            {claiming ? 'Claiming...' : 'Claim!'}
          </span>
        </button>
      ) : (
        <GoldenCoinPotWidget
          progress={progressPct}
          rewardAmount={rewardAmount}
          isActive={isPlaying}
          isInWatchLobby={false}
          activeLobby={false}
        />
      )}
    </div>
  );
};
