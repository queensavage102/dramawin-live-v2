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

export const CINEMA_TOOLBAR_GLASS_CLASS =
  'backdrop-blur-md bg-black/45 border border-[#5C1D2E]/50 rounded-full shadow-[0_0_24px_rgba(225,29,72,0.2),0_10px_28px_rgba(0,0,0,0.6)]';

interface CinemaEpisodeMetadataProps {
  seriesTitle: string;
  episodeLabel?: string;
  category?: string;
  className?: string;
}

function formatCompactEpisodeBadge(label?: string): string {
  const raw = (label || '').trim();
  const numMatch = raw.match(/\d+/);
  if (numMatch) {
    return `EP ${numMatch[0].padStart(2, '0')}`;
  }
  if (raw) {
    return raw.toUpperCase().slice(0, 8);
  }
  return 'EP 01';
}

export const CinemaEpisodeMetadata: React.FC<CinemaEpisodeMetadataProps> = ({
  seriesTitle,
  episodeLabel,
  category,
  className = '',
}) => {
  const epBadge = formatCompactEpisodeBadge(episodeLabel);
  const genreLabel = (category || 'Drama').trim() || 'Drama';

  return (
    <div
      className={`pointer-events-none select-none w-full max-w-2xl mx-auto pr-20 pb-2 flex flex-col items-start gap-1 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-[#FFFFFF] text-[10px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(225,29,72,0.4)]">
          <span>{epBadge}</span>
          <span className="opacity-50">/</span>
          <span>HD</span>
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-[#5C1D2E]/50 text-[10px] font-semibold tracking-wide text-rose-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
          {genreLabel} • Original
        </span>
      </div>
      <h2 className="font-sans text-sm sm:text-base font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] line-clamp-1">
        {seriesTitle}
      </h2>
    </div>
  );
};

export const TournamentProgressBar: React.FC<TournamentProgressBarProps> = ({
  weeklyCoins,
  threshold,
  className = '',
}) => {
  const safeWeekly = Math.max(0, Number.isFinite(weeklyCoins) ? weeklyCoins : 0);
  const safeThreshold = Math.max(500000, threshold || 500000);
  const pct = Math.min(100, Math.max(0, (safeWeekly / safeThreshold) * 100));
  const pctLabel = `${pct.toFixed(1)}%`;
  const isQualified = safeWeekly >= safeThreshold;

  return (
    <div
      aria-label={`Tournament progress: ${safeWeekly.toLocaleString()} of ${safeThreshold.toLocaleString()} coins (${pctLabel})`}
      className={`pointer-events-none select-none w-full max-w-[360px] rounded-full bg-black/68 backdrop-blur-md border border-[#5C1D2E]/50 px-2.5 py-1 shadow-[0_4px_18px_rgba(0,0,0,0.7),0_0_16px_rgba(225,29,72,0.12)] flex items-center gap-2 ${className}`}
    >
      <Trophy
        className={`w-3.5 h-3.5 shrink-0 ${
          isQualified ? 'text-emerald-300' : 'text-[#E11D48] drop-shadow-[0_0_6px_rgba(225,29,72,0.5)]'
        }`}
      />
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[9.5px] leading-none font-bold">
          <span className="uppercase tracking-wider text-rose-200/95 truncate">
            {isQualified ? 'Qualified!' : 'Tournament'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-mono-num text-[#FFF8E7] tabular-nums whitespace-nowrap">
              {safeWeekly.toLocaleString()} / {safeThreshold.toLocaleString()} Coins
            </span>
            <span
              className={`px-1.5 py-[1px] rounded-full font-mono-num text-[8.5px] font-black tabular-nums border ${
                isQualified
                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                  : 'bg-rose-400/15 border-[#5C1D2E]/50 text-rose-200'
              }`}
            >
              {pctLabel}
            </span>
          </div>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              isQualified
                ? 'bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                : 'cinema-gold-shimmer shadow-[0_0_10px_rgba(225,29,72,0.75)]'
            }`}
            style={{ width: `${pct > 0 ? Math.max(2.5, pct) : 0}%` }}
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
  playbackTimeSec?: number;
  autoAward?: boolean;
  onClaimCoins?: () => Promise<void> | void;
  className?: string;
}

export const PlaybackCoinPot: React.FC<PlaybackCoinPotProps> = ({
  isPlaying,
  rewardAmount = 300,
  cycleSeconds = COIN_POT_CYCLE_SECONDS,
  playbackTimeSec,
  autoAward = true,
  onClaimCoins,
  className = '',
}) => {
  const safeCycle = Math.max(5, cycleSeconds || COIN_POT_CYCLE_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [claiming, setClaiming] = useState(false);
  const [burstId, setBurstId] = useState<number | null>(null);
  const lastTickMsRef = useRef<number | null>(null);
  const lastPlaybackTimeRef = useRef<number | null>(null);
  const lastTimeUpdateAtRef = useRef<number>(0);
  const autoAwardingRef = useRef(false);
  const onClaimRef = useRef(onClaimCoins);
  const isReady = elapsedSec >= safeCycle;

  useEffect(() => {
    onClaimRef.current = onClaimCoins;
  }, [onClaimCoins]);

  // Smoothly advance ring using real video timeupdate deltas (ignores seeks/backjumps)
  useEffect(() => {
    if (typeof playbackTimeSec !== 'number' || !Number.isFinite(playbackTimeSec)) return;
    if (!isPlaying || isReady) {
      lastPlaybackTimeRef.current = playbackTimeSec;
      return;
    }

    const prev = lastPlaybackTimeRef.current;
    lastPlaybackTimeRef.current = playbackTimeSec;
    if (prev === null) return;

    const delta = playbackTimeSec - prev;
    if (delta > 0 && delta <= 2.5) {
      lastTimeUpdateAtRef.current = performance.now();
      setElapsedSec((curr) => Math.min(safeCycle, curr + delta));
    }
  }, [playbackTimeSec, isPlaying, isReady, safeCycle]);

  // Lightweight fallback tick for embedded players whose timeupdate fires sparsely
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
      if (now - lastTimeUpdateAtRef.current < 900) return;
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

  const executeClaim = async () => {
    if (autoAwardingRef.current) return;
    autoAwardingRef.current = true;
    setClaiming(true);
    try {
      await onClaimRef.current?.();
      const nextBurst = Date.now();
      setBurstId(nextBurst);
      window.setTimeout(() => {
        setBurstId((curr) => (curr === nextBurst ? null : curr));
      }, 1250);
    } finally {
      setElapsedSec(0);
      lastPlaybackTimeRef.current = typeof playbackTimeSec === 'number' ? playbackTimeSec : null;
      setClaiming(false);
      autoAwardingRef.current = false;
    }
  };

  // Auto-award +300 Coins immediately when the circular progress ring completes
  useEffect(() => {
    if (!autoAward || !isReady || !onClaimRef.current || autoAwardingRef.current) return;
    void executeClaim();
  }, [autoAward, isReady]);

  const handleClaim = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isReady || claiming) return;
    await executeClaim();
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
          <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-[#FFFFFF] font-mono-num text-[10px] font-extrabold shadow-lg whitespace-nowrap">
            +{rewardAmount.toLocaleString()}
          </span>
        </div>
      )}

      {!autoAward && isReady && onClaimCoins ? (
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
          <span className="mt-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#FF6B00] text-[#FFFFFF] text-[9px] font-black uppercase tracking-wider shadow-lg whitespace-nowrap">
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
