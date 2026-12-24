import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  Film,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Scan,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import {
  COIN_POT_BASE_REWARD,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_SPONSOR_URL,
  extractYouTubeId,
  getCleanDailymotionId,
  getEffectiveEpisodeNumber,
  normalizeCreatorHandle,
  normalizeSeriesGroupingKey,
  normalizeSeriesTitle,
  resolveVideoSource,
  sanitizeMediaUrl,
  sanitizePosterUrl,
} from '../constants';
import { DramaEpisode, PlayerPrivate } from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  PREVIEW_FREE_SECONDS,
  formatEpisodeDisplayTitle,
  markYouTubeVideoInvalid,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import { evaluateEpisodeCompletion } from '../utils/episodeCompletion';
import {
  attachYouTubeIframeApiPlayer,
  getYouTubePlayerDuration,
  getYouTubePlayerTime,
  YTPlayerInstance,
} from '../utils/youtubeIframeApi';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { BrandWatermarkOverlay } from './BrandWatermarkOverlay';
import { DoubleRewardModal } from './DoubleRewardModal';
import { IsolatedHtml5Video, IsolatedYouTubeIframe } from './IsolatedYouTubeIframe';
import { LuckySpinFloatingButton } from './LuckySpinFloatingButton';
import {
  CINEMA_TOOLBAR_GLASS_CLASS,
  CinemaEpisodeMetadata,
  PlaybackCoinPot,
  TournamentProgressBar,
} from './PlayerMonetizationOverlays';
import { RealisticGoldCoin } from './RealisticGoldCoin';
import {
  SeriesEpisodeGridDrawer,
  SeriesRightBarButton,
} from './SeriesEpisodeGridDrawer';
import { SovereignBigScreenPlayer } from './SovereignBigScreenPlayer';

interface ForYouFeedItem extends DramaEpisode {
  externalWatchUrl?: string;
}

const FORYOU_YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
const FORYOU_IFRAME_CLASS =
  'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center transition-transform duration-300 ease-out';
const FORYOU_VIDEO_FILL_CLASS =
  'w-full h-full object-cover scale-100 origin-center bg-[#0D0B0E] transition-transform duration-300 ease-out';
