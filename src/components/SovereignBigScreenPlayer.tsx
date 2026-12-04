import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  Film,
  Heart,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import { COIN_POT_BASE_REWARD, DEFAULT_SPONSOR_URL, sanitizeMediaUrl, sanitizePosterUrl } from '../constants';
import { DramaEpisode } from '../types';
import {
  FULL_EPISODE_UNLOCK_COINS,
  formatEpisodeDisplayTitle,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import { BrandWatermarkOverlay } from './BrandWatermarkOverlay';
import { DoubleRewardModal } from './DoubleRewardModal';
import { GoldenCoinPotWidget } from './GoldenCoinPotWidget';
import { MovieUnlockOverlay } from './MovieUnlockOverlay';
import { RealisticGoldCoin } from './RealisticGoldCoin';

interface SovereignBigScreenPlayerProps {
  open: boolean;
  episodes: DramaEpisode[];
  initialEpisodeIndex?: number;
  unlockedMovieIds?: string[];
  playerTotalCoins?: number;
  sponsorAdUrl?: string;
  onAwardCoinPot?: (episode: DramaEpisode, amount: number) => Promise<void>;
  onStartSponsorReward?: (
    rewardAction?: () => Promise<void>,
    options?: {
      claimLabel?: string;
      readyHeadline?: string;
      initialVisited?: boolean;
      countdownSeconds?: number;
      autoClaimOnComplete?: boolean;
      onCancel?: () => void;
    }
  ) => void;
  onUnlockArchiveMovie?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onUnlockArchiveMovieWithAd?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onGoToBoost?: () => void;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onMarkEpisodeWatched?: (episode: DramaEpisode) => Promise<void>;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onClose: () => void;
}

const DEFAULT_SOVEREIGN_SYNOPSIS =
  'Betrayed by his own bloodline and stripped of his sight, a fallen sovereign awakens an ancient forbidden power to reclaim his throne.';

const COIN_RING_CYCLE_MS = 120_000;

function formatWatchScrubClock(rawSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const SovereignBigScreenPlayer: React.FC<SovereignBigScreenPlayerProps> = ({
  open,
  episodes,
  initialEpisodeIndex = 0,
  unlockedMovieIds = [],
  playerTotalCoins = 0,
  sponsorAdUrl,
  onAwardCoinPot,
  onStartSponsorReward,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onGoToBoost,
  onRecordWatchSeconds,
  onMarkEpisodeWatched,
  onRecordEpisodeCompleted,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(initialEpisodeIndex);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [likedEpisodes, setLikedEpisodes] = useState<Record<string, boolean>>({});
  const [ringProgress, setRingProgress] = useState(0);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [nextEpUnlockOpen, setNextEpUnlockOpen] = useState(false);
  const [episodeEndedOpen, setEpisodeEndedOpen] = useState(false);
  const [flyingBurst, setFlyingBurst] = useState<{ id: number; amount: number } | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [tapToUnmute, setTapToUnmute] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watchSecondsBufferRef = useRef(0);
  const ringElapsedMsRef = useRef(0);
  const rewardModalOpenRef = useRef(false);
  const nextEpUnlockOpenRef = useRef(false);
  const episodeEndedOpenRef = useRef(false);
  const isVideoPlayingRef = useRef(false);
  const rewardClaimedThisCycleRef = useRef(false);
  const completedEpisodesRef = useRef<Set<string>>(new Set());

  const onAwardCoinPotRef = useRef(onAwardCoinPot);
  const onRecordWatchSecondsRef = useRef(onRecordWatchSeconds);
  const onMarkEpisodeWatchedRef = useRef(onMarkEpisodeWatched);
  const onRecordEpisodeCompletedRef = useRef(onRecordEpisodeCompleted);

  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);

  useEffect(() => {
    onAwardCoinPotRef.current = onAwardCoinPot;
  }, [onAwardCoinPot]);

  useEffect(() => {
    onRecordWatchSecondsRef.current = onRecordWatchSeconds;
  }, [onRecordWatchSeconds]);

  useEffect(() => {
    onMarkEpisodeWatchedRef.current = onMarkEpisodeWatched;
  }, [onMarkEpisodeWatched]);

  useEffect(() => {
    onRecordEpisodeCompletedRef.current = onRecordEpisodeCompleted;
  }, [onRecordEpisodeCompleted]);

  useEffect(() => {
    isVideoPlayingRef.current = isVideoPlaying;
  }, [isVideoPlaying]);

  useEffect(() => {
    rewardModalOpenRef.current = rewardModalOpen;
  }, [rewardModalOpen]);

  useEffect(() => {
    nextEpUnlockOpenRef.current = nextEpUnlockOpen;
  }, [nextEpUnlockOpen]);

  useEffect(() => {
    episodeEndedOpenRef.current = episodeEndedOpen;
  }, [episodeEndedOpen]);

  useEffect(() => {
    if (open) {
      const clamped = Math.max(0, Math.min(initialEpisodeIndex, Math.max(0, episodes.length - 1)));
      setActiveIndex(clamped);
      setDrawerOpen(false);
      setSynopsisExpanded(false);
      setNextEpUnlockOpen(false);
      setEpisodeEndedOpen(false);
      nextEpUnlockOpenRef.current = false;
      episodeEndedOpenRef.current = false;
    }
  }, [open, initialEpisodeIndex, episodes.length]);

  useEffect(() => {
    setSynopsisExpanded(false);
    setNextEpUnlockOpen(false);
    setEpisodeEndedOpen(false);
    setCurrentTime(0);
    setDuration(0);
    setTapToUnmute(false);
    setVideoError(null);
    nextEpUnlockOpenRef.current = false;
    episodeEndedOpenRef.current = false;
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex >= episodes.length && episodes.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, episodes.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else if (!rewardModalOpenRef.current && !nextEpUnlockOpenRef.current) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, drawerOpen, onClose]);

  const currentEpisode = episodes[activeIndex] || episodes[0] || null;
  const hasMultipleEpisodes = episodes.length > 1;
  const nextIndex = hasMultipleEpisodes ? (activeIndex + 1) % episodes.length : 0;
  const nextEpisode = hasMultipleEpisodes ? episodes[nextIndex] : null;

  const currentEpisodeRef = useRef(currentEpisode);
  useEffect(() => {
    currentEpisodeRef.current = currentEpisode;
  }, [currentEpisode]);

  const activeSubtitle = useMemo(() => {
    if (!currentEpisode?.subtitles) return null;
    return currentEpisode.subtitles.find(
      (sub) => currentTime >= sub.start && currentTime <= sub.end
    )?.text || null;
  }, [currentEpisode?.subtitles, currentTime]);

  // Floating Animated Coin Ring + Watch Seconds Tracker
  useEffect(() => {
    if (!open) {
      ringElapsedMsRef.current = 0;
      setRingProgress(0);
      setRewardModalOpen(false);
      rewardModalOpenRef.current = false;
      rewardClaimedThisCycleRef.current = false;
      return;
    }

    let lastTick = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (
        document.visibilityState !== 'visible' ||
        !isVideoPlayingRef.current ||
        rewardModalOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        episodeEndedOpenRef.current
      ) {
        return;
      }

      watchSecondsBufferRef.current += delta;
      if (watchSecondsBufferRef.current >= 5000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }

      ringElapsedMsRef.current += delta;
      const pct = Math.min(100, (ringElapsedMsRef.current / COIN_RING_CYCLE_MS) * 100);
      setRingProgress(pct);

      if (pct >= 100 && !rewardModalOpenRef.current) {
        ringElapsedMsRef.current = 0;
        setRingProgress(100);
        videoRef.current?.pause();
        setIsVideoPlaying(false);
        isVideoPlayingRef.current = false;
        rewardClaimedThisCycleRef.current = false;
        rewardModalOpenRef.current = true;
        setRewardModalOpen(true);
      }
    }, 200);

    return () => {
      window.clearInterval(timer);
      if (watchSecondsBufferRef.current >= 1000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    };
  }, [open]);

  const markEpisodeDone = useCallback((ep: DramaEpisode | null) => {
    if (!ep || completedEpisodesRef.current.has(ep.id)) return;
    completedEpisodesRef.current.add(ep.id);
    void onMarkEpisodeWatchedRef.current?.(ep);
    onRecordEpisodeCompletedRef.current?.(ep.id);
  }, []);

  const handleWatchNextEpisode = useCallback(() => {
    if (episodes.length <= 1) {
      if (videoRef.current) {
        try {
          videoRef.current.currentTime = 0;
          void videoRef.current.play().catch(() => {});
        } catch {
          // Ignore seek errors
        }
      }
      return;
    }
    setDrawerOpen(false);
    setNextEpUnlockOpen(false);
    setEpisodeEndedOpen(false);
    setActiveIndex((prev) => (prev + 1) % episodes.length);
  }, [episodes.length]);

  const handleVideoEnded = useCallback(() => {
    setIsVideoPlaying(false);
    isVideoPlayingRef.current = false;
    markEpisodeDone(currentEpisode);

    if (
      nextEpisode &&
      !unlockedSet.has(nextEpisode.id) &&
      (onUnlockArchiveMovie || onUnlockArchiveMovieWithAd)
    ) {
      nextEpUnlockOpenRef.current = true;
      setNextEpUnlockOpen(true);
      return;
    }

    episodeEndedOpenRef.current = true;
    setEpisodeEndedOpen(true);
  }, [
    currentEpisode,
    nextEpisode,
    unlockedSet,
    onUnlockArchiveMovie,
    onUnlockArchiveMovieWithAd,
    markEpisodeDone,
  ]);

  const handleReplayCurrentEpisode = useCallback(() => {
    setNextEpUnlockOpen(false);
    setEpisodeEndedOpen(false);
    nextEpUnlockOpenRef.current = false;
    episodeEndedOpenRef.current = false;
    if (videoRef.current) {
      try {
        videoRef.current.currentTime = 0;
        void videoRef.current.play().catch(() => {});
      } catch {
        // Ignore seek errors
      }
    }
  }, []);

  const handleAwardCoinsAndContinue = useCallback(async (amount: number) => {
    const ep = currentEpisodeRef.current;
    if (!ep || rewardClaimedThisCycleRef.current) return;
    rewardClaimedThisCycleRef.current = true;
    await onAwardCoinPotRef.current?.(ep, amount);
    const burstId = Date.now();
    setFlyingBurst({ id: burstId, amount });
    window.setTimeout(() => {
      setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
    }, 1250);
  }, []);

  const handleCloseRewardModal = useCallback(() => {
    ringElapsedMsRef.current = 0;
    rewardClaimedThisCycleRef.current = false;
    setRingProgress(0);
    setRewardModalOpen(false);
    rewardModalOpenRef.current = false;
    if (!nextEpUnlockOpenRef.current && !episodeEndedOpenRef.current && videoRef.current) {
      void videoRef.current.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
          videoRef.current.muted = true;
          setTapToUnmute(true);
          void videoRef.current.play().catch(() => {});
        }
      });
    }
  }, []);

  const handleTogglePlayPause = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
          videoRef.current.muted = true;
          setTapToUnmute(true);
          void videoRef.current.play().catch(() => {});
        }
      });
    } else {
      vid.pause();
    }
  }, []);

  const handleScrubSeek = useCallback((nextTime: number) => {
    const vid = videoRef.current;
    const safeMax = Number.isFinite(vid?.duration) && (vid?.duration || 0) > 0 ? vid!.duration : duration;
    const clamped = Math.max(0, Math.min(safeMax > 0 ? safeMax : nextTime, nextTime));
    setCurrentTime(clamped);
    if (vid) {
      try {
        vid.currentTime = clamped;
      } catch {
        // Ignore seek errors before metadata is loaded
      }
    }
  }, [duration]);

  if (!open || !currentEpisode) return null;

  const rawStreamUrl = (currentEpisode.videoUrl || currentEpisode.youtubeUrl || '').trim();
  const sanitizedStreamUrl = rawStreamUrl ? sanitizeMediaUrl(rawStreamUrl) : '';
  const sanitizedPoster = sanitizePosterUrl(
    currentEpisode.thumbnailUrl || currentEpisode.coverImage || currentEpisode.posterUrl || ''
  );
  const posterUrl = sanitizedPoster && sanitizedPoster !== 'none' ? sanitizedPoster : undefined;
  const currentEpLabel =
    currentEpisode.episodeLabel || `EP ${String(activeIndex + 1).padStart(2, '0')}`;
  const rawSynopsis = (currentEpisode.synopsis || '').trim();
  const normalizedCategory = (currentEpisode.category || '').trim().toLowerCase();
  const fallbackSynopsis =
    normalizedCategory === 'horror'
      ? 'Step into the chilling world of this DramaWin Horror original — watch every tense moment in full-screen.'
      : normalizedCategory === 'romance'
        ? 'Secrets, rivalry, and unexpected passion collide in this DramaWin Romance original.'
        : DEFAULT_SOVEREIGN_SYNOPSIS;
  const synopsisText = rawSynopsis.length > 0 ? rawSynopsis : fallbackSynopsis;
  const playerSeriesTitle = sanitizeVideoTitle(
    currentEpisode.series || currentEpisode.title || 'DRAMAWIN ORIGINAL'
  );
  const isLiked = Boolean(likedEpisodes[currentEpisode.id]);
  const viewsCount = `${(142.8 - activeIndex * 11.4).toFixed(1)}K`;
  const baseLikes = 24800 - activeIndex * 1900;
  const likesCount = `${((baseLikes + (isLiked ? 1 : 0)) / 1000).toFixed(1)}K`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${playerSeriesTitle} Player`}
      className="fixed inset-0 z-50 w-screen h-[100dvh] bg-black overflow-hidden"
    >
      {/* Top Coin Pot Progress Bar */}
      <div
        role="progressbar"
        aria-label="Coin Pot progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ringProgress)}
        className="fixed top-0 inset-x-0 z-[55] h-1 bg-white/10 pointer-events-none"
      >
        <div
          className="h-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FBBF24] shadow-[0_0_12px_rgba(255,42,109,0.75)] transition-[width] duration-150 ease-linear"
          style={{ width: `${Math.min(100, Math.max(0, ringProgress))}%` }}
        />
      </div>

      {/* Edge-to-Edge Full-Screen Native HTML5 Video */}
      {sanitizedStreamUrl ? (
        <video
          key={`${currentEpisode.id}-${sanitizedStreamUrl}`}
          ref={videoRef}
          src={sanitizedStreamUrl}
          poster={posterUrl}
          autoPlay
          playsInline
          preload="metadata"
          controls={false}
          onClick={handleTogglePlayPause}
          onLoadStart={() => setVideoError(null)}
          onLoadedData={() => setVideoError(null)}
          onCanPlay={() => setVideoError(null)}
          onError={(e) => {
            const err = e.currentTarget.error;
            if (err?.code === 1) return;
            setVideoError(
              err?.code
                ? `${sanitizedStreamUrl} (MediaError code ${err.code})`
                : sanitizedStreamUrl
            );
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            if (e.currentTarget.paused) {
              void e.currentTarget.play().catch((err: unknown) => {
                if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
                  videoRef.current.muted = true;
                  setTapToUnmute(true);
                  void videoRef.current.play().catch(() => {});
                }
              });
            }
          }}
          onDurationChange={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          {...({ referrerPolicy: 'no-referrer' } as React.VideoHTMLAttributes<HTMLVideoElement>)}
          onPlay={() => setIsVideoPlaying(true)}
          onPause={() => setIsVideoPlaying(false)}
          onEnded={handleVideoEnded}
          className="absolute inset-0 w-full h-full object-cover cursor-pointer"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09090d] text-zinc-400 p-6 text-center gap-2">
          <Film className="w-8 h-8 text-zinc-500" />
          <p className="text-sm font-semibold text-white">No video URL provided</p>
          <p className="text-xs text-zinc-400">
            Upload or attach a valid video URL in Admin to play this episode.
          </p>
        </div>
      )}

      {videoError && (
        <div className="absolute inset-x-4 top-24 z-50 p-4 rounded-xl bg-red-950/95 border border-red-500 text-white text-xs sm:text-sm font-semibold shadow-2xl flex flex-col gap-2.5">
          <p className="font-bold text-red-300">⚠️ MP4 Load Error: Failed to load video</p>
          <p className="font-mono text-[11px] text-red-200 break-all bg-black/60 p-2.5 rounded border border-red-900/50">
            {videoError}
          </p>
          <button
            type="button"
            onClick={() => {
              setVideoError(null);
              if (videoRef.current) {
                videoRef.current.load();
                void videoRef.current.play().catch(() => {});
              }
            }}
            className="self-start px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer"
          >
            Retry Video Load
          </button>
        </div>
      )}

      {/* Centered Pause Indicator or Muted Autoplay Pill */}
      {!isVideoPlaying && !rewardModalOpen && !nextEpUnlockOpen && !episodeEndedOpen && !drawerOpen && (
        <button
          type="button"
          onClick={handleTogglePlayPause}
          aria-label="Play episode"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-16 h-16 rounded-full bg-black/65 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-[0_0_28px_rgba(0,0,0,0.65)] hover:scale-105 active:scale-95 transition cursor-pointer"
        >
          <Play className="w-7 h-7 fill-current ml-1" />
        </button>
      )}

      {tapToUnmute && isVideoPlaying && !rewardModalOpen && !nextEpUnlockOpen && !episodeEndedOpen && (
        <div className="pointer-events-none absolute inset-0 z-[26] flex items-center justify-center px-4">
          <button
            type="button"
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.muted = false;
                videoRef.current.volume = 1;
              }
              setTapToUnmute(false);
            }}
            className="pointer-events-auto px-5 py-2.5 rounded-full bg-black/80 backdrop-blur-md border border-[#D4AF37]/75 text-[#FCE7A2] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_28px_rgba(0,0,0,0.75)] hover:brightness-110 active:scale-95 transition cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-[#FBBF24]" />
            <span>🔇 Tap to Unmute</span>
          </button>
        </div>
      )}

      {/* Synced English Subtitles Overlay (Clean Cinema Style) */}
      {activeSubtitle && (
        <div className="absolute inset-x-0 bottom-44 sm:bottom-48 z-30 px-4 text-center pointer-events-none">
          <p className="text-white text-sm sm:text-base font-semibold text-center leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] max-w-lg mx-auto">
            {activeSubtitle}
          </p>
        </div>
      )}

      {/* Sleek Semi-Transparent Brand Watermark Alternating Upper-Left / Upper-Right Every 20s */}
      <BrandWatermarkOverlay topClassName="top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))]" />

      {/* Transparent Floating Top Bar: Back Circle + Subtle EP Pill */}
      <header className="absolute inset-x-0 top-0 z-20 pointer-events-none px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="pointer-events-auto w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center text-white transition cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 font-mono-num text-xs font-semibold tracking-wider text-white/90">
          {currentEpLabel}
        </span>
      </header>

      {/* Floating Golden Coin Pot Progress Widget (Watch Page Only) */}
      <GoldenCoinPotWidget
        progress={ringProgress}
        rewardAmount={COIN_POT_BASE_REWARD}
        isActive={isVideoPlaying && !rewardModalOpen && !nextEpUnlockOpen && !episodeEndedOpen}
        className="absolute right-3.5 bottom-52 z-20"
      />

      {/* Flying Coin Burst Feedback */}
      {flyingBurst && (
        <div
          key={flyingBurst.id}
          className="coin-shoot-up pointer-events-none absolute right-6 top-28 z-40 flex flex-col items-center gap-1"
        >
          <RealisticGoldCoin sizePx={44} emblem="$" />
          <span className="px-2.5 py-0.5 rounded-full gold-gradient-bg text-[#181307] font-mono-num text-xs font-extrabold shadow-lg">
            +{flyingBurst.amount}
          </span>
        </div>
      )}

      {/* Floating Bottom Gradient Overlay (Interactive Scrubber + Title/Details + CTA Row) */}
      <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 sm:px-6 pt-10 pb-[max(0.9rem,env(safe-area-inset-bottom))] space-y-2">
        {/* Sleek Interactive Video Timeline Scrubber */}
        {(() => {
          const safeDur = duration > 0 ? duration : Math.max(1, Math.ceil(currentTime));
          const scrubPct = Math.min(100, Math.max(0, (currentTime / safeDur) * 100));
          return (
            <div className="pointer-events-auto max-w-xl flex items-center gap-2.5 pb-0.5">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isVideoPlaying ? 'Pause episode' : 'Play episode'}
                className="w-7 h-7 rounded-full bg-black/60 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                {isVideoPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                )}
              </button>

              <div className="group/scrub relative flex-1 flex items-center h-6 touch-none">
                <div className="pointer-events-none relative w-full h-1 group-hover/scrub:h-2 group-active/scrub:h-2 rounded-full bg-white/20 overflow-hidden transition-all duration-150">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FBBF24] shadow-[0_0_10px_rgba(255,42,109,0.7)] transition-[width] duration-75 ease-linear"
                    style={{ width: `${scrubPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  aria-label="Seek episode playback"
                  min={0}
                  max={safeDur}
                  step={0.1}
                  value={Math.min(safeDur, Math.max(0, currentTime))}
                  onChange={(e) => handleScrubSeek(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 group-hover/scrub:w-3.5 group-hover/scrub:h-3.5 group-active/scrub:w-3.5 group-active/scrub:h-3.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,42,109,0.9)] transition-all duration-150"
                  style={{ left: `${scrubPct}%` }}
                />
              </div>

              <span className="font-mono-num text-[11px] font-semibold text-white/90 tabular-nums shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                {formatWatchScrubClock(currentTime)} / {formatWatchScrubClock(duration)}
              </span>
            </div>
          );
        })()}

        <div className="max-w-xl space-y-1.5">
          <h1 className="text-lg sm:text-xl font-display font-black uppercase tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
            {sanitizeVideoTitle(currentEpisode.series || currentEpisode.title || 'DRAMAWIN ORIGINAL')}
          </h1>

          <button
            type="button"
            onClick={() => setSynopsisExpanded((prev) => !prev)}
            aria-expanded={synopsisExpanded}
            className="pointer-events-auto block w-full text-left cursor-pointer focus:outline-none"
          >
            <p
              className={`border-l-2 border-amber-400/80 pl-2.5 text-xs text-zinc-200/95 leading-snug ${
                synopsisExpanded ? '' : 'line-clamp-1'
              }`}
            >
              {synopsisText}
            </p>
          </button>

          <div className="flex items-center gap-4 text-[11px] font-mono-num text-zinc-300">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-zinc-300" />
              <span>{viewsCount}</span>
            </span>

            <button
              type="button"
              onClick={() =>
                setLikedEpisodes((prev) => ({
                  ...prev,
                  [currentEpisode.id]: !prev[currentEpisode.id],
                }))
              }
              aria-pressed={isLiked}
              className="pointer-events-auto inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer"
            >
              <Heart
                className={`w-3.5 h-3.5 transition ${
                  isLiked ? 'text-rose-400 fill-rose-400' : 'text-zinc-300'
                }`}
              />
              <span>{likesCount}</span>
            </button>
          </div>
        </div>

        {/* Bottom CTA Row: Neon Orange -> Neon Pink Next Episode + Square Episodes Drawer Button */}
        <div className="pointer-events-auto flex items-center gap-2.5 pt-0.5 max-w-xl">
          <button
            type="button"
            onClick={handleWatchNextEpisode}
            className="flex-1 h-12 px-4 rounded-xl bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FF007F] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,42,109,0.55)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Next Episode</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open episodes drawer"
            className="w-12 h-12 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <LayoutGrid className="w-5 h-5 text-[#FF8FB8]" />
          </button>
        </div>
      </div>

      {/* Default Episode-End Stopper / Unlock Gate (Viewers Must Unlock or Confirm Before Advancing) */}
      {nextEpisode && (
        <MovieUnlockOverlay
          open={nextEpUnlockOpen}
          movieTitle={formatEpisodeDisplayTitle(
            nextEpisode.series,
            nextEpisode.episodeLabel,
            nextEpisode.title
          )}
          playerTotalCoins={playerTotalCoins}
          sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
          unlockCost={FULL_EPISODE_UNLOCK_COINS}
          badgeText="Episode Ended"
          headlineText="Episode Finished — Unlock Next Ep"
          unlockButtonText={`Spend ${FULL_EPISODE_UNLOCK_COINS.toLocaleString()} Coins · Unlock Next Ep`}
          replayButtonText="Replay Episode"
          onStartSponsorReward={onStartSponsorReward}
          onUnlock={async () => {
            if (!onUnlockArchiveMovie) return false;
            const ok = await onUnlockArchiveMovie(
              nextEpisode.id,
              formatEpisodeDisplayTitle(
                nextEpisode.series,
                nextEpisode.episodeLabel,
                nextEpisode.title
              )
            );
            if (ok) {
              nextEpUnlockOpenRef.current = false;
              setNextEpUnlockOpen(false);
              setActiveIndex(nextIndex);
            }
            return ok;
          }}
          onUnlockWithAd={
            onUnlockArchiveMovieWithAd
              ? async () => {
                  const ok = await onUnlockArchiveMovieWithAd(
                    nextEpisode.id,
                    formatEpisodeDisplayTitle(
                      nextEpisode.series,
                      nextEpisode.episodeLabel,
                      nextEpisode.title
                    )
                  );
                  if (ok) {
                    nextEpUnlockOpenRef.current = false;
                    setNextEpUnlockOpen(false);
                    setActiveIndex(nextIndex);
                  }
                  return ok;
                }
              : undefined
          }
          onReplayPreview={handleReplayCurrentEpisode}
          onGoToBoost={
            onGoToBoost
              ? () => {
                  onClose();
                  onGoToBoost();
                }
              : undefined
          }
          onClose={() => {
            nextEpUnlockOpenRef.current = false;
            setNextEpUnlockOpen(false);
            episodeEndedOpenRef.current = true;
            setEpisodeEndedOpen(true);
          }}
        />
      )}

      {/* Episode Complete Confirmation Gate (When Next Ep Already Unlocked or Final Episode) */}
      {episodeEndedOpen && !nextEpUnlockOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Episode Complete"
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-40 bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#FF2A6D]/50 bg-gradient-to-b from-[#1e121a]/95 via-[#100f15]/95 to-black/95 p-5 sm:p-6 shadow-[0_24px_70px_rgba(0,0,0,0.95)] flex flex-col items-center text-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FF007F] flex items-center justify-center text-white shadow-[0_0_24px_rgba(255,42,109,0.55)]">
              <Film className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#FF2A6D]/20 text-[#FF9EC2] border border-[#FF2A6D]/45">
                Episode Complete
              </span>
              <h3 className="text-base sm:text-lg font-display font-extrabold text-white leading-tight line-clamp-2">
                {sanitizeVideoTitle(currentEpisode.title)}
              </h3>
              <p className="text-xs text-zinc-300">
                {nextEpisode
                  ? `Ready for ${nextEpisode.episodeLabel}? Confirm below to continue.`
                  : 'You finished all available episodes! Replay or return to the lobby.'}
              </p>
            </div>

            <div className="flex flex-col w-full gap-2 pt-1">
              {nextEpisode && (
                <button
                  type="button"
                  onClick={handleWatchNextEpisode}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FF007F] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,42,109,0.55)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                >
                  <SkipForward className="w-4 h-4 fill-current shrink-0" />
                  <span>Play Next Episode ({nextEpisode.episodeLabel})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReplayCurrentEpisode}
                className="w-full min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Episode</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] px-4 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Lobby</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Numbered Square Grid Episodes Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Episodes"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center"
        >
          <div className="w-full max-w-md max-h-[65dvh] bg-[#0B0B10]/95 backdrop-blur-xl border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <h2 className="text-sm font-display font-bold text-white">
                Episodes ({episodes.length})
              </h2>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close episodes"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="grid grid-cols-5 gap-2.5">
                {episodes.map((ep, idx) => {
                  const isSelected = idx === activeIndex;
                  const epNum = String(ep.sortOrder || idx + 1).padStart(2, '0');
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        setDrawerOpen(false);
                      }}
                      className={`aspect-square rounded-xl flex items-center justify-center font-bold text-sm font-mono-num transition cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FF007F] text-white shadow-[0_0_16px_rgba(255,42,109,0.55)]'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {epNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Coin Ring Complete (+1,000 / AD Double Rewards x2 +2,000) Modal */}
      <DoubleRewardModal
        open={rewardModalOpen}
        baseCoins={COIN_POT_BASE_REWARD}
        sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
        episodeTitle={`${currentEpisode.series} — ${currentEpisode.episodeLabel}`}
        onStartSponsorReward={onStartSponsorReward}
        onClaimDouble={() => handleAwardCoinsAndContinue(COIN_POT_BASE_REWARD * 2)}
        onContinueAfterAd={handleCloseRewardModal}
        onCancelAd={handleCloseRewardModal}
        onClaimBase={async () => {
          await handleAwardCoinsAndContinue(COIN_POT_BASE_REWARD);
          handleCloseRewardModal();
        }}
      />
    </div>
  );
};
