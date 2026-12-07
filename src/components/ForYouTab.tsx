import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  ExternalLink,
  Film,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Scan,
  SkipForward,
  Sparkles,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import {
  COIN_POT_BASE_REWARD,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_SPONSOR_URL,
  MONETAG_AD_URL,
  extractYouTubeId,
  getCleanDailymotionId,
  normalizeCreatorHandle,
  resolveVideoSource,
  sanitizeMediaUrl,
  sanitizePosterUrl,
} from '../constants';
import { DramaEpisode, PlayerPrivate } from '../types';
import {
  FULL_EPISODE_UNLOCK_COINS,
  MODERN_GENRES,
  ModernGenre,
  PREVIEW_FREE_SECONDS,
  formatEpisodeDisplayTitle,
  markYouTubeVideoInvalid,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import {
  attachYouTubeIframeApiPlayer,
  getYouTubePlayerDuration,
  getYouTubePlayerTime,
  YTPlayerInstance,
} from '../utils/youtubeIframeApi';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { BottomAdBanner } from './BottomAdBanner';
import { BrandWatermarkOverlay } from './BrandWatermarkOverlay';
import { DoubleRewardModal } from './DoubleRewardModal';
import { GoldenCoinPotWidget } from './GoldenCoinPotWidget';
import { IsolatedHtml5Video, IsolatedYouTubeIframe } from './IsolatedYouTubeIframe';
import { LuckySpinFloatingButton } from './LuckySpinFloatingButton';
import { MovieUnlockOverlay } from './MovieUnlockOverlay';
import { RealisticGoldCoin } from './RealisticGoldCoin';
import { SovereignBigScreenPlayer } from './SovereignBigScreenPlayer';

interface ForYouFeedItem extends DramaEpisode {
  externalWatchUrl?: string;
}

const FORYOU_YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
const FORYOU_IFRAME_CLASS =
  'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center transition-transform duration-300 ease-out';
const FORYOU_VIDEO_FILL_CLASS =
  'w-full h-full object-cover scale-100 origin-center bg-[#060608] transition-transform duration-300 ease-out';
const FORYOU_VIDEO_FIT_CLASS =
  'w-full h-full object-contain scale-100 origin-center bg-[#060608] transition-transform duration-300 ease-out';

interface ForYouTabProps {
  episodes: DramaEpisode[];
  privateState: PlayerPrivate;
  unlockedMovieIds?: string[];
  referralUserId: string;
  sponsorAdUrl?: string;
  playerWeeklyCoins: number;
  playerTotalCoins: number;
  qualificationThreshold: number;
  muted: boolean;
  resumePlaybackSignal?: number;
  onToggleMute: () => void;
  onShareEpisode: (episode: DramaEpisode) => void;
  onAwardCoinPot: (episode: DramaEpisode, amount: number) => Promise<void>;
  onClaimGiftBoxCoins?: () => Promise<void>;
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
  onMarkEpisodeWatched?: (episode: DramaEpisode) => Promise<void>;
  onUnlockArchiveMovie?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onUnlockArchiveMovieWithAd?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onGoToBoost?: () => void;
  onOpenSpinWheel?: () => void;
  onSwitchToHome: () => void;
}

function formatPlaybackClock(rawSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function appendStreamCacheBuster(url: string, token: string): string {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}cb=${encodeURIComponent(token)}`;
}

function postYouTubeCommand(
  iframe: HTMLIFrameElement | null,
  func: string,
  args: unknown[] = []
) {
  try {
    iframe?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

function postVimeoCommand(
  iframe: HTMLIFrameElement | null,
  method: string,
  value?: unknown
) {
  try {
    const payload = value === undefined ? { method } : { method, value };
    iframe?.contentWindow?.postMessage(JSON.stringify(payload), '*');
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

export const ForYouTab: React.FC<ForYouTabProps> = ({
  episodes,
  unlockedMovieIds = [],
  sponsorAdUrl,
  playerWeeklyCoins,
  playerTotalCoins,
  qualificationThreshold,
  muted,
  onToggleMute,
  onAwardCoinPot,
  onStartSponsorReward,
  onMarkEpisodeWatched,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onGoToBoost,
  onOpenSpinWheel,
  onSwitchToHome,
}) => {
  const [selectedGenre, setSelectedGenre] = useState<ModernGenre>('All');
  const [sovereignBigScreenOpen, setSovereignBigScreenOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFitMode, setIsFitMode] = useState(true);
  const [topOverlayVisible, setTopOverlayVisible] = useState(true);
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [hudExpanded, setHudExpanded] = useState(false);
  const [isExpandedFull, setIsExpandedFull] = useState(false);
  const [ringProgress, setRingProgress] = useState(0);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [previewLockOpen, setPreviewLockOpen] = useState(false);
  const [nextEpUnlockOpen, setNextEpUnlockOpen] = useState(false);
  const [outroOpen, setOutroOpen] = useState(false);
  const [outroCountdownSec, setOutroCountdownSec] = useState(5);
  const [sponsorBreakOpen, setSponsorBreakOpen] = useState(false);
  const [sponsorBreakSecondsLeft, setSponsorBreakSecondsLeft] = useState(5);
  const [flyingBurst, setFlyingBurst] = useState<{ id: number; amount: number } | null>(null);

  const [retryCount, setRetryCount] = useState(0);
  const [isRecovering, setIsRecovering] = useState(false);
  const [isDirectBuffering, setIsDirectBuffering] = useState(false);
  const [tapToUnmute, setTapToUnmute] = useState(false);
  const [directCacheBustToken, setDirectCacheBustToken] = useState<string | null>(null);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [isStalledOver5s, setIsStalledOver5s] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ time: number; nonce: number } | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);

  const playerContainerRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const elapsedMsRef = useRef(0);
  const previewElapsedMsRef = useRef(0);
  const watchSecondsBufferRef = useRef(0);
  const isPlayingRef = useRef(true);
  const autoplayMutedFallbackRef = useRef(false);
  const directCacheBustRef = useRef<string | null>(null);
  directCacheBustRef.current = directCacheBustToken;
  const rewardModalOpenRef = useRef(false);
  const previewLockOpenRef = useRef(false);
  const nextEpUnlockOpenRef = useRef(false);
  const outroOpenRef = useRef(false);
  const sponsorBreakOpenRef = useRef(false);
  const sovereignBigScreenOpenRef = useRef(false);
  const replayIgnoreUntilRef = useRef(0);
  const isCurrentArchiveLockedRef = useRef(false);
  const episodeSliceEndSecRef = useRef(0);
  const onAwardRef = useRef(onAwardCoinPot);
  const onStartSponsorRewardRef = useRef(onStartSponsorReward);
  const onMarkEpisodeWatchedRef = useRef(onMarkEpisodeWatched);
  const onRecordWatchSecondsRef = useRef(onRecordWatchSeconds);
  const onRecordEpisodeCompletedRef = useRef(onRecordEpisodeCompleted);
  const stallTimerRef = useRef<number | null>(null);
  const stallPillTimerRef = useRef<number | null>(null);
  const retryDelayTimerRef = useRef<number | null>(null);
  const savedTimeRef = useRef<number>(0);
  const knownDurationRef = useRef<number>(0);
  const lastProgressTimeRef = useRef<number>(-1);
  const lastRemoteTimeUpdateRef = useRef<number>(0);
  const activeEpisodeWatchMsRef = useRef<number>(0);
  const episodeCompletedFiredRef = useRef<boolean>(false);
  const monetagElapsedMsRef = useRef<number>(0);
  const monetagOpenRef = useRef<boolean>(false);
  const rewardCreditedViaOfferRef = useRef<boolean>(false);
  const rewardClaimedThisCycleRef = useRef<boolean>(false);
  const activePlaybackConfirmedRef = useRef<boolean>(false);
  const topOverlayHideTimerRef = useRef<number | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const introSkippedKeyRef = useRef<string>('');

  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);

  useEffect(() => {
    onAwardRef.current = onAwardCoinPot;
  }, [onAwardCoinPot]);

  useEffect(() => {
    onStartSponsorRewardRef.current = onStartSponsorReward;
  }, [onStartSponsorReward]);

  useEffect(() => {
    onMarkEpisodeWatchedRef.current = onMarkEpisodeWatched;
  }, [onMarkEpisodeWatched]);

  useEffect(() => {
    onRecordWatchSecondsRef.current = onRecordWatchSeconds;
  }, [onRecordWatchSeconds]);

  useEffect(() => {
    onRecordEpisodeCompletedRef.current = onRecordEpisodeCompleted;
  }, [onRecordEpisodeCompleted]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsExpandedFull(false);
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            unlock?: () => void;
          };
          orientation?.unlock?.();
        } catch {
          // Ignore unsupported orientation unlock
        }
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const clearStallPill = useCallback(() => {
    if (stallPillTimerRef.current !== null) {
      window.clearTimeout(stallPillTimerRef.current);
      stallPillTimerRef.current = null;
    }
    setIsStalledOver5s(false);
  }, []);

  const scheduleStallPill = useCallback(() => {
    if (!isPlayingRef.current || rewardModalOpenRef.current) return;
    if (stallPillTimerRef.current !== null) return;
    stallPillTimerRef.current = window.setTimeout(() => {
      stallPillTimerRef.current = null;
      if (isPlayingRef.current && !rewardModalOpenRef.current) {
        setIsStalledOver5s(true);
      }
    }, 5200);
  }, []);

  const clearRecoveryTimers = useCallback(() => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
    if (retryDelayTimerRef.current !== null) {
      window.clearTimeout(retryDelayTimerRef.current);
      retryDelayTimerRef.current = null;
    }
  }, []);

  const triggerAutoRecover = useCallback(
    (isDirect: boolean) => {
      if (!isPlayingRef.current || rewardModalOpenRef.current) return;
      if (stallTimerRef.current !== null) {
        window.clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
      if (retryDelayTimerRef.current !== null) return;

      if (isDirect && videoRef.current && Number.isFinite(videoRef.current.currentTime)) {
        savedTimeRef.current = videoRef.current.currentTime;
      }

      setRetryCount((prev) => {
        if (prev >= 3) {
          setIsRecovering(false);
          setRecoveryFailed(true);
          setIsStalledOver5s(true);
          return prev;
        }
        setIsRecovering(true);
        setRecoveryFailed(false);
        scheduleStallPill();
        retryDelayTimerRef.current = window.setTimeout(() => {
          retryDelayTimerRef.current = null;
          if (isDirect && videoRef.current) {
            try {
              videoRef.current.load();
              void videoRef.current.play().catch(() => {});
            } catch {
              // Remount handles fallback
            }
          }
        }, 900);
        return prev + 1;
      });
    },
    [scheduleStallPill]
  );

  const playableAdminEpisodes = useMemo(() => {
    return episodes
      .filter((ep) => {
        const raw = (ep.videoUrl || ep.youtubeUrl || '').trim();
        if (!raw) return false;
        return resolveVideoSource(raw).kind !== 'empty';
      })
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [episodes]);

  const feedEpisodes: ForYouFeedItem[] = useMemo(() => {
    if (selectedGenre === 'All') {
      return playableAdminEpisodes;
    }
    return playableAdminEpisodes.filter(
      (ep) => (ep.category || 'Drama').toLowerCase() === selectedGenre.toLowerCase()
    );
  }, [selectedGenre, playableAdminEpisodes]);

  useEffect(() => {
    if (activeIndex >= feedEpisodes.length && feedEpisodes.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, feedEpisodes.length]);

  const currentEpisode: ForYouFeedItem | null = feedEpisodes[activeIndex] || null;
  const nextFeedEpisode: ForYouFeedItem | null =
    feedEpisodes.length > 1 ? feedEpisodes[(activeIndex + 1) % feedEpisodes.length] : null;
  const isNextInSameSeries = Boolean(
    currentEpisode &&
      nextFeedEpisode &&
      (nextFeedEpisode.seriesId || nextFeedEpisode.series) ===
        (currentEpisode.seriesId || currentEpisode.series) &&
      (nextFeedEpisode.sortOrder || 0) > (currentEpisode.sortOrder || 0)
  );
  const currentArchiveId = currentEpisode?.archiveIdentifier || null;
  const isCurrentArchiveLocked = Boolean(
    currentArchiveId && !unlockedSet.has(currentArchiveId)
  );

  useEffect(() => {
    isCurrentArchiveLockedRef.current = isCurrentArchiveLocked;
  }, [isCurrentArchiveLocked]);

  const rawVideoUrl = currentEpisode
    ? sanitizeMediaUrl((currentEpisode.videoUrl || currentEpisode.youtubeUrl || '').trim())
    : '';
  const customStartSeconds =
    currentEpisode && typeof currentEpisode.startTime === 'number' && Number.isFinite(currentEpisode.startTime)
      ? Math.max(0, Math.floor(currentEpisode.startTime))
      : 0;
  const hasExplicitSlice =
    Boolean(
      currentEpisode &&
        typeof currentEpisode.endTime === 'number' &&
        Number.isFinite(currentEpisode.endTime) &&
        currentEpisode.endTime > 0
    ) || customStartSeconds > 0;
  const episodeSliceStartSec = hasExplicitSlice
    ? currentEpisode && typeof currentEpisode.endTime === 'number' && currentEpisode.endTime > 0
      ? Math.max(0, Math.floor(currentEpisode.endTime) - PREVIEW_FREE_SECONDS)
      : Math.max(0, Math.floor(customStartSeconds / PREVIEW_FREE_SECONDS) * PREVIEW_FREE_SECONDS)
    : 0;
  const episodeSliceEndSec = hasExplicitSlice
    ? currentEpisode &&
      typeof currentEpisode.endTime === 'number' &&
      currentEpisode.endTime > episodeSliceStartSec
      ? Math.floor(currentEpisode.endTime)
      : episodeSliceStartSec + PREVIEW_FREE_SECONDS
    : 0;

  useEffect(() => {
    episodeSliceEndSecRef.current = episodeSliceEndSec;
  }, [episodeSliceEndSec]);

  const videoSource = useMemo(
    () =>
      rawVideoUrl
        ? resolveVideoSource(rawVideoUrl, {
            startSeconds: customStartSeconds,
            muted: false,
            autoplay: true,
          })
        : { kind: 'empty' as const, url: '', rawUrl: '' },
    [rawVideoUrl, customStartSeconds]
  );

  const resolvedMediaUrl = useResolvedMediaUrl(
    videoSource.kind === 'direct' ? videoSource.url : ''
  );
  const effectiveDirectMediaUrl =
    resolvedMediaUrl && directCacheBustToken
      ? appendStreamCacheBuster(resolvedMediaUrl, directCacheBustToken)
      : resolvedMediaUrl;

  useEffect(() => {
    clearRecoveryTimers();
    clearStallPill();
    savedTimeRef.current = customStartSeconds;
    knownDurationRef.current = 0;
    lastProgressTimeRef.current = -1;
    lastRemoteTimeUpdateRef.current = 0;
    activeEpisodeWatchMsRef.current = 0;
    episodeCompletedFiredRef.current = false;
    directCacheBustRef.current = null;
    setDirectCacheBustToken(null);
    setIsDirectBuffering(false);
    autoplayMutedFallbackRef.current = false;
    setTapToUnmute(false);
    setRetryCount(0);
    setIsRecovering(false);
    setRecoveryFailed(false);
    setIsPlaying(true);
    isPlayingRef.current = true;
    activePlaybackConfirmedRef.current = false;
    introSkippedKeyRef.current = '';
    monetagOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
    setRewardModalOpen(false);
    rewardModalOpenRef.current = false;
    setPreviewLockOpen(false);
    previewLockOpenRef.current = false;
    setNextEpUnlockOpen(false);
    nextEpUnlockOpenRef.current = false;
    setOutroOpen(false);
    outroOpenRef.current = false;
    setOutroCountdownSec(5);
    setSponsorBreakOpen(false);
    sponsorBreakOpenRef.current = false;
    setSponsorBreakSecondsLeft(5);
    elapsedMsRef.current = 0;
    previewElapsedMsRef.current = 0;
    setRingProgress(0);
    setCurrentTimeSec(customStartSeconds);
    setDurationSec(0);
    setSeekRequest({ time: customStartSeconds, nonce: Date.now() });
    setReplayNonce(0);
    setIsFitMode(true);
    setTopOverlayVisible(true);
    setTapFeedback(null);
    rewardClaimedThisCycleRef.current = false;
    return () => {
      clearRecoveryTimers();
      clearStallPill();
    };
  }, [currentEpisode?.id, customStartSeconds, clearRecoveryTimers, clearStallPill]);

  useEffect(() => {
    if (!isPlaying || rewardModalOpen || videoSource.kind === 'empty') {
      clearStallPill();
      return;
    }
    scheduleStallPill();
    return () => {
      if (stallPillTimerRef.current !== null) {
        window.clearTimeout(stallPillTimerRef.current);
        stallPillTimerRef.current = null;
      }
    };
  }, [
    currentEpisode?.id,
    videoSource.kind,
    resolvedMediaUrl,
    isPlaying,
    rewardModalOpen,
    scheduleStallPill,
    clearStallPill,
  ]);

  const currentEpisodeRef = useRef(currentEpisode);
  useEffect(() => {
    currentEpisodeRef.current = currentEpisode;
  }, [currentEpisode]);

  const prevIsPlayingRef = useRef(false);
  const mutedRef = useRef(muted);
  const sourceKindRef = useRef(videoSource.kind);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    sourceKindRef.current = videoSource.kind;
  }, [videoSource.kind]);

  const handleNextRef = useRef<() => void>(() => {});
  const skipBrokenYouTubeVideoRef = useRef<(badYtId?: string) => void>(() => {});
  const feedLengthRef = useRef(feedEpisodes.length);
  feedLengthRef.current = feedEpisodes.length;
  const currentYouTubeId = useMemo(() => extractYouTubeId(rawVideoUrl) || '', [rawVideoUrl]);
  const videoIdentityKey = `${currentEpisode?.id || ''}:${currentYouTubeId || rawVideoUrl}`;
  const videoIdentityKeyRef = useRef<string>(videoIdentityKey);
  videoIdentityKeyRef.current = videoIdentityKey;

  const maybeAutoSkipLongIntro = useCallback(
    (currentSec: number, resolvedDur: number, seekFn: (sec: number) => void) => {
      if (!isPlayingRef.current) return;
      const key = videoIdentityKeyRef.current;
      if (!key || introSkippedKeyRef.current === key) return;
      if (customStartSeconds > 0) {
        introSkippedKeyRef.current = key;
        return;
      }
      if (resolvedDur > 900 && currentSec < 7.5) {
        introSkippedKeyRef.current = key;
        savedTimeRef.current = 8;
        seekFn(8);
        setCurrentTimeSec(8);
      }
    },
    [customStartSeconds]
  );

  const handleIframeLoad = useCallback(() => {
    setIsRecovering(false);
    clearStallPill();
    try {
      if (sourceKindRef.current === 'youtube') {
        iframeRef.current?.contentWindow?.postMessage(
          '{"event":"listening","id":"dramawin-foryou-player"}',
          '*'
        );
        postYouTubeCommand(iframeRef.current, 'addEventListener', ['onStateChange']);
        postYouTubeCommand(iframeRef.current, 'addEventListener', ['onError']);
        if (mutedRef.current) {
          postYouTubeCommand(iframeRef.current, 'mute');
        } else {
          postYouTubeCommand(iframeRef.current, 'unMute');
          postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
        }
        if (savedTimeRef.current > 0.5) {
          postYouTubeCommand(iframeRef.current, 'seekTo', [savedTimeRef.current, true]);
        }
        if (!isPlayingRef.current) {
          postYouTubeCommand(iframeRef.current, 'pauseVideo');
        }
      } else if (sourceKindRef.current === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setMuted', mutedRef.current);
        postVimeoCommand(iframeRef.current, 'setVolume', mutedRef.current ? 0 : 1);
        if (savedTimeRef.current > 0.5) {
          postVimeoCommand(iframeRef.current, 'setCurrentTime', savedTimeRef.current);
        }
        if (!isPlayingRef.current) {
          postVimeoCommand(iframeRef.current, 'pause');
        }
      }
    } catch {
      // Ignore cross-origin postMessage restrictions
    }
  }, [clearStallPill]);

  const markEpisodeFullyCompleted = useCallback(() => {
    const ep = currentEpisodeRef.current;
    if (!ep || episodeCompletedFiredRef.current) return;
    episodeCompletedFiredRef.current = true;
    void onMarkEpisodeWatchedRef.current?.(ep);
    onRecordEpisodeCompletedRef.current?.(ep.id);
  }, []);

  useEffect(() => {
    outroOpenRef.current = outroOpen;
  }, [outroOpen]);

  useEffect(() => {
    sponsorBreakOpenRef.current = sponsorBreakOpen;
  }, [sponsorBreakOpen]);

  const handleSliceEndReached = useCallback(() => {
    if (isCurrentArchiveLockedRef.current) return;
    if (nextEpUnlockOpenRef.current || outroOpenRef.current || sponsorBreakOpenRef.current) return;
    markEpisodeFullyCompleted();
    setIsPlaying(false);
    isPlayingRef.current = false;
    if (sourceKindRef.current === 'youtube') {
      postYouTubeCommand(iframeRef.current, 'pauseVideo');
      ytPlayerRef.current?.pauseVideo?.();
    } else if (sourceKindRef.current === 'vimeo') {
      postVimeoCommand(iframeRef.current, 'pause');
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }

    if (
      nextFeedEpisode &&
      !unlockedSet.has(nextFeedEpisode.id) &&
      (onUnlockArchiveMovie || onUnlockArchiveMovieWithAd)
    ) {
      nextEpUnlockOpenRef.current = true;
      setNextEpUnlockOpen(true);
      return;
    }

    setOutroCountdownSec(5);
    outroOpenRef.current = true;
    setOutroOpen(true);
  }, [
    markEpisodeFullyCompleted,
    nextFeedEpisode,
    unlockedSet,
    onUnlockArchiveMovie,
    onUnlockArchiveMovieWithAd,
  ]);

  const handleSliceEndReachedRef = useRef(handleSliceEndReached);
  useEffect(() => {
    handleSliceEndReachedRef.current = handleSliceEndReached;
  }, [handleSliceEndReached]);

  const handleAdvanceToNextFeed = useCallback(() => {
    if (feedEpisodes.length > 1) {
      setActiveIndex((prev) => (prev + 1) % feedEpisodes.length);
    }
  }, [feedEpisodes.length]);

  useEffect(() => {
    if (!sponsorBreakOpen) return;
    const timer = window.setInterval(() => {
      setSponsorBreakSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          sponsorBreakOpenRef.current = false;
          setSponsorBreakOpen(false);
          if (
            isNextInSameSeries &&
            nextFeedEpisode &&
            !unlockedSet.has(nextFeedEpisode.id) &&
            onUnlockArchiveMovieWithAd
          ) {
            void onUnlockArchiveMovieWithAd(
              nextFeedEpisode.id,
              formatEpisodeDisplayTitle(
                nextFeedEpisode.series,
                nextFeedEpisode.episodeLabel,
                nextFeedEpisode.title
              )
            );
          }
          handleAdvanceToNextFeed();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    sponsorBreakOpen,
    isNextInSameSeries,
    nextFeedEpisode,
    unlockedSet,
    onUnlockArchiveMovieWithAd,
    handleAdvanceToNextFeed,
  ]);

  const handleTimeProgress = useCallback(
    (timeSec: number, durSec: number) => {
      if (Date.now() < replayIgnoreUntilRef.current && timeSec > customStartSeconds + 5) {
        return;
      }
      lastRemoteTimeUpdateRef.current = Date.now();
      if (Number.isFinite(timeSec) && timeSec >= 0) {
        setCurrentTimeSec(timeSec);
      }
      if (Number.isFinite(durSec) && durSec > 0) {
        knownDurationRef.current = durSec;
        setDurationSec(durSec);
      }
      const sliceEnd = episodeSliceEndSecRef.current;
      if (!isCurrentArchiveLockedRef.current && sliceEnd > 0) {
        if (timeSec >= Math.max(sliceEnd - 45, sliceEnd * 0.85)) {
          markEpisodeFullyCompleted();
        }
        const sliceTriggerSec =
          !durSec || sliceEnd >= durSec - 5 ? Math.max(1, sliceEnd - 5) : sliceEnd - 0.25;
        if (timeSec >= sliceTriggerSec) {
          savedTimeRef.current = sliceEnd;
          setCurrentTimeSec(sliceEnd);
          handleSliceEndReachedRef.current();
          return;
        }
      } else if (!isCurrentArchiveLockedRef.current && Number.isFinite(durSec) && durSec >= 10) {
        if (timeSec >= durSec * 0.85) {
          markEpisodeFullyCompleted();
        }
        if (timeSec >= durSec - 5) {
          handleSliceEndReachedRef.current();
        }
      }
    },
    [customStartSeconds, markEpisodeFullyCompleted]
  );

  const handleScrubSeek = useCallback((rawTarget: number) => {
    const target = Math.max(episodeSliceStartSec, rawTarget);
    if (isCurrentArchiveLockedRef.current && target >= PREVIEW_FREE_SECONDS) {
      const clamped = PREVIEW_FREE_SECONDS - 1;
      savedTimeRef.current = clamped;
      setCurrentTimeSec(clamped);
      previewElapsedMsRef.current = PREVIEW_FREE_SECONDS * 1000;
      if (sourceKindRef.current === 'youtube') {
        postYouTubeCommand(iframeRef.current, 'seekTo', [clamped, true]);
        postYouTubeCommand(iframeRef.current, 'pauseVideo');
      } else if (sourceKindRef.current === 'dailymotion') {
        setSeekRequest({ time: clamped, nonce: Date.now() });
      } else if (sourceKindRef.current === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setCurrentTime', clamped);
        postVimeoCommand(iframeRef.current, 'pause');
      }
      if (videoRef.current) {
        try {
          videoRef.current.currentTime = clamped;
          videoRef.current.pause();
        } catch {
          // Ignore seek clamp error
        }
      }
      clearRecoveryTimers();
      clearStallPill();
      previewLockOpenRef.current = true;
      isPlayingRef.current = false;
      setIsPlaying(false);
      setPreviewLockOpen(true);
      return;
    }

    if (!isCurrentArchiveLockedRef.current && episodeSliceEndSec > 0 && target >= episodeSliceEndSec) {
      const clamped = Math.max(episodeSliceStartSec, episodeSliceEndSec - 1);
      savedTimeRef.current = clamped;
      setCurrentTimeSec(clamped);
      if (sourceKindRef.current === 'youtube') {
        postYouTubeCommand(iframeRef.current, 'seekTo', [clamped, true]);
      } else if (sourceKindRef.current === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setCurrentTime', clamped);
      }
      return;
    }

    savedTimeRef.current = target;
    setCurrentTimeSec(target);
    previewElapsedMsRef.current = Math.min(target, PREVIEW_FREE_SECONDS) * 1000;
    if (sourceKindRef.current === 'youtube') {
      postYouTubeCommand(iframeRef.current, 'seekTo', [target, true]);
    } else if (sourceKindRef.current === 'dailymotion') {
      setSeekRequest({ time: target, nonce: Date.now() });
    } else if (sourceKindRef.current === 'vimeo') {
      postVimeoCommand(iframeRef.current, 'setCurrentTime', target);
    }
    if (videoRef.current) {
      try {
        const maxDur =
          Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0
            ? videoRef.current.duration
            : target;
        videoRef.current.currentTime = Math.min(target, maxDur);
      } catch {
        // Ignore seek error
      }
    }
  }, [episodeSliceStartSec, episodeSliceEndSec, clearRecoveryTimers, clearStallPill]);

  const attemptForYouVideoPlay = useCallback((vid: HTMLVideoElement | null) => {
    if (!vid || !isPlayingRef.current) return;
    vid.muted = autoplayMutedFallbackRef.current || mutedRef.current;
    vid.volume = 1;
    void vid.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        autoplayMutedFallbackRef.current = true;
        vid.muted = true;
        setTapToUnmute(true);
        void vid.play().catch(() => {});
      }
    });
  }, []);

  const handleVideoLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
    e.currentTarget.volume = 1;
    if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
      knownDurationRef.current = e.currentTarget.duration;
      handleTimeProgress(e.currentTarget.currentTime || 0, e.currentTarget.duration);
    }
    if (savedTimeRef.current > 1 && Number.isFinite(e.currentTarget.duration)) {
      const targetTime = Math.min(savedTimeRef.current, Math.max(0, e.currentTarget.duration - 1));
      try {
        e.currentTarget.currentTime = targetTime;
      } catch {
        // Ignore seek errors before readyState
      }
    }
    if (isPlayingRef.current && e.currentTarget.paused) {
      attemptForYouVideoPlay(e.currentTarget);
    }
  }, [handleTimeProgress, attemptForYouVideoPlay]);

  const handleVideoCanPlay = useCallback(() => {
    clearRecoveryTimers();
    clearStallPill();
    setIsDirectBuffering(false);
    setIsRecovering(false);
    setRecoveryFailed(false);
    if (videoRef.current && isPlayingRef.current && videoRef.current.paused) {
      attemptForYouVideoPlay(videoRef.current);
    }
  }, [clearRecoveryTimers, clearStallPill, attemptForYouVideoPlay]);

  const handleVideoPlaying = useCallback(() => {
    clearRecoveryTimers();
    clearStallPill();
    setIsDirectBuffering(false);
    setIsRecovering(false);
    setRecoveryFailed(false);
    setIsPlaying(true);
    activePlaybackConfirmedRef.current = true;
    if (videoRef.current) {
      const vid = videoRef.current;
      const vidDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : knownDurationRef.current;
      if (vidDur > 0) knownDurationRef.current = vidDur;
      maybeAutoSkipLongIntro(vid.currentTime || 0, vidDur, (sec) => {
        try {
          vid.currentTime = sec;
        } catch {
          // Ignore seek errors
        }
      });
    }
  }, [clearRecoveryTimers, clearStallPill, maybeAutoSkipLongIntro]);

  const handleVideoPlay = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
      e.currentTarget.volume = 1;
      if (
        savedTimeRef.current > 1 &&
        e.currentTarget.currentTime < 0.5 &&
        Number.isFinite(e.currentTarget.duration)
      ) {
        try {
          e.currentTarget.currentTime = Math.min(
            savedTimeRef.current,
            Math.max(0, e.currentTarget.duration - 0.5)
          );
        } catch {
          // Ignore seek errors
        }
      }
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      setIsRecovering(false);
      setRecoveryFailed(false);
      setIsPlaying(true);
      activePlaybackConfirmedRef.current = true;
    },
    [clearRecoveryTimers, clearStallPill]
  );

  const handleVideoTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const nowTime = e.currentTarget.currentTime;
      const vidDur =
        Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
          ? e.currentTarget.duration
          : knownDurationRef.current;
      if (vidDur > 0) {
        knownDurationRef.current = vidDur;
      }
      if (isCurrentArchiveLockedRef.current && nowTime >= PREVIEW_FREE_SECONDS) {
        savedTimeRef.current = PREVIEW_FREE_SECONDS - 0.1;
        try {
          e.currentTarget.currentTime = PREVIEW_FREE_SECONDS - 0.1;
        } catch {
          // Ignore seek clamp error
        }
        e.currentTarget.pause();
        clearRecoveryTimers();
        clearStallPill();
        setIsPlaying(false);
        isPlayingRef.current = false;
        previewLockOpenRef.current = true;
        setPreviewLockOpen(true);
        return;
      }
      if (nowTime >= 0) {
        savedTimeRef.current = nowTime;
        handleTimeProgress(nowTime, knownDurationRef.current);
      }
      if (nowTime > 0 && Math.abs(nowTime - lastProgressTimeRef.current) > 0.05) {
        lastProgressTimeRef.current = nowTime;
        clearStallPill();
        if (stallTimerRef.current !== null) {
          clearRecoveryTimers();
          setIsRecovering(false);
        }
      }
    },
    [clearRecoveryTimers, clearStallPill, handleTimeProgress]
  );

  const handleVideoSeekingGuard = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (
        isCurrentArchiveLockedRef.current &&
        e.currentTarget.currentTime >= PREVIEW_FREE_SECONDS
      ) {
        savedTimeRef.current = PREVIEW_FREE_SECONDS - 0.2;
        try {
          e.currentTarget.currentTime = PREVIEW_FREE_SECONDS - 0.2;
        } catch {
          // Ignore seek clamp error
        }
        e.currentTarget.pause();
        setIsPlaying(false);
        isPlayingRef.current = false;
        previewLockOpenRef.current = true;
        setPreviewLockOpen(true);
      }
    },
    []
  );

  const handleVideoWaitingOrStalled = useCallback(() => {
    if (isPlayingRef.current) {
      setIsDirectBuffering(true);
      scheduleStallPill();
      if (stallTimerRef.current === null) {
        stallTimerRef.current = window.setTimeout(() => {
          stallTimerRef.current = null;
          triggerAutoRecover(true);
        }, 4500);
      }
    }
  }, [triggerAutoRecover, scheduleStallPill]);

  const skipBrokenYouTubeVideo = useCallback(
    (badYtId?: string) => {
      const targetBadId = badYtId || currentYouTubeId;
      clearRecoveryTimers();
      clearStallPill();
      setIsRecovering(false);
      if (targetBadId) {
        markYouTubeVideoInvalid(targetBadId);
      }

      const nextDifferentIndex = feedEpisodes.findIndex((ep, idx) => {
        if (idx === activeIndex) return false;
        const epYt = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
        if (!targetBadId) return true;
        return epYt !== targetBadId;
      });

      if (nextDifferentIndex >= 0) {
        // Adjust target index relative to remaining items after targetBadId is filtered
        const remainingAfterRemove = feedEpisodes.filter((ep) => {
          if (!targetBadId) return ep.id !== currentEpisode?.id;
          return extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '') !== targetBadId;
        });
        if (remainingAfterRemove.length > 0) {
          setRecoveryFailed(false);
          setIsPlaying(true);
          isPlayingRef.current = true;
          const nextEp = feedEpisodes[nextDifferentIndex];
          const adjustedIdx = remainingAfterRemove.findIndex((ep) => ep.id === nextEp.id);
          setActiveIndex(adjustedIdx >= 0 ? adjustedIdx : 0);
          return;
        }
      }

      setIsPlaying(false);
      isPlayingRef.current = false;
      setRecoveryFailed(true);
    },
    [
      currentYouTubeId,
      feedEpisodes,
      activeIndex,
      currentEpisode?.id,
      clearRecoveryTimers,
      clearStallPill,
    ]
  );

  useEffect(() => {
    skipBrokenYouTubeVideoRef.current = skipBrokenYouTubeVideo;
  }, [skipBrokenYouTubeVideo]);

  const handleVideoError = useCallback(
    (e?: React.SyntheticEvent<HTMLVideoElement>) => {
      if (e?.currentTarget?.error?.code === 1) {
        return;
      }
      if (sourceKindRef.current === 'direct') {
        clearRecoveryTimers();
        clearStallPill();
        if (!directCacheBustRef.current && resolvedMediaUrl) {
          const token = String(Date.now());
          directCacheBustRef.current = token;
          setDirectCacheBustToken(token);
          setRecoveryFailed(false);
          setIsRecovering(false);
          setIsDirectBuffering(true);
          return;
        }
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(true);
        setIsPlaying(false);
        isPlayingRef.current = false;
        return;
      }
      skipBrokenYouTubeVideoRef.current(currentYouTubeId);
    },
    [clearRecoveryTimers, clearStallPill, currentYouTubeId, resolvedMediaUrl]
  );

  const handleVideoPause = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      if (e.currentTarget.currentTime > 0) {
        savedTimeRef.current = e.currentTarget.currentTime;
      }
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      activePlaybackConfirmedRef.current = false;
      setIsPlaying(false);
    },
    [clearRecoveryTimers, clearStallPill]
  );

  useEffect(() => {
    const saveDirectTimestamp = () => {
      if (videoRef.current && Number.isFinite(videoRef.current.currentTime) && videoRef.current.currentTime > 0) {
        savedTimeRef.current = videoRef.current.currentTime;
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        saveDirectTimestamp();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    const wasPlaying = prevIsPlayingRef.current;
    prevIsPlayingRef.current = isPlaying;
    isPlayingRef.current = isPlaying;

    if (videoSource.kind === 'youtube') {
      if (isPlaying && !wasPlaying && savedTimeRef.current > 0.5) {
        postYouTubeCommand(iframeRef.current, 'seekTo', [savedTimeRef.current, true]);
      }
      postYouTubeCommand(iframeRef.current, isPlaying ? 'playVideo' : 'pauseVideo');
    } else if (videoSource.kind === 'vimeo') {
      postVimeoCommand(iframeRef.current, isPlaying ? 'play' : 'pause');
    }

    if (videoRef.current) {
      if (isPlaying) {
        if (
          savedTimeRef.current > 0.5 &&
          Math.abs(videoRef.current.currentTime - savedTimeRef.current) > 0.75
        ) {
          const maxTime = Number.isFinite(videoRef.current.duration)
            ? Math.max(0, videoRef.current.duration - 0.5)
            : savedTimeRef.current;
          try {
            videoRef.current.currentTime = Math.min(savedTimeRef.current, maxTime);
          } catch {
            // Ignore seek error before readyState
          }
        }
        attemptForYouVideoPlay(videoRef.current);
      } else {
        if (Number.isFinite(videoRef.current.currentTime) && videoRef.current.currentTime > 0) {
          savedTimeRef.current = videoRef.current.currentTime;
        }
        setIsDirectBuffering(false);
        videoRef.current.pause();
        clearRecoveryTimers();
        clearStallPill();
      }
    }
  }, [isPlaying, videoSource.kind, effectiveDirectMediaUrl, retryCount, clearRecoveryTimers, clearStallPill, attemptForYouVideoPlay]);

  useEffect(() => {
    if (!muted) {
      autoplayMutedFallbackRef.current = false;
      setTapToUnmute(false);
    }
    if (videoSource.kind === 'youtube') {
      postYouTubeCommand(iframeRef.current, muted ? 'mute' : 'unMute');
      if (!muted) {
        postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
      }
    } else if (videoSource.kind === 'vimeo') {
      postVimeoCommand(iframeRef.current, 'setMuted', muted);
      postVimeoCommand(iframeRef.current, 'setVolume', muted ? 0 : 1);
    }
    if (videoRef.current) {
      videoRef.current.muted = autoplayMutedFallbackRef.current || muted;
      videoRef.current.volume = 1;
    }
  }, [muted, videoSource.kind, effectiveDirectMediaUrl, currentEpisode?.id]);

  useEffect(() => {
    if (
      videoSource.kind !== 'youtube' &&
      videoSource.kind !== 'vimeo'
    ) {
      return;
    }
    const handleMessage = (event: MessageEvent) => {
      const origin = typeof event.origin === 'string' ? event.origin.toLowerCase() : '';

      if (videoSource.kind === 'vimeo') {
        if (origin && !origin.includes('vimeo.com')) return;
        let vimeoPayload: { event?: string; data?: { seconds?: number; duration?: number } } | null = null;
        if (typeof event.data === 'string') {
          try {
            vimeoPayload = JSON.parse(event.data) as {
              event?: string;
              data?: { seconds?: number; duration?: number };
            };
          } catch {
            return;
          }
        } else if (event.data && typeof event.data === 'object') {
          vimeoPayload = event.data as {
            event?: string;
            data?: { seconds?: number; duration?: number };
          };
        }
        if (!vimeoPayload) return;
        if (vimeoPayload.event === 'timeupdate' || vimeoPayload.event === 'playProgress') {
          const sec =
            typeof vimeoPayload.data?.seconds === 'number'
              ? vimeoPayload.data.seconds
              : savedTimeRef.current;
          const dur =
            typeof vimeoPayload.data?.duration === 'number'
              ? vimeoPayload.data.duration
              : knownDurationRef.current;
          if (dur > 0) knownDurationRef.current = dur;
          if (isCurrentArchiveLockedRef.current && sec >= PREVIEW_FREE_SECONDS) {
            savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
            postVimeoCommand(iframeRef.current, 'setCurrentTime', PREVIEW_FREE_SECONDS - 1);
            postVimeoCommand(iframeRef.current, 'pause');
            setIsPlaying(false);
            isPlayingRef.current = false;
            previewLockOpenRef.current = true;
            setPreviewLockOpen(true);
            return;
          }
          savedTimeRef.current = sec;
          handleTimeProgress(sec, knownDurationRef.current);
        } else if (vimeoPayload.event === 'play' && !rewardModalOpenRef.current) {
          clearRecoveryTimers();
          clearStallPill();
          setIsPlaying(true);
          isPlayingRef.current = true;
        } else if (vimeoPayload.event === 'pause') {
          setIsPlaying(false);
          isPlayingRef.current = false;
        } else if (vimeoPayload.event === 'finish') {
          setIsPlaying(false);
          isPlayingRef.current = false;
          handleSliceEndReachedRef.current();
        }
        return;
      }

      if (
        origin &&
        !origin.includes('youtube.com') &&
        !origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      let payload: { event?: string; info?: unknown } | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as { event?: string; info?: unknown };
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as { event?: string; info?: unknown };
      }
      if (!payload) return;

      if (payload.event === 'onReady') {
        postYouTubeCommand(iframeRef.current, 'addEventListener', ['onStateChange']);
        postYouTubeCommand(iframeRef.current, 'addEventListener', ['onError']);
        if (mutedRef.current) {
          postYouTubeCommand(iframeRef.current, 'mute');
        } else {
          postYouTubeCommand(iframeRef.current, 'unMute');
          postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
        }
        if (savedTimeRef.current > 0.5) {
          postYouTubeCommand(iframeRef.current, 'seekTo', [savedTimeRef.current, true]);
        }
        postYouTubeCommand(iframeRef.current, isPlayingRef.current ? 'playVideo' : 'pauseVideo');
        return;
      }

      if (
        payload.event === 'onError' ||
        payload.event === 'error' ||
        (typeof payload.info === 'number' && [2, 5, 100, 101, 150, 153].includes(payload.info))
      ) {
        skipBrokenYouTubeVideoRef.current(currentYouTubeId);
        return;
      }

      if (payload.info && typeof payload.info === 'object') {
        const infoObj = payload.info as { currentTime?: unknown; duration?: unknown };
        if (typeof infoObj.duration === 'number' && Number.isFinite(infoObj.duration) && infoObj.duration > 0) {
          knownDurationRef.current = infoObj.duration;
        }
        if (typeof infoObj.currentTime === 'number' && Number.isFinite(infoObj.currentTime) && infoObj.currentTime >= 0) {
          const ytTime = infoObj.currentTime;
          if (isCurrentArchiveLockedRef.current && ytTime >= PREVIEW_FREE_SECONDS) {
            savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
            postYouTubeCommand(iframeRef.current, 'seekTo', [PREVIEW_FREE_SECONDS - 1, true]);
            postYouTubeCommand(iframeRef.current, 'pauseVideo');
            clearRecoveryTimers();
            clearStallPill();
            setIsPlaying(false);
            isPlayingRef.current = false;
            previewLockOpenRef.current = true;
            setPreviewLockOpen(true);
            return;
          }
          savedTimeRef.current = ytTime;
          handleTimeProgress(ytTime, knownDurationRef.current);
        } else if (knownDurationRef.current > 0) {
          handleTimeProgress(savedTimeRef.current, knownDurationRef.current);
        }
      }

      const playerState =
        typeof payload.info === 'number'
          ? payload.info
          : payload.info &&
              typeof payload.info === 'object' &&
              typeof (payload.info as { playerState?: unknown }).playerState === 'number'
            ? (payload.info as { playerState: number }).playerState
            : null;

      if (playerState === 1 && !rewardModalOpenRef.current) {
        clearRecoveryTimers();
        clearStallPill();
        setIsRecovering(false);
        setRecoveryFailed(false);
        setIsPlaying(true);
        isPlayingRef.current = true;
        activePlaybackConfirmedRef.current = true;
        const ytDur = getYouTubePlayerDuration(ytPlayerRef.current) ?? knownDurationRef.current;
        const ytTime = getYouTubePlayerTime(ytPlayerRef.current) ?? savedTimeRef.current;
        maybeAutoSkipLongIntro(ytTime, ytDur, (sec) => {
          if (ytPlayerRef.current?.seekTo) {
            ytPlayerRef.current.seekTo(sec, true);
          } else {
            postYouTubeCommand(iframeRef.current, 'seekTo', [sec, true]);
          }
        });
      } else if (playerState === 2) {
        clearRecoveryTimers();
        clearStallPill();
        activePlaybackConfirmedRef.current = false;
        setIsPlaying(false);
        isPlayingRef.current = false;
      } else if (playerState === 3) {
        activePlaybackConfirmedRef.current = false;
        if (isPlayingRef.current) {
          scheduleStallPill();
          if (stallTimerRef.current === null) {
            stallTimerRef.current = window.setTimeout(() => {
              stallTimerRef.current = null;
              postYouTubeCommand(iframeRef.current, 'playVideo');
              triggerAutoRecover(false);
            }, 7500);
          }
        }
      } else if (playerState === 0 && currentEpisode) {
        clearRecoveryTimers();
        clearStallPill();
        activePlaybackConfirmedRef.current = false;
        handleSliceEndReachedRef.current();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [
    videoSource.kind,
    resolvedMediaUrl,
    currentEpisode,
    currentYouTubeId,
    handleTimeProgress,
    markEpisodeFullyCompleted,
    triggerAutoRecover,
    clearRecoveryTimers,
    clearStallPill,
    scheduleStallPill,
    maybeAutoSkipLongIntro,
  ]);

  // Official YouTube IFrame API listener (YT.Player) for reliable onError (100, 101, 150, 2) auto-skip
  useEffect(() => {
    if (videoSource.kind !== 'youtube' || !iframeRef.current) {
      ytPlayerRef.current = null;
      return;
    }
    const detach = attachYouTubeIframeApiPlayer(iframeRef.current, {
      onReady: (player) => {
        ytPlayerRef.current = player;
        if (mutedRef.current) {
          player.mute?.();
        } else {
          player.unMute?.();
        }
        if (savedTimeRef.current > 0.5) {
          player.seekTo?.(savedTimeRef.current, true);
        }
        const ytDur = getYouTubePlayerDuration(player) ?? knownDurationRef.current;
        const ytTime = getYouTubePlayerTime(player) ?? savedTimeRef.current;
        if (ytDur > 0) knownDurationRef.current = ytDur;
        if (isPlayingRef.current) {
          maybeAutoSkipLongIntro(ytTime, ytDur, (sec) => {
            player.seekTo?.(sec, true);
          });
          player.playVideo?.();
          if (player.getPlayerState?.() === 1 && !rewardModalOpenRef.current) {
            clearRecoveryTimers();
            clearStallPill();
            activePlaybackConfirmedRef.current = true;
          }
        } else {
          player.pauseVideo?.();
        }
      },
      onStateChange: (state, player) => {
        ytPlayerRef.current = player;
        const ytDur = getYouTubePlayerDuration(player);
        if (ytDur && ytDur > 0) knownDurationRef.current = ytDur;
        if (state === 1 && !rewardModalOpenRef.current) {
          clearRecoveryTimers();
          clearStallPill();
          setIsRecovering(false);
          setRecoveryFailed(false);
          setIsPlaying(true);
          isPlayingRef.current = true;
          activePlaybackConfirmedRef.current = true;
          const curDur = ytDur ?? knownDurationRef.current;
          const curTime = getYouTubePlayerTime(player) ?? savedTimeRef.current;
          maybeAutoSkipLongIntro(curTime, curDur, (sec) => {
            player.seekTo?.(sec, true);
          });
        } else if (state === 2) {
          clearRecoveryTimers();
          clearStallPill();
          activePlaybackConfirmedRef.current = false;
          setIsPlaying(false);
          isPlayingRef.current = false;
        } else if (state === 3) {
          activePlaybackConfirmedRef.current = false;
          if (isPlayingRef.current) {
            scheduleStallPill();
          }
        } else if (state === 0 && currentEpisodeRef.current) {
          clearRecoveryTimers();
          clearStallPill();
          activePlaybackConfirmedRef.current = false;
          handleSliceEndReachedRef.current();
        }
      },
      onError: (code) => {
        if ([2, 5, 100, 101, 150, 153].includes(code)) {
          skipBrokenYouTubeVideoRef.current(currentYouTubeId);
        }
      },
    });
    return () => {
      ytPlayerRef.current = null;
      detach();
    };
  }, [
    videoSource.kind,
    videoSource.url,
    currentEpisode?.id,
    currentYouTubeId,
    retryCount,
    clearRecoveryTimers,
    clearStallPill,
    scheduleStallPill,
    maybeAutoSkipLongIntro,
  ]);

  // Periodic YT.Player time polling so last-5s Episode Complete triggers reliably
  useEffect(() => {
    if (videoSource.kind !== 'youtube' || !isPlaying) return;
    const poll = window.setInterval(() => {
      if (!ytPlayerRef.current) return;
      const ytTime = getYouTubePlayerTime(ytPlayerRef.current);
      const ytDur = getYouTubePlayerDuration(ytPlayerRef.current);
      if (ytDur && ytDur > 0) {
        knownDurationRef.current = ytDur;
      }
      if (ytTime === null || ytTime < 0) return;
      if (isCurrentArchiveLockedRef.current && ytTime >= PREVIEW_FREE_SECONDS) {
        savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
        ytPlayerRef.current.seekTo?.(PREVIEW_FREE_SECONDS - 1, true);
        ytPlayerRef.current.pauseVideo?.();
        clearRecoveryTimers();
        clearStallPill();
        setIsPlaying(false);
        isPlayingRef.current = false;
        previewLockOpenRef.current = true;
        setPreviewLockOpen(true);
        return;
      }
      if (
        isPlayingRef.current &&
        !rewardModalOpenRef.current &&
        (ytPlayerRef.current.getPlayerState?.() === 1 || ytTime > savedTimeRef.current + 0.05)
      ) {
        clearRecoveryTimers();
        clearStallPill();
        activePlaybackConfirmedRef.current = true;
      }
      savedTimeRef.current = ytTime;
      handleTimeProgress(ytTime, knownDurationRef.current);
    }, 250);
    return () => window.clearInterval(poll);
  }, [videoSource.kind, isPlaying, handleTimeProgress, clearRecoveryTimers, clearStallPill]);

  const isFeaturedPreviewSlide = false;

  // Unified 120-second (2-minute) Active Playback Coin Ring -> Directly Opens DoubleRewardModal
  useEffect(() => {
    if (!currentEpisode) return;
    const cycleMs = 120_000;
    let lastTick = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (
        document.visibilityState !== 'visible' ||
        !isPlayingRef.current ||
        !activePlaybackConfirmedRef.current ||
        rewardModalOpenRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        outroOpenRef.current ||
        sponsorBreakOpenRef.current ||
        sovereignBigScreenOpenRef.current ||
        monetagOpenRef.current
      ) {
        return;
      }

      elapsedMsRef.current += delta;
      watchSecondsBufferRef.current += delta;
      if (watchSecondsBufferRef.current >= 5000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }

      const pct = Math.min(100, (elapsedMsRef.current / cycleMs) * 100);
      setRingProgress(pct);

      if (pct >= 100 && !monetagOpenRef.current && !rewardModalOpenRef.current) {
        elapsedMsRef.current = 0;
        monetagElapsedMsRef.current = 0;
        setRingProgress(100);
        setIsPlaying(false);
        isPlayingRef.current = false;
        activePlaybackConfirmedRef.current = false;
        rewardCreditedViaOfferRef.current = false;
        rewardClaimedThisCycleRef.current = false;
        rewardModalOpenRef.current = true;
        setRewardModalOpen(true);
      }
    }, 200);

    return () => {
      window.clearInterval(interval);
      if (watchSecondsBufferRef.current >= 1000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    };
  }, [currentEpisode?.id, isFeaturedPreviewSlide]);

  const shouldKeepTopOverlayVisible =
    !isPlaying ||
    rewardModalOpen ||
    previewLockOpen ||
    nextEpUnlockOpen ||
    outroOpen ||
    sponsorBreakOpen;

  const scheduleTopOverlayAutoHide = useCallback(() => {
    if (topOverlayHideTimerRef.current !== null) {
      window.clearTimeout(topOverlayHideTimerRef.current);
      topOverlayHideTimerRef.current = null;
    }
    if (shouldKeepTopOverlayVisible) return;
    topOverlayHideTimerRef.current = window.setTimeout(() => {
      topOverlayHideTimerRef.current = null;
      setTopOverlayVisible(false);
    }, 3000);
  }, [shouldKeepTopOverlayVisible]);

  const revealTopOverlay = useCallback(() => {
    setTopOverlayVisible(true);
    scheduleTopOverlayAutoHide();
  }, [scheduleTopOverlayAutoHide]);

  useEffect(() => {
    if (shouldKeepTopOverlayVisible) {
      if (topOverlayHideTimerRef.current !== null) {
        window.clearTimeout(topOverlayHideTimerRef.current);
        topOverlayHideTimerRef.current = null;
      }
      setTopOverlayVisible(true);
    } else {
      setTopOverlayVisible(true);
      scheduleTopOverlayAutoHide();
    }
    return () => {
      if (topOverlayHideTimerRef.current !== null) {
        window.clearTimeout(topOverlayHideTimerRef.current);
        topOverlayHideTimerRef.current = null;
      }
    };
  }, [shouldKeepTopOverlayVisible, scheduleTopOverlayAutoHide, currentEpisode?.id]);

  const tapFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tapFeedbackTimerRef.current !== null) {
        window.clearTimeout(tapFeedbackTimerRef.current);
      }
    };
  }, []);

  const handleTogglePlayPause = useCallback(() => {
    revealTopOverlay();
    if (
      previewLockOpenRef.current ||
      nextEpUnlockOpenRef.current ||
      rewardModalOpenRef.current ||
      outroOpenRef.current ||
      sponsorBreakOpenRef.current
    ) {
      return;
    }
    setIsPlaying((prev) => {
      const nextPlaying = !prev;
      isPlayingRef.current = nextPlaying;
      if (videoRef.current) {
        if (nextPlaying) {
          attemptForYouVideoPlay(videoRef.current);
        } else {
          setIsDirectBuffering(false);
          videoRef.current.pause();
        }
      }
      setTapFeedback(nextPlaying ? 'play' : 'pause');
      if (tapFeedbackTimerRef.current !== null) {
        window.clearTimeout(tapFeedbackTimerRef.current);
      }
      tapFeedbackTimerRef.current = window.setTimeout(() => {
        tapFeedbackTimerRef.current = null;
        setTapFeedback(null);
      }, 650);
      return nextPlaying;
    });
  }, [revealTopOverlay]);

  const handleToggleFullscreen = async () => {
    const nextState = !isExpandedFull;
    setIsExpandedFull(nextState);
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
        unlock?: () => void;
      };

      if (nextState) {
        if (playerContainerRef.current?.requestFullscreen) {
          await playerContainerRef.current.requestFullscreen();
        }
        if (orientation?.lock) {
          await orientation.lock('landscape').catch(() => {});
        }
      } else {
        orientation?.unlock?.();
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      }
    } catch {
      // CSS full-screen fallback remains active
    }
  };

  const handlePrev = useCallback(() => {
    if (feedEpisodes.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + feedEpisodes.length) % feedEpisodes.length);
  }, [feedEpisodes.length]);

  const handleNext = useCallback(() => {
    if (feedEpisodes.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % feedEpisodes.length);
  }, [feedEpisodes.length]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  const handleAwardDoubleCoinsOnly = async (amount: number) => {
    if (!currentEpisode || rewardClaimedThisCycleRef.current) return;
    rewardClaimedThisCycleRef.current = true;
    await onAwardRef.current(currentEpisode, amount);
    const burstId = Date.now();
    setFlyingBurst({ id: burstId, amount });
    window.setTimeout(() => {
      setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
    }, 1250);
  };

  const handleContinueAfterAd = () => {
    elapsedMsRef.current = 0;
    monetagElapsedMsRef.current = 0;
    rewardCreditedViaOfferRef.current = false;
    rewardClaimedThisCycleRef.current = false;
    setRingProgress(0);
    setRewardModalOpen(false);
    rewardModalOpenRef.current = false;
    setIsPlaying(true);
    isPlayingRef.current = true;
  };

  const handleClaimReward = async (amount: number) => {
    if (!currentEpisode || rewardClaimedThisCycleRef.current) {
      handleContinueAfterAd();
      return;
    }
    rewardClaimedThisCycleRef.current = true;
    try {
      if (rewardCreditedViaOfferRef.current) {
        rewardCreditedViaOfferRef.current = false;
      } else {
        await onAwardRef.current(currentEpisode, amount);
        const burstId = Date.now();
        setFlyingBurst({ id: burstId, amount });
        window.setTimeout(() => {
          setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
        }, 1250);
      }
    } finally {
      handleContinueAfterAd();
    }
  };

  const sameSeriesEpisodes = useMemo(() => {
    if (!currentEpisode) return [];
    const targetKey = currentEpisode.seriesId || currentEpisode.series;
    const matches = feedEpisodes.filter(
      (ep) => (ep.seriesId || ep.series) === targetKey
    );
    return matches.length > 0 ? matches : [currentEpisode];
  }, [currentEpisode, feedEpisodes]);

  if (!currentEpisode) {
    return (
      <section className="max-w-lg mx-auto my-8 rounded-3xl bg-[#111116] border border-white/[0.08] p-6 sm:p-8 text-center space-y-4">
        <div className="flex items-center justify-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {MODERN_GENRES.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={`fy-empty-${genre}`}
                type="button"
                onClick={() => {
                  setSelectedGenre(genre);
                  setActiveIndex(0);
                }}
                className={`min-h-[36px] px-3.5 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                  active
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 border-amber-200 text-zinc-950'
                    : 'bg-white/[0.05] border-white/[0.1] text-zinc-300 hover:text-white'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/20 to-fuchsia-500/20 border border-amber-400/35 mx-auto flex items-center justify-center">
          <Film className="w-7 h-7 text-amber-300" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-display font-bold text-white">For You Feed Ready</h2>
          <p className="text-xs text-zinc-400">
            Tap another genre pill above or return Home.
          </p>
        </div>
        <button
          type="button"
          onClick={onSwitchToHome}
          className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-zinc-950 font-bold text-xs cursor-pointer"
        >
          Explore Home
        </button>
      </section>
    );
  }

  const safeThreshold = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (playerWeeklyCoins / safeThreshold) * 100));
  const isQualified = playerWeeklyCoins >= safeThreshold;

  const sovereignModal = (
    <SovereignBigScreenPlayer
      open={sovereignBigScreenOpen}
      episodes={sameSeriesEpisodes.length > 0 ? sameSeriesEpisodes : [currentEpisode]}
      initialEpisodeIndex={Math.max(0, (currentEpisode.sortOrder || 1) - 1)}
      unlockedMovieIds={unlockedMovieIds}
      playerTotalCoins={playerTotalCoins}
      sponsorAdUrl={sponsorAdUrl}
      onAwardCoinPot={onAwardCoinPot}
      onStartSponsorReward={onStartSponsorReward}
      onUnlockArchiveMovie={onUnlockArchiveMovie}
      onUnlockArchiveMovieWithAd={onUnlockArchiveMovieWithAd}
      onGoToBoost={onGoToBoost}
      onRecordWatchSeconds={onRecordWatchSeconds}
      onMarkEpisodeWatched={onMarkEpisodeWatched}
      onRecordEpisodeCompleted={onRecordEpisodeCompleted}
      onClose={() => {
        sovereignBigScreenOpenRef.current = false;
        setSovereignBigScreenOpen(false);
        setIsPlaying(true);
        isPlayingRef.current = true;
      }}
    />
  );

  const effectiveDurationSec =
    episodeSliceEndSec > 0
      ? episodeSliceEndSec
      : durationSec > 0
        ? durationSec
        : Math.max(PREVIEW_FREE_SECONDS, Math.ceil(currentTimeSec));
  const sliceSpanSec = Math.max(1, effectiveDurationSec - episodeSliceStartSec);
  const displayElapsedSec = Math.min(sliceSpanSec, Math.max(0, currentTimeSec - episodeSliceStartSec));
  const scrubFillPct = Math.min(100, Math.max(0, (displayElapsedSec / sliceSpanSec) * 100));
  const previewGatePct =
    isCurrentArchiveLocked && sliceSpanSec > 0
      ? Math.min(100, Math.max(0, (PREVIEW_FREE_SECONDS / sliceSpanSec) * 100))
      : null;

  return (
    <>
      <section
        ref={playerContainerRef}
        aria-label="For You Drama Player"
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          const startY = touchStartYRef.current;
          touchStartYRef.current = null;
          if (startY === null) return;
          const endY = e.changedTouches[0]?.clientY ?? startY;
          const diff = startY - endY;
          if (diff > 55) handleNext();
          else if (diff < -55) handlePrev();
        }}
        className={`fixed inset-x-0 top-0 w-full overflow-hidden bg-[#060608] select-none flex flex-col ${
          isExpandedFull ? 'h-[100dvh] z-[75]' : 'h-[calc(100dvh-64px)] z-[35]'
        }`}
      >
        {/* Top Coin Pot Progress Bar (For You Feed Only) */}
        <div
          role="progressbar"
          aria-label="Coin Pot progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ringProgress)}
          className="fixed top-0 inset-x-0 z-40 h-1 bg-white/10 pointer-events-none"
        >
          <div
            className="h-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FBBF24] shadow-[0_0_12px_rgba(255,42,109,0.75)] transition-[width] duration-150 ease-linear"
            style={{ width: `${Math.min(100, Math.max(0, ringProgress))}%` }}
          />
        </div>

        {/* 1. True Full-Screen Video Stage Above Bottom Nav Bar */}
        <div
          onPointerDown={revealTopOverlay}
          className="relative flex-1 w-full h-full min-h-0 bg-[#060608] overflow-hidden flex items-center justify-center"
        >
          {/* Video Frame Layer */}
          {videoSource.kind === 'dailymotion' && videoSource.dailymotionId ? (
            (() => {
              const cleanDmId =
                getCleanDailymotionId(videoSource.dailymotionId) || videoSource.dailymotionId;
              return (
                <div className="relative flex-1 w-full h-full min-h-0 flex items-center justify-center bg-black overflow-hidden">
                  <iframe
                    key={`fy-dm-embed-${currentEpisode.id}-${cleanDmId}-${retryCount}`}
                    src={`https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html?video=${encodeURIComponent(cleanDmId)}&autoplay=1&mute=${muted ? '1' : '0'}&ui-logo=0&sharing-enable=0`}
                    title={currentEpisode.title}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow={FORYOU_YOUTUBE_ALLOW}
                    allowFullScreen
                    className={FORYOU_IFRAME_CLASS}
                    style={{
                      border: 0,
                      transform: isFitMode ? 'scale(1)' : 'scale(1.35)',
                    }}
                  />
                </div>
              );
            })()
          ) : videoSource.kind === 'youtube' ||
            videoSource.kind === 'vimeo' ||
            videoSource.kind === 'odysee' ||
            videoSource.kind === 'iframe' ? (
            <div className="relative flex-1 w-full h-full min-h-0 flex items-center justify-center bg-black overflow-hidden">
              <IsolatedYouTubeIframe
                iframeRef={iframeRef}
                iframeKey={`fy-${currentEpisode.id}-${videoSource.url}-r${retryCount}`}
                src={videoSource.url}
                title={sanitizeVideoTitle(currentEpisode.title)}
                onLoad={handleIframeLoad}
                onError={handleVideoError}
                referrerPolicy="strict-origin-when-cross-origin"
                allow={FORYOU_YOUTUBE_ALLOW}
                allowFullScreen
                className={FORYOU_IFRAME_CLASS}
                style={{
                  transform: isFitMode ? 'scale(1)' : 'scale(1.35)',
                }}
              />
            </div>
          ) : videoSource.kind === 'direct' && effectiveDirectMediaUrl ? (
            (() => {
              const sanitizedForYouPoster = sanitizePosterUrl(
                currentEpisode.coverImage || currentEpisode.posterUrl || currentEpisode.thumbnailUrl || ''
              );
              const posterStr =
                sanitizedForYouPoster && sanitizedForYouPoster !== 'none'
                  ? sanitizedForYouPoster
                  : undefined;
              return (
                <div className="relative w-full h-full min-h-0 flex items-center justify-center bg-black overflow-hidden">
                  {posterStr && (
                    <img
                      src={posterStr}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover"
                    />
                  )}
                  <IsolatedHtml5Video
                    videoRef={videoRef}
                    videoKey={`fy-vid-${currentEpisode.id}-${effectiveDirectMediaUrl}-r${retryCount}`}
                    src={effectiveDirectMediaUrl}
                    poster={posterStr}
                    autoPlay
                    loop={false}
                    playsInline
                    preload="auto"
                    muted={autoplayMutedFallbackRef.current || muted}
                    controls={false}
                    onLoadStart={() => {
                      setRecoveryFailed(false);
                      if (isPlayingRef.current) {
                        setIsDirectBuffering(true);
                      }
                    }}
                    onLoadedMetadata={handleVideoLoadedMetadata}
                    onLoadedData={handleVideoCanPlay}
                    onCanPlay={handleVideoCanPlay}
                    onPlaying={handleVideoPlaying}
                    onPlay={handleVideoPlay}
                    onTimeUpdate={handleVideoTimeUpdate}
                    onSeeking={handleVideoSeekingGuard}
                    onSeeked={handleVideoSeekingGuard}
                    onWaiting={handleVideoWaitingOrStalled}
                    onStalled={handleVideoWaitingOrStalled}
                    onError={handleVideoError}
                    onPause={handleVideoPause}
                    onEnded={() => {
                      setIsDirectBuffering(false);
                      markEpisodeFullyCompleted();
                      handleSliceEndReachedRef.current();
                    }}
                    className={`relative z-[1] ${isFitMode ? FORYOU_VIDEO_FIT_CLASS : FORYOU_VIDEO_FILL_CLASS}`}
                  />
                </div>
              );
            })()
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-br from-[#261b08] via-[#131118] to-[#060608]">
              {currentEpisode.coverImage && currentEpisode.coverImage !== 'none' && (
                <img
                  src={currentEpisode.coverImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35 blur-sm"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-black/55" />
              <div className="relative z-10 flex flex-col items-center gap-3 max-w-xs">
                <Film className="w-10 h-10 text-amber-400" />
                <p className="text-sm font-extrabold text-[#FFF8E7]">Video Unavailable</p>
                <p className="text-xs text-zinc-300">
                  This video is unavailable or geo-blocked — tap Next for another episode.
                </p>
                {feedEpisodes.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="pointer-events-auto min-h-[40px] px-4 rounded-full gold-gradient-bg text-[#181307] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                  >
                    <span>Next Episode</span>
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}
              </div>
            </div>
          )}

          {!isFeaturedPreviewSlide && (isDirectBuffering || isRecovering || recoveryFailed) && (
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center p-6 ${
                recoveryFailed ? 'pointer-events-auto bg-[#060608]/85 backdrop-blur-sm' : 'pointer-events-none'
              }`}
            >
              {recoveryFailed ? (
                <div className="relative flex flex-col items-center text-center gap-3 max-w-xs rounded-2xl border border-amber-400/40 bg-black/85 p-5 shadow-2xl">
                  <Film className="w-8 h-8 text-amber-400" />
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-[#FFF8E7]">Stream Unavailable</p>
                    <p className="text-xs text-zinc-400">
                      This stream may be unavailable or restricted from embedding. Tap retry or skip to the next episode.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        clearRecoveryTimers();
                        clearStallPill();
                        setRecoveryFailed(false);
                        if (sourceKindRef.current === 'direct') {
                          const token = String(Date.now());
                          directCacheBustRef.current = token;
                          setDirectCacheBustToken(token);
                          setIsDirectBuffering(true);
                          setIsRecovering(false);
                        } else {
                          setIsRecovering(true);
                        }
                        setIsPlaying(true);
                        isPlayingRef.current = true;
                        setRetryCount((prev) => prev + 1);
                      }}
                      className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#181307] text-xs font-extrabold shadow-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry Stream</span>
                    </button>
                    {feedEpisodes.length > 1 && (
                      <button
                        type="button"
                        onClick={handleNext}
                        className="pointer-events-auto inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer"
                      >
                        <span>Next Ep</span>
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="w-12 h-12 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF37]/60 flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.75)]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#FBBF24]" />
                </div>
              )}
            </div>
          )}

          {!isFeaturedPreviewSlide &&
            tapToUnmute &&
            !recoveryFailed &&
            !rewardModalOpen &&
            !previewLockOpen &&
            !nextEpUnlockOpen &&
            !outroOpen &&
            !sponsorBreakOpen && (
            <div className="pointer-events-none absolute inset-0 z-[26] flex items-center justify-center px-4">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  autoplayMutedFallbackRef.current = false;
                  setTapToUnmute(false);
                  if (videoRef.current) {
                    videoRef.current.muted = false;
                    videoRef.current.volume = 1;
                    if (videoRef.current.paused && isPlayingRef.current) {
                      void videoRef.current.play().catch(() => {});
                    }
                  }
                  if (muted) {
                    onToggleMute();
                  }
                }}
                className="pointer-events-auto px-5 py-2.5 rounded-full bg-black/85 backdrop-blur-md border border-[#D4AF37]/80 text-[#FCE7A2] text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-[0_8px_32px_rgba(0,0,0,0.85)] hover:brightness-110 active:scale-95 transition cursor-pointer animate-pulse"
              >
                <Volume2 className="w-4 h-4 text-[#FBBF24]" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* Transparent Interactive Tap Overlay <div> with Centered Gold Play/Pause Button */}
          {!isFeaturedPreviewSlide && (
            <div
              role="button"
              tabIndex={0}
              onClick={handleTogglePlayPause}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  handleTogglePlayPause();
                }
              }}
              aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="w-full h-full bg-transparent cursor-pointer flex items-center justify-center focus:outline-none"
            >
              {!isPlaying &&
              !previewLockOpen &&
              !nextEpUnlockOpen &&
              !rewardModalOpen &&
              !outroOpen &&
              !sponsorBreakOpen &&
              videoSource.kind !== 'empty' ? (
                <span className="w-16 h-16 rounded-full bg-black/75 backdrop-blur-md border-2 border-[#D4AF37] text-[#FCE7A2] flex items-center justify-center shadow-[0_0_28px_rgba(212,175,55,0.45)]">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </span>
              ) : tapFeedback === 'play' && videoSource.kind !== 'empty' ? (
                <span className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF37]/80 text-[#FCE7A2] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.35)] pointer-events-none">
                  <Pause className="w-6 h-6" />
                </span>
              ) : null}
            </div>
          )}

          {/* Archive Preview Status or External Show Link (Clear above Bottom Overlay) */}
          {!isFeaturedPreviewSlide && (currentArchiveId || currentEpisode.externalWatchUrl) && (
            <div className="pointer-events-none absolute left-3 bottom-32 z-20 flex items-center gap-2">
              {currentArchiveId ? (
                isCurrentArchiveLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      previewLockOpenRef.current = true;
                      setPreviewLockOpen(true);
                      setIsPlaying(false);
                      isPlayingRef.current = false;
                    }}
                    className="pointer-events-auto min-h-[34px] px-3 rounded-full bg-black/80 hover:bg-black/95 backdrop-blur-md border border-[#D4AF37]/55 text-[#FCE7A2] text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition"
                  >
                    <Lock className="w-3 h-3 text-[#FBBF24] shrink-0" />
                    <span>5m Free · Unlock ({FULL_EPISODE_UNLOCK_COINS})</span>
                  </button>
                ) : (
                  <span className="min-h-[32px] px-3 rounded-full bg-emerald-950/85 backdrop-blur-md border border-emerald-400/45 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 shadow-lg">
                    <Unlock className="w-3 h-3 shrink-0" />
                    <span>Full Episode Unlocked</span>
                  </span>
                )
              ) : currentEpisode.externalWatchUrl ? (
                <a
                  href={currentEpisode.externalWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto min-h-[34px] px-3 rounded-full gold-gradient-bg text-[#181307] text-[11px] font-extrabold inline-flex items-center gap-1 shadow-[0_4px_16px_rgba(212,175,55,0.35)] hover:brightness-105 transition"
                >
                  <span>Watch Full Series</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ) : null}
            </div>
          )}

          {/* Brand Watermark Overlay Alternating Upper-Left / Upper-Right Every 20s */}
          <BrandWatermarkOverlay topClassName="top-[max(6.25rem,calc(env(safe-area-inset-top)+5.5rem))]" />

          {/* Floating Golden Coin Pot + Lucky Spin Wheel Stack (clear of bottom gradient bar, AI Assistant pill, and subtitles) */}
          <div className="pointer-events-none absolute right-3 bottom-48 z-30 flex flex-col items-center gap-3.5">
            <GoldenCoinPotWidget
              progress={ringProgress}
              rewardAmount={COIN_POT_BASE_REWARD}
              isActive={
                isPlaying &&
                !rewardModalOpen &&
                !previewLockOpen &&
                !nextEpUnlockOpen &&
                !outroOpen &&
                !sponsorBreakOpen
              }
            />
            {onOpenSpinWheel && <LuckySpinFloatingButton onClick={onOpenSpinWheel} />}
          </div>

          {/* 2. Auto-Hiding Top Overlay Gradient (Header + Category Pills + Minimal +1000 Coin Ring) */}
          <header
            onPointerDown={revealTopOverlay}
            className={`absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/90 via-black/60 to-transparent px-3 sm:px-5 pt-[max(0.45rem,env(safe-area-inset-top))] pb-4 space-y-2 transition-all duration-300 ${
              topOverlayVisible
                ? 'opacity-100 translate-y-0 pointer-events-none'
                : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 ${
                topOverlayVisible ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (document.fullscreenElement) {
                    void document.exitFullscreen().catch(() => {});
                  }
                  setIsPlaying(false);
                  isPlayingRef.current = false;
                  onSwitchToHome();
                }}
                aria-label="Back to Home"
                className="min-h-[36px] min-w-[36px] rounded-full bg-black/65 backdrop-blur-md border border-[#D4AF37]/45 flex items-center justify-center text-[#FCE7A2] hover:border-[#FBBF24] cursor-pointer shrink-0 transition"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-0 flex flex-col items-start gap-0.5">
                {(currentEpisode.category || '').trim().toLowerCase() === 'anime' ||
                (currentEpisode.category || '').trim().toLowerCase() === 'horror' ||
                (currentEpisode.category || '').trim().toLowerCase() === 'romance' ? (
                  <button
                    type="button"
                    onClick={() => {
                      sovereignBigScreenOpenRef.current = true;
                      activePlaybackConfirmedRef.current = false;
                      setIsPlaying(false);
                      isPlayingRef.current = false;
                      videoRef.current?.pause();
                      setSovereignBigScreenOpen(true);
                    }}
                    className="w-full min-w-0 text-left flex items-center gap-2 cursor-pointer group"
                  >
                    <span className="text-xs sm:text-sm font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate group-hover:text-[#FBBF24] transition">
                      {sanitizeVideoTitle(currentEpisode.series)} · {sanitizeVideoTitle(currentEpisode.episodeLabel)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/25 border border-[#D4AF37]/60 text-[10px] font-bold text-[#FCE7A2] shrink-0">
                      Episodes
                    </span>
                  </button>
                ) : (
                  <h1 className="w-full min-w-0 text-xs sm:text-sm font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate">
                    {sanitizeVideoTitle(currentEpisode.series)} · {sanitizeVideoTitle(currentEpisode.episodeLabel)}
                  </h1>
                )}
                {normalizeCreatorHandle(currentEpisode.creatorHandle) && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[10px] sm:text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                    Created by {normalizeCreatorHandle(currentEpisode.creatorHandle)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsFitMode((prev) => !prev)}
                  aria-pressed={isFitMode}
                  aria-label={isFitMode ? 'Fit (contain) — tap for Fill (cover)' : 'Fill (cover) — tap for Fit (contain)'}
                  title={isFitMode ? 'Fit (contain) — tap for Fill (cover)' : 'Fill (cover) — tap for Fit (contain)'}
                  className={`min-h-[34px] px-2.5 rounded-full backdrop-blur-md border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isFitMode
                      ? 'border-[#FBBF24] bg-[#241A07]/90 text-[#FFF3B0] shadow-[0_0_10px_rgba(251,191,36,0.28)]'
                      : 'border-white/20 bg-black/65 text-[#FCE7A2] hover:border-[#D4AF37]/60'
                  }`}
                >
                  {isFitMode ? (
                    <Scan className="w-3.5 h-3.5 text-[#FBBF24]" />
                  ) : (
                    <ZoomIn className="w-3.5 h-3.5 text-[#D4AF37]" />
                  )}
                  <span>{isFitMode ? 'Fit' : 'Fill'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (tapToUnmute) {
                      autoplayMutedFallbackRef.current = false;
                      setTapToUnmute(false);
                      if (videoRef.current) {
                        videoRef.current.muted = false;
                        void videoRef.current.play().catch(() => {});
                      }
                      if (muted) {
                        onToggleMute();
                      }
                      return;
                    }
                    onToggleMute();
                  }}
                  aria-pressed={!(muted || tapToUnmute)}
                  aria-label={muted || tapToUnmute ? 'Unmute video' : 'Mute video'}
                  className={`min-h-[36px] min-w-[36px] rounded-full backdrop-blur-md border flex items-center justify-center cursor-pointer transition ${
                    muted || tapToUnmute
                      ? 'bg-black/65 border-white/20 text-zinc-300 hover:text-white'
                      : 'bg-black/65 border-[#D4AF37]/60 text-[#FCE7A2]'
                  }`}
                >
                  {muted || tapToUnmute ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                  )}
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Filter For You stream by genre"
              className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 ${
                topOverlayVisible ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              {MODERN_GENRES.map((genre) => {
                const isSelected = selectedGenre === genre;
                return (
                  <button
                    key={`fy-pill-${genre}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedGenre(genre);
                      setActiveIndex(0);
                    }}
                    className={`min-h-[32px] px-3 rounded-full border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                      isSelected
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-500 border-amber-200 text-zinc-950 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                        : 'bg-black/65 backdrop-blur-md border-white/20 text-zinc-200 hover:text-white hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </header>

          {!isFeaturedPreviewSlide && isStalledOver5s && (
            <div className="pointer-events-none absolute top-[max(6.25rem,calc(env(safe-area-inset-top)+5.75rem))] right-3 z-30">
              <button
                type="button"
                onClick={() => {
                  clearRecoveryTimers();
                  clearStallPill();
                  scheduleStallPill();
                  setRecoveryFailed(false);
                  setIsRecovering(false);
                  setRetryCount((prev) => prev + 1);
                }}
                className="pointer-events-auto min-h-[28px] px-2.5 rounded-full bg-black/80 hover:bg-black/95 backdrop-blur-md border border-[#D4AF37]/60 text-[11px] font-bold text-[#FCE7A2] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_12px_rgba(212,175,55,0.28)] transition"
              >
                <RotateCcw className="w-3 h-3 text-[#D4AF37] shrink-0" />
                <span>Reload</span>
              </button>
            </div>
          )}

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

          {/* 5-Minute Free Preview -> 15s Monetag Direct Link or Spend 500 Coins Lock Overlay */}
          <MovieUnlockOverlay
            open={previewLockOpen && isCurrentArchiveLocked}
            movieTitle={formatEpisodeDisplayTitle(
              currentEpisode.series,
              currentEpisode.episodeLabel,
              currentEpisode.title
            )}
            playerTotalCoins={playerTotalCoins}
            sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
            unlockCost={FULL_EPISODE_UNLOCK_COINS}
            badgeText="5-Minute Free Preview Ended"
            headlineText="Unlock Full Episode"
            replayButtonText="Replay Preview"
            onStartSponsorReward={onStartSponsorReward}
            onUnlock={async () => {
              if (!currentArchiveId || !onUnlockArchiveMovie) return false;
              const ok = await onUnlockArchiveMovie(
                currentArchiveId,
                sanitizeVideoTitle(currentEpisode.title) || currentEpisode.title
              );
              if (ok) {
                previewLockOpenRef.current = false;
                setPreviewLockOpen(false);
                isPlayingRef.current = true;
                setIsPlaying(true);
              }
              return ok;
            }}
            onUnlockWithAd={
              onUnlockArchiveMovieWithAd && currentArchiveId
                ? async () => {
                    const ok = await onUnlockArchiveMovieWithAd(
                      currentArchiveId,
                      sanitizeVideoTitle(currentEpisode.title) || currentEpisode.title
                    );
                    if (ok) {
                      previewLockOpenRef.current = false;
                      setPreviewLockOpen(false);
                      isPlayingRef.current = true;
                      setIsPlaying(true);
                    }
                    return ok;
                  }
                : undefined
            }
            onReplayPreview={() => {
              previewElapsedMsRef.current = 0;
              previewLockOpenRef.current = false;
              setCurrentTimeSec(episodeSliceStartSec);
              setPreviewLockOpen(false);
              savedTimeRef.current = episodeSliceStartSec;
              if (videoSource.kind === 'youtube') {
                postYouTubeCommand(iframeRef.current, 'seekTo', [episodeSliceStartSec, true]);
                postYouTubeCommand(iframeRef.current, 'playVideo');
              } else if (videoSource.kind === 'dailymotion') {
                setReplayNonce((prev) => prev + 1);
              } else if (videoSource.kind === 'vimeo') {
                postVimeoCommand(iframeRef.current, 'setCurrentTime', episodeSliceStartSec);
                postVimeoCommand(iframeRef.current, 'play');
              }
              if (videoRef.current) {
                try {
                  videoRef.current.currentTime = episodeSliceStartSec;
                } catch {
                  // Ignore seek errors
                }
              }
              isPlayingRef.current = true;
              setIsPlaying(true);
            }}
            onGoToBoost={onGoToBoost}
            onClose={() => {
              previewLockOpenRef.current = false;
              setPreviewLockOpen(false);
            }}
          />

          {/* 5-Minute Episode Boundary -> "Episode Finished — Unlock Next Ep (500 Coins)" */}
          {nextFeedEpisode && (
            <MovieUnlockOverlay
              open={nextEpUnlockOpen && !isCurrentArchiveLocked}
              movieTitle={formatEpisodeDisplayTitle(
                nextFeedEpisode.series,
                nextFeedEpisode.episodeLabel,
                nextFeedEpisode.title
              )}
              playerTotalCoins={playerTotalCoins}
              sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
              unlockCost={FULL_EPISODE_UNLOCK_COINS}
              badgeText="5-Minute Episode Ended"
              headlineText="Episode Finished — Unlock Next Ep"
              unlockButtonText={`Spend ${FULL_EPISODE_UNLOCK_COINS.toLocaleString()} Coins · Unlock Next Ep`}
              replayButtonText="Replay Episode"
              onStartSponsorReward={onStartSponsorReward}
              onUnlock={async () => {
                if (!onUnlockArchiveMovie) return false;
                const ok = await onUnlockArchiveMovie(
                  nextFeedEpisode.id,
                  formatEpisodeDisplayTitle(
                    nextFeedEpisode.series,
                    nextFeedEpisode.episodeLabel,
                    nextFeedEpisode.title
                  )
                );
                if (ok) {
                  nextEpUnlockOpenRef.current = false;
                  setNextEpUnlockOpen(false);
                  handleNext();
                }
                return ok;
              }}
              onUnlockWithAd={
                onUnlockArchiveMovieWithAd
                  ? async () => {
                      const ok = await onUnlockArchiveMovieWithAd(
                        nextFeedEpisode.id,
                        formatEpisodeDisplayTitle(
                          nextFeedEpisode.series,
                          nextFeedEpisode.episodeLabel,
                          nextFeedEpisode.title
                        )
                      );
                      if (ok) {
                        nextEpUnlockOpenRef.current = false;
                        setNextEpUnlockOpen(false);
                        handleNext();
                      }
                      return ok;
                    }
                  : undefined
              }
              onReplayPreview={() => {
                nextEpUnlockOpenRef.current = false;
                setNextEpUnlockOpen(false);
                setCurrentTimeSec(episodeSliceStartSec);
                savedTimeRef.current = episodeSliceStartSec;
                if (videoSource.kind === 'youtube') {
                  postYouTubeCommand(iframeRef.current, 'seekTo', [episodeSliceStartSec, true]);
                  postYouTubeCommand(iframeRef.current, 'playVideo');
                } else if (videoSource.kind === 'dailymotion') {
                  setReplayNonce((prev) => prev + 1);
                } else if (videoSource.kind === 'vimeo') {
                  postVimeoCommand(iframeRef.current, 'setCurrentTime', episodeSliceStartSec);
                  postVimeoCommand(iframeRef.current, 'play');
                }
                if (videoRef.current) {
                  try {
                    videoRef.current.currentTime = episodeSliceStartSec;
                  } catch {
                    // Ignore seek errors
                  }
                }
                isPlayingRef.current = true;
                setIsPlaying(true);
              }}
              onGoToBoost={onGoToBoost}
              onClose={() => {
                nextEpUnlockOpenRef.current = false;
                setNextEpUnlockOpen(false);
              }}
            />
          )}

          {/* Dark-Gold 'Episode Complete' Outro Overlay (Covers last 5s / end so third-party app screens stay hidden) */}
          {outroOpen && !sponsorBreakOpen && !isCurrentArchiveLocked && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Episode Complete"
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-40 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/60 bg-gradient-to-b from-[#1e170b]/95 via-[#100f15]/95 to-black/95 p-5 sm:p-6 shadow-[0_24px_70px_rgba(0,0,0,0.95)] ring-1 ring-inset ring-[#FCE7A2]/15 flex flex-col items-center text-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl gold-gradient-bg flex items-center justify-center text-[#181307] shadow-[0_0_24px_rgba(251,191,36,0.5)]">
                  <Film className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-[#D4AF37]/20 text-[#FCE7A2] border border-[#D4AF37]/45">
                    Episode Complete
                  </span>
                  <h3 className="text-base sm:text-lg font-display font-extrabold text-[#FFF8E7] leading-tight line-clamp-2">
                    {sanitizeVideoTitle(currentEpisode.title)}
                  </h3>
                  {nextFeedEpisode && feedEpisodes.length > 1 ? (
                    <div className="space-y-1 pt-0.5">
                      <p className="text-xs font-semibold text-zinc-300 line-clamp-1">
                        Up next: {formatEpisodeDisplayTitle(nextFeedEpisode.series, nextFeedEpisode.episodeLabel, nextFeedEpisode.title)}
                      </p>
                      <p className="font-mono-num text-xs font-extrabold text-[#FBBF24]">
                        Confirm below to advance to the next episode
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      Episode complete! Return to the lobby or replay.
                    </p>
                  )}
                </div>

                <div className="flex flex-col w-full gap-2 pt-1">
                  {feedEpisodes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        outroOpenRef.current = false;
                        setOutroOpen(false);
                        if (
                          isNextInSameSeries &&
                          nextFeedEpisode &&
                          !unlockedSet.has(nextFeedEpisode.id) &&
                          onUnlockArchiveMovieWithAd
                        ) {
                          setSponsorBreakSecondsLeft(5);
                          sponsorBreakOpenRef.current = true;
                          setSponsorBreakOpen(true);
                        } else {
                          handleNext();
                        }
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.45)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4 fill-current shrink-0" />
                      <span>Play Next Now</span>
                    </button>
                  )}

                  {onSwitchToHome && (
                    <button
                      type="button"
                      onClick={onSwitchToHome}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/50 bg-white/[0.07] hover:bg-white/[0.13] text-[#FCE7A2] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <span>Back to Lobby</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      replayIgnoreUntilRef.current = Date.now() + 2000;
                      outroOpenRef.current = false;
                      setOutroOpen(false);
                      setOutroCountdownSec(5);
                      setCurrentTimeSec(episodeSliceStartSec);
                      savedTimeRef.current = episodeSliceStartSec;
                      if (videoSource.kind === 'youtube') {
                        postYouTubeCommand(iframeRef.current, 'seekTo', [episodeSliceStartSec, true]);
                        postYouTubeCommand(iframeRef.current, 'playVideo');
                      } else if (videoSource.kind === 'dailymotion') {
                        setReplayNonce((prev) => prev + 1);
                      } else if (videoSource.kind === 'vimeo') {
                        postVimeoCommand(iframeRef.current, 'setCurrentTime', episodeSliceStartSec);
                        postVimeoCommand(iframeRef.current, 'play');
                      }
                      if (videoRef.current) {
                        try {
                          videoRef.current.currentTime = episodeSliceStartSec;
                        } catch {
                          // Ignore seek errors
                        }
                      }
                      isPlayingRef.current = true;
                      setIsPlaying(true);
                    }}
                    className="min-h-[36px] px-3 rounded-xl text-zinc-400 hover:text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay Episode</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Structured 'Sponsor Break (5s)' Modal Card before auto-starting next episode */}
          {sponsorBreakOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Sponsor Break (5s)"
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[45] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/65 bg-gradient-to-b from-[#21190b]/95 via-[#100e14]/95 to-black/95 p-5 sm:p-6 shadow-[0_24px_75px_rgba(0,0,0,0.95)] ring-1 ring-inset ring-[#FCE7A2]/20 flex flex-col items-center text-center gap-4">
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
                    <Sparkles className="w-3 h-3 text-[#FBBF24]" />
                    <span>Sponsor Break (5s)</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-black/80 border border-amber-400/50 font-mono-num text-xs font-black text-[#FBBF24]">
                    {sponsorBreakSecondsLeft}s
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-display font-extrabold text-[#FFF8E7] leading-tight">
                    Sponsor Break (5s)
                  </h3>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {nextFeedEpisode
                      ? `Next episode "${formatEpisodeDisplayTitle(nextFeedEpisode.series, nextFeedEpisode.episodeLabel, nextFeedEpisode.title)}" starting in ${sponsorBreakSecondsLeft}s...`
                      : `Next episode starting in ${sponsorBreakSecondsLeft}s...`}
                  </p>
                </div>

                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full gold-gradient-bg transition-[width] duration-300 ease-linear shadow-[0_0_12px_rgba(251,191,36,0.8)]"
                    style={{ width: `${Math.min(100, Math.max(0, ((5 - sponsorBreakSecondsLeft) / 5) * 100))}%` }}
                  />
                </div>

                <a
                  href={MONETAG_AD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                >
                  <span>Visit Featured Sponsor</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>

                {onSwitchToHome && (
                  <button
                    type="button"
                    onClick={onSwitchToHome}
                    className="text-[11px] font-semibold text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
                  >
                    Back to Lobby
                  </button>
                )}
              </div>
            </div>
          )}
          {/* 3. Floating Bottom Dark-Gradient Overlay: Progress Scrubber + Next Ep + BottomAdBanner */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-6 pb-1 px-2.5 sm:px-4 flex flex-col gap-1"
          >
            {!isFeaturedPreviewSlide && (
              <div className="w-full flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
                  className="w-7 h-7 rounded-full bg-black/75 border border-[#D4AF37]/60 text-[#FCE7A2] flex items-center justify-center shrink-0 cursor-pointer hover:border-[#FBBF24] transition"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>

                <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#FCE7A2] tabular-nums shrink-0">
                  {formatPlaybackClock(displayElapsedSec)}
                </span>

                <div className="relative flex-1 flex items-center h-6">
                  <div className="pointer-events-none relative w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full gold-gradient-bg shadow-[0_0_10px_rgba(251,191,36,0.75)] transition-[width] duration-150 ease-linear"
                      style={{ width: `${scrubFillPct}%` }}
                    />
                    {previewGatePct !== null && (
                      <span
                        aria-hidden="true"
                        title="05:00 Free Preview Gate"
                        className="absolute inset-y-0 w-0.5 bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.9)]"
                        style={{ left: `${previewGatePct}%` }}
                      />
                    )}
                  </div>
                  <input
                    type="range"
                    aria-label="Seek episode playback"
                    min={episodeSliceStartSec}
                    max={effectiveDurationSec}
                    step={1}
                    value={Math.min(
                      effectiveDurationSec,
                      Math.max(episodeSliceStartSec, Math.floor(currentTimeSec))
                    )}
                    onChange={(e) => handleScrubSeek(Number(e.target.value))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#FCE7A2] border border-[#181307] shadow-[0_0_10px_rgba(251,191,36,0.95)]"
                    style={{ left: `${scrubFillPct}%` }}
                  />
                </div>

                <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-zinc-400 tabular-nums shrink-0">
                  {formatPlaybackClock(sliceSpanSec)}
                </span>

                {currentArchiveId && isCurrentArchiveLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      previewLockOpenRef.current = true;
                      setPreviewLockOpen(true);
                      setIsPlaying(false);
                      isPlayingRef.current = false;
                    }}
                    className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Unlock Full ({FULL_EPISODE_UNLOCK_COINS})</span>
                  </button>
                ) : feedEpisodes.length > 1 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
                  >
                    <span>Next Ep</span>
                    <SkipForward className="w-3 h-3 fill-current shrink-0" />
                  </button>
                ) : currentArchiveId ? (
                  <span className="min-h-[26px] px-2 rounded-full bg-emerald-950/85 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <Unlock className="w-3 h-3 shrink-0" />
                    <span>Unlocked</span>
                  </span>
                ) : null}
              </div>
            )}

            <div className="w-full flex flex-col items-center justify-center">
              <BottomAdBanner />
              <p className="text-[9px] text-zinc-400 text-center mt-0.5 leading-tight px-2">
                18+ Only • Winners know when to stop • National Responsible Gambling: 0800 006 008
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Congratulations! Double-Reward Modal */}
      <DoubleRewardModal
        open={rewardModalOpen}
        baseCoins={COIN_POT_BASE_REWARD}
        sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
        episodeTitle={`${currentEpisode.series} — ${currentEpisode.episodeLabel}`}
        onStartSponsorReward={onStartSponsorReward}
        onClaimDouble={() => {
          if (rewardCreditedViaOfferRef.current) {
            rewardCreditedViaOfferRef.current = false;
            return handleAwardDoubleCoinsOnly(COIN_POT_BASE_REWARD);
          }
          return handleAwardDoubleCoinsOnly(COIN_POT_BASE_REWARD * 2);
        }}
        onContinueAfterAd={handleContinueAfterAd}
        onCancelAd={handleContinueAfterAd}
        onClaimBase={() => handleClaimReward(COIN_POT_BASE_REWARD)}
      />

      {/* Full-Viewport 100dvh Native HTML5 Big-Screen Player */}
      {sovereignModal}
    </>
  );
};