const FORYOU_VIDEO_FIT_CLASS =
  'w-full h-full object-contain scale-100 origin-center bg-[#0D0B0E] transition-transform duration-300 ease-out';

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
  onClaimGiftBoxCoins,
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
  const [nextEpUnlockOpen, setNextEpUnlockOpen] = useState(false);
  const [seriesDrawerOpen, setSeriesDrawerOpen] = useState(false);
  const [flyingBurst, setFlyingBurst] = useState<{ id: number; amount: number } | null>(null);
  const pendingSelectEpisodeIdRef = useRef<string | null>(null);

  const [retryCount, setRetryCount] = useState(0);
  const [isRecovering, setIsRecovering] = useState(false);
  const [isDirectBuffering, setIsDirectBuffering] = useState(false);
  const [directVideoCanPlay, setDirectVideoCanPlay] = useState(false);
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
  const userPausedRef = useRef<boolean>(false);
  const videoRefsMap = useRef<Map<string, HTMLVideoElement>>(new Map());

  const setVideoNodeForEpisode = useCallback((epId: string, el: HTMLVideoElement | null) => {
    if (el) {
      videoRefsMap.current.set(epId, el);
    } else {
      videoRefsMap.current.delete(epId);
    }
    if (currentEpisodeRef.current?.id === epId) {
      videoRef.current = el;
    }
  }, []);

  const handleDirectVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      const epId = currentEpisodeRef.current?.id;
      if (epId) {
        setVideoNodeForEpisode(epId, el);
      } else {
        videoRef.current = el;
      }
    },
    [setVideoNodeForEpisode]
  );

  const touchStartYRef = useRef<number | null>(null);
  const previewElapsedMsRef = useRef(0);
  const watchSecondsBufferRef = useRef(0);
  const isPlayingRef = useRef(true);
  const autoplayMutedFallbackRef = useRef(false);
  const directCacheBustRef = useRef<string | null>(null);
  directCacheBustRef.current = directCacheBustToken;
  const previewLockOpenRef = useRef(false);
  const nextEpUnlockOpenRef = useRef(false);
  const sovereignBigScreenOpenRef = useRef(false);
  const replayIgnoreUntilRef = useRef(0);
  const isCurrentArchiveLockedRef = useRef(false);
  const episodeSliceEndSecRef = useRef(0);
  const onAwardRef = useRef(onAwardCoinPot);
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
  const hasEndedRef = useRef<boolean>(false);
  const activePlaybackConfirmedRef = useRef<boolean>(false);
  const topOverlayHideTimerRef = useRef<number | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const introSkippedKeyRef = useRef<string>('');

  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);

  useEffect(() => {
    onAwardRef.current = onAwardCoinPot;
  }, [onAwardCoinPot]);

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
    if (!isPlayingRef.current || userPausedRef.current || nextEpUnlockOpenRef.current) return;
    if (stallPillTimerRef.current !== null) return;
    stallPillTimerRef.current = window.setTimeout(() => {
      stallPillTimerRef.current = null;
      if (isPlayingRef.current && !userPausedRef.current && !nextEpUnlockOpenRef.current) {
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
      if (!isPlayingRef.current || userPausedRef.current || nextEpUnlockOpenRef.current) return;
      if (stallTimerRef.current !== null) {
        window.clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
      if (retryDelayTimerRef.current !== null) return;

      // For direct HTML5 <video>, never call load() or increment retryCount automatically
      // while buffering — doing so interrupts/remounts playback and cuts off around ~13s.
      if (isDirect) {
        setIsDirectBuffering(true);
        scheduleStallPill();
        return;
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
    const targetId = pendingSelectEpisodeIdRef.current;
    if (targetId) {
      const idx = feedEpisodes.findIndex((ep) => ep.id === targetId);
      if (idx >= 0) {
        pendingSelectEpisodeIdRef.current = null;
        setActiveIndex(idx);
        setIsPlaying(true);
        isPlayingRef.current = true;
        return;
      }
    }
    if (activeIndex >= feedEpisodes.length && feedEpisodes.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, feedEpisodes]);

  const currentEpisode: ForYouFeedItem | null = feedEpisodes[activeIndex] || null;
  const nextFeedEpisode: ForYouFeedItem | null =
    feedEpisodes.length > 1 ? feedEpisodes[(activeIndex + 1) % feedEpisodes.length] : null;
  const currentArchiveId = currentEpisode?.archiveIdentifier || null;
  const isCurrentArchiveLocked = false;

  useEffect(() => {
    isCurrentArchiveLockedRef.current = false;
  }, []);

  const rawVideoUrl = currentEpisode
    ? sanitizeMediaUrl((currentEpisode.videoUrl || currentEpisode.youtubeUrl || '').trim())
    : '';
  const isDirectEpisodeMedia =
    Boolean(rawVideoUrl) &&
    (resolveVideoSource(rawVideoUrl).kind === 'direct' || rawVideoUrl.startsWith('media://'));
  const customStartSeconds =
    !isDirectEpisodeMedia &&
    currentEpisode &&
    typeof currentEpisode.startTime === 'number' &&
    Number.isFinite(currentEpisode.startTime)
      ? Math.max(0, Math.floor(currentEpisode.startTime))
      : 0;
  const hasExplicitSlice =
    !isDirectEpisodeMedia &&
    Boolean(
      currentEpisode &&
        typeof currentEpisode.endTime === 'number' &&
        Number.isFinite(currentEpisode.endTime) &&
        currentEpisode.endTime > 0
    );
  const episodeSliceStartSec = hasExplicitSlice && currentEpisode
    ? Math.max(0, Math.floor(currentEpisode.endTime as number) - PREVIEW_FREE_SECONDS)
    : 0;
  const episodeSliceEndSec =
    hasExplicitSlice &&
    currentEpisode &&
    typeof currentEpisode.endTime === 'number' &&
    currentEpisode.endTime > episodeSliceStartSec
      ? Math.floor(currentEpisode.endTime)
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
    hasEndedRef.current = false;
    directCacheBustRef.current = null;
    setDirectCacheBustToken(null);
    setIsDirectBuffering(false);
    setDirectVideoCanPlay(false);
    autoplayMutedFallbackRef.current = false;
    setTapToUnmute(false);
    setRetryCount(0);
    setIsRecovering(false);
    setRecoveryFailed(false);
    setIsPlaying(true);
    isPlayingRef.current = true;
    userPausedRef.current = false;
    videoRef.current = currentEpisode ? videoRefsMap.current.get(currentEpisode.id) || null : null;
    if (videoRef.current && customStartSeconds === 0) {
      try {
        videoRef.current.currentTime = 0;
      } catch {
        // Ignore seek reset before metadata ready
      }
    }
    activePlaybackConfirmedRef.current = false;
    introSkippedKeyRef.current = '';
    previewLockOpenRef.current = false;
    setNextEpUnlockOpen(false);
    nextEpUnlockOpenRef.current = false;
    previewElapsedMsRef.current = 0;
    setCurrentTimeSec(customStartSeconds);
    setDurationSec(0);
    setSeekRequest({ time: customStartSeconds, nonce: Date.now() });
    setReplayNonce(0);
    setIsFitMode(true);
    setTopOverlayVisible(true);
    setTapFeedback(null);
    return () => {
      clearRecoveryTimers();
      clearStallPill();
    };
  }, [currentEpisode?.id, customStartSeconds, clearRecoveryTimers, clearStallPill]);

  // Pause and unload cached video nodes outside the active ±1 window to keep mobile memory lean
  useEffect(() => {
    const keepIds = new Set<string>();
    feedEpisodes.forEach((ep, idx) => {
      if (Math.abs(idx - activeIndex) <= 1) {
        keepIds.add(ep.id);
      }
    });
    if (nextFeedEpisode) {
      keepIds.add(nextFeedEpisode.id);
    }
    videoRefsMap.current.forEach((el, epId) => {
      if (!keepIds.has(epId)) {
        try {
          el.pause();
          el.removeAttribute('src');
          el.load();
        } catch {
          // Ignore media cleanup errors
        }
        videoRefsMap.current.delete(epId);
      }
    });
  }, [activeIndex, feedEpisodes, nextFeedEpisode]);

  useEffect(() => {
    if (!isPlaying || nextEpUnlockOpen || videoSource.kind === 'empty') {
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
    nextEpUnlockOpen,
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

  const handleSliceEndReached = useCallback((liveTime?: number, liveDur?: number) => {
    if (isCurrentArchiveLockedRef.current) return;
    if (nextEpUnlockOpenRef.current || hasEndedRef.current) return;

    const resolvedTime =
      typeof liveTime === 'number' && Number.isFinite(liveTime)
        ? liveTime
        : sourceKindRef.current === 'direct' && videoRef.current
          ? videoRef.current.currentTime
          : sourceKindRef.current === 'youtube' && ytPlayerRef.current
            ? getYouTubePlayerTime(ytPlayerRef.current) ?? savedTimeRef.current
            : savedTimeRef.current;

    const rawDur =
      typeof liveDur === 'number' && Number.isFinite(liveDur) && liveDur > 0
        ? liveDur
        : sourceKindRef.current === 'direct' && videoRef.current && Number.isFinite(videoRef.current.duration)
          ? videoRef.current.duration
          : sourceKindRef.current === 'youtube' && ytPlayerRef.current
            ? getYouTubePlayerDuration(ytPlayerRef.current) ?? knownDurationRef.current
            : knownDurationRef.current;

    const sliceEnd = episodeSliceEndSecRef.current;
    const effectiveDur =
      sourceKindRef.current !== 'direct' && sliceEnd > 0 && (!rawDur || sliceEnd < rawDur - 1)
        ? sliceEnd
        : rawDur;

    const decision = evaluateEpisodeCompletion(resolvedTime, effectiveDur);
    if (decision === 'ignore_premature') {
      return;
    }

    hasEndedRef.current = true;
    markEpisodeFullyCompleted();

    if (decision === 'skip_banner_short_clip') {
      const curEp = currentEpisodeRef.current;
      const nextSameSeriesIdx = curEp
        ? feedEpisodes.findIndex(
            (ep, idx) =>
              idx > activeIndex &&
              normalizeSeriesGroupingKey(ep.series, ep.seriesId) ===
                normalizeSeriesGroupingKey(curEp.series, curEp.seriesId)
          )
        : -1;
      if (nextSameSeriesIdx >= 0) {
        userPausedRef.current = false;
        setIsPlaying(true);
        isPlayingRef.current = true;
        setActiveIndex(nextSameSeriesIdx);
      } else {
        hasEndedRef.current = false;
        replayIgnoreUntilRef.current = Date.now() + 2000;
        savedTimeRef.current = 0;
        setCurrentTimeSec(0);
        setSeekRequest({ time: 0, nonce: Date.now() });
        if (videoRef.current) {
          try {
            videoRef.current.currentTime = 0;
            void videoRef.current.play().catch(() => {});
          } catch {
            // Ignore seek error
          }
        } else if (sourceKindRef.current === 'youtube') {
          ytPlayerRef.current?.seekTo?.(0, true);
          ytPlayerRef.current?.playVideo?.();
          postYouTubeCommand(iframeRef.current, 'seekTo', [0, true]);
          postYouTubeCommand(iframeRef.current, 'playVideo');
        } else if (sourceKindRef.current === 'vimeo') {
          postVimeoCommand(iframeRef.current, 'setCurrentTime', 0);
          postVimeoCommand(iframeRef.current, 'play');
        }
        isPlayingRef.current = true;
        setIsPlaying(true);
      }
      return;
    }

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

    nextEpUnlockOpenRef.current = true;
    setNextEpUnlockOpen(true);
  }, [markEpisodeFullyCompleted, feedEpisodes, activeIndex]);

  const handleSliceEndReachedRef = useRef(handleSliceEndReached);
  useEffect(() => {
    handleSliceEndReachedRef.current = handleSliceEndReached;
  }, [handleSliceEndReached]);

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
      if (
        !isCurrentArchiveLockedRef.current &&
        sourceKindRef.current !== 'direct' &&
        sliceEnd > 2 &&
        (!durSec || sliceEnd < durSec - 1)
      ) {
        if (timeSec >= Math.max(sliceEnd - 45, sliceEnd * 0.85)) {
          markEpisodeFullyCompleted();
        }
        const sliceTriggerSec = sliceEnd - 0.5;
        if (timeSec >= sliceTriggerSec) {
          savedTimeRef.current = sliceEnd;
          setCurrentTimeSec(sliceEnd);
          handleSliceEndReachedRef.current(timeSec, sliceEnd);
          return;
        }
      } else if (!isCurrentArchiveLockedRef.current && Number.isFinite(durSec) && durSec >= 10) {
        if (timeSec >= durSec * 0.85) {
          markEpisodeFullyCompleted();
        }
      }
    },
    [customStartSeconds, markEpisodeFullyCompleted]
  );

  const handleScrubSeek = useCallback((rawTarget: number) => {
    const target = Math.max(episodeSliceStartSec, rawTarget);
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
    if (!vid || !isPlayingRef.current || userPausedRef.current) return;
    const startPlay = () => {
      if (!isPlayingRef.current || userPausedRef.current) return;
      vid.muted = autoplayMutedFallbackRef.current || mutedRef.current;
      vid.volume = 1;
      void vid.play().catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          autoplayMutedFallbackRef.current = true;
          vid.muted = true;
          setTapToUnmute(true);
          if (isPlayingRef.current && !userPausedRef.current) {
            void vid.play().catch(() => {});
          }
        }
      });
    };
    if (vid.readyState < 2) {
      if (vid.dataset.awaitingCanPlay === '1') return;
      vid.dataset.awaitingCanPlay = '1';
      const onReady = () => {
        delete vid.dataset.awaitingCanPlay;
        startPlay();
      };
      vid.addEventListener('canplay', onReady, { once: true });
      return;
    }
    startPlay();
  }, []);

  const handleVideoLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
    e.currentTarget.volume = 1;
    const vidDur = e.currentTarget.duration;
    if (Number.isFinite(vidDur) && vidDur > 0) {
      knownDurationRef.current = vidDur;
      handleTimeProgress(e.currentTarget.currentTime || 0, vidDur);
    }
    if (savedTimeRef.current > 1 && Number.isFinite(vidDur) && vidDur > 0) {
      if (savedTimeRef.current >= vidDur - 1) {
        savedTimeRef.current = 0;
        try {
          e.currentTarget.currentTime = 0;
        } catch {
          // Ignore seek errors before readyState
        }
        handleTimeProgress(0, vidDur);
      } else {
        try {
          e.currentTarget.currentTime = savedTimeRef.current;
        } catch {
          // Ignore seek errors before readyState
        }
      }
    }
  }, [handleTimeProgress]);

  const handleVideoDurationChange = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const vidDur = e.currentTarget.duration;
    if (Number.isFinite(vidDur) && vidDur > 0) {
      knownDurationRef.current = vidDur;
      handleTimeProgress(e.currentTarget.currentTime || 0, vidDur);
    }
  }, [handleTimeProgress]);

  const handleVideoCanPlay = useCallback(() => {
    clearRecoveryTimers();
    clearStallPill();
    setIsDirectBuffering(false);
    setDirectVideoCanPlay(true);
    setIsRecovering(false);
    setRecoveryFailed(false);
    if (videoRef.current && isPlayingRef.current && !userPausedRef.current && videoRef.current.paused) {
      attemptForYouVideoPlay(videoRef.current);
    }
  }, [clearRecoveryTimers, clearStallPill, attemptForYouVideoPlay]);

  const handleVideoPlaying = useCallback(() => {
    clearRecoveryTimers();
    clearStallPill();
    setIsDirectBuffering(false);
    setDirectVideoCanPlay(true);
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
      if (userPausedRef.current) {
        e.currentTarget.pause();
        return;
      }
      e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
      e.currentTarget.volume = 1;
      if (
        savedTimeRef.current > 1 &&
        e.currentTarget.currentTime < 0.5 &&
        Number.isFinite(e.currentTarget.duration) &&
        e.currentTarget.duration > 0
      ) {
        try {
          if (savedTimeRef.current >= e.currentTarget.duration - 1) {
            savedTimeRef.current = 0;
            e.currentTarget.currentTime = 0;
          } else {
            e.currentTarget.currentTime = savedTimeRef.current;
          }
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
      isPlayingRef.current = true;
      activePlaybackConfirmedRef.current = true;
    },
    [clearRecoveryTimers, clearStallPill]
  );

  const handleVideoTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const nowTime = e.currentTarget.currentTime;
      if (!e.currentTarget.paused && !e.currentTarget.ended && e.currentTarget.readyState >= 2) {
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(false);
        activePlaybackConfirmedRef.current = true;
      }
      const vidDur =
        Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
          ? e.currentTarget.duration
          : knownDurationRef.current;
      if (vidDur > 0) {
        knownDurationRef.current = vidDur;
      }
      if (nowTime >= 0) {
        savedTimeRef.current = nowTime;
        handleTimeProgress(nowTime, knownDurationRef.current);
      }
      if (nowTime > 0 && Math.abs(nowTime - lastProgressTimeRef.current) > 0.05) {
        lastProgressTimeRef.current = nowTime;
        clearStallPill();
        setIsDirectBuffering(false);
        if (stallTimerRef.current !== null) {
          clearRecoveryTimers();
          setIsRecovering(false);
        }
      }
    },
    [clearRecoveryTimers, clearStallPill, handleTimeProgress]
  );

  const handleVideoSeekingGuard = useCallback(
    (_e: React.SyntheticEvent<HTMLVideoElement>) => {},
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
      clearRecoveryTimers();
      clearStallPill();
      if (sourceKindRef.current === 'direct' && e?.currentTarget) {
        try {
          e.currentTarget.pause();
        } catch {
          // Ignore pause error on broken media element
        }
      }
      setIsDirectBuffering(false);
      setIsRecovering(false);
      setRecoveryFailed(true);
      setIsPlaying(false);
      isPlayingRef.current = false;
      activePlaybackConfirmedRef.current = false;
    },
    [clearRecoveryTimers, clearStallPill]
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
      isPlayingRef.current = false;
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
      if (ytPlayerRef.current) {
        if (isPlaying && !userPausedRef.current) {
          ytPlayerRef.current.playVideo?.();
        } else {
          ytPlayerRef.current.pauseVideo?.();
        }
      }
    } else if (videoSource.kind === 'vimeo') {
      postVimeoCommand(iframeRef.current, isPlaying ? 'play' : 'pause');
    }

    const activeVid =
      videoRef.current ||
      (currentEpisodeRef.current ? videoRefsMap.current.get(currentEpisodeRef.current.id) || null : null);

    if (activeVid) {
      if (isPlaying && !userPausedRef.current) {
        if (
          savedTimeRef.current > 0.5 &&
          Math.abs(activeVid.currentTime - savedTimeRef.current) > 0.75
        ) {
          const maxTime = Number.isFinite(activeVid.duration)
            ? Math.max(0, activeVid.duration - 0.5)
            : savedTimeRef.current;
          try {
            activeVid.currentTime = Math.min(savedTimeRef.current, maxTime);
          } catch {
            // Ignore seek error before readyState
          }
        }
        attemptForYouVideoPlay(activeVid);
      } else {
        if (Number.isFinite(activeVid.currentTime) && activeVid.currentTime > 0) {
          savedTimeRef.current = activeVid.currentTime;
        }
        setIsDirectBuffering(false);
        activeVid.pause();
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
      videoSource.kind !== 'vimeo' &&
      videoSource.kind !== 'dailymotion'
    ) {
      return;
    }
    const handleMessage = (event: MessageEvent) => {
      const origin = typeof event.origin === 'string' ? event.origin.toLowerCase() : '';

      if (videoSource.kind === 'dailymotion') {
        if (!origin.includes('dailymotion.com')) return;
        let dmEvent = '';
        let dmTime: number | null = null;
        let dmDur: number | null = null;
        if (typeof event.data === 'string') {
          try {
            const p = JSON.parse(event.data) as Record<string, unknown>;
            dmEvent = String(p.event || p.type || '');
            if (typeof p.time === 'number') dmTime = p.time;
            if (typeof p.duration === 'number') dmDur = p.duration;
          } catch {
            return;
          }
        } else if (event.data && typeof event.data === 'object') {
          const p = event.data as Record<string, unknown>;
          dmEvent = String(p.event || p.type || '');
          if (typeof p.time === 'number') dmTime = p.time;
          if (typeof p.duration === 'number') dmDur = p.duration;
        }
        if (dmDur && dmDur > 0) knownDurationRef.current = dmDur;
        if (dmTime !== null && dmTime >= 0) {
          if (isPlayingRef.current && dmTime > savedTimeRef.current + 0.05) {
            clearRecoveryTimers();
            clearStallPill();
            setIsRecovering(false);
            setRecoveryFailed(false);
            activePlaybackConfirmedRef.current = true;
          }
          savedTimeRef.current = dmTime;
          handleTimeProgress(dmTime, knownDurationRef.current);
        }
        if ((dmEvent === 'playing' || dmEvent === 'play') && !nextEpUnlockOpenRef.current) {
          clearRecoveryTimers();
          clearStallPill();
          setIsPlaying(true);
          isPlayingRef.current = true;
          activePlaybackConfirmedRef.current = true;
        } else if (dmEvent === 'pause') {
          setIsPlaying(false);
          isPlayingRef.current = false;
        } else if (
          dmEvent === 'video_end' ||
          dmEvent === 'ended' ||
          dmEvent === 'end' ||
          dmEvent === 'playback_complete'
        ) {
          clearRecoveryTimers();
          clearStallPill();
          activePlaybackConfirmedRef.current = false;
          handleSliceEndReachedRef.current();
        }
        return;
      }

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
          if (isPlayingRef.current && sec > savedTimeRef.current + 0.05) {
            clearRecoveryTimers();
            clearStallPill();
            setIsRecovering(false);
            setRecoveryFailed(false);
            activePlaybackConfirmedRef.current = true;
          }
          savedTimeRef.current = sec;
          handleTimeProgress(sec, knownDurationRef.current);
        } else if (vimeoPayload.event === 'play' && !nextEpUnlockOpenRef.current) {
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
        clearRecoveryTimers();
        clearStallPill();
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(true);
        setIsPlaying(false);
        isPlayingRef.current = false;
        activePlaybackConfirmedRef.current = false;
        return;
      }

      if (payload.info && typeof payload.info === 'object') {
        const infoObj = payload.info as { currentTime?: unknown; duration?: unknown };
        if (typeof infoObj.duration === 'number' && Number.isFinite(infoObj.duration) && infoObj.duration > 0) {
          knownDurationRef.current = infoObj.duration;
        }
        if (typeof infoObj.currentTime === 'number' && Number.isFinite(infoObj.currentTime) && infoObj.currentTime >= 0) {
          const ytTime = infoObj.currentTime;
          if (isPlayingRef.current && !nextEpUnlockOpenRef.current && ytTime > savedTimeRef.current + 0.05) {
            clearRecoveryTimers();
            clearStallPill();
            setIsRecovering(false);
            setRecoveryFailed(false);
            activePlaybackConfirmedRef.current = true;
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

      if (playerState === 1 && !nextEpUnlockOpenRef.current) {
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
          if (player.getPlayerState?.() === 1 && !nextEpUnlockOpenRef.current) {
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
        if (state === 1 && !nextEpUnlockOpenRef.current) {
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
          clearRecoveryTimers();
          clearStallPill();
          setIsDirectBuffering(false);
          setIsRecovering(false);
          setRecoveryFailed(true);
          setIsPlaying(false);
          isPlayingRef.current = false;
          activePlaybackConfirmedRef.current = false;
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
      if (
        isPlayingRef.current &&
        !nextEpUnlockOpenRef.current &&
        (ytPlayerRef.current.getPlayerState?.() === 1 || ytTime > savedTimeRef.current + 0.05)
      ) {
        clearRecoveryTimers();
        clearStallPill();
        setIsRecovering(false);
        setRecoveryFailed(false);
        activePlaybackConfirmedRef.current = true;
      }
      savedTimeRef.current = ytTime;
      handleTimeProgress(ytTime, knownDurationRef.current);
    }, 250);
    return () => window.clearInterval(poll);
  }, [videoSource.kind, isPlaying, handleTimeProgress, clearRecoveryTimers, clearStallPill]);

  const isFeaturedPreviewSlide = false;

  // Watch Seconds Analytics Tracker (no mid-clip timer modal)
  useEffect(() => {
    if (!currentEpisode) return;
    let lastTick = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (
        document.visibilityState !== 'visible' ||
        !isPlayingRef.current ||
        !activePlaybackConfirmedRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        sovereignBigScreenOpenRef.current
      ) {
        return;
      }

      watchSecondsBufferRef.current += delta;
      if (watchSecondsBufferRef.current >= 5000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    }, 500);

    return () => {
      window.clearInterval(interval);
      if (watchSecondsBufferRef.current >= 1000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }
    };
  }, [currentEpisode?.id]);

  const shouldKeepTopOverlayVisible = !isPlaying || nextEpUnlockOpen;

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

  const handleTogglePlayPause = useCallback(
    (e?: React.SyntheticEvent) => {
      e?.stopPropagation();
      revealTopOverlay();
      if (previewLockOpenRef.current || nextEpUnlockOpenRef.current) {
        return;
      }
      setIsPlaying((prev) => {
        const nextPlaying = !prev;
        isPlayingRef.current = nextPlaying;
        userPausedRef.current = !nextPlaying;

        if (videoSource.kind === 'youtube') {
          postYouTubeCommand(iframeRef.current, nextPlaying ? 'playVideo' : 'pauseVideo');
          if (nextPlaying) {
            ytPlayerRef.current?.playVideo?.();
          } else {
            ytPlayerRef.current?.pauseVideo?.();
          }
        } else if (videoSource.kind === 'vimeo') {
          postVimeoCommand(iframeRef.current, nextPlaying ? 'play' : 'pause');
        }

        const activeVid =
          videoRef.current ||
          (currentEpisodeRef.current ? videoRefsMap.current.get(currentEpisodeRef.current.id) || null : null);
        if (activeVid) {
          if (nextPlaying) {
            attemptForYouVideoPlay(activeVid);
          } else {
            setIsDirectBuffering(false);
            activeVid.pause();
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
    },
    [revealTopOverlay, videoSource.kind, attemptForYouVideoPlay]
  );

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
    userPausedRef.current = false;
    setIsPlaying(true);
    isPlayingRef.current = true;
    setActiveIndex((prev) => (prev - 1 + feedEpisodes.length) % feedEpisodes.length);
  }, [feedEpisodes.length]);

  const handleNext = useCallback(() => {
    if (feedEpisodes.length <= 1) return;
    userPausedRef.current = false;
    setIsPlaying(true);
    isPlayingRef.current = true;
    setActiveIndex((prev) => (prev + 1) % feedEpisodes.length);
  }, [feedEpisodes.length]);

  useEffect(() => {
    handleNextRef.current = handleNext;
  }, [handleNext]);

  const sameSeriesEpisodes = useMemo(() => {
    if (!currentEpisode) return [];
    const targetKey = normalizeSeriesGroupingKey(
      currentEpisode.series,
      currentEpisode.seriesId
    );
    const poolSource = playableAdminEpisodes.length > 0 ? playableAdminEpisodes : feedEpisodes;
    const matches = poolSource
      .filter(
        (ep) =>
          normalizeSeriesGroupingKey(ep.series, ep.seriesId) === targetKey
      )
      .sort((a, b) => {
        const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
        return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
      });
    return matches.length > 0 ? matches : [currentEpisode];
  }, [currentEpisode, playableAdminEpisodes, feedEpisodes]);

  if (!currentEpisode) {
    return (
      <section className="max-w-lg mx-auto my-8 rounded-3xl bg-[#240A12] border border-[#5C1D2E]/50 p-6 sm:p-8 text-center space-y-4">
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
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] border-rose-200 text-white'
                    : 'bg-white/[0.05] border-[#5C1D2E]/50 text-zinc-300 hover:text-white'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#E11D48]/20 to-orange-500/20 border border-[#5C1D2E]/50 mx-auto flex items-center justify-center">
          <Film className="w-7 h-7 text-rose-300" />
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
          className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white font-bold text-xs cursor-pointer"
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
    !isDirectEpisodeMedia && episodeSliceEndSec > 0
      ? episodeSliceEndSec
      : durationSec > 0
        ? durationSec
        : Math.max(1, Math.ceil(currentTimeSec));
  const sliceSpanSec = Math.max(1, effectiveDurationSec - episodeSliceStartSec);
  const displayElapsedSec = Math.min(sliceSpanSec, Math.max(0, currentTimeSec - episodeSliceStartSec));
  const scrubFillPct = Math.min(100, Math.max(0, (displayElapsedSec / sliceSpanSec) * 100));
  const previewGatePct: number | null = null;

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
          if (
            startY === null ||
            nextEpUnlockOpenRef.current ||
            sovereignBigScreenOpenRef.current ||
            seriesDrawerOpen
          ) {
            return;
          }
          const endY = e.changedTouches[0]?.clientY ?? startY;
          const diff = startY - endY;
          if (diff > 55) handleNext();
          else if (diff < -55) handlePrev();
        }}
        className={`fixed inset-x-0 top-0 w-full overflow-hidden bg-[#0D0B0E] select-none flex flex-col ${
          isExpandedFull ? 'h-[100dvh] z-[75]' : 'h-[calc(100dvh-52px-env(safe-area-inset-bottom,0px))] z-[35]'
        }`}
      >

        {/* 1. True Full-Screen Video Stage Above Bottom Nav Bar */}
        <div
          onPointerDown={revealTopOverlay}
          className="relative flex-1 w-full h-full min-h-0 bg-[#0D0B0E] overflow-hidden flex items-center justify-center"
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
                      className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover object-top"
                    />
                  )}
                  <IsolatedHtml5Video
                    videoRef={handleDirectVideoRef}
                    videoKey={currentEpisode.id}
                    src={effectiveDirectMediaUrl.trim()}
                    poster={posterStr}
                    autoPlay={false}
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
                    onDurationChange={handleVideoDurationChange}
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
                    onEnded={(e) => {
                      const cur = e.currentTarget.currentTime;
                      const dur = e.currentTarget.duration;
                      if (!Number.isFinite(dur) || dur <= 2 || cur < dur - 0.5) {
                        return;
                      }
                      setIsDirectBuffering(false);
                      handleSliceEndReachedRef.current(cur, dur);
                    }}
                    className={`relative z-[1] transition-opacity duration-200 ${
                      directVideoCanPlay ? 'opacity-100' : 'opacity-0'
                    } ${isFitMode ? FORYOU_VIDEO_FIT_CLASS : FORYOU_VIDEO_FILL_CLASS}`}
                  />
                  {nextFeedEpisode &&
                    nextFeedEpisode.id !== currentEpisode.id &&
                    (() => {
                      const nextRaw = sanitizeMediaUrl(
                        (nextFeedEpisode.videoUrl || nextFeedEpisode.youtubeUrl || '').trim()
                      );
                      const nextSource = nextRaw ? resolveVideoSource(nextRaw) : null;
                      if (
                        !nextSource ||
                        nextSource.kind !== 'direct' ||
                        /\.m3u8(\?|#|$)/i.test(nextRaw)
                      ) {
                        return null;
                      }
                      return (
                        <video
                          key={`fy-preload-${nextFeedEpisode.id}`}
                          src={nextRaw}
                          preload="auto"
                          muted
                          playsInline
                          aria-hidden="true"
                          tabIndex={-1}
                          className="sr-only pointer-events-none"
                        />
                      );
                    })()}
                </div>
              );
            })()
          ) : (
            <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-br from-[#2C0D16] via-[#131118] to-[#0D0B0E]">
              {currentEpisode.coverImage && currentEpisode.coverImage !== 'none' && (
                <img
                  src={currentEpisode.coverImage}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover object-top opacity-35 blur-sm"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-black/55" />
              <div className="relative z-10 flex flex-col items-center gap-3 max-w-xs">
                <Film className="w-10 h-10 text-rose-400" />
                <p className="text-sm font-extrabold text-[#FFF8E7]">Video Unavailable</p>
                <p className="text-xs text-zinc-300">
                  This video is unavailable or geo-blocked — tap Next for another episode.
                </p>
                {feedEpisodes.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="pointer-events-auto min-h-[40px] px-4 rounded-full gold-gradient-bg text-[#FFFFFF] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
                  >
                    <span>Next Episode</span>
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}
              </div>
            </div>
          )}

          {!isFeaturedPreviewSlide &&
            (recoveryFailed ||
              (isPlaying &&
                (isDirectBuffering || isRecovering) &&
                !(
                  videoSource.kind === 'direct' &&
                  videoRef.current &&
                  !videoRef.current.paused &&
                  !videoRef.current.ended &&
                  videoRef.current.readyState >= 2
                ) &&
                !(videoSource.kind !== 'direct' && activePlaybackConfirmedRef.current))) && (
            <div
              className={`absolute inset-0 z-20 flex items-center justify-center p-6 ${
                recoveryFailed ? 'pointer-events-auto bg-[#0D0B0E]/85 backdrop-blur-sm' : 'pointer-events-none'
              }`}
            >
              {recoveryFailed ? (
                <div className="relative flex flex-col items-center text-center gap-3 max-w-xs rounded-2xl border border-[#5C1D2E]/50 bg-black/85 p-5 shadow-2xl">
                  <Film className="w-8 h-8 text-rose-400" />
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-[#FFF8E7]">
                      Video failed to load — Tap to Retry
                    </p>
                    <p className="text-xs text-zinc-400">
                      Check the video link or tap Retry to try loading this episode again.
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
                      className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#FFFFFF] text-xs font-extrabold shadow-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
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
                <div className="w-12 h-12 rounded-full bg-black/70 backdrop-blur-md border border-[#E11D48]/60 flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.75)]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#E11D48]" />
                </div>
              )}
            </div>
          )}

          {!isFeaturedPreviewSlide &&
            tapToUnmute &&
            !recoveryFailed &&
            !nextEpUnlockOpen && (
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
                className="pointer-events-auto px-5 py-2.5 rounded-full bg-black/85 backdrop-blur-md border border-[#E11D48]/80 text-[#FDA4AF] text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-[0_8px_32px_rgba(0,0,0,0.85)] hover:brightness-110 active:scale-95 transition cursor-pointer animate-pulse"
              >
                <Volume2 className="w-4 h-4 text-[#E11D48]" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* Transparent Interactive Tap Overlay <div> with Centered Gold Play/Pause Button */}
          {!isFeaturedPreviewSlide && (
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                handleTogglePlayPause(e);
              }}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleTogglePlayPause(e);
                }
              }}
              aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="w-full h-full bg-transparent cursor-pointer flex items-center justify-center focus:outline-none"
            >
              {!isPlaying &&
              !nextEpUnlockOpen &&
              videoSource.kind !== 'empty' ? (
                <span className="w-16 h-16 rounded-full bg-black/75 backdrop-blur-md border-2 border-[#E11D48] text-[#FDA4AF] flex items-center justify-center shadow-[0_0_28px_rgba(225,29,72,0.45)]">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </span>
              ) : tapFeedback === 'play' && videoSource.kind !== 'empty' ? (
                <span className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-[#E11D48]/80 text-[#FDA4AF] flex items-center justify-center shadow-[0_0_24px_rgba(225,29,72,0.35)] pointer-events-none">
                  <Pause className="w-6 h-6" />
                </span>
              ) : null}
            </div>
          )}

          {/* Brand Watermark Overlay Alternating Upper-Left / Upper-Right Every 20s */}
          <BrandWatermarkOverlay topClassName="top-[max(8.1rem,calc(env(safe-area-inset-top)+7.7rem))]" />

          {/* Floating Right Action Stack: Unified Glassmorphic Luxury Toolbar (+300 Coin Pot, SPIN, Series) */}
          <div
            className={`pointer-events-none absolute right-2.5 bottom-[max(4.5rem,4.75rem)] z-30 flex flex-col items-center gap-3 px-1.5 py-2.5 transition-opacity duration-200 ${CINEMA_TOOLBAR_GLASS_CLASS} ${
              seriesDrawerOpen ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {!isFeaturedPreviewSlide && (
              <PlaybackCoinPot
                isPlaying={isPlaying && !nextEpUnlockOpen && !sovereignBigScreenOpen}
                rewardAmount={300}
                playbackTimeSec={currentTimeSec}
                onClaimCoins={onClaimGiftBoxCoins}
              />
            )}
            {onOpenSpinWheel && (
              <LuckySpinFloatingButton
                onClick={(e) => {
                  e?.stopPropagation?.();
                  onOpenSpinWheel();
                }}
              />
            )}
            <div className="invisible pointer-events-none" aria-hidden="true">
              <SeriesRightBarButton onClick={() => {}} episodeCount={sameSeriesEpisodes.length} />
            </div>
          </div>

          <div
            className={`pointer-events-none absolute right-2.5 px-1.5 transition-all duration-200 ${
              seriesDrawerOpen
                ? 'bottom-[calc(48dvh+0.75rem)] sm:bottom-[5.375rem] z-[80]'
                : 'bottom-[5.375rem] z-30'
            }`}
          >
            <SeriesRightBarButton
              isOpen={seriesDrawerOpen}
              onClick={(e) => {
                e?.stopPropagation?.();
                setSeriesDrawerOpen((prev) => !prev);
              }}
              episodeCount={sameSeriesEpisodes.length}
            />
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
                className="min-h-[36px] min-w-[36px] rounded-full bg-black/65 backdrop-blur-md border border-[#5C1D2E]/50 flex items-center justify-center text-[#FDA4AF] hover:border-[#E11D48] cursor-pointer shrink-0 transition"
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
                    <span className="text-xs sm:text-sm font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate group-hover:text-[#E11D48] transition">
                      {normalizeSeriesTitle(currentEpisode.series)} · {sanitizeVideoTitle(currentEpisode.episodeLabel)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#E11D48]/25 border border-[#E11D48]/60 text-[10px] font-bold text-[#FDA4AF] shrink-0">
                      Episodes
                    </span>
                  </button>
                ) : (
                  <h1 className="w-full min-w-0 text-xs sm:text-sm font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate">
                    {normalizeSeriesTitle(currentEpisode.series)} · {sanitizeVideoTitle(currentEpisode.episodeLabel)}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsFitMode((prev) => !prev);
                  }}
                  aria-pressed={isFitMode}
                  aria-label={isFitMode ? 'Fit (contain) — tap for Fill (cover)' : 'Fill (cover) — tap for Fit (contain)'}
                  title={isFitMode ? 'Fit (contain) — tap for Fill (cover)' : 'Fill (cover) — tap for Fit (contain)'}
                  className={`min-h-[34px] px-2.5 rounded-full backdrop-blur-md border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isFitMode
                      ? 'border-[#E11D48] bg-[#241A07]/90 text-[#FDA4AF] shadow-[0_0_10px_rgba(225,29,72,0.28)]'
                      : 'border-white/20 bg-black/65 text-[#FDA4AF] hover:border-[#E11D48]/60'
                  }`}
                >
                  {isFitMode ? (
                    <Scan className="w-3.5 h-3.5 text-[#E11D48]" />
                  ) : (
                    <ZoomIn className="w-3.5 h-3.5 text-[#E11D48]" />
                  )}
                  <span>{isFitMode ? 'Fit' : 'Fill'}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (tapToUnmute) {
                      autoplayMutedFallbackRef.current = false;
                      setTapToUnmute(false);
                      if (videoRef.current) {
                        videoRef.current.muted = false;
                        if (!userPausedRef.current && isPlayingRef.current) {
                          void videoRef.current.play().catch(() => {});
                        }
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
                      : 'bg-black/65 border-[#E11D48]/60 text-[#FDA4AF]'
                  }`}
                >
                  {muted || tapToUnmute ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#E11D48]" />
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
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedGenre(genre);
                      setActiveIndex(0);
                    }}
                    className={`min-h-[32px] px-3 rounded-full border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#E11D48] to-[#BE123C] border-rose-200 text-white shadow-[0_0_12px_rgba(225,29,72,0.4)]'
                        : 'bg-black/65 backdrop-blur-md border-white/20 text-zinc-200 hover:text-white hover:border-[#E11D48]/50'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </header>

          {/* Persistent Tournament Progress Bar */}
          <div
            className={`pointer-events-none absolute inset-x-3 z-25 flex justify-center transition-all duration-300 ${
              topOverlayVisible
                ? 'top-[max(5.55rem,calc(env(safe-area-inset-top)+5.2rem))]'
                : 'top-[max(0.6rem,env(safe-area-inset-top))]'
            }`}
          >
            <TournamentProgressBar
              weeklyCoins={playerWeeklyCoins}
              threshold={safeThreshold}
            />
          </div>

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
                className="pointer-events-auto min-h-[28px] px-2.5 rounded-full bg-black/80 hover:bg-black/95 backdrop-blur-md border border-[#E11D48]/60 text-[11px] font-bold text-[#FDA4AF] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_12px_rgba(225,29,72,0.28)] transition"
              >
                <RotateCcw className="w-3 h-3 text-[#E11D48] shrink-0" />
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
              <span className="px-2.5 py-0.5 rounded-full gold-gradient-bg text-[#FFFFFF] font-mono-num text-xs font-extrabold shadow-lg">
                +{flyingBurst.amount}
              </span>
            </div>
          )}

          {/* 3. Cinema Bottom Vignette, Series Metadata & Slim Playback Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="cinema-bottom-vignette absolute inset-x-0 bottom-0 z-30 pt-14 pb-2.5 px-3 sm:px-5"
          >
            {!isFeaturedPreviewSlide && (
              <CinemaEpisodeMetadata
                seriesTitle={normalizeSeriesTitle(currentEpisode.series || currentEpisode.title)}
                episodeLabel={currentEpisode.episodeLabel}
                category={currentEpisode.category}
              />
            )}
            {!isFeaturedPreviewSlide && (
              <div className="w-full max-w-2xl mx-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTogglePlayPause(e);
                  }}
                  aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
                  className="w-7 h-7 rounded-full bg-black/75 border border-[#E11D48]/60 text-[#FDA4AF] flex items-center justify-center shrink-0 cursor-pointer hover:border-[#E11D48] transition"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>

                <div className="relative flex-1 flex items-center h-6">
                  <div className="pointer-events-none relative w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full gold-gradient-bg shadow-[0_0_10px_rgba(225,29,72,0.75)] transition-[width] duration-150 ease-linear"
                      style={{ width: `${scrubFillPct}%` }}
                    />
                    {previewGatePct !== null && (
                      <span
                        aria-hidden="true"
                        title="05:00 Free Preview Gate"
                        className="absolute inset-y-0 w-0.5 bg-rose-400 shadow-[0_0_6px_rgba(253,164,175,0.9)]"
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
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => handleScrubSeek(Number(e.target.value))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#FDA4AF] border border-[#FFFFFF] shadow-[0_0_10px_rgba(225,29,72,0.95)]"
                    style={{ left: `${scrubFillPct}%` }}
                  />
                </div>

                <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-zinc-200 tabular-nums shrink-0">
                  {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                </span>
              </div>
            )}
          </div>
        </div>

      </section>

      {/* Episode Finish -> Congratulations! (+1,000 / AD Double Rewards x2 +2000 / Claim +1000 & Continue) */}
      <DoubleRewardModal
        open={nextEpUnlockOpen}
        baseCoins={COIN_POT_BASE_REWARD}
        baseClaimLabel="Claim +1000 & Continue"
        sponsorUrl={currentEpisode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
        episodeTitle={formatEpisodeDisplayTitle(
          normalizeSeriesTitle(currentEpisode.series),
          currentEpisode.episodeLabel,
          currentEpisode.title
        )}
        onStartSponsorReward={onStartSponsorReward}
        onClaimDouble={async () => {
          if (nextFeedEpisode && onUnlockArchiveMovieWithAd) {
            const nextTitle = formatEpisodeDisplayTitle(
              nextFeedEpisode.series,
              nextFeedEpisode.episodeLabel,
              nextFeedEpisode.title
            );
            if (!unlockedSet.has(nextFeedEpisode.id)) {
              await onUnlockArchiveMovieWithAd(nextFeedEpisode.id, nextTitle);
            }
            if (
              nextFeedEpisode.archiveIdentifier &&
              nextFeedEpisode.archiveIdentifier !== nextFeedEpisode.id &&
              !unlockedSet.has(nextFeedEpisode.archiveIdentifier)
            ) {
              await onUnlockArchiveMovieWithAd(nextFeedEpisode.archiveIdentifier, nextTitle);
            }
          }
          const doubledAmount = COIN_POT_BASE_REWARD * 2;
          await onAwardRef.current(currentEpisode, doubledAmount);
          const burstId = Date.now();
          setFlyingBurst({ id: burstId, amount: doubledAmount });
          window.setTimeout(() => {
            setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
          }, 1250);
        }}
        onContinueAfterAd={() => {
          nextEpUnlockOpenRef.current = false;
          hasEndedRef.current = false;
          setNextEpUnlockOpen(false);
          if (feedEpisodes.length > 1) {
            handleNext();
          } else {
            replayIgnoreUntilRef.current = Date.now() + 2000;
            savedTimeRef.current = episodeSliceStartSec;
            setCurrentTimeSec(episodeSliceStartSec);
            setSeekRequest({ time: episodeSliceStartSec, nonce: Date.now() });
            if (videoRef.current) {
              try {
                videoRef.current.currentTime = episodeSliceStartSec;
                void videoRef.current.play().catch(() => {});
              } catch {
                // Ignore seek error
              }
            } else if (videoSource.kind === 'youtube') {
              postYouTubeCommand(iframeRef.current, 'seekTo', [episodeSliceStartSec, true]);
              postYouTubeCommand(iframeRef.current, 'playVideo');
            }
            isPlayingRef.current = true;
            setIsPlaying(true);
          }
        }}
        onClaimBase={async () => {
          if (nextFeedEpisode && onUnlockArchiveMovieWithAd) {
            const nextTitle = formatEpisodeDisplayTitle(
              nextFeedEpisode.series,
              nextFeedEpisode.episodeLabel,
              nextFeedEpisode.title
            );
            if (!unlockedSet.has(nextFeedEpisode.id)) {
              await onUnlockArchiveMovieWithAd(nextFeedEpisode.id, nextTitle);
            }
            if (
              nextFeedEpisode.archiveIdentifier &&
              nextFeedEpisode.archiveIdentifier !== nextFeedEpisode.id &&
              !unlockedSet.has(nextFeedEpisode.archiveIdentifier)
            ) {
              await onUnlockArchiveMovieWithAd(nextFeedEpisode.archiveIdentifier, nextTitle);
            }
          }
          await onAwardRef.current(currentEpisode, COIN_POT_BASE_REWARD);
          const burstId = Date.now();
          setFlyingBurst({ id: burstId, amount: COIN_POT_BASE_REWARD });
          window.setTimeout(() => {
            setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
          }, 1250);
          nextEpUnlockOpenRef.current = false;
          hasEndedRef.current = false;
          setNextEpUnlockOpen(false);
          if (feedEpisodes.length > 1) {
            handleNext();
          } else {
            replayIgnoreUntilRef.current = Date.now() + 2000;
            savedTimeRef.current = episodeSliceStartSec;
            setCurrentTimeSec(episodeSliceStartSec);
            setSeekRequest({ time: episodeSliceStartSec, nonce: Date.now() });
            if (videoRef.current) {
              try {
                videoRef.current.currentTime = episodeSliceStartSec;
                void videoRef.current.play().catch(() => {});
              } catch {
                // Ignore seek error
              }
            } else if (videoSource.kind === 'youtube') {
              postYouTubeCommand(iframeRef.current, 'seekTo', [episodeSliceStartSec, true]);
              postYouTubeCommand(iframeRef.current, 'playVideo');
            }
            isPlayingRef.current = true;
            setIsPlaying(true);
          }
        }}
      />

      {/* Slide-Up Dark-Indigo Series Episode Grid Drawer */}
      <SeriesEpisodeGridDrawer
        open={seriesDrawerOpen}
        seriesTitle={normalizeSeriesTitle(currentEpisode.series || currentEpisode.title)}
        episodes={sameSeriesEpisodes}
        activeEpisodeId={currentEpisode.id}
        activeIndex={Math.max(
          0,
          sameSeriesEpisodes.findIndex((ep) => ep.id === currentEpisode.id)
        )}
        onSelectEpisode={(targetEp) => {
          setSeriesDrawerOpen(false);
          const feedIdx = feedEpisodes.findIndex((ep) => ep.id === targetEp.id);
          if (feedIdx >= 0) {
            setActiveIndex(feedIdx);
            setIsPlaying(true);
            isPlayingRef.current = true;
            return;
          }
          pendingSelectEpisodeIdRef.current = targetEp.id;
          setSelectedGenre('All');
        }}
        onClose={() => setSeriesDrawerOpen(false)}
      />

      {/* Full-Viewport 100dvh Native HTML5 Big-Screen Player */}
      {sovereignModal}
    </>
  );
};
