import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Film,
  Loader2,
  Pause,
  Play,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Scan,
  SkipForward,
  Sparkles,
  Tv,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
  Maximize2,
} from 'lucide-react';
import Hls from 'hls.js';
import { buildYouTubeNoCookieEmbedUrl } from '../../api/_dramaFeedCore';
import {
  COIN_POT_BASE_REWARD,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_SPONSOR_URL,
  WATCH_PARTY_COINS_MULTIPLIER,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  extractYouTubeId,
  getCanonicalVideoKey,
  getCleanDailymotionId,
  getEffectiveEpisodeNumber,
  getEpisodeSeriesId,
  isValidDailymotionId,
  normalizeCreatorHandle,
  normalizeSeriesGroupingKey,
  normalizeSeriesTitle,
  resolveVideoSource,
  sanitizeMediaUrl,
  sanitizePosterUrl,
} from '../constants';
import {
  computeWatchPartyLiveTime,
  fetchWatchPartyRoom,
  getLocalWatchPartyPlaybackSnapshot,
  getWatchPartyClientUid,
  getWatchPartySeriesQueue,
  isPaidCustomRoomData,
  isWatchPartyRoomActiveOrEnded,
  resolveWatchPartyTimelinePosition,
  saveLocalWatchPartyPlaybackSnapshot,
  updateWatchPartyEpisodeDuration,
} from '../services/watchPartyService';
import {
  CreatorProfile,
  DramaEpisode,
  WatchPartyParticipant,
  WatchPartyRoom,
} from '../types';
import { findApprovedCreatorForContent } from '../utils/creatorCatalog';
import {
  PREVIEW_FREE_SECONDS,
  formatEpisodeDisplayTitle,
  markYouTubeVideoInvalid,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import { evaluateEpisodeCompletion } from '../utils/episodeCompletion';
import {
  attachYouTubeIframeApiPlayer,
  createYouTubeIframeApiPlayer,
  getYouTubePlayerDuration,
  getYouTubePlayerTime,
  YTPlayerInstance,
} from '../utils/youtubeIframeApi';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { BottomAdBanner } from './BottomAdBanner';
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
import { WatchPartyOverlay } from './WatchPartyOverlay';
import { WatchPrePlayHeroCover } from './WatchPrePlayHeroCover';

interface EpisodeWatchScreenProps {
  episode: DramaEpisode;
  episodes?: DramaEpisode[];
  unlockedMovieIds?: string[];
  referralUserId?: string;
  sponsorAdUrl?: string;
  embeddedAdHtml?: string;
  playerWeeklyCoins: number;
  playerTotalCoins: number;
  qualificationThreshold: number;
  muted: boolean;
  resumePlaybackSignal?: number;
  hasNextEpisode?: boolean;
  nextEpisodeLabel?: string;
  isArchiveLocked?: boolean;
  autoStartPlayback?: boolean;
  watchPartyRoom?: WatchPartyRoom | null;
  watchPartyRole?: 'host' | 'guest';
  watchPartyViewerCount?: number;
  watchPartyParticipants?: WatchPartyParticipant[];
  watchPartyUsername?: string;
  isWatchPartyEntryUnlocked?: boolean;
  onUnlockWatchPartyWithAd?: (room: WatchPartyRoom) => Promise<void> | void;
  onUnlockWatchPartyWithCoins?: (room: WatchPartyRoom) => Promise<boolean>;
  onOpenWatchPartyLobby?: (
    currentEpisode?: DramaEpisode | null,
    options?: { tab?: 'create' | 'join'; precreatedRoom?: WatchPartyRoom | null }
  ) => void;
  onCreateAndShareLobby?: (
    episode: DramaEpisode,
    isPublic?: boolean
  ) => Promise<WatchPartyRoom | null>;
  onLeaveWatchParty?: () => void;
  onEndWatchParty?: () => Promise<void> | void;
  onFinishWatchParty?: (finalTime?: number) => Promise<void> | void;
  onStartWatchParty?: () => Promise<void>;
  onToggleWatchPartyReady?: (isReady: boolean) => Promise<void>;
  onSyncHostPlayback?: (playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }) => void;
  onSwitchWatchPartyEpisode?: (episode: DramaEpisode) => Promise<void>;
  onDeductSuperReactionCoins?: (cost: number, title: string) => Promise<boolean>;
  onWatchBonusAd?: () => void;
  onNotifyWatchParty?: (message: string, tone?: 'gold' | 'neutral' | 'error') => void;
  onUnlockArchiveMovie?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onUnlockArchiveMovieWithAd?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onGoToBoost?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenCoinStore?: () => void;
  onNextEpisode?: (failedVideoId?: string, targetEpisode?: DramaEpisode) => void;
  onSelectEpisode?: (episode: DramaEpisode) => void;
  onShareEpisode?: (episode: DramaEpisode) => void;
  onClaimGiftBoxCoins?: () => Promise<void>;
  onToggleMute: () => void;
  onAwardCoinPot: (episode: DramaEpisode, amount: number) => Promise<void>;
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
  approvedCreators?: CreatorProfile[];
  onOpenCreatorProfile?: (creator: CreatorProfile) => void;
  onClose: () => void;
}

function formatPlaybackClock(rawSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// Helper utilities for iframe video playback commands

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

function postDailymotionCommand(
  iframe: HTMLIFrameElement | null,
  command: string,
  parameters: unknown[] = []
) {
  try {
    iframe?.contentWindow?.postMessage(
      JSON.stringify({ command, parameters }),
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

function appendStreamCacheBuster(url: string, token: string): string {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}cb=${encodeURIComponent(token)}`;
}

const MAX_VIDEO_RETRIES = 3;

const YOUTUBE_IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';

interface WatchVideoStageProps {
  episode: DramaEpisode;
  fitMode: boolean;
  paused: boolean;
  muted: boolean;
  playbackRate: number;
  resumePlaybackSignal: number;
  manualReloadNonce: number;
  isPreviewLocked?: boolean;
  episodeSliceEndSec?: number;
  previewReplayNonce?: number;
  seekRequest?: { time: number; nonce: number; force?: boolean } | null;
  watchParty16x9?: boolean;
  inWatchParty?: boolean;
  isPaidCustomRoom?: boolean;
  watchPartyCustomVideoUrl?: string;
  watchPartyYoutubeId?: string;
  watchPartyDailymotionId?: string;
  watchPartyCurrentTime?: number;
  playerTimeGetterRef?: React.MutableRefObject<(() => number | null) | null>;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onPreviewLimitReached?: () => void;
  onSliceEndReached?: (currentTime?: number, duration?: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onNativePause?: (pausedAtTime: number) => void;
  onVideoEnded?: (currentTime?: number, duration?: number) => void;
  onStallStateChange?: (stalledOver5s: boolean) => void;
  onFallbackNextEpisode?: (failedVideoId?: string) => void;
  onAutoplayMutedFallback?: () => void;
}

const WatchVideoStage: React.FC<WatchVideoStageProps> = React.memo(
  ({
    episode,
    fitMode,
    paused,
    muted,
    playbackRate,
    resumePlaybackSignal,
    manualReloadNonce,
    isPreviewLocked = false,
    episodeSliceEndSec = 0,
    previewReplayNonce = 0,
    seekRequest = null,
    watchParty16x9 = false,
    inWatchParty = false,
    isPaidCustomRoom = false,
    watchPartyCustomVideoUrl,
    watchPartyYoutubeId,
    watchPartyDailymotionId,
    watchPartyCurrentTime = 0,
    playerTimeGetterRef,
    onTimeUpdate,
    onPreviewLimitReached,
    onSliceEndReached,
    onPlayingChange,
    onNativePause,
    onVideoEnded,
    onStallStateChange,
    onFallbackNextEpisode,
    onAutoplayMutedFallback,
  }) => {
    const rawVideoUrl = sanitizeMediaUrl(
      (
        (inWatchParty && isPaidCustomRoom && watchPartyCustomVideoUrl
          ? watchPartyCustomVideoUrl
          : episode.videoUrl || episode.youtubeUrl) || ''
      ).trim()
    );
    const isDirectEpisodeUrl =
      resolveVideoSource(rawVideoUrl).kind === 'direct' ||
      rawVideoUrl.startsWith('media://');
    const customStart =
      !isDirectEpisodeUrl &&
      typeof episode.startTime === 'number' &&
      Number.isFinite(episode.startTime)
        ? Math.max(0, Math.floor(episode.startTime))
        : undefined;

    const initialMutedRef = useRef(muted);
    const wpInitialPausedRef = useRef(paused);
    const [paidIframeSync, setPaidIframeSync] = useState<{ startSec: number; nonce: number }>(() => ({
      startSec: Math.max(0, Math.floor(watchPartyCurrentTime || customStart || 0)),
      nonce: 0,
    }));

    const baseVideoSource = useMemo(
      () =>
        resolveVideoSource(rawVideoUrl, {
          startSeconds: customStart,
          muted: initialMutedRef.current,
          autoplay: inWatchParty ? !wpInitialPausedRef.current : true,
        }),
      [rawVideoUrl, customStart, inWatchParty]
    );

    const videoSource = useMemo(() => {
      if (inWatchParty && isPaidCustomRoom && baseVideoSource.kind === 'iframe') {
        return resolveVideoSource(rawVideoUrl, {
          startSeconds: paidIframeSync.startSec,
          muted: initialMutedRef.current,
          autoplay: !paused,
        });
      }
      return baseVideoSource;
    }, [baseVideoSource, inWatchParty, isPaidCustomRoom, rawVideoUrl, paidIframeSync.startSec, paused]);

    const resolvedWatchPartyYoutubeId = useMemo(() => {
      return (
        extractYouTubeId(watchPartyYoutubeId || '') ||
        extractYouTubeId(videoSource.kind === 'youtube' ? rawVideoUrl : '') ||
        extractYouTubeId(rawVideoUrl) ||
        ''
      );
    }, [watchPartyYoutubeId, videoSource.kind, rawVideoUrl]);

    const resolvedWatchPartyDailymotionId = useMemo(() => {
      const candidate =
        getCleanDailymotionId(watchPartyDailymotionId) ||
        getCleanDailymotionId(videoSource.dailymotionId) ||
        getCleanDailymotionId(rawVideoUrl) ||
        '';
      const valid = isValidDailymotionId(candidate);
      return valid ? candidate : '';
    }, [watchPartyDailymotionId, videoSource.dailymotionId, rawVideoUrl]);

    const currentYouTubeId = useMemo(() => {
      return (
        extractYouTubeId(inWatchParty ? resolvedWatchPartyYoutubeId : '') ||
        extractYouTubeId(rawVideoUrl) ||
        ''
      );
    }, [inWatchParty, resolvedWatchPartyYoutubeId, rawVideoUrl]);

    const latestWatchPartyTimeRef = useRef(0);
    latestWatchPartyTimeRef.current = Math.max(0, watchPartyCurrentTime || 0);

    const isFirstWpVideoMountRef = useRef(true);
    const wpMountStartSec = useMemo(() => {
      if (isFirstWpVideoMountRef.current) {
        isFirstWpVideoMountRef.current = false;
        return Math.max(0, Math.floor(latestWatchPartyTimeRef.current));
      }
      return Math.max(0, Math.floor(customStart ?? 0));
      // Capture start offset strictly when Watch Party mounts or reloads
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inWatchParty, manualReloadNonce]);

    const resolvedDirectUrl = useResolvedMediaUrl(
      videoSource.kind === 'direct' ? videoSource.url : ''
    );

    const [directCacheBustToken, setDirectCacheBustToken] = useState<string | null>(null);
    const directCacheBustRef = useRef<string | null>(null);
    directCacheBustRef.current = directCacheBustToken;
    const effectiveDirectUrl =
      resolvedDirectUrl && directCacheBustToken
        ? appendStreamCacheBuster(resolvedDirectUrl, directCacheBustToken)
        : resolvedDirectUrl;
    const isHlsStream = Boolean(
      videoSource.kind === 'direct' &&
        effectiveDirectUrl &&
        /\.m3u8(\?|#|$)/i.test(effectiveDirectUrl)
    );
    const [useHlsJs, setUseHlsJs] = useState(false);
    const [directVideoCanPlay, setDirectVideoCanPlay] = useState(false);
    const useHlsJsRef = useRef(false);
    useHlsJsRef.current = useHlsJs;
    const hlsInstanceRef = useRef<Hls | null>(null);

    const wpPlayerContainerRef = useRef<HTMLDivElement | null>(null);
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const isYtPlayerReadyRef = useRef<boolean>(false);
    const loadedWpVideoIdRef = useRef<string>('');
    const latestWpVideoIdRef = useRef<string>(resolvedWatchPartyYoutubeId);
    latestWpVideoIdRef.current = resolvedWatchPartyYoutubeId;
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const onPlayingChangeRef = useRef(onPlayingChange);
    const onNativePauseRef = useRef(onNativePause);
    const onVideoEndedRef = useRef(onVideoEnded);
    const onStallStateChangeRef = useRef(onStallStateChange);
    const onPreviewLimitReachedRef = useRef(onPreviewLimitReached);
    const onSliceEndReachedRef = useRef(onSliceEndReached);
    const onFallbackNextEpisodeRef = useRef(onFallbackNextEpisode);
    const onAutoplayMutedFallbackRef = useRef(onAutoplayMutedFallback);
    const onTimeUpdateRef = useRef(onTimeUpdate);
    const isPreviewLockedRef = useRef(isPreviewLocked);
    const episodeSliceEndSecRef = useRef(episodeSliceEndSec);
    const mutedRef = useRef(muted);
    const autoplayMutedFallbackRef = useRef(false);
    const pausedRef = useRef(paused);
    const playbackRateRef = useRef(playbackRate);
    const sourceKindRef = useRef(videoSource.kind);
    const stallTimerRef = useRef<number | null>(null);
    const stallPillTimerRef = useRef<number | null>(null);
    const retryDelayTimerRef = useRef<number | null>(null);
    const savedTimeRef = useRef<number>(0);
    const pendingSeekRef = useRef<number | null>(null);
    const iframeReadyRef = useRef<boolean>(false);
    const knownDurationRef = useRef<number>(0);
    const lastProgressTimeRef = useRef<number>(-1);
    const introSkippedKeyRef = useRef<string>('');
    const videoIdentityKey = `${episode.id}:${currentYouTubeId || rawVideoUrl}`;
    const videoIdentityKeyRef = useRef<string>(videoIdentityKey);
    videoIdentityKeyRef.current = videoIdentityKey;

    const attemptDirectVideoPlay = useCallback((vid: HTMLVideoElement | null) => {
      if (!vid || pausedRef.current) return;
      const startPlay = () => {
        if (pausedRef.current) return;
        vid.muted = autoplayMutedFallbackRef.current || mutedRef.current;
        vid.volume = 1;
        vid.playbackRate = playbackRateRef.current;
        void vid.play().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'NotAllowedError') {
            autoplayMutedFallbackRef.current = true;
            vid.muted = true;
            onAutoplayMutedFallbackRef.current?.();
            void vid.play().catch(() => {});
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

    const maybeAutoSkipLongIntro = useCallback(
      (currentSec: number, resolvedDur: number, seekFn: (sec: number) => void) => {
        if (pausedRef.current) return;
        const key = videoIdentityKeyRef.current;
        if (!key || introSkippedKeyRef.current === key) return;
        if (customStart && customStart > 0) {
          introSkippedKeyRef.current = key;
          return;
        }
        if (resolvedDur > 900 && currentSec < 7.5) {
          introSkippedKeyRef.current = key;
          savedTimeRef.current = 8;
          pendingSeekRef.current = null;
          seekFn(8);
          onTimeUpdateRef.current?.(8, resolvedDur);
        }
      },
      [customStart]
    );

    useEffect(() => {
      onFallbackNextEpisodeRef.current = onFallbackNextEpisode;
    }, [onFallbackNextEpisode]);

    useEffect(() => {
      onAutoplayMutedFallbackRef.current = onAutoplayMutedFallback;
    }, [onAutoplayMutedFallback]);

    const [retryCount, setRetryCount] = useState(0);
    const [isRecovering, setIsRecovering] = useState(false);
    const [isDirectBuffering, setIsDirectBuffering] = useState(false);
    const [recoveryFailed, setRecoveryFailed] = useState(false);
    const prevPausedRef = useRef(paused);

    const clearStallPill = useCallback(() => {
      if (stallPillTimerRef.current !== null) {
        window.clearTimeout(stallPillTimerRef.current);
        stallPillTimerRef.current = null;
      }
      onStallStateChangeRef.current?.(false);
    }, []);

    const scheduleStallPill = useCallback(() => {
      if (pausedRef.current || inWatchParty) return;
      if (stallPillTimerRef.current !== null) return;
      stallPillTimerRef.current = window.setTimeout(() => {
        stallPillTimerRef.current = null;
        if (!pausedRef.current && !inWatchParty) {
          onStallStateChangeRef.current?.(true);
        }
      }, 5200);
    }, [inWatchParty]);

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

    useEffect(() => {
      mutedRef.current = muted;
    }, [muted]);

    useEffect(() => {
      pausedRef.current = paused;
    }, [paused]);

    useEffect(() => {
      playbackRateRef.current = playbackRate;
    }, [playbackRate]);

    useEffect(() => {
      sourceKindRef.current = videoSource.kind;
    }, [videoSource.kind]);

    useEffect(() => {
      if (manualReloadNonce > 0) {
        clearRecoveryTimers();
        clearStallPill();
        scheduleStallPill();
        setRecoveryFailed(false);
        setIsRecovering(false);
        setRetryCount((prev) => prev + 1);
      }
    }, [manualReloadNonce, clearRecoveryTimers, clearStallPill, scheduleStallPill]);

    const prevWpYtIdRef = useRef(resolvedWatchPartyYoutubeId);
    const prevRawVideoUrlRef = useRef(rawVideoUrl);
    const loadedMediaKeyRef = useRef('');

    useEffect(() => {
      if (!playerTimeGetterRef) return;
      playerTimeGetterRef.current = () => {
        const ytLive = getYouTubePlayerTime(ytPlayerRef.current);
        if (ytLive !== null) return ytLive;
        if (videoRef.current && Number.isFinite(videoRef.current.currentTime)) {
          return videoRef.current.currentTime;
        }
        return savedTimeRef.current;
      };
      return () => {
        if (playerTimeGetterRef.current) {
          playerTimeGetterRef.current = null;
        }
      };
    }, [playerTimeGetterRef]);

    useEffect(() => {
      clearRecoveryTimers();
      clearStallPill();
      const chapterStart =
        !isDirectEpisodeUrl &&
        typeof episode.startTime === 'number' &&
        Number.isFinite(episode.startTime)
          ? Math.max(0, Math.floor(episode.startTime))
          : 0;
      const wpSameIframe =
        inWatchParty &&
        Boolean(resolvedWatchPartyYoutubeId) &&
        prevWpYtIdRef.current === resolvedWatchPartyYoutubeId;
      const sameRawUrl = prevRawVideoUrlRef.current === rawVideoUrl;
      const mediaResetKey = `${episode.id}::${rawVideoUrl}::${chapterStart}::${inWatchParty ? 1 : 0}::${resolvedWatchPartyYoutubeId}`;
      const isFirstLoad = loadedMediaKeyRef.current === '';
      const isSameMedia = loadedMediaKeyRef.current === mediaResetKey;

      loadedMediaKeyRef.current = mediaResetKey;
      prevWpYtIdRef.current = resolvedWatchPartyYoutubeId;
      prevRawVideoUrlRef.current = rawVideoUrl;

      if (isSameMedia) {
        // Never wipe saved playback position when re-evaluating unchanged episode/media props
        return () => {
          clearRecoveryTimers();
          clearStallPill();
        };
      }

      if (isFirstLoad && inWatchParty) {
        const initialSec = Math.max(chapterStart, latestWatchPartyTimeRef.current);
        savedTimeRef.current = initialSec;
        pendingSeekRef.current = initialSec > 0.5 ? initialSec : null;
      } else {
        savedTimeRef.current = chapterStart;
        pendingSeekRef.current = chapterStart > 0.5 ? chapterStart : null;
        if (wpSameIframe && isYtPlayerReadyRef.current && ytPlayerRef.current && (videoSource.kind === 'youtube' || resolvedWatchPartyYoutubeId)) {
          try {
            ytPlayerRef.current.seekTo?.(chapterStart, true);
            if (pausedRef.current) ytPlayerRef.current.pauseVideo?.();
            else ytPlayerRef.current.playVideo?.();
          } catch {
            // Ignore seek errors before player ready
          }
          pendingSeekRef.current = null;
        } else if (!wpSameIframe && !sameRawUrl) {
          iframeReadyRef.current = false;
          knownDurationRef.current = 0;
          savedTimeRef.current = customStart || 0;
        } else if (!inWatchParty) {
          iframeReadyRef.current = false;
          isYtPlayerReadyRef.current = false;
          knownDurationRef.current = 0;
          savedTimeRef.current = customStart || 0;
        }
      }
      if (!inWatchParty && videoRef.current && (!customStart || customStart === 0)) {
        try {
          videoRef.current.currentTime = 0;
        } catch {
          // Ignore seek reset before metadata ready
        }
      }
      lastProgressTimeRef.current = -1;
      if (!wpSameIframe && !sameRawUrl) {
        introSkippedKeyRef.current = '';
      }
      directCacheBustRef.current = null;
      setDirectCacheBustToken(null);
      setIsDirectBuffering(false);
      setRetryCount(0);
      setIsRecovering(false);
      setRecoveryFailed(false);
      return () => {
        clearRecoveryTimers();
        clearStallPill();
      };
    }, [episode.id, episode.startTime, rawVideoUrl, inWatchParty, resolvedWatchPartyYoutubeId, videoSource.kind, clearRecoveryTimers, clearStallPill]);

    useEffect(() => {
      onPlayingChangeRef.current = onPlayingChange;
    }, [onPlayingChange]);

    useEffect(() => {
      onNativePauseRef.current = onNativePause;
    }, [onNativePause]);

    useEffect(() => {
      onVideoEndedRef.current = onVideoEnded;
    }, [onVideoEnded]);

    useEffect(() => {
      onStallStateChangeRef.current = onStallStateChange;
    }, [onStallStateChange]);

    useEffect(() => {
      onPreviewLimitReachedRef.current = onPreviewLimitReached;
    }, [onPreviewLimitReached]);

    useEffect(() => {
      onSliceEndReachedRef.current = onSliceEndReached;
    }, [onSliceEndReached]);

    useEffect(() => {
      onTimeUpdateRef.current = onTimeUpdate;
    }, [onTimeUpdate]);

    useEffect(() => {
      isPreviewLockedRef.current = isPreviewLocked;
    }, [isPreviewLocked]);

    useEffect(() => {
      episodeSliceEndSecRef.current = episodeSliceEndSec;
    }, [episodeSliceEndSec]);

    useEffect(() => {
      if (!seekRequest || seekRequest.nonce <= 0) return;
      const target = Math.max(0, seekRequest.time);
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));

      // In Watch Party: check current player playback time before seeking
      if (inWatchParty && !seekRequest.force) {
        let currentPos = savedTimeRef.current;
        if (isYouTubeActive && isYtPlayerReadyRef.current && ytPlayerRef.current) {
          const ytTime = getYouTubePlayerTime(ytPlayerRef.current);
          if (ytTime !== null) currentPos = ytTime;
        } else if (videoRef.current && Number.isFinite(videoRef.current.currentTime)) {
          currentPos = videoRef.current.currentTime;
        }
        // If playback is within 2 seconds of host timestamp, do not interrupt playing video with a micro-seek
        if (Math.abs(currentPos - target) <= 2) {
          return;
        }
      }

      // If direct HTML5 video is already at or near target (<1.0s), avoid clearing decoder buffer
      if (videoRef.current && Number.isFinite(videoRef.current.currentTime)) {
        if (Math.abs(videoRef.current.currentTime - target) < 1.0) {
          pendingSeekRef.current = null;
          return;
        }
      }

      savedTimeRef.current = target;
      pendingSeekRef.current = target;
      if (isYouTubeActive) {
        if (inWatchParty) {
          if (isYtPlayerReadyRef.current && ytPlayerRef.current) {
            try {
              ytPlayerRef.current.seekTo?.(target, true);
              if (pausedRef.current) {
                ytPlayerRef.current.pauseVideo?.();
              } else {
                ytPlayerRef.current.playVideo?.();
              }
              pendingSeekRef.current = null;
            } catch {
              // Keep pendingSeekRef for onReady
            }
          }
        } else if (isYtPlayerReadyRef.current && ytPlayerRef.current?.seekTo) {
          ytPlayerRef.current.seekTo(target, true);
          if (pausedRef.current) {
            ytPlayerRef.current.pauseVideo?.();
          } else {
            ytPlayerRef.current.playVideo?.();
          }
          pendingSeekRef.current = null;
        } else if (iframeReadyRef.current) {
          postYouTubeCommand(iframeRef.current, 'seekTo', [target, true]);
          postYouTubeCommand(iframeRef.current, pausedRef.current ? 'pauseVideo' : 'playVideo');
          pendingSeekRef.current = null;
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setCurrentTime', target);
        postVimeoCommand(iframeRef.current, pausedRef.current ? 'pause' : 'play');
      } else if (videoSource.kind === 'dailymotion') {
        postDailymotionCommand(iframeRef.current, 'seek', [target]);
        postDailymotionCommand(iframeRef.current, pausedRef.current ? 'pause' : 'play');
      } else if (videoSource.kind === 'iframe' && inWatchParty && isPaidCustomRoom) {
        setPaidIframeSync({ startSec: Math.max(0, Math.floor(target)), nonce: Date.now() });
      }
      if (videoRef.current) {
        try {
          const maxTime = Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0
            ? Math.max(0, videoRef.current.duration - 0.5)
            : target;
          videoRef.current.currentTime = Math.min(target, maxTime);
          pendingSeekRef.current = null;
        } catch {
          // Ignore seek errors before readyState
        }
        if (!pausedRef.current && videoRef.current.paused) {
          attemptDirectVideoPlay(videoRef.current);
        }
      }
    }, [seekRequest, videoSource.kind, inWatchParty, isPaidCustomRoom, resolvedWatchPartyYoutubeId, attemptDirectVideoPlay]);

    useEffect(() => {
      if (previewReplayNonce > 0) {
        const replayStart =
          typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
            ? Math.max(0, Math.floor(episode.startTime))
            : 0;
        savedTimeRef.current = replayStart;
        if (videoSource.kind === 'youtube') {
          postYouTubeCommand(iframeRef.current, 'seekTo', [replayStart, true]);
          postYouTubeCommand(iframeRef.current, 'playVideo');
        } else if (videoSource.kind === 'vimeo') {
          postVimeoCommand(iframeRef.current, 'setCurrentTime', replayStart);
          postVimeoCommand(iframeRef.current, 'play');
        }
        if (videoRef.current) {
          try {
            videoRef.current.currentTime = replayStart;
          } catch {
            // Ignore seek errors before readyState
          }
          void videoRef.current.play().catch(() => {});
        }
      }
    }, [previewReplayNonce, videoSource.kind, episode.startTime]);

    // Arm initial load stall check (>5s) for direct or iframe sources while unpaused (disabled in Watch Party)
    useEffect(() => {
      if (paused || inWatchParty || videoSource.kind === 'empty') {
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
    }, [episode.id, rawVideoUrl, paused, inWatchParty, videoSource.kind, scheduleStallPill, clearStallPill]);

    const triggerAutoRecover = useCallback((isDirect: boolean) => {
      if (pausedRef.current || inWatchParty) return;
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
        if (prev >= MAX_VIDEO_RETRIES) {
          setIsRecovering(false);
          setRecoveryFailed(true);
          onStallStateChangeRef.current?.(true);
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
    }, [inWatchParty, scheduleStallPill]);

    const handleManualRetry = useCallback(() => {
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
      setRetryCount((prev) => prev + 1);
    }, [clearRecoveryTimers, clearStallPill]);

    useEffect(() => {
      const saveDirectTimestamp = () => {
        if (
          videoRef.current &&
          Number.isFinite(videoRef.current.currentTime) &&
          videoRef.current.currentTime > 0
        ) {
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
      if (videoRef.current) {
        videoRef.current.playbackRate = playbackRate;
      }
      if (videoSource.kind === 'youtube') {
        postYouTubeCommand(iframeRef.current, 'setPlaybackRate', [playbackRate]);
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setPlaybackRate', playbackRate);
      }
    }, [playbackRate, videoSource.kind, resolvedDirectUrl]);

    useEffect(() => {
      const wasPaused = prevPausedRef.current;
      prevPausedRef.current = paused;
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));

      if (isYouTubeActive) {
        if (inWatchParty) {
          if (isYtPlayerReadyRef.current && ytPlayerRef.current) {
            try {
              if (mutedRef.current) {
                ytPlayerRef.current.mute?.();
              } else {
                ytPlayerRef.current.unMute?.();
                ytPlayerRef.current.setVolume?.(100);
              }
              if (paused) {
                ytPlayerRef.current.pauseVideo?.();
              } else {
                ytPlayerRef.current.playVideo?.();
              }
            } catch {
              // Ignore transient playback command errors
            }
          }
        } else {
          if (!paused && wasPaused && savedTimeRef.current > 0.5) {
            if (isYtPlayerReadyRef.current && ytPlayerRef.current?.seekTo) {
              ytPlayerRef.current.seekTo(savedTimeRef.current, true);
            } else if (iframeReadyRef.current) {
              postYouTubeCommand(iframeRef.current, 'seekTo', [savedTimeRef.current, true]);
            }
          }
          const pausedActuallyChanged = wasPaused !== paused;

          if (pausedActuallyChanged) {
            if (paused) {
              if (isYtPlayerReadyRef.current && ytPlayerRef.current?.pauseVideo) {
                ytPlayerRef.current.pauseVideo();
              } else if (iframeReadyRef.current) {
                postYouTubeCommand(iframeRef.current, 'pauseVideo');
              }
            } else {
              if (isYtPlayerReadyRef.current && ytPlayerRef.current?.playVideo) {
                ytPlayerRef.current.playVideo();
              } else if (iframeReadyRef.current) {
                postYouTubeCommand(iframeRef.current, 'playVideo');
              }
            }
          }
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, paused ? 'pause' : 'play');
      } else if (
        videoSource.kind === 'iframe' &&
        inWatchParty &&
        isPaidCustomRoom &&
        wasPaused !== paused
      ) {
        setPaidIframeSync({
          startSec: Math.max(0, Math.floor(pendingSeekRef.current ?? savedTimeRef.current)),
          nonce: Date.now(),
        });
      }

      if (videoRef.current) {
        videoRef.current.muted = autoplayMutedFallbackRef.current || muted;
        videoRef.current.volume = 1;
        videoRef.current.playbackRate = playbackRate;
        const pausedActuallyChanged = wasPaused !== paused;

        if (paused) {
          if (pausedActuallyChanged || !videoRef.current.paused) {
            if (Number.isFinite(videoRef.current.currentTime) && videoRef.current.currentTime > 0) {
              savedTimeRef.current = videoRef.current.currentTime;
            }
            setIsDirectBuffering(false);
            videoRef.current.pause();
            clearRecoveryTimers();
            clearStallPill();
          }
        } else {
          if (pausedActuallyChanged || videoRef.current.paused) {
            const currentElTime = Number.isFinite(videoRef.current.currentTime)
              ? videoRef.current.currentTime
              : 0;
            const explicitSeek = pendingSeekRef.current;
            if (explicitSeek !== null && Math.abs(currentElTime - explicitSeek) > 1.0) {
              const maxTime = Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0
                ? Math.max(0, videoRef.current.duration - 0.5)
                : explicitSeek;
              try {
                videoRef.current.currentTime = Math.min(explicitSeek, maxTime);
                savedTimeRef.current = Math.min(explicitSeek, maxTime);
                pendingSeekRef.current = null;
              } catch {
                // Ignore seek errors before readyState
              }
            } else if (currentElTime < 0.25 && savedTimeRef.current > 0.5) {
              const maxTime = Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0
                ? Math.max(0, videoRef.current.duration - 0.5)
                : savedTimeRef.current;
              try {
                videoRef.current.currentTime = Math.min(savedTimeRef.current, maxTime);
              } catch {
                // Ignore seek errors before readyState
              }
            } else if (currentElTime >= 0.25) {
              savedTimeRef.current = currentElTime;
            }
            attemptDirectVideoPlay(videoRef.current);
          }
        }
      }
    }, [
      paused,
      resumePlaybackSignal,
      videoSource.kind,
      inWatchParty,
      resolvedWatchPartyYoutubeId,
      resolvedDirectUrl,
      muted,
      playbackRate,
      clearRecoveryTimers,
      clearStallPill,
      attemptDirectVideoPlay,
    ]);

    useEffect(() => {
      if (!muted) {
        autoplayMutedFallbackRef.current = false;
      }
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));
      if (isYouTubeActive) {
        if (inWatchParty) {
          if (isYtPlayerReadyRef.current && ytPlayerRef.current) {
            try {
              if (muted) {
                ytPlayerRef.current.mute?.();
              } else {
                ytPlayerRef.current.unMute?.();
                ytPlayerRef.current.setVolume?.(100);
              }
            } catch {
              // Ignore mute command errors before player ready
            }
          }
        } else if (isYtPlayerReadyRef.current && ytPlayerRef.current) {
          if (muted) {
            ytPlayerRef.current.mute?.();
          } else {
            ytPlayerRef.current.unMute?.();
            ytPlayerRef.current.setVolume?.(100);
          }
        } else if (iframeReadyRef.current) {
          if (muted) {
            postYouTubeCommand(iframeRef.current, 'mute');
          } else {
            postYouTubeCommand(iframeRef.current, 'unMute');
            postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
          }
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setMuted', muted);
        postVimeoCommand(iframeRef.current, 'setVolume', muted ? 0 : 1);
      }
      if (videoRef.current) {
        videoRef.current.muted = autoplayMutedFallbackRef.current || muted;
        videoRef.current.volume = 1;
        if (!pausedRef.current && videoRef.current.paused) {
          attemptDirectVideoPlay(videoRef.current);
        }
      }
    }, [muted, videoSource.kind, inWatchParty, resolvedWatchPartyYoutubeId, resolvedDirectUrl, attemptDirectVideoPlay]);

    useEffect(() => {
      if (!isHlsStream || !effectiveDirectUrl) {
        window.requestAnimationFrame(() => setUseHlsJs(false));
        return;
      }
      const probe = typeof document !== 'undefined' ? document.createElement('video') : null;
      const canNativeHls = Boolean(
        probe &&
          (probe.canPlayType('application/vnd.apple.mpegurl') ||
            probe.canPlayType('application/x-mpegURL'))
      );
      window.requestAnimationFrame(() => {
        setUseHlsJs(!canNativeHls && Hls.isSupported());
      });
    }, [isHlsStream, effectiveDirectUrl]);

    useEffect(() => {
      if (!useHlsJs || videoSource.kind !== 'direct' || !effectiveDirectUrl || !videoRef.current) {
        if (hlsInstanceRef.current) {
          hlsInstanceRef.current.destroy();
          hlsInstanceRef.current = null;
        }
        return;
      }
      const vid = videoRef.current;
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hlsInstanceRef.current = hls;
      hls.loadSource(effectiveDirectUrl);
      hls.attachMedia(vid);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!vid) return;
        vid.muted = autoplayMutedFallbackRef.current || mutedRef.current;
        vid.volume = 1;
        vid.playbackRate = playbackRateRef.current;
        const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
        if (targetSeek > 0.5) {
          try {
            vid.currentTime = targetSeek;
            pendingSeekRef.current = null;
          } catch {
            // Ignore seek before readyState
          }
        }
        clearRecoveryTimers();
        clearStallPill();
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(false);
        if (pausedRef.current) {
          vid.pause();
        } else {
          attemptDirectVideoPlay(vid);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data?.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        hls.destroy();
        if (hlsInstanceRef.current === hls) {
          hlsInstanceRef.current = null;
        }
        onPlayingChangeRef.current?.(false);
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(true);
      });

      return () => {
        hls.destroy();
        if (hlsInstanceRef.current === hls) {
          hlsInstanceRef.current = null;
        }
      };
    }, [useHlsJs, videoSource.kind, effectiveDirectUrl, clearRecoveryTimers, clearStallPill, attemptDirectVideoPlay]);

    useEffect(() => {
      if (
        videoSource.kind !== 'youtube' &&
        videoSource.kind !== 'vimeo' &&
        videoSource.kind !== 'dailymotion' &&
        !inWatchParty
      ) {
        return;
      }
      const handleMessage = (event: MessageEvent) => {
        const origin = typeof event.origin === 'string' ? event.origin.toLowerCase() : '';

        // Dailymotion postMessage event handling (video_end, timeupdate, durationchange, playing, pause)
        if (origin.includes('dailymotion.com')) {
          let dmEvent = '';
          let dmTime: number | null = null;
          let dmDuration: number | null = null;

          if (typeof event.data === 'string') {
            try {
              const parsed = JSON.parse(event.data) as Record<string, unknown>;
              if (parsed && typeof parsed === 'object') {
                dmEvent = String(parsed.event || parsed.type || '');
                if (typeof parsed.time === 'number') dmTime = parsed.time;
                if (typeof parsed.duration === 'number') dmDuration = parsed.duration;
              }
            } catch {
              const params = new URLSearchParams(event.data);
              dmEvent = params.get('event') || '';
              const rawT = params.get('time');
              if (rawT) dmTime = parseFloat(rawT);
              const rawD = params.get('duration');
              if (rawD) dmDuration = parseFloat(rawD);
            }
          } else if (event.data && typeof event.data === 'object') {
            const raw = event.data as Record<string, unknown>;
            dmEvent = String(raw.event || raw.type || '');
            if (typeof raw.time === 'number') dmTime = raw.time;
            if (typeof raw.duration === 'number') dmDuration = raw.duration;
          }

          if (dmDuration !== null && Number.isFinite(dmDuration) && dmDuration > 0) {
            knownDurationRef.current = dmDuration;
          }
          if (dmTime !== null && Number.isFinite(dmTime) && dmTime >= 0) {
            if (!pausedRef.current && dmTime > savedTimeRef.current + 0.05) {
              clearRecoveryTimers();
              clearStallPill();
              setIsRecovering(false);
              setRecoveryFailed(false);
            }
            savedTimeRef.current = dmTime;
            onTimeUpdateRef.current?.(dmTime, knownDurationRef.current);
          }

          if (
            dmEvent === 'video_end' ||
            dmEvent === 'ended' ||
            dmEvent === 'end' ||
            dmEvent === 'playback_complete'
          ) {
            clearRecoveryTimers();
            clearStallPill();
            onPlayingChangeRef.current?.(false);
            onVideoEndedRef.current?.();
          } else if (dmEvent === 'playing' || dmEvent === 'play') {
            clearRecoveryTimers();
            clearStallPill();
            onPlayingChangeRef.current?.(true);
          } else if (dmEvent === 'pause') {
            onPlayingChangeRef.current?.(false);
          }
          return;
        }

        if (videoSource.kind === 'vimeo') {
          if (origin && !origin.includes('vimeo.com')) return;
          let vimeoPayload: { event?: string; data?: { seconds?: number; duration?: number } } | null = null;
          if (typeof event.data === 'string') {
            try {
              vimeoPayload = JSON.parse(event.data) as { event?: string; data?: { seconds?: number; duration?: number } };
            } catch {
              return;
            }
          } else if (event.data && typeof event.data === 'object') {
            vimeoPayload = event.data as { event?: string; data?: { seconds?: number; duration?: number } };
          }
          if (!vimeoPayload) return;
          if (vimeoPayload.event === 'ready') {
            iframeReadyRef.current = true;
            setIsRecovering(false);
            clearStallPill();
            postVimeoCommand(iframeRef.current, 'addEventListener', 'play');
            postVimeoCommand(iframeRef.current, 'addEventListener', 'pause');
            postVimeoCommand(iframeRef.current, 'addEventListener', 'timeupdate');
            postVimeoCommand(iframeRef.current, 'addEventListener', 'playProgress');
            postVimeoCommand(iframeRef.current, 'addEventListener', 'finish');
            postVimeoCommand(iframeRef.current, 'setMuted', mutedRef.current);
            postVimeoCommand(iframeRef.current, 'setVolume', mutedRef.current ? 0 : 1);
            postVimeoCommand(iframeRef.current, 'setPlaybackRate', playbackRateRef.current);
            const vTargetSeek = pendingSeekRef.current ?? savedTimeRef.current;
            if (pendingSeekRef.current !== null || vTargetSeek > 0.5) {
              postVimeoCommand(iframeRef.current, 'setCurrentTime', vTargetSeek);
              pendingSeekRef.current = null;
            }
            postVimeoCommand(iframeRef.current, pausedRef.current ? 'pause' : 'play');
            return;
          }
          if (vimeoPayload.event === 'timeupdate' || vimeoPayload.event === 'playProgress') {
            const sec = typeof vimeoPayload.data?.seconds === 'number' ? vimeoPayload.data.seconds : savedTimeRef.current;
            const dur = typeof vimeoPayload.data?.duration === 'number' ? vimeoPayload.data.duration : knownDurationRef.current;
            if (dur > 0) knownDurationRef.current = dur;
            if (isPreviewLockedRef.current && sec >= PREVIEW_FREE_SECONDS) {
              savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
              postVimeoCommand(iframeRef.current, 'setCurrentTime', PREVIEW_FREE_SECONDS - 1);
              postVimeoCommand(iframeRef.current, 'pause');
              onPlayingChangeRef.current?.(false);
              onPreviewLimitReachedRef.current?.();
              return;
            }
            if (episodeSliceEndSecRef.current > 2 && sec >= episodeSliceEndSecRef.current - 0.5) {
              savedTimeRef.current = episodeSliceEndSecRef.current;
              postVimeoCommand(iframeRef.current, 'pause');
              clearRecoveryTimers();
              clearStallPill();
              onPlayingChangeRef.current?.(false);
              onSliceEndReachedRef.current?.(sec, episodeSliceEndSecRef.current);
              return;
            }
            if (!pausedRef.current && sec > savedTimeRef.current + 0.05) {
              clearRecoveryTimers();
              clearStallPill();
              setIsRecovering(false);
              setRecoveryFailed(false);
            }
            savedTimeRef.current = sec;
            onTimeUpdateRef.current?.(sec, knownDurationRef.current);
          } else if (vimeoPayload.event === 'play') {
            clearRecoveryTimers();
            clearStallPill();
            onPlayingChangeRef.current?.(true);
          } else if (vimeoPayload.event === 'pause') {
            onPlayingChangeRef.current?.(false);
          } else if (vimeoPayload.event === 'finish') {
            onPlayingChangeRef.current?.(false);
            onVideoEndedRef.current?.();
          }
          return;
        }

        if (origin && !origin.includes('youtube.com') && !origin.includes('youtube-nocookie.com')) {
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
          iframeReadyRef.current = true;
          postYouTubeCommand(iframeRef.current, 'addEventListener', ['onStateChange']);
          postYouTubeCommand(iframeRef.current, 'addEventListener', ['onError']);
          if (mutedRef.current) {
            postYouTubeCommand(iframeRef.current, 'mute');
          } else {
            postYouTubeCommand(iframeRef.current, 'unMute');
            postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
          }
          postYouTubeCommand(iframeRef.current, 'setPlaybackRate', [playbackRateRef.current]);
          const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
          if (pendingSeekRef.current !== null || targetSeek > 0.5) {
            postYouTubeCommand(iframeRef.current, 'seekTo', [targetSeek, true]);
            pendingSeekRef.current = null;
          }
          postYouTubeCommand(iframeRef.current, pausedRef.current ? 'pauseVideo' : 'playVideo');
          return;
        }

        if (
          payload.event === 'onError' ||
          payload.event === 'error' ||
          (typeof payload.info === 'number' && [2, 5, 100, 101, 150, 153].includes(payload.info))
        ) {
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          setIsDirectBuffering(false);
          setIsRecovering(false);
          setRecoveryFailed(true);
          return;
        }

        if (payload.info && typeof payload.info === 'object') {
          const infoObj = payload.info as { currentTime?: unknown; duration?: unknown; playerState?: unknown };
          if (typeof infoObj.duration === 'number' && Number.isFinite(infoObj.duration) && infoObj.duration > 0) {
            knownDurationRef.current = infoObj.duration;
          }
          if (typeof infoObj.currentTime === 'number' && Number.isFinite(infoObj.currentTime) && infoObj.currentTime >= 0) {
            const ytTime = infoObj.currentTime;
            if (isPreviewLockedRef.current && ytTime >= PREVIEW_FREE_SECONDS) {
              savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
              postYouTubeCommand(iframeRef.current, 'seekTo', [PREVIEW_FREE_SECONDS - 1, true]);
              postYouTubeCommand(iframeRef.current, 'pauseVideo');
              clearRecoveryTimers();
              clearStallPill();
              onPlayingChangeRef.current?.(false);
              onPreviewLimitReachedRef.current?.();
              return;
            }
            if (episodeSliceEndSecRef.current > 2 && ytTime >= episodeSliceEndSecRef.current - 0.5) {
              savedTimeRef.current = episodeSliceEndSecRef.current;
              postYouTubeCommand(iframeRef.current, 'pauseVideo');
              clearRecoveryTimers();
              clearStallPill();
              onPlayingChangeRef.current?.(false);
              onSliceEndReachedRef.current?.(ytTime, episodeSliceEndSecRef.current);
              return;
            }
            if (!pausedRef.current && ytTime > savedTimeRef.current + 0.05) {
              clearRecoveryTimers();
              clearStallPill();
              setIsRecovering(false);
              setRecoveryFailed(false);
            }
            savedTimeRef.current = ytTime;
            onTimeUpdateRef.current?.(ytTime, knownDurationRef.current);
          } else if (knownDurationRef.current > 0) {
            onTimeUpdateRef.current?.(savedTimeRef.current, knownDurationRef.current);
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

        if (playerState === 1) {
          clearRecoveryTimers();
          clearStallPill();
          setIsRecovering(false);
          setRecoveryFailed(false);
          if (pausedRef.current) {
            postYouTubeCommand(iframeRef.current, 'pauseVideo');
            return;
          }
          if (pendingSeekRef.current !== null) {
            const target = pendingSeekRef.current;
            pendingSeekRef.current = null;
            postYouTubeCommand(iframeRef.current, 'seekTo', [target, true]);
          }
          const ytDur = getYouTubePlayerDuration(ytPlayerRef.current) ?? knownDurationRef.current;
          const ytTime = getYouTubePlayerTime(ytPlayerRef.current) ?? savedTimeRef.current;
          maybeAutoSkipLongIntro(ytTime, ytDur, (sec) => {
            if (ytPlayerRef.current?.seekTo) {
              ytPlayerRef.current.seekTo(sec, true);
            } else {
              postYouTubeCommand(iframeRef.current, 'seekTo', [sec, true]);
            }
          });
          onPlayingChangeRef.current?.(true);
        } else if (playerState === 2) {
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
        } else if (playerState === 3) {
          if (!paused && !inWatchParty) {
            scheduleStallPill();
            if (stallTimerRef.current === null) {
              stallTimerRef.current = window.setTimeout(() => {
                stallTimerRef.current = null;
                postYouTubeCommand(iframeRef.current, 'playVideo');
                triggerAutoRecover(false);
              }, 7500);
            }
          }
        } else if (playerState === 0 || (payload.event === 'onStateChange' && payload.info === 0)) {
          clearRecoveryTimers();
          clearStallPill();
          postYouTubeCommand(iframeRef.current, 'pauseVideo');
          onPlayingChangeRef.current?.(false);
          const ytDur = getYouTubePlayerDuration(ytPlayerRef.current) || knownDurationRef.current;
          const ytTime = getYouTubePlayerTime(ytPlayerRef.current) ?? savedTimeRef.current;
          onVideoEndedRef.current?.(ytTime || ytDur, ytDur);
        }
      };

      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }, [
      videoSource.kind,
      inWatchParty,
      paused,
      currentYouTubeId,
      triggerAutoRecover,
      clearRecoveryTimers,
      clearStallPill,
      scheduleStallPill,
      maybeAutoSkipLongIntro,
    ]);

    // Dedicated Watch Party YT.Player controller: guarantees onReady before loadVideoById/playVideo and starts guests muted
    const hasWatchPartyYoutubeVideo = inWatchParty && Boolean(resolvedWatchPartyYoutubeId);
    useEffect(() => {
      if (!hasWatchPartyYoutubeVideo || !wpPlayerContainerRef.current) {
        if (inWatchParty) {
          isYtPlayerReadyRef.current = false;
          ytPlayerRef.current = null;
          loadedWpVideoIdRef.current = '';
        }
        return;
      }
      const mountVideoId = latestWpVideoIdRef.current;
      if (!mountVideoId) return;

      isYtPlayerReadyRef.current = false;
      ytPlayerRef.current = null;
      loadedWpVideoIdRef.current = '';

      const detach = createYouTubeIframeApiPlayer(wpPlayerContainerRef.current, {
        videoId: mountVideoId,
        title: sanitizeVideoTitle(episode.title),
        startSeconds: wpMountStartSec,
        autoplay: !pausedRef.current,
        muted: true,
        allow: YOUTUBE_IFRAME_ALLOW,
        onReady: (player) => {
          ytPlayerRef.current = player;
          isYtPlayerReadyRef.current = true;
          iframeReadyRef.current = true;
          loadedWpVideoIdRef.current = mountVideoId;
          setIsRecovering(false);
          clearStallPill();

          try {
            if (mutedRef.current) {
              player.mute?.();
            } else {
              player.unMute?.();
              player.setVolume?.(100);
            }

            const desiredId = latestWpVideoIdRef.current || mountVideoId;
            const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;

            if (desiredId && desiredId !== mountVideoId) {
              loadedWpVideoIdRef.current = desiredId;
              pendingSeekRef.current = null;
              if (pausedRef.current) {
                player.cueVideoById?.({
                  videoId: desiredId,
                  startSeconds: Math.max(0, Math.floor(targetSeek)),
                });
                player.pauseVideo?.();
              } else {
                player.loadVideoById?.({
                  videoId: desiredId,
                  startSeconds: Math.max(0, Math.floor(targetSeek)),
                });
                player.playVideo?.();
              }
            } else {
              if (pendingSeekRef.current !== null) {
                const live = getYouTubePlayerTime(player);
                if (live === null || Math.abs(live - pendingSeekRef.current) > 2) {
                  player.seekTo?.(pendingSeekRef.current, true);
                }
                pendingSeekRef.current = null;
              }
              if (pausedRef.current) {
                player.pauseVideo?.();
              } else {
                player.playVideo?.();
                if (player.getPlayerState?.() === 1) {
                  onPlayingChangeRef.current?.(true);
                }
              }
            }
          } catch {
            // Ignore transient YT player ready command errors
          }
        },
        onStateChange: (state, player) => {
          ytPlayerRef.current = player;
          isYtPlayerReadyRef.current = true;
          const ytDur = getYouTubePlayerDuration(player);
          if (ytDur && ytDur > 0) {
            knownDurationRef.current = ytDur;
          }
          if (state === 1) {
            clearRecoveryTimers();
            clearStallPill();
            setIsRecovering(false);
            setRecoveryFailed(false);
            if (pausedRef.current) {
              player.pauseVideo?.();
              return;
            }
            if (pendingSeekRef.current !== null) {
              const target = pendingSeekRef.current;
              pendingSeekRef.current = null;
              const live = getYouTubePlayerTime(player);
              if (live === null || Math.abs(live - target) > 2) {
                player.seekTo?.(target, true);
              }
            }
            onPlayingChangeRef.current?.(true);
          } else if (state === 2) {
            clearRecoveryTimers();
            clearStallPill();
            onPlayingChangeRef.current?.(false);
          } else if (state === 0) {
            clearRecoveryTimers();
            clearStallPill();
            player.pauseVideo?.();
            onPlayingChangeRef.current?.(false);
            const finalDur = getYouTubePlayerDuration(player) || knownDurationRef.current;
            const finalTime = getYouTubePlayerTime(player) ?? knownDurationRef.current;
            onVideoEndedRef.current?.(finalTime || finalDur, finalDur);
          }
        },
        onError: (code) => {
          if (![2, 5, 100, 101, 150, 153].includes(code)) return;
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          setIsDirectBuffering(false);
          setIsRecovering(false);
          setRecoveryFailed(true);
        },
      });

      return () => {
        isYtPlayerReadyRef.current = false;
        ytPlayerRef.current = null;
        loadedWpVideoIdRef.current = '';
        detach();
      };
      // Mount Watch Party YT.Player strictly once per session/reload; episode switches use loadVideoById after onReady
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
      hasWatchPartyYoutubeVideo,
      inWatchParty,
      manualReloadNonce,
      retryCount,
      wpMountStartSec,
      clearRecoveryTimers,
      clearStallPill,
    ]);

    // Watch Party episode switch: wait until onReady fired before calling loadVideoById/cueVideoById
    useEffect(() => {
      if (!inWatchParty || !resolvedWatchPartyYoutubeId) return;
      if (!isYtPlayerReadyRef.current || !ytPlayerRef.current) return;
      if (loadedWpVideoIdRef.current === resolvedWatchPartyYoutubeId) return;

      loadedWpVideoIdRef.current = resolvedWatchPartyYoutubeId;
      const startAt = Math.max(0, Math.floor(pendingSeekRef.current ?? savedTimeRef.current));
      pendingSeekRef.current = null;

      try {
        if (mutedRef.current) {
          ytPlayerRef.current.mute?.();
        } else {
          ytPlayerRef.current.unMute?.();
          ytPlayerRef.current.setVolume?.(100);
        }
        if (pausedRef.current) {
          ytPlayerRef.current.cueVideoById?.({
            videoId: resolvedWatchPartyYoutubeId,
            startSeconds: startAt,
          });
          ytPlayerRef.current.pauseVideo?.();
        } else {
          ytPlayerRef.current.loadVideoById?.({
            videoId: resolvedWatchPartyYoutubeId,
            startSeconds: startAt,
          });
          ytPlayerRef.current.playVideo?.();
        }
      } catch {
        // Ignore transient loadVideoById errors
      }
    }, [inWatchParty, resolvedWatchPartyYoutubeId]);

    // Solo Watch YouTube IFrame API listener (YT.Player) keyed strictly on episode video
    const soloYtAttachIdentity = `${episode.id}:${videoSource.url}`;
    useEffect(() => {
      if (inWatchParty || videoSource.kind !== 'youtube' || !iframeRef.current) {
        if (!inWatchParty) {
          isYtPlayerReadyRef.current = false;
          ytPlayerRef.current = null;
        }
        return;
      }
      isYtPlayerReadyRef.current = false;
      const detach = attachYouTubeIframeApiPlayer(iframeRef.current, {
        onReady: (player) => {
          ytPlayerRef.current = player;
          isYtPlayerReadyRef.current = true;
          iframeReadyRef.current = true;
          if (mutedRef.current) {
            player.mute?.();
          } else {
            player.unMute?.();
          }
          const targetSeek = pendingSeekRef.current;
          if (targetSeek !== null) {
            const live = getYouTubePlayerTime(player);
            if (live === null || Math.abs(live - targetSeek) > 2) {
              player.seekTo?.(targetSeek, true);
            }
            pendingSeekRef.current = null;
          }
          if (pausedRef.current) {
            player.pauseVideo?.();
          } else {
            const ytDur = getYouTubePlayerDuration(player) ?? knownDurationRef.current;
            const ytTime = getYouTubePlayerTime(player) ?? savedTimeRef.current;
            if (ytDur > 0) knownDurationRef.current = ytDur;
            maybeAutoSkipLongIntro(ytTime, ytDur, (sec) => {
              player.seekTo?.(sec, true);
            });
            player.playVideo?.();
            if (player.getPlayerState?.() === 1) {
              onPlayingChangeRef.current?.(true);
            }
          }
        },
        onStateChange: (state, player) => {
          ytPlayerRef.current = player;
          isYtPlayerReadyRef.current = true;
          const ytDur = getYouTubePlayerDuration(player);
          if (ytDur && ytDur > 0) {
            knownDurationRef.current = ytDur;
          }
          if (state === 1) {
            clearRecoveryTimers();
            clearStallPill();
            setIsRecovering(false);
            setRecoveryFailed(false);
            if (pausedRef.current) {
              player.pauseVideo?.();
              return;
            }
            if (pendingSeekRef.current !== null) {
              const target = pendingSeekRef.current;
              pendingSeekRef.current = null;
              const live = getYouTubePlayerTime(player);
              if (live === null || Math.abs(live - target) > 2) {
                player.seekTo?.(target, true);
              }
            }
            const curDur = ytDur ?? knownDurationRef.current;
            const curTime = getYouTubePlayerTime(player) ?? savedTimeRef.current;
            maybeAutoSkipLongIntro(curTime, curDur, (sec) => {
              player.seekTo?.(sec, true);
            });
            onPlayingChangeRef.current?.(true);
          } else if (state === 2) {
            clearRecoveryTimers();
            clearStallPill();
            onPlayingChangeRef.current?.(false);
          } else if (state === 3) {
            if (!pausedRef.current) {
              scheduleStallPill();
            }
          } else if (state === 0) {
            clearRecoveryTimers();
            clearStallPill();
            player.pauseVideo?.();
            onPlayingChangeRef.current?.(false);
            onVideoEndedRef.current?.();
          }
        },
        onError: (code) => {
          if (![2, 5, 100, 101, 150, 153].includes(code)) return;
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          setIsDirectBuffering(false);
          setIsRecovering(false);
          setRecoveryFailed(true);
        },
      });
      return () => {
        isYtPlayerReadyRef.current = false;
        ytPlayerRef.current = null;
        detach();
      };
    }, [
      videoSource.kind,
      inWatchParty,
      soloYtAttachIdentity,
      currentYouTubeId,
      manualReloadNonce,
      retryCount,
      clearRecoveryTimers,
      clearStallPill,
      scheduleStallPill,
      maybeAutoSkipLongIntro,
    ]);

    // Periodic YT.Player time polling (ensures accurate last-5s detection & scrubbing for Solo and Watch Party)
    useEffect(() => {
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));
      if (!isYouTubeActive || paused) return;

      const poll = window.setInterval(() => {
        if (!isYtPlayerReadyRef.current || !ytPlayerRef.current) return;
        const ytTime = getYouTubePlayerTime(ytPlayerRef.current);
        const ytDur = getYouTubePlayerDuration(ytPlayerRef.current);
        if (ytDur && ytDur > 0) {
          knownDurationRef.current = ytDur;
        }
        if (ytTime === null || ytTime < 0) return;

        if (isPreviewLockedRef.current && ytTime >= PREVIEW_FREE_SECONDS) {
          savedTimeRef.current = PREVIEW_FREE_SECONDS - 1;
          try {
            ytPlayerRef.current.seekTo?.(PREVIEW_FREE_SECONDS - 1, true);
            ytPlayerRef.current.pauseVideo?.();
          } catch {
            // Ignore transient YT seek errors
          }
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          onPreviewLimitReachedRef.current?.();
          return;
        }

        if (episodeSliceEndSecRef.current > 2 && ytTime >= episodeSliceEndSecRef.current - 0.5) {
          savedTimeRef.current = episodeSliceEndSecRef.current;
          try {
            ytPlayerRef.current.pauseVideo?.();
          } catch {
            // Ignore transient YT pause errors
          }
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          onSliceEndReachedRef.current?.(ytTime, episodeSliceEndSecRef.current);
          return;
        }

        if (!pausedRef.current && (ytPlayerRef.current.getPlayerState?.() === 1 || ytTime > savedTimeRef.current + 0.05)) {
          clearRecoveryTimers();
          clearStallPill();
          setIsRecovering(false);
          setRecoveryFailed(false);
          onPlayingChangeRef.current?.(true);
        }
        savedTimeRef.current = ytTime;
        onTimeUpdateRef.current?.(ytTime, knownDurationRef.current);
      }, 250);

      return () => window.clearInterval(poll);
    }, [
      videoSource.kind,
      inWatchParty,
      resolvedWatchPartyYoutubeId,
      paused,
      clearRecoveryTimers,
      clearStallPill,
    ]);

    const handleIframeLoad = useCallback(() => {
      iframeReadyRef.current = true;
      setIsRecovering(false);
      clearStallPill();
      const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
      try {
        if (
          sourceKindRef.current === 'youtube' ||
          (inWatchParty && Boolean(resolvedWatchPartyYoutubeId))
        ) {
          iframeRef.current?.contentWindow?.postMessage(
            '{"event":"listening","id":"dramawin-watch-player"}',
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
          postYouTubeCommand(iframeRef.current, 'setPlaybackRate', [playbackRateRef.current]);
          if (pendingSeekRef.current !== null || targetSeek > 0.5) {
            postYouTubeCommand(iframeRef.current, 'seekTo', [targetSeek, true]);
          }
          postYouTubeCommand(iframeRef.current, pausedRef.current ? 'pauseVideo' : 'playVideo');
        } else if (sourceKindRef.current === 'vimeo') {
          postVimeoCommand(iframeRef.current, 'addEventListener', 'play');
          postVimeoCommand(iframeRef.current, 'addEventListener', 'pause');
          postVimeoCommand(iframeRef.current, 'addEventListener', 'timeupdate');
          postVimeoCommand(iframeRef.current, 'addEventListener', 'playProgress');
          postVimeoCommand(iframeRef.current, 'addEventListener', 'finish');
          postVimeoCommand(iframeRef.current, 'setMuted', mutedRef.current);
          postVimeoCommand(iframeRef.current, 'setVolume', mutedRef.current ? 0 : 1);
          postVimeoCommand(iframeRef.current, 'setPlaybackRate', playbackRateRef.current);
          if (pendingSeekRef.current !== null || targetSeek > 0.5) {
            postVimeoCommand(iframeRef.current, 'setCurrentTime', targetSeek);
          }
          postVimeoCommand(iframeRef.current, pausedRef.current ? 'pause' : 'play');
        }
      } catch {
        // Ignore cross-origin postMessage restrictions
      }
    }, [clearStallPill, inWatchParty, resolvedWatchPartyYoutubeId]);

    const handleVideoLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
      e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
      e.currentTarget.volume = 1;
      e.currentTarget.playbackRate = playbackRateRef.current;
      const vidDur = e.currentTarget.duration;
      if (Number.isFinite(vidDur) && vidDur > 0) {
        knownDurationRef.current = vidDur;
        onTimeUpdateRef.current?.(e.currentTarget.currentTime || 0, vidDur);
      }
      const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
      if (targetSeek > 0.5 && Number.isFinite(vidDur) && vidDur > 0) {
        if (targetSeek >= vidDur - 1) {
          savedTimeRef.current = 0;
          pendingSeekRef.current = null;
          try {
            e.currentTarget.currentTime = 0;
          } catch {
            // Ignore seek errors before readyState
          }
          onTimeUpdateRef.current?.(0, vidDur);
        } else {
          try {
            e.currentTarget.currentTime = targetSeek;
            pendingSeekRef.current = null;
          } catch {
            // Ignore seek errors before readyState
          }
        }
      }
      if (pausedRef.current) {
        e.currentTarget.pause();
      }
    }, []);

    const handleVideoDurationChange = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
      const vidDur = e.currentTarget.duration;
      if (Number.isFinite(vidDur) && vidDur > 0) {
        knownDurationRef.current = vidDur;
        onTimeUpdateRef.current?.(e.currentTarget.currentTime || 0, vidDur);
      }
    }, []);

    const handleVideoCanPlay = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      setDirectVideoCanPlay(true);
      setIsRecovering(false);
      setRecoveryFailed(false);
      if (videoRef.current && !pausedRef.current && videoRef.current.paused) {
        attemptDirectVideoPlay(videoRef.current);
      }
    }, [clearRecoveryTimers, clearStallPill, attemptDirectVideoPlay]);

    const handleVideoLoadedData = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      setIsRecovering(false);
      setRecoveryFailed(false);
      if (videoRef.current && !pausedRef.current && videoRef.current.paused) {
        attemptDirectVideoPlay(videoRef.current);
      }
    }, [clearRecoveryTimers, clearStallPill, attemptDirectVideoPlay]);

    const handleVideoPlaying = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      setDirectVideoCanPlay(true);
      setIsRecovering(false);
      setRecoveryFailed(false);
      if (pausedRef.current && videoRef.current) {
        videoRef.current.pause();
        return;
      }
      if (videoRef.current) {
        const vid = videoRef.current;
        const vidDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : knownDurationRef.current;
        if (vidDur > 0) {
          knownDurationRef.current = vidDur;
        }
        maybeAutoSkipLongIntro(vid.currentTime || 0, vidDur, (sec) => {
          try {
            vid.currentTime = sec;
          } catch {
            // Ignore seek before readyState
          }
        });
      }
      onPlayingChangeRef.current?.(true);
    }, [clearRecoveryTimers, clearStallPill, maybeAutoSkipLongIntro]);

    const handleVideoPlay = useCallback(
      (e: React.SyntheticEvent<HTMLVideoElement>) => {
        if (pausedRef.current) {
          e.currentTarget.pause();
          return;
        }
        e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
        e.currentTarget.volume = 1;
        e.currentTarget.playbackRate = playbackRateRef.current;
        const explicitPending = pendingSeekRef.current;
        const currentElTime = Number.isFinite(e.currentTarget.currentTime)
          ? e.currentTarget.currentTime
          : 0;
        const targetSeek =
          explicitPending !== null
            ? explicitPending
            : currentElTime < 0.25 && savedTimeRef.current > 0.5
              ? savedTimeRef.current
              : null;
        if (
          targetSeek !== null &&
          targetSeek > 0.5 &&
          Math.abs(currentElTime - targetSeek) > 1.0 &&
          Number.isFinite(e.currentTarget.duration) &&
          e.currentTarget.duration > 0
        ) {
          try {
            if (targetSeek >= e.currentTarget.duration - 1) {
              e.currentTarget.currentTime = 0;
              savedTimeRef.current = 0;
              pendingSeekRef.current = null;
            } else {
              e.currentTarget.currentTime = targetSeek;
              savedTimeRef.current = targetSeek;
              pendingSeekRef.current = null;
            }
          } catch {
            // Ignore seek errors
          }
        } else if (currentElTime >= 0.25) {
          savedTimeRef.current = currentElTime;
          pendingSeekRef.current = null;
        }
        clearRecoveryTimers();
        clearStallPill();
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(false);
        onPlayingChangeRef.current?.(true);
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
        }
        const vidDur =
          Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
            ? e.currentTarget.duration
            : knownDurationRef.current;
        if (vidDur > 0) {
          knownDurationRef.current = vidDur;
        }
        if (isPreviewLockedRef.current && nowTime >= PREVIEW_FREE_SECONDS) {
          savedTimeRef.current = PREVIEW_FREE_SECONDS - 0.1;
          try {
            e.currentTarget.currentTime = PREVIEW_FREE_SECONDS - 0.1;
          } catch {
            // Ignore seek clamp error
          }
          e.currentTarget.pause();
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          onPreviewLimitReachedRef.current?.();
          return;
        }
        if (nowTime >= 0) {
          savedTimeRef.current = nowTime;
          onTimeUpdateRef.current?.(nowTime, knownDurationRef.current);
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
      [clearRecoveryTimers, clearStallPill]
    );

    const handleVideoSeekingGuard = useCallback(
      (e: React.SyntheticEvent<HTMLVideoElement>) => {
        if (isPreviewLockedRef.current && e.currentTarget.currentTime >= PREVIEW_FREE_SECONDS) {
          savedTimeRef.current = PREVIEW_FREE_SECONDS - 0.2;
          try {
            e.currentTarget.currentTime = PREVIEW_FREE_SECONDS - 0.2;
          } catch {
            // Ignore seek clamp error
          }
          e.currentTarget.pause();
          onPlayingChangeRef.current?.(false);
          onPreviewLimitReachedRef.current?.();
        }
      },
      []
    );

    const handleVideoWaitingOrStalled = useCallback(() => {
      if (!pausedRef.current) {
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

    const handleVideoError = useCallback((e?: React.SyntheticEvent<HTMLVideoElement>) => {
      if (e?.currentTarget?.error?.code === 1) {
        return;
      }
      if (useHlsJsRef.current) {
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
      onPlayingChangeRef.current?.(false);
      setIsDirectBuffering(false);
      setIsRecovering(false);
      setRecoveryFailed(true);
    }, [clearRecoveryTimers, clearStallPill]);

    const handleVideoPause = useCallback(
      (e: React.SyntheticEvent<HTMLVideoElement>) => {
        const currentElTime = e.currentTarget.currentTime;
        const pausedAt =
          Number.isFinite(currentElTime) && currentElTime > 0
            ? currentElTime
            : savedTimeRef.current;
        if (pausedAt > 0) {
          savedTimeRef.current = pausedAt;
        }
        pendingSeekRef.current = null;
        clearRecoveryTimers();
        clearStallPill();
        setIsDirectBuffering(false);
        onPlayingChangeRef.current?.(false);
        if (!e.currentTarget.ended && !pausedRef.current) {
          onNativePauseRef.current?.(pausedAt);
        }
      },
      [clearRecoveryTimers, clearStallPill]
    );

    const handleVideoEnded = useCallback(
      (e?: React.SyntheticEvent<HTMLVideoElement>) => {
        const liveTime =
          e?.currentTarget && Number.isFinite(e.currentTarget.currentTime)
            ? e.currentTarget.currentTime
            : savedTimeRef.current;
        const liveDur =
          e?.currentTarget && Number.isFinite(e.currentTarget.duration)
            ? e.currentTarget.duration
            : knownDurationRef.current;
        if (
          !inWatchParty &&
          e?.currentTarget &&
          (!Number.isFinite(liveDur) || liveDur <= 2 || liveTime < liveDur - 0.5)
        ) {
          return;
        }
        clearRecoveryTimers();
        clearStallPill();
        setIsDirectBuffering(false);
        onPlayingChangeRef.current?.(false);
        onVideoEndedRef.current?.(liveTime, liveDur);
      },
      [clearRecoveryTimers, clearStallPill, inWatchParty]
    );

    const iframeClassName = fitMode
      ? 'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center scale-100 transition-transform duration-300 ease-out'
      : inWatchParty
        ? 'pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 border-0 block bg-black'
        : 'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center scale-100 md:scale-[1.35] transition-transform duration-300 ease-out';

    const directVideoClassName = fitMode
      ? 'w-full h-full object-contain'
      : 'w-full h-full object-cover';

    const resolvedPosterUrl = sanitizePosterUrl(
      episode.thumbnailUrl || episode.coverImage || episode.posterUrl || ''
    );
    const hasPoster = Boolean(resolvedPosterUrl && resolvedPosterUrl !== 'none');

    const isDirectActivelyPlaying =
      videoSource.kind === 'direct' &&
      Boolean(
        videoRef.current &&
          !videoRef.current.paused &&
          !videoRef.current.ended &&
          videoRef.current.readyState >= 2
      );
    const showBufferingSpinner =
      !recoveryFailed && !paused && !isDirectActivelyPlaying && (isRecovering || isDirectBuffering);

    const recoveryOverlay = (showBufferingSpinner || recoveryFailed) && (
      <div
        className={`absolute inset-0 z-30 flex items-center justify-center p-6 ${
          recoveryFailed ? 'pointer-events-auto bg-[#0D0B0E]/90 backdrop-blur-sm' : 'pointer-events-none'
        }`}
      >
        {recoveryFailed ? (
          <div className="relative flex flex-col items-center text-center gap-3 max-w-xs rounded-2xl border border-[#5C1D2E]/50 bg-black/85 p-5 shadow-2xl">
            <AlertTriangle className="w-8 h-8 text-rose-400" />
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-[#FFF8E7]">
                Video failed to load — Tap to Retry
              </p>
              <p className="text-xs text-zinc-400">
                Check the video link or tap Retry to try loading this episode again.
              </p>
              {videoSource.kind === 'direct' && resolvedDirectUrl && (
                <p className="font-mono text-[10px] text-red-200 break-all bg-black/60 p-2 rounded border border-red-900/50 mt-1">
                  {resolvedDirectUrl}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleManualRetry}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#FFFFFF] text-xs font-extrabold shadow-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              {onFallbackNextEpisode && (
                <button
                  type="button"
                  onClick={() => onFallbackNextEpisode(currentYouTubeId || undefined)}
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
    );

    const wpIframeClassName =
      'pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 border-0 block bg-black [&_iframe]:w-full [&_iframe]:h-full';

    const iframeScaleStyle = useMemo<React.CSSProperties>(
      () =>
        fitMode
          ? {
              transform: 'scale(1)',
              width: '100%',
              height: '100%',
            }
          : inWatchParty
            ? {
                width: 'max(100vw, 177.78dvh)',
                height: 'max(100dvh, 56.25vw)',
              }
            : {
                transform: 'scale(1.35)',
              },
      [inWatchParty, fitMode]
    );

    if (inWatchParty && resolvedWatchPartyYoutubeId) {
      return (
        <div className="absolute inset-0 w-full h-full z-0 overflow-hidden bg-black flex items-center justify-center">
          <div
            ref={wpPlayerContainerRef}
            className={wpIframeClassName}
            style={iframeScaleStyle}
          />
          {recoveryOverlay}
        </div>
      );
    }

    if (
      videoSource.kind === 'youtube' ||
      videoSource.kind === 'dailymotion' ||
      videoSource.kind === 'vimeo' ||
      videoSource.kind === 'odysee' ||
      videoSource.kind === 'iframe'
    ) {
      return (
        <div className="absolute inset-0 w-full h-full z-0 overflow-hidden bg-black flex items-center justify-center">
          <IsolatedYouTubeIframe
            iframeRef={iframeRef}
            iframeKey={`${episode.id}-${videoSource.url}-r${retryCount}${videoSource.kind === 'iframe' && inWatchParty && isPaidCustomRoom && paidIframeSync.nonce ? `-s${paidIframeSync.nonce}` : ''}`}
            src={videoSource.url}
            title={sanitizeVideoTitle(episode.title)}
            onLoad={handleIframeLoad}
            onError={handleVideoError}
            referrerPolicy="strict-origin-when-cross-origin"
            allow={YOUTUBE_IFRAME_ALLOW}
            allowFullScreen
            className={iframeClassName}
            style={iframeScaleStyle}
          />
          {recoveryOverlay}
        </div>
      );
    }

    if (videoSource.kind === 'direct' && effectiveDirectUrl) {
      return (
        <div className="absolute inset-0 w-full h-full z-0 bg-black overflow-hidden flex items-center justify-center">
          {hasPoster && (!directVideoCanPlay || paused) && (
            <img
              src={resolvedPosterUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover object-top filter blur-md opacity-60"
            />
          )}
          <IsolatedHtml5Video
            videoRef={videoRef}
            videoKey={episode.id}
            src={useHlsJs ? undefined : effectiveDirectUrl.trim()}
            poster={hasPoster ? resolvedPosterUrl : undefined}
            autoPlay={false}
            controls={false}
            loop={false}
            playsInline
            preload="auto"
            muted={muted}
            onLoadStart={() => {
              setRecoveryFailed(false);
              setDirectVideoCanPlay(false);
              if (!pausedRef.current) {
                setIsDirectBuffering(true);
              }
            }}
            onLoadedMetadata={handleVideoLoadedMetadata}
            onDurationChange={handleVideoDurationChange}
            onLoadedData={handleVideoLoadedData}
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
            onEnded={handleVideoEnded}
            style={{
              width: '100%',
              height: '100%',
              objectFit: fitMode ? 'contain' : 'cover',
            }}
            className={`relative z-[1] transition-opacity duration-200 ${
              directVideoCanPlay ? 'opacity-100' : 'opacity-0'
            } ${directVideoClassName}`}
          />
          {recoveryOverlay}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-br from-[#2C0D16] via-[#131118] to-[#0D0B0E]">
        {hasPoster && (
          <img
            src={resolvedPosterUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-top opacity-30 blur-sm"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-black/60" />
        <div className="relative z-10 flex flex-col items-center gap-3 max-w-sm">
          <Film className="w-10 h-10 text-[#E11D48]" />
          <p className="text-sm font-bold text-[#FFF8E7]">Video Unavailable</p>
          <p className="text-xs text-[#C4BDB0]">
            This video is unavailable or geo-blocked. Switch episodes or check another title.
          </p>
          {onFallbackNextEpisode && (
            <button
              type="button"
              onClick={() => onFallbackNextEpisode(currentYouTubeId || undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#FFFFFF] text-xs font-extrabold shadow-lg cursor-pointer"
            >
              <span>Next Episode</span>
              <SkipForward className="w-3.5 h-3.5 fill-current" />
            </button>
          )}
        </div>
      </div>
    );
  }
);

WatchVideoStage.displayName = 'WatchVideoStage';

export const EpisodeWatchScreen: React.FC<EpisodeWatchScreenProps> = ({
  episode: propEpisode,
  episodes = [],
  unlockedMovieIds = [],
  sponsorAdUrl,
  embeddedAdHtml,
  playerWeeklyCoins,
  qualificationThreshold,
  muted,
  resumePlaybackSignal = 0,
  isArchiveLocked: _isArchiveLocked = false,
  autoStartPlayback = false,
  watchPartyRoom = null,
  watchPartyRole = 'guest',
  watchPartyViewerCount = 1,
  watchPartyParticipants = [],
  watchPartyUsername = 'Player',
  onOpenWatchPartyLobby,
  onLeaveWatchParty,
  onEndWatchParty,
  onFinishWatchParty,
  onStartWatchParty,
  onToggleWatchPartyReady,
  onSyncHostPlayback,
  onSwitchWatchPartyEpisode,
  onNotifyWatchParty,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onOpenSpinWheel,
  onNextEpisode,
  onSelectEpisode,
  onToggleMute,
  onAwardCoinPot,
  onClaimGiftBoxCoins,
  onStartSponsorReward,
  onMarkEpisodeWatched,
  approvedCreators = [],
  onOpenCreatorProfile,
  onClose,
}) => {
  const inWatchParty = Boolean(watchPartyRoom && isWatchPartyRoomActiveOrEnded(watchPartyRoom));
  const isPaidCustomRoom = Boolean(inWatchParty && isPaidCustomRoomData(watchPartyRoom));
  const isPartyEndedStatus = Boolean(inWatchParty && watchPartyRoom?.status === 'ended');
  const isWaitingRoom = Boolean(inWatchParty && watchPartyRoom?.status === 'waiting');
  const isPartyEntryUnlocked = true;
  const showUnifiedLobbyCard = Boolean(
    inWatchParty && watchPartyRoom && isWaitingRoom && !isPartyEndedStatus
  );
  const isPrivateLobby =
    inWatchParty && Boolean(watchPartyRoom?.isPrivate === true || watchPartyRoom?.isPublic === false);

  const wpUniqueQueue = useMemo(
    () => getWatchPartySeriesQueue(episodes, watchPartyRoom, propEpisode),
    [
      episodes,
      watchPartyRoom?.roomType,
      watchPartyRoom?.customVideoUrl,
      watchPartyRoom?.seriesId,
      watchPartyRoom?.seriesTitle,
      propEpisode.id,
      propEpisode.series,
      propEpisode.seriesId,
    ]
  );

  const resolvePartyTimeline = useCallback(
    (
      room: Partial<WatchPartyRoom> | null | undefined,
      nowMs = Date.now(),
      extraDurations?: Record<string, number> | null
    ) => {
      if (
        !room ||
        room.status === 'waiting' ||
        isPaidCustomRoomData(room) ||
        !room.startedAt ||
        room.startedAt <= 0
      ) {
        return {
          elapsedSeconds: 0,
          totalDurationSeconds: 0,
          isEnded: room?.status === 'ended',
          episodeIndex: 0,
          episode: isPaidCustomRoomData(room) ? wpUniqueQueue[0] ?? null : null,
          seekSeconds: computeWatchPartyLiveTime(room, nowMs),
        };
      }
      const mergedDurations =
        extraDurations || room.episodeDurations
          ? { ...(room.episodeDurations || {}), ...(extraDurations || {}) }
          : null;
      return resolveWatchPartyTimelinePosition({
        queue: wpUniqueQueue,
        startedAtMillis: room.startedAt,
        nowMs,
        recordedDurations: mergedDurations,
      });
    },
    [wpUniqueQueue]
  );

  const initialPartyTimeline = useMemo(() => {
    if (!inWatchParty || !watchPartyRoom || watchPartyRoom.status === 'waiting') {
      return {
        episodeOverride: null as DramaEpisode | null,
        seekSeconds: 0,
        isEnded: false,
      };
    }
    const resolved = resolvePartyTimeline(watchPartyRoom);
    return {
      episodeOverride:
        resolved.episode && resolved.episode.id !== propEpisode.id ? resolved.episode : null,
      seekSeconds: resolved.seekSeconds,
      isEnded: resolved.isEnded,
    };
    // Capture initial join/re-entry timeline position once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [localPartyEpisodeOverride, setLocalPartyEpisodeOverride] = useState<DramaEpisode | null>(
    () => initialPartyTimeline.episodeOverride
  );
  const episode = inWatchParty && localPartyEpisodeOverride ? localPartyEpisodeOverride : propEpisode;

  const prevRoomIdForOverrideRef = useRef<string | undefined>(watchPartyRoom?.roomId);
  const prevPropEpIdForOverrideRef = useRef<string>(propEpisode.id);
  useEffect(() => {
    if (!inWatchParty) {
      prevRoomIdForOverrideRef.current = undefined;
      setLocalPartyEpisodeOverride(null);
      return;
    }
    const roomChanged = prevRoomIdForOverrideRef.current !== watchPartyRoom?.roomId;
    const propEpChanged = prevPropEpIdForOverrideRef.current !== propEpisode.id;
    prevRoomIdForOverrideRef.current = watchPartyRoom?.roomId;
    prevPropEpIdForOverrideRef.current = propEpisode.id;
    if (roomChanged || propEpChanged) {
      setLocalPartyEpisodeOverride(null);
    }
  }, [inWatchParty, watchPartyRoom?.roomId, propEpisode.id]);

  const soloSeriesKey = useMemo(
    () => normalizeSeriesGroupingKey(episode.series, episode.seriesId),
    [episode.series, episode.seriesId]
  );
  const [heroCoverDismissed, setHeroCoverDismissed] = useState(
    () => Boolean(inWatchParty || watchPartyRoom || autoStartPlayback)
  );
  const prevSoloSeriesKeyRef = useRef(soloSeriesKey);
  useEffect(() => {
    if (inWatchParty || watchPartyRoom || autoStartPlayback) {
      setHeroCoverDismissed(true);
      prevSoloSeriesKeyRef.current = soloSeriesKey;
      return;
    }
    if (prevSoloSeriesKeyRef.current !== soloSeriesKey) {
      prevSoloSeriesKeyRef.current = soloSeriesKey;
      setHeroCoverDismissed(false);
    }
  }, [inWatchParty, watchPartyRoom?.roomId, soloSeriesKey, autoStartPlayback]);
  const heroCoverVisible = !inWatchParty && !watchPartyRoom && !heroCoverDismissed;
  const heroCoverVisibleRef = useRef(heroCoverVisible);
  heroCoverVisibleRef.current = heroCoverVisible;
  // Play every episode completely without 5-minute preview locks
  const effectiveArchiveLocked = false;
  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);
  const potReward = COIN_POT_BASE_REWARD;
  const safeThreshold = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (playerWeeklyCoins / safeThreshold) * 100));

  const [nextEpUnlockOpen, setNextEpUnlockOpen] = useState(false);
  const wpNextEpisodeAfterRewardRef = useRef<DramaEpisode | null>(null);
  const previewReplayNonce = 0;
  const [flyingBurst, setFlyingBurst] = useState<{ id: number; amount: number } | null>(null);
  const [isExpandedFull, setIsExpandedFull] = useState(false);
  const [isFitMode, setIsFitMode] = useState(() => !inWatchParty);

  const stageIsDirectVideo = useMemo(() => {
    const raw = sanitizeMediaUrl((episode.videoUrl || episode.youtubeUrl || '').trim());
    return resolveVideoSource(raw).kind === 'direct' || (episode.videoUrl || '').startsWith('media://');
  }, [episode.videoUrl, episode.youtubeUrl]);
  const initialPartyLiveSec = initialPartyTimeline.seekSeconds;
  const [userPaused, setUserPaused] = useState(
    () =>
      inWatchParty && watchPartyRoom
        ? watchPartyRoom.status === 'waiting' ||
          watchPartyRoom.status === 'ended' ||
          !watchPartyRoom.isPlaying
        : false
  );
  const [guestLocalPaused, setGuestLocalPaused] = useState(false);
  const [syncingGuest, setSyncingGuest] = useState(false);
  const [startingWatchParty, setStartingWatchParty] = useState(false);
  const [togglingReady, setTogglingReady] = useState(false);
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [videoReloadNonce, setVideoReloadNonce] = useState(0);
  const [isVideoStalledOver5s, setIsVideoStalledOver5s] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(initialPartyLiveSec);
  const [durationSec, setDurationSec] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ time: number; nonce: number; force?: boolean } | null>(null);
  const playerTimeGetterRef = useRef<(() => number | null) | null>(null);
  const [partySwitcherOpen, setPartySwitcherOpen] = useState(false);
  const [topParticipantsOpen, setTopParticipantsOpen] = useState(false);
  const [seriesDrawerOpen, setSeriesDrawerOpen] = useState(false);
  const [partyTapToUnmute, setPartyTapToUnmute] = useState<boolean>(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [partyMovieFinished, setPartyMovieFinished] = useState(false);
  const [partyEndedOverlayOpen, setPartyEndedOverlayOpen] = useState(
    () => isPartyEndedStatus || initialPartyTimeline.isEnded
  );
  const [guestEndCountdownSec, setGuestEndCountdownSec] = useState(3);
  const [topOverlayVisible, setTopOverlayVisible] = useState(true);
  const topOverlayHideTimerRef = useRef<number | null>(null);
  const effectiveDurationSecRef = useRef<number>(0);
  const partyMovieFinishedRef = useRef(false);
  const partyEndedOverlayOpenRef = useRef(isPartyEndedStatus || initialPartyTimeline.isEnded);
  const replayIgnoreUntilRef = useRef(0);
  const lastWatchPartyAdvanceAtRef = useRef(0);
  const lastLocalSnapshotWriteRef = useRef(0);
  const recordedPartyDurationKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    partyMovieFinishedRef.current = partyMovieFinished;
  }, [partyMovieFinished]);

  useEffect(() => {
    partyEndedOverlayOpenRef.current = partyEndedOverlayOpen;
  }, [partyEndedOverlayOpen]);

  const handleToggleBrowserFullscreen = useCallback(() => {
    try {
      if (!document.fullscreenElement) {
        const elem = playerContainerRef.current || document.documentElement;
        if (elem.requestFullscreen) {
          void elem.requestFullscreen();
        } else if ((elem as any).webkitRequestFullscreen) {
          void (elem as any).webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          void document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          void (document as any).webkitExitFullscreen();
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    setPartyTapToUnmute(false);
    setPartyMovieFinished(false);
    setGuestLocalPaused(false);
    if (!isPartyEndedStatus) {
      setPartyEndedOverlayOpen(false);
    }
    setNextEpUnlockOpen(false);
    setStartingWatchParty(false);
    setTopOverlayVisible(true);
  }, [inWatchParty, watchPartyRoom?.roomId, episode.id, watchPartyRole, isPartyEndedStatus]);

  const effectiveMuted = partyTapToUnmute || muted;

  const handleWatchPartyToggleMute = useCallback(() => {
    if (inWatchParty) {
      if (partyTapToUnmute || muted) {
        setPartyTapToUnmute(false);
        if (muted) {
          onToggleMute();
        }
      } else {
        setPartyTapToUnmute(true);
      }
      return;
    }
    if (partyTapToUnmute) {
      setPartyTapToUnmute(false);
      if (muted) {
        onToggleMute();
      }
      return;
    }
    onToggleMute();
  }, [inWatchParty, partyTapToUnmute, muted, onToggleMute]);

  const handleAutoplayMutedFallback = useCallback(() => {
    setPartyTapToUnmute(true);
  }, []);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const previewLockOpenRef = useRef(false);
  const nextEpUnlockOpenRef = useRef(false);
  const previewElapsedMsRef = useRef(0);
  const watchSecondsBufferRef = useRef(0);
  const lastRemoteTimeUpdateRef = useRef(0);
  const episodeCompletedFiredRef = useRef(false);
  const hasEndedRef = useRef(false);
  const activeEpisodeWatchMsRef = useRef(0);
  const currentTimeSecRef = useRef(initialPartyLiveSec);
  const prevGuestEpisodeIdRef = useRef<string | undefined>(watchPartyRoom?.episodeId);
  const onAwardRef = useRef(onAwardCoinPot);
  const onMarkEpisodeWatchedRef = useRef(onMarkEpisodeWatched);
  const onRecordWatchSecondsRef = useRef(onRecordWatchSeconds);
  const onRecordEpisodeCompletedRef = useRef(onRecordEpisodeCompleted);
  const onSyncHostPlaybackRef = useRef(onSyncHostPlayback);
  const onFinishWatchPartyRef = useRef(onFinishWatchParty);
  const onLeaveWatchPartyRef = useRef(onLeaveWatchParty);
  const episodeRef = useRef(episode);
  const isVideoPlayingRef = useRef(false);

  const watchPartyRoomRef = useRef(watchPartyRoom);

  useEffect(() => {
    watchPartyRoomRef.current = watchPartyRoom;
  }, [watchPartyRoom]);

  useEffect(() => {
    onSyncHostPlaybackRef.current = onSyncHostPlayback;
  }, [onSyncHostPlayback]);

  useEffect(() => {
    onFinishWatchPartyRef.current = onFinishWatchParty;
  }, [onFinishWatchParty]);

  useEffect(() => {
    onLeaveWatchPartyRef.current = onLeaveWatchParty;
  }, [onLeaveWatchParty]);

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
    episodeRef.current = episode;
  }, [episode]);

  const tapFeedbackTimerRef = useRef<number | null>(null);

  const markEpisodeFullyCompleted = useCallback(() => {
    if (episodeCompletedFiredRef.current) return;
    episodeCompletedFiredRef.current = true;
    void onMarkEpisodeWatchedRef.current?.(episodeRef.current);
    onRecordEpisodeCompletedRef.current?.(episodeRef.current.id);
  }, []);

  const hasSyncedGuestEntryRef = useRef(false);
  const prevHostPlayingRef = useRef<boolean | null>(null);
  const lastGuestDriftSeekTimeRef = useRef<number>(0);
  useEffect(() => {
    hasSyncedGuestEntryRef.current = false;
    prevHostPlayingRef.current = null;
  }, [inWatchParty, watchPartyRoom?.roomId]);

  const syncGuestToRoomState = useCallback(
    (room: WatchPartyRoom | null | undefined, forceSeek = false) => {
      if (!room || !isWatchPartyRoomActiveOrEnded(room)) return;
      if (room.status === 'ended') {
        setUserPaused(true);
        userPausedRef.current = true;
        isVideoPlayingRef.current = false;
        setGuestLocalPaused(false);
        return;
      }
      if (
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        partyEndedOverlayOpenRef.current
      )
        return;

      if (room.status === 'waiting') {
        hasSyncedGuestEntryRef.current = false;
        setLocalPartyEpisodeOverride(null);
        setUserPaused(true);
        userPausedRef.current = true;
        isVideoPlayingRef.current = false;
        currentTimeSecRef.current = 0;
        setCurrentTimeSec(0);
        return;
      }

      const hostPlaying = Boolean(room.isPlaying);
      if (prevHostPlayingRef.current !== hostPlaying) {
        prevHostPlayingRef.current = hostPlaying;
        setUserPaused(!hostPlaying);
        userPausedRef.current = !hostPlaying;
        isVideoPlayingRef.current = hostPlaying;
      }
      if (forceSeek) {
        setGuestLocalPaused(false);
      }

      const episodeChanged = prevGuestEpisodeIdRef.current !== room.episodeId;
      prevGuestEpisodeIdRef.current = room.episodeId;
      if (episodeChanged) {
        setGuestLocalPaused(false);
      }

      let targetTime = computeWatchPartyLiveTime(room);
      let switchedLocally = false;

      if (
        !isPaidCustomRoomData(room) &&
        room.startedAt &&
        room.startedAt > 0 &&
        (hostPlaying || forceSeek || !hasSyncedGuestEntryRef.current)
      ) {
        const resolved = resolvePartyTimeline(room);
        if (resolved.isEnded) {
          hasSyncedGuestEntryRef.current = true;
          handleTriggerWatchPartyEndedRef.current();
          return;
        }
        if (resolved.episode && (forceSeek || !hasSyncedGuestEntryRef.current || room.episodeId === wpUniqueQueue[0]?.id)) {
          if (resolved.episode.id !== episodeRef.current.id) {
            setLocalPartyEpisodeOverride(resolved.episode);
            switchedLocally = true;
          }
          targetTime = resolved.seekSeconds;
        } else if (resolved.episode && resolved.episode.id === room.episodeId) {
          targetTime = resolved.seekSeconds;
        } else {
          const base =
            typeof room.basePosition === 'number' && Number.isFinite(room.basePosition)
              ? Math.max(0, room.basePosition)
              : 0;
          const anchor =
            typeof room.playbackUpdatedAtMs === 'number' && Number.isFinite(room.playbackUpdatedAtMs)
              ? room.playbackUpdatedAtMs
              : Date.now();
          targetTime = hostPlaying ? base + Math.max(0, (Date.now() - anchor) / 1000) : base;
        }
      }

      const isInitialOrEpisodeSwitch = !hasSyncedGuestEntryRef.current || episodeChanged || switchedLocally;
      hasSyncedGuestEntryRef.current = true;

      const playerLocalTime = playerTimeGetterRef.current?.();
      const localTime =
        typeof playerLocalTime === 'number' && Number.isFinite(playerLocalTime)
          ? playerLocalTime
          : currentTimeSecRef.current;
      const drift = Math.abs(localTime - targetTime);

      const now = Date.now();
      const driftThreshold = 2;
      const shouldSeek =
        forceSeek ||
        isInitialOrEpisodeSwitch ||
        (drift > driftThreshold && now - lastGuestDriftSeekTimeRef.current > 7000);

      if (shouldSeek) {
        lastGuestDriftSeekTimeRef.current = now;
        const isForceSeek = Boolean(forceSeek || isInitialOrEpisodeSwitch);
        currentTimeSecRef.current = targetTime;
        setCurrentTimeSec(targetTime);
        setSeekRequest({
          time: targetTime,
          nonce: now,
          force: isForceSeek,
        });
      }

      if (hostPlaying) {
        setPartyMovieFinished(false);
      }
    },
    [resolvePartyTimeline, wpUniqueQueue]
  );

  const handleUnmuteFromOverlay = useCallback(
    (e?: React.SyntheticEvent) => {
      e?.stopPropagation();
      setPartyTapToUnmute(false);
      if (muted) {
        onToggleMute();
      }
    },
    [muted, onToggleMute]
  );

  const handleStartWatchPartyClick = useCallback(async () => {
    if (!inWatchParty || watchPartyRole !== 'host' || startingWatchParty || !onStartWatchParty) return;
    setStartingWatchParty(true);
    try {
      await onStartWatchParty();
      if (!muted) {
        setPartyTapToUnmute(false);
      }
      setUserPaused(false);
      isVideoPlayingRef.current = true;
      currentTimeSecRef.current = 0;
      setCurrentTimeSec(0);
    } finally {
      setStartingWatchParty(false);
    }
  }, [inWatchParty, watchPartyRole, startingWatchParty, onStartWatchParty, muted]);

  const {
    seriesEpNumber,
    seriesEpTotal,
    resolvedNextEpisode,
    watchPartyQueueNextEpisode,
    sameSeriesEpisodes,
    activeSeriesIndex,
  } = useMemo(() => {
    const list = episodes || [];
    if (list.length === 0) {
      return {
        seriesEpNumber: 1,
        seriesEpTotal: 1,
        resolvedNextEpisode: null as DramaEpisode | null,
        watchPartyQueueNextEpisode: null as DramaEpisode | null,
        sameSeriesEpisodes: [episode],
        activeSeriesIndex: 0,
      };
    }
    const activeSeriesId = watchPartyRoom?.seriesId || getEpisodeSeriesId(episode);
    const activeGroupKey = normalizeSeriesGroupingKey(
      watchPartyRoom?.seriesTitle || episode.series,
      activeSeriesId
    );
    const sameSeries = list
      .filter(
        (e) =>
          normalizeSeriesGroupingKey(e.series, e.seriesId) === activeGroupKey ||
          getEpisodeSeriesId(e) === activeSeriesId
      )
      .sort((a, b) => {
        const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
        return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
      });
    const pool = sameSeries.length > 0 ? sameSeries : [episode];

    const activeVKey = getCanonicalVideoKey(episode.videoUrl || episode.youtubeUrl);
    let idxInPool = pool.findIndex((e) => {
      if (e.id === episode.id) return true;
      const vKey = getCanonicalVideoKey(e.videoUrl || e.youtubeUrl);
      if (activeVKey && vKey && activeVKey === vKey) {
        const s1 = typeof e.startTime === 'number' ? Math.floor(e.startTime) : 0;
        const s2 = typeof episode.startTime === 'number' ? Math.floor(episode.startTime) : 0;
        return s1 === s2;
      }
      return false;
    });

    if (
      idxInPool < 0 &&
      typeof watchPartyRoom?.episodeIndex === 'number' &&
      watchPartyRoom.episodeIndex >= 0 &&
      watchPartyRoom.episodeIndex < pool.length
    ) {
      idxInPool = watchPartyRoom.episodeIndex;
    }
    const epNum =
      idxInPool >= 0
        ? idxInPool + 1
        : getEffectiveEpisodeNumber(episode, 0) > 1
          ? getEffectiveEpisodeNumber(episode, 0)
          : typeof watchPartyRoom?.episodeIndex === 'number' && watchPartyRoom.episodeIndex >= 0
            ? watchPartyRoom.episodeIndex + 1
            : 1;
    const total = Math.max(pool.length, epNum);

    let nextEp: DramaEpisode | null = null;
    let wpNextEp: DramaEpisode | null = null;
    if (idxInPool >= 0 && idxInPool + 1 < pool.length) {
      nextEp = pool[idxInPool + 1];
    } else {
      const nextByOrder = pool.find(
        (e) => getEffectiveEpisodeNumber(e) > getEffectiveEpisodeNumber(episode)
      );
      if (nextByOrder) {
        nextEp = nextByOrder;
      }
    }
    if (nextEp && nextEp.id === episode.id) {
      nextEp = null;
    }

    // Watch Party plays full un-sliced movies, so deduplicate 5-minute preview slices sharing the same video key
    const wpUniqueQueue: DramaEpisode[] = [];
    const seenWpVideoKeys = new Set<string>();
    for (const candidate of sameSeries) {
      const cKey =
        getCanonicalVideoKey(candidate.videoUrl || candidate.youtubeUrl) || candidate.id;
      if (seenWpVideoKeys.has(cKey)) continue;
      seenWpVideoKeys.add(cKey);
      wpUniqueQueue.push(candidate);
    }
    const wpCurIdx = wpUniqueQueue.findIndex((e) => {
      if (e.id === episode.id) return true;
      const vKey = getCanonicalVideoKey(e.videoUrl || e.youtubeUrl);
      return Boolean(activeVKey && vKey && vKey === activeVKey);
    });
    if (wpCurIdx >= 0 && wpCurIdx + 1 < wpUniqueQueue.length) {
      wpNextEp = wpUniqueQueue[wpCurIdx + 1];
    } else if (wpCurIdx >= 0 && wpUniqueQueue.length > 0) {
      wpNextEp = wpUniqueQueue[0];
    } else if (wpCurIdx < 0) {
      wpNextEp =
        wpUniqueQueue.find(
          (e) =>
            e.id !== episode.id &&
            (!activeVKey ||
              getCanonicalVideoKey(e.videoUrl || e.youtubeUrl) !== activeVKey) &&
            getEffectiveEpisodeNumber(e) > getEffectiveEpisodeNumber(episode)
        ) ||
        wpUniqueQueue[0] ||
        null;
    }

    return {
      seriesEpNumber: epNum,
      seriesEpTotal: total,
      resolvedNextEpisode: nextEp,
      watchPartyQueueNextEpisode: wpNextEp,
      sameSeriesEpisodes: pool,
      activeSeriesIndex: idxInPool >= 0 ? idxInPool : 0,
    };
  }, [episodes, episode, watchPartyRoom?.seriesId, watchPartyRoom?.seriesTitle, watchPartyRoom?.episodeIndex]);

  const episodeStartSec =
    !inWatchParty &&
    !stageIsDirectVideo &&
    typeof episode.startTime === 'number' &&
    Number.isFinite(episode.startTime)
      ? Math.max(0, Math.floor(episode.startTime))
      : 0;

  const hasExplicitSlice =
    !inWatchParty &&
    !stageIsDirectVideo &&
    typeof episode.endTime === 'number' &&
    Number.isFinite(episode.endTime) &&
    episode.endTime > 0;

  const episodeSliceStartSec = hasExplicitSlice
    ? Math.max(0, Math.floor(episode.endTime as number) - PREVIEW_FREE_SECONDS)
    : 0;

  const episodeSliceEndSec =
    hasExplicitSlice && typeof episode.endTime === 'number' && episode.endTime > episodeSliceStartSec
      ? Math.floor(episode.endTime)
      : 0;

  const episodeSliceEndRef = useRef(episodeSliceEndSec);
  useEffect(() => {
    episodeSliceEndRef.current = episodeSliceEndSec;
  }, [episodeSliceEndSec]);

  // Host switches lobby episode directly
  const handleHostRequestSwitchEpisode = useCallback(
    (targetEpisode: DramaEpisode) => {
      if (!inWatchParty || watchPartyRole !== 'host' || !onSwitchWatchPartyEpisode) return;
      void onSwitchWatchPartyEpisode(targetEpisode);
    },
    [inWatchParty, watchPartyRole, onSwitchWatchPartyEpisode]
  );

  // Auto-skip handler triggered by YouTube IFrame API onError (100, 101, 150, 2)
  const handleStageFallbackNextEpisode = useCallback(
    (failedVideoId?: string) => {
      if (failedVideoId) {
        markYouTubeVideoInvalid(failedVideoId);
      }
      if (inWatchParty && watchPartyRole === 'host' && onSwitchWatchPartyEpisode) {
        const alt =
          episodes.find((ep) => {
            if (ep.id === episode.id) return false;
            const epYt = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
            return Boolean(epYt) && (!failedVideoId || epYt !== failedVideoId);
          }) || resolvedNextEpisode;
        if (alt) {
          void onSwitchWatchPartyEpisode(alt);
        }
        return;
      }
      if (onNextEpisode) {
        onNextEpisode(failedVideoId);
      }
    },
    [
      inWatchParty,
      watchPartyRole,
      onSwitchWatchPartyEpisode,
      episodes,
      episode.id,
      resolvedNextEpisode,
      onNextEpisode,
    ]
  );

  const handleTriggerWatchPartyEnded = useCallback(() => {
    const liveTime = playerTimeGetterRef.current?.();
    const finalTime =
      typeof liveTime === 'number' && Number.isFinite(liveTime) && liveTime >= 0
        ? liveTime
        : currentTimeSecRef.current;
    currentTimeSecRef.current = finalTime;
    setCurrentTimeSec(finalTime);
    setUserPaused(true);
    userPausedRef.current = true;
    isVideoPlayingRef.current = false;
    setGuestLocalPaused(false);
    setPartyMovieFinished(false);
    setPartySwitcherOpen(false);
    setTopParticipantsOpen(false);
    partyEndedOverlayOpenRef.current = true;
    setPartyEndedOverlayOpen(true);
    setGuestEndCountdownSec(3);
    if (inWatchParty && watchPartyRoomRef.current?.status !== 'ended') {
      void onFinishWatchPartyRef.current?.(finalTime);
    }
  }, [inWatchParty]);

  const handleTriggerWatchPartyEndedRef = useRef(handleTriggerWatchPartyEnded);
  useEffect(() => {
    handleTriggerWatchPartyEndedRef.current = handleTriggerWatchPartyEnded;
  }, [handleTriggerWatchPartyEnded]);

  useEffect(() => {
    if (
      inWatchParty &&
      initialPartyTimeline.isEnded &&
      watchPartyRoomRef.current &&
      watchPartyRoomRef.current.status !== 'ended'
    ) {
      handleTriggerWatchPartyEndedRef.current();
    }
  }, [inWatchParty, initialPartyTimeline.isEnded]);

  const handleSliceBoundaryReached = useCallback((liveTime?: number, liveDur?: number, fromNativeEnded = false) => {
    if (effectiveArchiveLocked) return;
    if (
      nextEpUnlockOpenRef.current ||
      partyMovieFinishedRef.current ||
      partyEndedOverlayOpenRef.current
    ) {
      return;
    }

    if (inWatchParty) {
      if (watchPartyRoomRef.current?.status === 'ended') {
        handleTriggerWatchPartyEnded();
        return;
      }
      const nowMs = Date.now();
      if (nowMs - lastWatchPartyAdvanceAtRef.current < 1500) {
        return;
      }

      const rawWpTime =
        typeof liveTime === 'number' && Number.isFinite(liveTime)
          ? liveTime
          : currentTimeSecRef.current;
      const rawWpDur =
        typeof liveDur === 'number' && Number.isFinite(liveDur) && liveDur > 0
          ? liveDur
          : durationSec;
      if (!fromNativeEnded) {
        const wpDecision = evaluateEpisodeCompletion(rawWpTime, rawWpDur);
        if (wpDecision === 'ignore_premature') {
          return;
        }
      }

      lastWatchPartyAdvanceAtRef.current = nowMs;
      markEpisodeFullyCompleted();
      setPartyMovieFinished(false);

      const activeVKey = getCanonicalVideoKey(episode.videoUrl || episode.youtubeUrl);
      const wpCurIdx = wpUniqueQueue.findIndex((e) => {
        if (e.id === episode.id) return true;
        const vKey = getCanonicalVideoKey(e.videoUrl || e.youtubeUrl);
        return Boolean(activeVKey && vKey && vKey === activeVKey);
      });
      let nextSeriesEpisode: DramaEpisode | null = null;
      if (wpCurIdx >= 0 && wpCurIdx + 1 < wpUniqueQueue.length) {
        nextSeriesEpisode = wpUniqueQueue[wpCurIdx + 1];
      } else if (wpCurIdx < 0 && watchPartyQueueNextEpisode && watchPartyQueueNextEpisode.id !== episode.id) {
        nextSeriesEpisode = watchPartyQueueNextEpisode;
      } else if (
        wpCurIdx < 0 &&
        resolvedNextEpisode &&
        resolvedNextEpisode.id !== episode.id &&
        normalizeSeriesGroupingKey(resolvedNextEpisode.series, resolvedNextEpisode.seriesId) ===
          normalizeSeriesGroupingKey(episode.series, episode.seriesId)
      ) {
        nextSeriesEpisode = resolvedNextEpisode;
      }

      wpNextEpisodeAfterRewardRef.current = nextSeriesEpisode;

      if (nextSeriesEpisode) {
        setUserPaused(false);
        userPausedRef.current = false;
        isVideoPlayingRef.current = true;
        setGuestLocalPaused(false);
        setLocalPartyEpisodeOverride(nextSeriesEpisode);
        replayIgnoreUntilRef.current = nowMs + 1500;
        currentTimeSecRef.current = 0;
        setCurrentTimeSec(0);
        setDurationSec(0);
        setSeekRequest({ time: 0, nonce: nowMs, force: true });

        if (watchPartyRole === 'host') {
          const roomId = watchPartyRoomRef.current?.roomId;
          const recordedDur =
            durationSec >= 10
              ? durationSec
              : currentTimeSecRef.current >= 10
                ? currentTimeSecRef.current
                : 0;
          if (roomId && recordedDur > 0) {
            void updateWatchPartyEpisodeDuration(roomId, episode.id, recordedDur);
          }
          if (onSwitchWatchPartyEpisode) {
            void handleHostRequestSwitchEpisode(nextSeriesEpisode);
          }
        }
        return;
      }

      // Final episode of the series finished -> end Watch Party and kick everyone out
      handleTriggerWatchPartyEnded();
      return;
    }

    // Solo playback: enforce metadata validity, actual end threshold, and >60s rule
    const rawTime =
      typeof liveTime === 'number' && Number.isFinite(liveTime)
        ? liveTime
        : currentTimeSecRef.current;
    const rawDur =
      typeof liveDur === 'number' && Number.isFinite(liveDur) && liveDur > 0
        ? liveDur
        : durationSec;
    const sliceEnd = episodeSliceEndRef.current;
    const isDirectEpisode = resolveVideoSource(
      (episode.videoUrl || episode.youtubeUrl || '').trim()
    ).kind === 'direct';
    const effectiveDur =
      !isDirectEpisode && sliceEnd > 0 && (!rawDur || sliceEnd < rawDur - 1)
        ? sliceEnd
        : rawDur;

    const decision = evaluateEpisodeCompletion(rawTime, effectiveDur);
    if (decision === 'ignore_premature' || hasEndedRef.current) {
      return;
    }

    hasEndedRef.current = true;
    markEpisodeFullyCompleted();

    if (decision === 'skip_banner_short_clip') {
      setPartyMovieFinished(false);
      setUserPaused(false);
      userPausedRef.current = false;
      isVideoPlayingRef.current = true;
      const nextIsSameSeries =
        resolvedNextEpisode &&
        normalizeSeriesGroupingKey(resolvedNextEpisode.series, resolvedNextEpisode.seriesId) ===
          normalizeSeriesGroupingKey(episode.series, episode.seriesId);
      if (nextIsSameSeries && (onSelectEpisode || onNextEpisode)) {
        if (onSelectEpisode) {
          onSelectEpisode(resolvedNextEpisode);
        } else if (onNextEpisode) {
          onNextEpisode(undefined, resolvedNextEpisode);
        }
      } else {
        hasEndedRef.current = false;
        replayIgnoreUntilRef.current = Date.now() + 2000;
        currentTimeSecRef.current = 0;
        setCurrentTimeSec(0);
        setSeekRequest({ time: 0, nonce: Date.now(), force: true });
      }
      return;
    }

    setUserPaused(true);
    userPausedRef.current = true;
    isVideoPlayingRef.current = false;
    nextEpUnlockOpenRef.current = true;
    setNextEpUnlockOpen(true);
  }, [
    effectiveArchiveLocked,
    markEpisodeFullyCompleted,
    inWatchParty,
    watchPartyRole,
    wpUniqueQueue,
    watchPartyQueueNextEpisode,
    episode.id,
    episode.series,
    episode.seriesId,
    episode.videoUrl,
    episode.youtubeUrl,
    durationSec,
    resolvedNextEpisode,
    onSelectEpisode,
    onNextEpisode,
    onSwitchWatchPartyEpisode,
    handleHostRequestSwitchEpisode,
    handleTriggerWatchPartyEnded,
  ]);

  const handleSliceBoundaryReachedRef = useRef(handleSliceBoundaryReached);
  useEffect(() => {
    handleSliceBoundaryReachedRef.current = handleSliceBoundaryReached;
  }, [handleSliceBoundaryReached]);

  // Sync Watch Party Ended state from Firestore so all connected clients see the Ended overlay
  useEffect(() => {
    if (!isPartyEndedStatus) return;
    setUserPaused(true);
    userPausedRef.current = true;
    isVideoPlayingRef.current = false;
    setGuestLocalPaused(false);
    setPartyMovieFinished(false);
    setPartySwitcherOpen(false);
    setTopParticipantsOpen(false);
    setSeriesDrawerOpen(false);
    if (!partyEndedOverlayOpenRef.current) {
      partyEndedOverlayOpenRef.current = true;
      setPartyEndedOverlayOpen(true);
      setGuestEndCountdownSec(3);
    }
  }, [isPartyEndedStatus]);

  // Automatically kick ALL users (host and guests) from a finished Watch Party room so they must re-pass the Entry Gate
  useEffect(() => {
    if (!partyEndedOverlayOpen || !inWatchParty) return;
    setGuestEndCountdownSec(3);
    const interval = window.setInterval(() => {
      setGuestEndCountdownSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          onLeaveWatchPartyRef.current?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [partyEndedOverlayOpen, inWatchParty]);

  const handlePlayingChange = useCallback(
    (playing: boolean) => {
      if (
        !previewLockOpenRef.current &&
        !nextEpUnlockOpenRef.current &&
        !partyMovieFinishedRef.current &&
        !partyEndedOverlayOpenRef.current
      ) {
        isVideoPlayingRef.current = playing;
      }
    },
    []
  );

  const shouldKeepTopOverlayVisible =
    inWatchParty ||
    userPaused ||
    guestLocalPaused ||
    showUnifiedLobbyCard ||
    nextEpUnlockOpen ||
    partyMovieFinished ||
    partyEndedOverlayOpen;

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
  }, [shouldKeepTopOverlayVisible, scheduleTopOverlayAutoHide, episode.id]);

  const handleGuestSyncToHostClick = useCallback(async () => {
    if (!inWatchParty || watchPartyRole !== 'guest' || !watchPartyRoom?.roomId) return;
    setSyncingGuest(true);
    setGuestLocalPaused(false);
    try {
      const latestRoom = await fetchWatchPartyRoom(watchPartyRoom.roomId);
      const targetRoom = latestRoom || watchPartyRoomRef.current;
      if (targetRoom) {
        syncGuestToRoomState(targetRoom, true);
        const resolved = resolvePartyTimeline(targetRoom);
        onNotifyWatchParty?.(
          `Synced to Host (${targetRoom.hostName || 'Host'}) at ${formatPlaybackClock(resolved.seekSeconds)}`,
          'gold'
        );
      }
    } catch {
      const fallbackRoom = watchPartyRoomRef.current;
      if (fallbackRoom) {
        syncGuestToRoomState(fallbackRoom, true);
      }
    } finally {
      setSyncingGuest(false);
    }
  }, [inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState, resolvePartyTimeline, onNotifyWatchParty]);

  const handleHostNextButtonClick = useCallback(() => {
    if (!inWatchParty || watchPartyRole !== 'host') return;
    setPartyMovieFinished(false);
    if (
      watchPartyQueueNextEpisode &&
      watchPartyQueueNextEpisode.id !== episode.id &&
      onSwitchWatchPartyEpisode
    ) {
      void handleHostRequestSwitchEpisode(watchPartyQueueNextEpisode);
      return;
    }
    const nowMs = Date.now();
    replayIgnoreUntilRef.current = nowMs + 2000;
    setCurrentTimeSec(0);
    currentTimeSecRef.current = 0;
    setUserPaused(false);
    userPausedRef.current = false;
    isVideoPlayingRef.current = true;
    setSeekRequest({ time: 0, nonce: nowMs, force: true });
    onSyncHostPlaybackRef.current?.({
      isPlaying: true,
      currentTime: 0,
      basePosition: 0,
    });
  }, [
    inWatchParty,
    watchPartyRole,
    watchPartyQueueNextEpisode,
    episode.id,
    onSwitchWatchPartyEpisode,
    handleHostRequestSwitchEpisode,
  ]);

  const handleStageNativePause = useCallback(
    (pausedAtTime: number) => {
      const exactTime =
        Number.isFinite(pausedAtTime) && pausedAtTime > 0
          ? pausedAtTime
          : currentTimeSecRef.current;
      if (exactTime > 0) {
        currentTimeSecRef.current = exactTime;
        setCurrentTimeSec(exactTime);
      }
      isVideoPlayingRef.current = false;

      if (inWatchParty && watchPartyRole === 'guest') {
        setGuestLocalPaused(true);
        return;
      }

      setUserPaused(true);
      userPausedRef.current = true;

      if (inWatchParty && watchPartyRole === 'host' && watchPartyRoomRef.current) {
        saveLocalWatchPartyPlaybackSnapshot(
          watchPartyRoomRef.current.roomId,
          watchPartyRoomRef.current.episodeId,
          exactTime,
          false
        );
        onSyncHostPlaybackRef.current?.({
          isPlaying: false,
          currentTime: exactTime,
          basePosition: exactTime,
        });
      }
    },
    [inWatchParty, watchPartyRole]
  );

  const handleTogglePlayPause = useCallback((e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    revealTopOverlay();
    if (showUnifiedLobbyCard || partyEndedOverlayOpenRef.current) return;
    if (
      previewLockOpenRef.current ||
      nextEpUnlockOpenRef.current ||
      partyMovieFinishedRef.current
    )
      return;
    if (inWatchParty && watchPartyRole === 'guest') {
      if (guestLocalPaused) {
        void handleGuestSyncToHostClick();
        return;
      }
      onNotifyWatchParty?.(
        `Synced to Host (${watchPartyRoom?.hostName || 'Host'})`,
        'neutral'
      );
      return;
    }
    const nextPaused = !userPaused;
    const liveTime = playerTimeGetterRef.current?.();
    const syncPos =
      typeof liveTime === 'number' && Number.isFinite(liveTime) && liveTime >= 0
        ? liveTime
        : currentTimeSecRef.current;
    currentTimeSecRef.current = syncPos;
    setCurrentTimeSec(syncPos);
    setUserPaused(nextPaused);
    userPausedRef.current = nextPaused;
    isVideoPlayingRef.current = !nextPaused;
    if (inWatchParty && watchPartyRole === 'host') {
      if (watchPartyRoomRef.current) {
        saveLocalWatchPartyPlaybackSnapshot(
          watchPartyRoomRef.current.roomId,
          watchPartyRoomRef.current.episodeId,
          syncPos,
          !nextPaused
        );
      }
      onSyncHostPlaybackRef.current?.({
        isPlaying: !nextPaused,
        currentTime: syncPos,
        basePosition: syncPos,
      });
    }
    setTapFeedback(nextPaused ? 'pause' : 'play');
    if (tapFeedbackTimerRef.current !== null) {
      window.clearTimeout(tapFeedbackTimerRef.current);
    }
    tapFeedbackTimerRef.current = window.setTimeout(() => {
      tapFeedbackTimerRef.current = null;
      setTapFeedback(null);
    }, 650);
  }, [
    revealTopOverlay,
    showUnifiedLobbyCard,
    inWatchParty,
    watchPartyRole,
    watchPartyRoom?.hostName,
    guestLocalPaused,
    handleGuestSyncToHostClick,
    userPaused,
    onNotifyWatchParty,
  ]);

  const handleVideoEnded = useCallback((liveTime?: number, liveDur?: number) => {
    handleSliceBoundaryReachedRef.current(liveTime, liveDur, true);
  }, []);

  const handleStageTimeUpdate = useCallback(
    (timeSec: number, durSec: number) => {
      if (Date.now() < replayIgnoreUntilRef.current && timeSec > episodeStartSec + 5) {
        return;
      }
      lastRemoteTimeUpdateRef.current = Date.now();
      if (Number.isFinite(timeSec) && timeSec >= 0) {
        if (
          !userPausedRef.current &&
          timeSec > currentTimeSecRef.current + 0.05 &&
          !previewLockOpenRef.current &&
          !nextEpUnlockOpenRef.current &&
          !partyMovieFinishedRef.current &&
          !partyEndedOverlayOpenRef.current
        ) {
          isVideoPlayingRef.current = true;
        }
        currentTimeSecRef.current = timeSec;
        setCurrentTimeSec(timeSec);

        if (
          inWatchParty &&
          watchPartyRole === 'host' &&
          watchPartyRoomRef.current &&
          !partyEndedOverlayOpenRef.current
        ) {
          const nowMs = Date.now();
          if (nowMs - lastLocalSnapshotWriteRef.current >= 1000) {
            lastLocalSnapshotWriteRef.current = nowMs;
            saveLocalWatchPartyPlaybackSnapshot(
              watchPartyRoomRef.current.roomId,
              watchPartyRoomRef.current.episodeId,
              timeSec,
              !userPausedRef.current
            );
          }
        }
      }
      if (Number.isFinite(durSec) && durSec > 0) {
        setDurationSec(durSec);
        if (
          inWatchParty &&
          watchPartyRole === 'host' &&
          durSec >= 10 &&
          watchPartyRoomRef.current?.roomId
        ) {
          const room = watchPartyRoomRef.current;
          const activeEpId = episodeRef.current.id;
          const roundedDur = Math.round(durSec);
          const existingRecorded = room.episodeDurations?.[activeEpId];
          const durCacheKey = `${room.roomId}:${activeEpId}:${roundedDur}`;
          if (
            !recordedPartyDurationKeysRef.current.has(durCacheKey) &&
            (!existingRecorded || Math.abs(existingRecorded - roundedDur) > 3)
          ) {
            recordedPartyDurationKeysRef.current.add(durCacheKey);
            void updateWatchPartyEpisodeDuration(room.roomId, activeEpId, roundedDur);
          }
        }
      }

      const sliceEnd = episodeSliceEndRef.current;
      const isDirectVideo = resolveVideoSource(
        (episodeRef.current.videoUrl || episodeRef.current.youtubeUrl || '').trim(),
        { startSeconds: episodeStartSec }
      ).kind === 'direct';
      if (!effectiveArchiveLocked && !isDirectVideo && sliceEnd > 2 && (!durSec || sliceEnd < durSec - 1)) {
        if (timeSec >= Math.max(sliceEnd - 45, sliceEnd * 0.85)) {
          markEpisodeFullyCompleted();
        }
        const sliceTriggerSec = sliceEnd - 0.5;
        if (timeSec >= sliceTriggerSec) {
          currentTimeSecRef.current = sliceEnd;
          setCurrentTimeSec(sliceEnd);
          handleSliceBoundaryReachedRef.current(timeSec, sliceEnd);
          return;
        }
      } else if (!effectiveArchiveLocked && Number.isFinite(durSec) && durSec >= 10) {
        if (timeSec >= durSec * 0.85) {
          markEpisodeFullyCompleted();
        }
      }
    },
    [effectiveArchiveLocked, episodeStartSec, inWatchParty, watchPartyRole, markEpisodeFullyCompleted]
  );

  const handleScrubSeek = useCallback(
    (rawTarget: number) => {
      if (inWatchParty && watchPartyRole === 'guest') {
        onNotifyWatchParty?.(
          `Only Host (${watchPartyRoom?.hostName || 'Host'}) controls playback timeline.`,
          'neutral'
        );
        return;
      }
      const target = Math.max(episodeSliceStartSec, rawTarget);
      if (partyMovieFinished && target < (effectiveDurationSecRef.current || 300) - 3) {
        setPartyMovieFinished(false);
      }
      if (!effectiveArchiveLocked && episodeSliceEndSec > 0 && target >= episodeSliceEndSec) {
        const clamped = Math.max(episodeSliceStartSec, episodeSliceEndSec - 1);
        currentTimeSecRef.current = clamped;
        setCurrentTimeSec(clamped);
        setSeekRequest({ time: clamped, nonce: Date.now() });
        return;
      }
      const nowMs = Date.now();
      currentTimeSecRef.current = target;
      setCurrentTimeSec(target);
      previewElapsedMsRef.current = Math.min(target, PREVIEW_FREE_SECONDS) * 1000;
      setSeekRequest({ time: target, nonce: nowMs, force: true });
      if (inWatchParty && watchPartyRole === 'host') {
        if (watchPartyRoomRef.current) {
          saveLocalWatchPartyPlaybackSnapshot(
            watchPartyRoomRef.current.roomId,
            watchPartyRoomRef.current.episodeId,
            target,
            !userPausedRef.current
          );
        }
        onSyncHostPlaybackRef.current?.({
          isPlaying: !userPausedRef.current,
          currentTime: target,
          basePosition: target,
        });
      }
    },
    [
      inWatchParty,
      watchPartyRole,
      watchPartyRoom?.hostName,
      episodeSliceStartSec,
      episodeSliceEndSec,
      partyMovieFinished,
      effectiveArchiveLocked,
      userPaused,
      onNotifyWatchParty,
    ]
  );

  // Trigger synced playback for every connected client when status changes from 'waiting' -> 'playing'
  const prevPartyStatusRef = useRef<WatchPartyRoom['status'] | undefined>(watchPartyRoom?.status);
  useEffect(() => {
    const prevStatus = prevPartyStatusRef.current;
    const nextStatus = watchPartyRoom?.status;
    prevPartyStatusRef.current = nextStatus;

    if (!inWatchParty || !watchPartyRoom) return;
    if (nextStatus === 'waiting') {
      setLocalPartyEpisodeOverride(null);
      setUserPaused(true);
      isVideoPlayingRef.current = false;
      currentTimeSecRef.current = 0;
      setCurrentTimeSec(0);
      return;
    }
    if (prevStatus === 'waiting' && (nextStatus === 'playing' || nextStatus === 'active')) {
      const resolved = resolvePartyTimeline(watchPartyRoom);
      if (resolved.isEnded) {
        handleTriggerWatchPartyEnded();
        return;
      }
      if (resolved.episode && resolved.episode.id !== episodeRef.current.id) {
        setLocalPartyEpisodeOverride(resolved.episode);
      }
      const targetStartSec = resolved.episode ? resolved.seekSeconds : computeWatchPartyLiveTime(watchPartyRoom);
      setPartyMovieFinished(false);
      setUserPaused(!isPartyEntryUnlocked || !watchPartyRoom.isPlaying);
      isVideoPlayingRef.current = Boolean(isPartyEntryUnlocked && watchPartyRoom.isPlaying);
      currentTimeSecRef.current = targetStartSec;
      setCurrentTimeSec(targetStartSec);
      setSeekRequest({ time: targetStartSec, nonce: Date.now(), force: true });
    }
  }, [inWatchParty, watchPartyRoom?.status, watchPartyRole, isPartyEntryUnlocked, resolvePartyTimeline, handleTriggerWatchPartyEnded]);

  // Resume synced live playback as soon as a guest unlocks an already-playing Watch Party room
  const prevPartyEntryUnlockedRef = useRef(isPartyEntryUnlocked);
  useEffect(() => {
    const prevUnlocked = prevPartyEntryUnlockedRef.current;
    prevPartyEntryUnlockedRef.current = isPartyEntryUnlocked;
    const activeRoom = watchPartyRoomRef.current;
    if (!prevUnlocked && isPartyEntryUnlocked && inWatchParty && activeRoom && !isWaitingRoom) {
      const resolved = resolvePartyTimeline(activeRoom);
      if (resolved.isEnded) {
        handleTriggerWatchPartyEnded();
        return;
      }
      if (resolved.episode && resolved.episode.id !== episodeRef.current.id) {
        setLocalPartyEpisodeOverride(resolved.episode);
      }
      const targetTime = resolved.episode ? resolved.seekSeconds : computeWatchPartyLiveTime(activeRoom);
      setUserPaused(!activeRoom.isPlaying);
      isVideoPlayingRef.current = Boolean(activeRoom.isPlaying);
      currentTimeSecRef.current = targetTime;
      setCurrentTimeSec(targetTime);
      setSeekRequest({ time: targetTime, nonce: Date.now(), force: true });
    }
  }, [isPartyEntryUnlocked, inWatchParty, isWaitingRoom, resolvePartyTimeline, handleTriggerWatchPartyEnded]);

  // Sync Guest playback (play/pause + drift correction) to Host WatchPartyRoom state
  useEffect(() => {
    if (!inWatchParty || watchPartyRole !== 'guest' || !watchPartyRoom || !isPartyEntryUnlocked) return;
    syncGuestToRoomState(watchPartyRoom, false);
  }, [
    inWatchParty,
    watchPartyRole,
    isPartyEntryUnlocked,
    watchPartyRoom?.status,
    watchPartyRoom?.episodeId,
    watchPartyRoom?.isPlaying,
    watchPartyRoom?.startedAt,
    watchPartyRoom?.currentTime,
    watchPartyRoom?.basePosition,
    syncGuestToRoomState,
  ]);

  // Immediate live catch-up when returning from rewarded ad, refresh, or tab switch (Host & Guest)
  useEffect(() => {
    if (!inWatchParty || !watchPartyRoom?.roomId) return;
    if (resumePlaybackSignal <= 0) return;
    const roomId = watchPartyRoom.roomId;
    void fetchWatchPartyRoom(roomId)
      .then((latestRoom) => {
        const targetRoom = latestRoom || watchPartyRoomRef.current;
        if (!targetRoom) return;
        if (targetRoom.status === 'ended') {
          handleTriggerWatchPartyEnded();
          return;
        }
        if (targetRoom.status === 'waiting') {
          setLocalPartyEpisodeOverride(null);
          setUserPaused(true);
          isVideoPlayingRef.current = false;
          currentTimeSecRef.current = 0;
          setCurrentTimeSec(0);
          return;
        }
        if (watchPartyRole === 'guest') {
          syncGuestToRoomState(targetRoom, true);
        } else {
          // Host handles episode finish or switch, but never seeks to incoming room timestamps
          const resolved = resolvePartyTimeline(targetRoom);
          if (resolved.isEnded) {
            handleTriggerWatchPartyEnded();
            return;
          }
          const switchedEp = Boolean(resolved.episode && resolved.episode.id !== episodeRef.current.id);
          if (switchedEp && resolved.episode) {
            setLocalPartyEpisodeOverride(resolved.episode);
            const liveTime = resolved.seekSeconds;
            currentTimeSecRef.current = liveTime;
            setCurrentTimeSec(liveTime);
            setSeekRequest({ time: liveTime, nonce: Date.now(), force: true });
          }
        }
      })
      .catch(() => {
        if (watchPartyRole === 'guest') {
          syncGuestToRoomState(watchPartyRoomRef.current, true);
        }
      });
  }, [resumePlaybackSignal, inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState, resolvePartyTimeline, handleTriggerWatchPartyEnded]);

  useEffect(() => {
    if (!inWatchParty || !watchPartyRoom?.roomId) return;
    const roomId = watchPartyRoom.roomId;
    const catchUpOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      void fetchWatchPartyRoom(roomId)
        .then((latestRoom) => {
          const targetRoom = latestRoom || watchPartyRoomRef.current;
          if (!targetRoom) return;
          if (targetRoom.status === 'ended') {
            handleTriggerWatchPartyEnded();
            return;
          }
          if (targetRoom.status === 'waiting') {
            setLocalPartyEpisodeOverride(null);
            setUserPaused(true);
            isVideoPlayingRef.current = false;
            currentTimeSecRef.current = 0;
            setCurrentTimeSec(0);
            return;
          }
          if (watchPartyRole === 'guest') {
            syncGuestToRoomState(targetRoom, true);
          } else {
            // Host handles episode finish or switch, but never seeks to incoming room timestamps
            const resolved = resolvePartyTimeline(targetRoom);
            if (resolved.isEnded) {
              handleTriggerWatchPartyEnded();
              return;
            }
            const switchedEp = Boolean(resolved.episode && resolved.episode.id !== episodeRef.current.id);
            if (switchedEp && resolved.episode) {
              setLocalPartyEpisodeOverride(resolved.episode);
              const liveTime = resolved.seekSeconds;
              currentTimeSecRef.current = liveTime;
              setCurrentTimeSec(liveTime);
              setSeekRequest({ time: liveTime, nonce: Date.now(), force: true });
            }
          }
        })
        .catch(() => {
          if (watchPartyRole === 'guest') {
            syncGuestToRoomState(watchPartyRoomRef.current, true);
          }
        });
    };
    document.addEventListener('visibilitychange', catchUpOnReturn);
    window.addEventListener('focus', catchUpOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', catchUpOnReturn);
      window.removeEventListener('focus', catchUpOnReturn);
    };
  }, [inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState, resolvePartyTimeline, handleTriggerWatchPartyEnded]);

  // Host periodic playback sync heartbeat every 2 seconds + pagehide/visibility persistence (never overwrites startedAt)
  useEffect(() => {
    if (!inWatchParty || watchPartyRole !== 'host' || isWaitingRoom || isPartyEndedStatus) return;
    const emitSync = () => {
      if (
        watchPartyRoomRef.current?.status === 'waiting' ||
        watchPartyRoomRef.current?.status === 'ended' ||
        partyEndedOverlayOpenRef.current
      )
        return;
      if (previewLockOpenRef.current || nextEpUnlockOpenRef.current) return;
      const liveTime = playerTimeGetterRef.current?.();
      const syncPos =
        typeof liveTime === 'number' && Number.isFinite(liveTime) && liveTime >= 0
          ? liveTime
          : currentTimeSecRef.current;
      currentTimeSecRef.current = syncPos;
      const playingNow = !userPausedRef.current;
      if (watchPartyRoomRef.current) {
        saveLocalWatchPartyPlaybackSnapshot(
          watchPartyRoomRef.current.roomId,
          watchPartyRoomRef.current.episodeId,
          syncPos,
          playingNow
        );
      }
      onSyncHostPlaybackRef.current?.({
        isPlaying: playingNow,
        currentTime: syncPos,
        basePosition: syncPos,
      });
    };
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        emitSync();
      }
    };
    const timer = window.setInterval(() => {
      if (!userPausedRef.current) {
        emitSync();
      }
    }, 5000);
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', emitSync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', emitSync);
    };
  }, [inWatchParty, watchPartyRole, isWaitingRoom, isPartyEndedStatus, episode.id]);

  const prevResetKeyRef = useRef<string>('');
  const resolvePartyTimelineRef = useRef(resolvePartyTimeline);
  useEffect(() => {
    resolvePartyTimelineRef.current = resolvePartyTimeline;
  }, [resolvePartyTimeline]);

  useEffect(() => {
    const resetKey = `${episode.id}:${episode.startTime ?? 0}:${watchPartyRoom?.roomId ?? ''}:${inWatchParty ? 1 : 0}`;
    const isFirstRun = prevResetKeyRef.current === '';
    if (!isFirstRun && resetKey === prevResetKeyRef.current) {
      return; // Room / Episode has not changed, do not reset playback or seek
    }
    prevResetKeyRef.current = resetKey;

    const activeRoom = watchPartyRoomRef.current;
    const initialPartyPaused =
      inWatchParty && activeRoom
        ? activeRoom.status === 'waiting' ||
          activeRoom.status === 'ended' ||
          !activeRoom.isPlaying
        : false;
    const episodeChapterStart =
      !stageIsDirectVideo &&
      typeof episode.startTime === 'number' &&
      Number.isFinite(episode.startTime)
        ? Math.max(0, Math.floor(episode.startTime))
        : 0;
    let initialPartyTime = episodeChapterStart;

    if (inWatchParty && activeRoom) {
      if (activeRoom.status === 'waiting') {
        initialPartyTime = 0;
      } else if (activeRoom.startedAt && activeRoom.startedAt > 0 && activeRoom.isPlaying) {
        const resolved = resolvePartyTimelineRef.current(activeRoom);
        initialPartyTime =
          resolved.episode && resolved.episode.id === episode.id
            ? resolved.seekSeconds
            : activeRoom.episodeId === episode.id &&
                typeof activeRoom.basePosition === 'number' &&
                Number.isFinite(activeRoom.basePosition)
              ? Math.max(0, activeRoom.basePosition)
              : 0;
      } else {
        initialPartyTime = computeWatchPartyLiveTime(activeRoom);
      }
    }

    isVideoPlayingRef.current = false;
    previewLockOpenRef.current = false;
    nextEpUnlockOpenRef.current = false;
    previewElapsedMsRef.current = 0;
    lastRemoteTimeUpdateRef.current = 0;
    episodeCompletedFiredRef.current = false;
    hasEndedRef.current = false;
    activeEpisodeWatchMsRef.current = 0;
    setPartyMovieFinished(false);
    setGuestLocalPaused(false);
    setNextEpUnlockOpen(false);
    setIsFitMode(!inWatchParty);
    setUserPaused(initialPartyPaused);
    if (!inWatchParty) {
      userPausedRef.current = false;
    }
    setTapFeedback(null);
    setVideoReloadNonce(0);
    setIsVideoStalledOver5s(false);
    setCurrentTimeSec(initialPartyTime);
    currentTimeSecRef.current = initialPartyTime;
    setDurationSec(0);
    if (!isFirstRun && (!inWatchParty || initialPartyTime > 0)) {
      setSeekRequest({ time: initialPartyTime, nonce: Date.now(), force: true });
    }
    return () => {
      if (tapFeedbackTimerRef.current !== null) {
        window.clearTimeout(tapFeedbackTimerRef.current);
        tapFeedbackTimerRef.current = null;
      }
    };
  }, [episode.id, episode.startTime, episode.seriesId, watchPartyRoom?.roomId, inWatchParty]);

  // 5-minute free preview timer & local fallback scrub clock (enforces ep.endTime slice & last-5s outro)
  useEffect(() => {
    const limitMs = PREVIEW_FREE_SECONDS * 1000;
    let lastTick = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (
        heroCoverVisibleRef.current ||
        document.visibilityState !== 'visible' ||
        !isVideoPlayingRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        partyMovieFinishedRef.current
      ) {
        return;
      }

      activeEpisodeWatchMsRef.current += delta;
      if (!effectiveArchiveLocked && activeEpisodeWatchMsRef.current >= 240_000) {
        markEpisodeFullyCompleted();
      }

      if (now - lastRemoteTimeUpdateRef.current > 1100) {
        setCurrentTimeSec((prev) => {
          const next = prev + delta / 1000;
          const clamped = effectiveArchiveLocked ? Math.min(PREVIEW_FREE_SECONDS, next) : next;
          currentTimeSecRef.current = clamped;
          return clamped;
        });
      }

      if (!effectiveArchiveLocked) return;
      previewElapsedMsRef.current += delta;
    }, 200);

    return () => window.clearInterval(interval);
  }, [episode.id, effectiveArchiveLocked, inWatchParty, watchPartyRole, markEpisodeFullyCompleted]);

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

  const userPausedRef = useRef(userPaused);

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  // Solo Watch Seconds Analytics Tracker (no mid-clip timer modal; Watch Party untouched)
  useEffect(() => {
    if (inWatchParty || watchPartyRoom) {
      return;
    }

    let lastTick = Date.now();
    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (
        heroCoverVisibleRef.current ||
        inWatchParty ||
        Boolean(watchPartyRoomRef.current) ||
        document.visibilityState !== 'visible' ||
        userPausedRef.current ||
        !isVideoPlayingRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        partyMovieFinishedRef.current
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
  }, [episode.id, inWatchParty, watchPartyRoom]);

  const handleStagePreviewLimitReached = useCallback(() => {}, []);

  const handleClose = () => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        unlock?: () => void;
      };
      orientation?.unlock?.();
    } catch {
      // Ignore unsupported orientation unlock
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onClose();
  };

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

  const effectiveDurationSec =
    !stageIsDirectVideo && episodeSliceEndSec > 0
      ? episodeSliceEndSec
      : durationSec > 0
        ? durationSec
        : inWatchParty &&
            typeof episode.totalDurationSeconds === 'number' &&
            episode.totalDurationSeconds > 0
          ? Math.max(episode.totalDurationSeconds, Math.ceil(currentTimeSec))
          : Math.max(1, Math.ceil(currentTimeSec));

  useEffect(() => {
    effectiveDurationSecRef.current = effectiveDurationSec;
  }, [effectiveDurationSec]);

  const sliceSpanSec = Math.max(1, effectiveDurationSec - episodeSliceStartSec);
  const displayElapsedSec = Math.min(sliceSpanSec, Math.max(0, currentTimeSec - episodeSliceStartSec));
  const scrubFillPct = Math.min(100, Math.max(0, (displayElapsedSec / sliceSpanSec) * 100));
  const previewGatePct: number | null = null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={episode.title}
      className={`fixed inset-0 w-screen h-[100dvh] bg-black overflow-hidden ${
        isExpandedFull ? 'z-[75]' : inWatchParty ? 'z-[60]' : 'z-50'
      }`}
    >
      {heroCoverVisible ? (
        <WatchPrePlayHeroCover
          episode={episode}
          episodes={sameSeriesEpisodes}
          seriesTitle={normalizeSeriesTitle(episode.series || episode.title)}
          onWatchNow={() => {
            setHeroCoverDismissed(true);
            setUserPaused(false);
          }}
          onOpenEpisodes={() => setSeriesDrawerOpen(true)}
          onBack={handleClose}
        />
      ) : (
        <div
          ref={playerContainerRef}
          className={
            inWatchParty
              ? 'fixed inset-0 w-screen h-[100dvh] bg-black overflow-hidden'
              : 'fixed inset-0 w-full min-h-screen h-[100dvh] bg-black overflow-hidden flex flex-col'
          }
        >
        {/* 1. Full-Screen Video Stage (True Edge-to-Edge in Watch Party) */}
        <div
          onPointerDown={revealTopOverlay}
          className={
            inWatchParty
              ? 'fixed inset-0 w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center z-0'
              : 'relative flex-1 w-full min-h-0 bg-black overflow-hidden flex items-center justify-center z-0'
          }
        >
          <WatchVideoStage
            episode={episode}
            fitMode={isFitMode}
            paused={
              userPaused ||
              (inWatchParty && watchPartyRole === 'guest' && guestLocalPaused) ||
              showUnifiedLobbyCard ||
              nextEpUnlockOpen ||
              partyMovieFinished ||
              partyEndedOverlayOpen ||
              isPartyEndedStatus
            }
            muted={effectiveMuted}
            playbackRate={1}
            resumePlaybackSignal={resumePlaybackSignal}
            manualReloadNonce={videoReloadNonce}
            isPreviewLocked={effectiveArchiveLocked}
            episodeSliceEndSec={!inWatchParty && !effectiveArchiveLocked ? episodeSliceEndSec : 0}
            previewReplayNonce={previewReplayNonce}
            seekRequest={seekRequest}
            watchParty16x9={false}
            inWatchParty={inWatchParty}
            isPaidCustomRoom={isPaidCustomRoom}
            watchPartyCustomVideoUrl={watchPartyRoom?.customVideoUrl}
            watchPartyYoutubeId={
              localPartyEpisodeOverride
                ? extractYouTubeId(episode.videoUrl || episode.youtubeUrl || '') || undefined
                : watchPartyRoom?.youtubeVideoId || watchPartyRoom?.youtubeId
            }
            watchPartyDailymotionId={
              localPartyEpisodeOverride
                ? getCleanDailymotionId(episode.videoUrl || episode.youtubeUrl || '') || undefined
                : watchPartyRoom?.dailymotionId || watchPartyRoom?.dmId
            }
            watchPartyCurrentTime={initialPartyLiveSec}
            playerTimeGetterRef={playerTimeGetterRef}
            onTimeUpdate={handleStageTimeUpdate}
            onPreviewLimitReached={handleStagePreviewLimitReached}
            onSliceEndReached={handleSliceBoundaryReached}
            onPlayingChange={handlePlayingChange}
            onNativePause={handleStageNativePause}
            onVideoEnded={handleVideoEnded}
            onStallStateChange={setIsVideoStalledOver5s}
            onFallbackNextEpisode={
              !isPaidCustomRoom &&
              (onNextEpisode || (inWatchParty && watchPartyRole === 'host' && onSwitchWatchPartyEpisode))
                ? handleStageFallbackNextEpisode
                : undefined
            }
            onAutoplayMutedFallback={handleAutoplayMutedFallback}
          />

          {/* Brand Watermark Overlay Alternating Upper-Left / Upper-Right Every 20s */}
          <BrandWatermarkOverlay topClassName="top-[max(6.4rem,calc(env(safe-area-inset-top)+5.9rem))]" />

          {/* Transparent Interactive Tap Shield Overlay <div> (routes clicks to play/pause across both R2 MP4 and YouTube embeds) */}
          {inWatchParty && watchPartyRole === 'guest' ? (
            <div
              onClick={handleTogglePlayPause}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="pointer-events-auto w-full h-full bg-transparent flex items-center justify-center"
            >
              {guestLocalPaused && !userPaused && !showUnifiedLobbyCard && !partyEndedOverlayOpen ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleGuestSyncToHostClick();
                  }}
                  className="px-4 py-2.5 rounded-full bg-[#090B16]/90 backdrop-blur-md border border-indigo-400/70 text-indigo-100 text-xs font-extrabold inline-flex items-center gap-2 shadow-[0_0_24px_rgba(99,102,241,0.45)] cursor-pointer active:scale-95 transition"
                >
                  <Play className="w-3.5 h-3.5 fill-current text-indigo-300" />
                  <span>Audio Paused · Tap to Sync to Host</span>
                </button>
              ) : userPaused && !showUnifiedLobbyCard && !nextEpUnlockOpen && !partyEndedOverlayOpen ? (
                <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-md border border-emerald-400/50 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-2 shadow-xl">
                  <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                  <span>Paused by Host · Synced with Host</span>
                </div>
              ) : null}
            </div>
          ) : (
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
              aria-label={userPaused ? 'Play episode' : 'Pause episode'}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="w-full h-full bg-transparent cursor-pointer flex items-center justify-center focus:outline-none"
            >
              {userPaused && !showUnifiedLobbyCard && !nextEpUnlockOpen ? (
                <span className="w-16 h-16 rounded-full bg-black/75 backdrop-blur-md border-2 border-[#E11D48] text-[#FDA4AF] flex items-center justify-center shadow-[0_0_28px_rgba(225,29,72,0.45)] transition-transform">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </span>
              ) : tapFeedback === 'play' ? (
                <span className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-[#E11D48]/80 text-[#FDA4AF] flex items-center justify-center shadow-[0_0_24px_rgba(225,29,72,0.35)] pointer-events-none">
                  <Pause className="w-6 h-6" />
                </span>
              ) : null}
            </div>
          )}

          {/* Single Unified Watch Party Lobby Screen (Room Code, Share, Live Viewers + Entry Gate OR Host Start CTA) */}
          {showUnifiedLobbyCard && watchPartyRoom && (() => {
            const currentUid = getWatchPartyClientUid();
            const displayedParticipants: WatchPartyParticipant[] =
              watchPartyParticipants.length > 0
                ? watchPartyParticipants
                : [
                    {
                      roomId: watchPartyRoom.roomId,
                      uid: watchPartyRoom.hostUid,
                      username: watchPartyRoom.hostName || 'Host',
                      role: 'host',
                      isReady: true,
                      lastSeenMs: Date.now(),
                    },
                  ];
            const joinedGuests = displayedParticipants.filter((p) => p.role !== 'host');
            const readyGuestsCount = joinedGuests.filter((p) => Boolean(p.isReady)).length;
            const joinedCount = Math.max(1, displayedParticipants.length || watchPartyViewerCount);
            const roomCapacity =
              watchPartyRoom.maxGuests ||
              (isPrivateLobby
                ? WATCH_PARTY_PRIVATE_CAPACITY
                : WATCH_PARTY_PUBLIC_CAPACITY);
            const myParticipant = displayedParticipants.find((p) => p.uid === currentUid);
            const isMyGuestReady = Boolean(myParticipant?.isReady);
            const getInitials = (name: string) =>
              (name || 'P')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || '')
                .join('') || 'P';

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="fixed inset-0 z-[25] bg-[#1A070D]/95 backdrop-blur-md flex items-center justify-center p-4 pt-16 sm:p-6 sm:pt-16 overflow-y-auto"
              >
                <div className="relative w-full max-w-sm rounded-3xl border border-[#5C1D2E]/50 bg-gradient-to-b from-[#260A13] to-[#1A070D] p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] space-y-4 text-center my-auto">
                  <div className="space-y-1.5 pt-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-400/15 border border-[#5C1D2E]/50 text-[10px] font-black uppercase tracking-widest text-[#FDA4AF]">
                      <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
                      <span>
                        {watchPartyRole === 'host'
                          ? 'Ready to Start'
                          : 'Waiting for Host to Start...'}
                      </span>
                    </span>
                    <h2 className="text-base sm:text-lg font-display font-extrabold text-white line-clamp-2 pt-0.5">
                      {formatEpisodeDisplayTitle(normalizeSeriesTitle(episode.series), episode.episodeLabel, episode.title)}
                    </h2>
                    {(() => {
                      const creatorHandleLabel = normalizeCreatorHandle(episode.creatorHandle);
                      const matchedCreator = findApprovedCreatorForContent(approvedCreators, {
                        creatorId: episode.creatorId,
                        creatorHandle: creatorHandleLabel,
                      });
                      const badgeText =
                        creatorHandleLabel ||
                        matchedCreator?.handle ||
                        matchedCreator?.displayName ||
                        '';
                      if (!badgeText) return null;
                      return (
                        <div className="pt-0.5">
                          {matchedCreator && onOpenCreatorProfile ? (
                            <button
                              type="button"
                              onClick={() => onOpenCreatorProfile(matchedCreator)}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 hover:border-[#E11D48]/70 text-[11px] font-semibold tracking-wide text-indigo-200 hover:text-[#FDA4AF] shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md cursor-pointer transition-colors"
                            >
                              Created by {badgeText}
                            </button>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                              Created by {badgeText}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    <p className="text-[11px] font-medium text-zinc-400">
                      {isPrivateLobby ? 'Private Screening Room' : 'Public Watch Party Room'} · Synced Playback
                    </p>
                  </div>

                  {/* Room Code & One-Tap Share Button */}
                  <div className="rounded-2xl bg-[#1A070D]/90 border border-[#5C1D2E]/50 p-3 flex items-center justify-between gap-2">
                    <div className="text-left min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Room Code
                      </p>
                      <p className="font-mono-num text-lg sm:text-xl font-black tracking-widest text-[#FDA4AF] truncate">
                        {watchPartyRoom.roomCode || watchPartyRoom.roomId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const codeToCopy = watchPartyRoom.roomCode || watchPartyRoom.roomId;
                        if (navigator.clipboard?.writeText) {
                          void navigator.clipboard.writeText(codeToCopy);
                        } else {
                          const el = document.createElement('textarea');
                          el.value = codeToCopy;
                          el.className = 'sr-only';
                          document.body.appendChild(el);
                          el.select();
                          document.execCommand('copy');
                          document.body.removeChild(el);
                        }
                        setInviteCopied(true);
                        onNotifyWatchParty?.(`Room code copied: ${codeToCopy}`, 'gold');
                        window.setTimeout(() => setInviteCopied(false), 2000);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl gold-gradient-bg text-[#FFFFFF] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:brightness-105 active:scale-95 transition"
                    >
                      {inviteCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-900" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{inviteCopied ? 'Copied!' : 'Copy Code'}</span>
                    </button>
                  </div>

                  {/* Live Joined Viewers Counter + Avatars + List */}
                  <div className="rounded-2xl bg-[#260A13]/85 border border-[#5C1D2E]/50 p-3 text-left space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>Joined Viewers</span>
                      </span>
                      <span className="font-mono-num text-[#FDA4AF]">
                        {joinedCount} / {roomCapacity}
                        {joinedGuests.length > 0 ? ` · ${readyGuestsCount}/${joinedGuests.length} Ready` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                      {displayedParticipants.map((participant) => {
                        const isHostParticipant = participant.role === 'host';
                        const isReady = isHostParticipant || Boolean(participant.isReady);
                        return (
                          <div
                            key={`avatar-${participant.uid}`}
                            title={`${participant.username} (${isHostParticipant ? 'Host' : isReady ? 'Ready' : 'Waiting'})`}
                            className="relative shrink-0"
                          >
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-black border-2 ${
                                isHostParticipant
                                  ? 'gold-gradient-bg text-[#FFFFFF] border-[#FDA4AF] shadow-[0_0_12px_rgba(225,29,72,0.45)]'
                                  : isReady
                                    ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/75'
                                    : 'bg-zinc-800 text-zinc-200 border-white/25'
                              }`}
                            >
                              {getInitials(participant.username)}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#240A12] flex items-center justify-center ${
                                isReady ? 'bg-emerald-400' : 'bg-[#E11D48]'
                              }`}
                            >
                              {isHostParticipant && <Crown className="w-2 h-2 text-[#240A12]" />}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                      {displayedParticipants.map((participant) => {
                        const isHostParticipant = participant.role === 'host';
                        const isReady = isHostParticipant || Boolean(participant.isReady);
                        return (
                          <div
                            key={participant.uid}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#1A070D]/90 border border-[#5C1D2E]/50 text-xs"
                          >
                            <span className="inline-flex items-center gap-2 font-bold text-white truncate min-w-0">
                              <span
                                className={`w-6 h-6 rounded-full text-[9px] font-black flex items-center justify-center shrink-0 ${
                                  isHostParticipant
                                    ? 'bg-[#E11D48] text-[#FFFFFF]'
                                    : 'bg-white/10 text-zinc-200'
                                }`}
                              >
                                {getInitials(participant.username)}
                              </span>
                              <span className="truncate">{participant.username}</span>
                              {participant.uid === currentUid && (
                                <span className="text-[9px] font-semibold text-zinc-400 shrink-0">(You)</span>
                              )}
                            </span>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 shrink-0 whitespace-nowrap ${
                                  isHostParticipant
                                    ? 'bg-[#E11D48]/20 text-[#FDA4AF] border border-[#5C1D2E]/50'
                                    : 'bg-white/10 text-zinc-300'
                                }`}
                              >
                                {isHostParticipant && <Crown className="w-2.5 h-2.5 text-[#E11D48] shrink-0" />}
                                <span>{isHostParticipant ? 'HOST' : 'Guest'}</span>
                              </span>

                              {!isHostParticipant && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 shrink-0 whitespace-nowrap border ${
                                    isReady
                                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                                      : 'bg-rose-500/15 text-rose-200 border-[#5C1D2E]/50'
                                  }`}
                                >
                                  {isReady ? <Check className="w-2.5 h-2.5 shrink-0" /> : null}
                                  <span>{isReady ? 'Ready' : 'Waiting'}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Host Start / Guest Ready Lobby Action (100% Ad-Free) */}
                  {watchPartyRole === 'host' ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={startingWatchParty}
                        onClick={() => void handleStartWatchPartyClick()}
                        className="w-full min-h-[52px] px-5 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(225,29,72,0.4)] active:scale-[0.98] disabled:opacity-60 cursor-pointer transition"
                      >
                        {startingWatchParty ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Starting for Everyone...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current shrink-0" />
                            <span>Start Party for Everyone</span>
                          </>
                        )}
                      </button>
                      <p className="text-[10px] text-zinc-400">
                        All joined viewers start together at 00:00 in real-time sync
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {onToggleWatchPartyReady && (
                        <button
                          type="button"
                          disabled={togglingReady}
                          onClick={async () => {
                            if (togglingReady) return;
                            setTogglingReady(true);
                            try {
                              await onToggleWatchPartyReady(!isMyGuestReady);
                            } finally {
                              setTogglingReady(false);
                            }
                          }}
                          className={`w-full min-h-[48px] px-5 rounded-2xl text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] disabled:opacity-60 ${
                            isMyGuestReady
                              ? 'bg-emerald-500/25 border-2 border-emerald-400/70 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                              : 'gold-gradient-bg text-[#FFFFFF] shadow-[0_8px_24px_rgba(225,29,72,0.45)] hover:brightness-105'
                          }`}
                        >
                          {togglingReady ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : isMyGuestReady ? (
                            <Check className="w-4 h-4 stroke-[3]" />
                          ) : null}
                          <span>
                            {isMyGuestReady ? 'Ready ✓ (Tap to Unready)' : "I'm Ready"}
                          </span>
                        </button>
                      )}

                      <div className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-[#5C1D2E]/50 text-[#FDA4AF] text-xs font-bold inline-flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-300 shrink-0" />
                        <span>Waiting for Host to Start...</span>
                      </div>

                      <p className="text-[10px] text-zinc-400 font-medium">
                        Playback is synced — everyone begins at 00:00 when Host starts
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Mobile Safari/Chrome Autoplay Unblock: Prominent 'Tap to Unmute' Pill (Solo & Watch Party) */}
          {((inWatchParty && effectiveMuted) || (!inWatchParty && partyTapToUnmute)) &&
            !showUnifiedLobbyCard &&
            !nextEpUnlockOpen &&
            !partyMovieFinished &&
            !partyEndedOverlayOpen && (
            <div className="pointer-events-none absolute inset-0 z-[26] flex items-center justify-center px-4 bg-transparent">
              <button
                type="button"
                onClick={handleUnmuteFromOverlay}
                aria-label="Tap to unmute audio"
                className="pointer-events-auto px-5 py-2.5 rounded-full bg-black/85 backdrop-blur-md border border-[#E11D48]/80 text-[#FDA4AF] text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-[0_8px_32px_rgba(0,0,0,0.85)] hover:brightness-110 active:scale-95 cursor-pointer focus:outline-none transition animate-pulse"
              >
                <Volume2 className="w-4 h-4 text-[#E11D48]" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* 2. Floating Transparent Header (Watch Party & Solo: Back, Room Code, Live Participants, Fill/Fit, Fullscreen, Mute) */}
          {(inWatchParty || !showUnifiedLobbyCard) && (
            <header
              onPointerDown={revealTopOverlay}
              className={`absolute inset-x-0 top-0 z-30 pt-[max(0.5rem,env(safe-area-inset-top))] transition-all duration-300 px-2.5 sm:px-4 pb-6 ${
                inWatchParty
                  ? 'bg-gradient-to-b from-black/65 via-black/20 to-transparent'
                  : 'bg-gradient-to-b from-black/75 via-black/35 to-transparent'
              } ${
                topOverlayVisible
                  ? 'opacity-100 translate-y-0 pointer-events-none'
                  : 'opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <div
                className={`w-full px-0.5 py-0.5 flex items-center justify-between gap-1.5 ${
                  topOverlayVisible ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                {/* Left: Back Button + Room Code & Live Viewer Count (or Solo Title) */}
                <div className="min-w-0 flex-1 flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={inWatchParty && onLeaveWatchParty ? onLeaveWatchParty : handleClose}
                    aria-label={inWatchParty ? 'Leave watch party' : 'Back to catalog'}
                    className={`rounded-full backdrop-blur-md border flex items-center justify-center text-white hover:border-[#E11D48] cursor-pointer shrink-0 transition ${
                      inWatchParty
                        ? 'h-8 w-8 bg-black/40 hover:bg-black/60 border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.45)]'
                        : 'h-9 w-9 bg-black/55 border-white/20'
                    }`}
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {inWatchParty && watchPartyRoom ? (() => {
                    const liveJoinedParticipants: WatchPartyParticipant[] =
                      watchPartyParticipants.length > 0
                        ? watchPartyParticipants
                        : [
                            {
                              roomId: watchPartyRoom.roomId,
                              uid: watchPartyRoom.hostUid,
                              username: watchPartyRoom.hostName || 'Host',
                              role: 'host',
                              isReady: true,
                              lastSeenMs: Date.now(),
                            },
                          ];
                    const liveJoinedCount = Math.max(
                      1,
                      watchPartyParticipants.length || watchPartyViewerCount
                    );
                    return (
                      <div className="relative min-w-0 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const codeToCopy = watchPartyRoom.roomCode || watchPartyRoom.roomId;
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard.writeText(codeToCopy);
                            } else {
                              const el = document.createElement('textarea');
                              el.value = codeToCopy;
                              el.className = 'sr-only';
                              document.body.appendChild(el);
                              el.select();
                              document.execCommand('copy');
                              document.body.removeChild(el);
                            }
                            setInviteCopied(true);
                            onNotifyWatchParty?.(`Room code copied: ${codeToCopy}`, 'gold');
                            window.setTimeout(() => setInviteCopied(false), 2000);
                          }}
                          aria-label={`Copy room code ${watchPartyRoom.roomCode || watchPartyRoom.roomId}`}
                          title="Tap to copy room code"
                          className="h-8 px-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/20 hover:border-[#E11D48]/70 shadow-[0_2px_10px_rgba(0,0,0,0.45)] inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition"
                        >
                          <Radio className="w-2.5 h-2.5 text-emerald-400 animate-pulse shrink-0" />
                          <span className="font-mono-num text-[10.5px] font-black text-white">
                            {inviteCopied ? 'Copied!' : watchPartyRoom.roomCode || watchPartyRoom.roomId}
                          </span>
                          {inviteCopied ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="w-2.5 h-2.5 text-white/75 shrink-0" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setTopParticipantsOpen((prev) => !prev)}
                          aria-expanded={topParticipantsOpen}
                          aria-label={`${liveJoinedCount} Joined — view participants`}
                          className="h-8 px-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/20 hover:border-[#E11D48]/70 shadow-[0_2px_10px_rgba(0,0,0,0.45)] font-mono-num text-[10.5px] font-bold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition"
                        >
                          <Users className="w-3 h-3 text-[#FDA4AF] shrink-0" />
                          <span>{liveJoinedCount} Joined</span>
                        </button>

                        {topParticipantsOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute left-0 top-10 z-50 w-60 rounded-2xl border border-white/20 bg-black/80 backdrop-blur-xl p-2.5 shadow-[0_16px_44px_rgba(0,0,0,0.9)] space-y-1.5"
                          >
                            <div className="flex items-center justify-between px-1 pb-1 border-b border-[#5C1D2E]/50">
                              <span className="text-[10px] font-black uppercase tracking-wider text-[#FDA4AF]">
                                Live Participants ({liveJoinedCount}/{watchPartyRoom.maxGuests || (isPrivateLobby ? WATCH_PARTY_PRIVATE_CAPACITY : WATCH_PARTY_PUBLIC_CAPACITY)})
                              </span>
                            </div>
                            <div className="max-h-44 overflow-y-auto space-y-1">
                              {liveJoinedParticipants.map((p) => (
                                <div
                                  key={`top-part-${p.uid}`}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-[#260A13]/85 border border-[#5C1D2E]/50 text-[11px]"
                                >
                                  <span className="truncate font-bold text-white">
                                    {p.username}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase shrink-0 whitespace-nowrap ${
                                      p.role === 'host'
                                        ? 'bg-[#E11D48]/20 text-[#FDA4AF]'
                                        : p.isReady
                                          ? 'bg-emerald-500/20 text-emerald-200'
                                          : 'bg-white/10 text-zinc-300'
                                    }`}
                                  >
                                    {p.role === 'host' ? 'HOST' : p.isReady ? 'Ready' : 'Joined'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="min-w-0 flex-1 flex flex-col items-start gap-0.5">
                      <h1 className="w-full min-w-0 text-[11px] sm:text-xs font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate">
                        {formatEpisodeDisplayTitle(normalizeSeriesTitle(episode.series), episode.episodeLabel, episode.title)}
                      </h1>
                      {(() => {
                        const creatorHandleLabel = normalizeCreatorHandle(episode.creatorHandle);
                        const matchedCreator = findApprovedCreatorForContent(approvedCreators, {
                          creatorId: episode.creatorId,
                          creatorHandle: creatorHandleLabel,
                        });
                        const badgeText =
                          creatorHandleLabel ||
                          matchedCreator?.handle ||
                          matchedCreator?.displayName ||
                          '';
                        if (!badgeText) return null;
                        return matchedCreator && onOpenCreatorProfile ? (
                          <button
                            type="button"
                            onClick={() => onOpenCreatorProfile(matchedCreator)}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 hover:border-[#E11D48]/70 text-[10px] sm:text-[11px] font-semibold tracking-wide text-indigo-200 hover:text-[#FDA4AF] shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md cursor-pointer transition-colors"
                          >
                            Created by {badgeText}
                          </button>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[10px] sm:text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                            Created by {badgeText}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Right Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  {inWatchParty && watchPartyRoom ? (
                    <>
                      {watchPartyRole === 'host' && onSwitchWatchPartyEpisode && !isPaidCustomRoom && (
                        <button
                          type="button"
                          onClick={() => setPartySwitcherOpen(true)}
                          aria-label="Switch Episode"
                          title="Switch Episode"
                          className="h-8 w-8 sm:w-auto sm:px-2.5 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/20 text-white text-[10.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 whitespace-nowrap shadow-[0_2px_10px_rgba(0,0,0,0.45)] transition"
                        >
                          <Tv className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                          <span className="hidden sm:inline">Episodes</span>
                        </button>
                      )}

                      {watchPartyRole === 'host' && onEndWatchParty && (
                        <button
                          type="button"
                          onClick={() => void onEndWatchParty()}
                          aria-label="End Party"
                          title="End Party for Everyone"
                          className="h-8 px-2.5 rounded-full bg-rose-600/35 hover:bg-rose-600/55 backdrop-blur-md border border-[#E11D48]/65 text-white text-[10.5px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_2px_10px_rgba(0,0,0,0.45)] transition"
                        >
                          <Power className="w-3 h-3 text-rose-200 shrink-0" />
                          <span>End Party</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsFitMode((prev) => !prev)}
                        aria-pressed={isFitMode}
                        aria-label={isFitMode ? 'Fit mode — tap for Fill' : 'Fill mode — tap for Fit'}
                        title={isFitMode ? 'Fit — tap for Fill' : 'Fill — tap for Fit'}
                        className={`h-8 px-2 rounded-full backdrop-blur-md border text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_2px_10px_rgba(0,0,0,0.45)] transition cursor-pointer ${
                          isFitMode
                            ? 'border-[#E11D48] bg-black/50 text-rose-200'
                            : 'border-white/20 bg-black/40 hover:bg-black/60 text-white hover:border-[#E11D48]/60'
                        }`}
                      >
                        {isFitMode ? (
                          <Scan className="w-3 h-3 text-[#FDA4AF] shrink-0" />
                        ) : (
                          <ZoomIn className="w-3 h-3 text-[#FDA4AF] shrink-0" />
                        )}
                        <span className="hidden xs:inline">{isFitMode ? 'Fit' : 'Fill'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleBrowserFullscreen}
                        aria-label="Toggle Fullscreen"
                        title="Toggle Fullscreen"
                        className="h-8 w-8 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/20 text-white flex items-center justify-center hover:border-[#E11D48] cursor-pointer shrink-0 shadow-[0_2px_10px_rgba(0,0,0,0.45)] transition"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-white" />
                      </button>

                      <button
                        type="button"
                        onClick={handleWatchPartyToggleMute}
                        aria-pressed={!effectiveMuted}
                        aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
                        className={`h-8 w-8 rounded-full backdrop-blur-md border flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.45)] transition cursor-pointer shrink-0 ${
                          effectiveMuted
                            ? 'border-white/20 bg-black/40 hover:bg-black/60 text-zinc-200 hover:text-white'
                            : 'border-[#E11D48]/65 bg-black/45 text-[#FDA4AF]'
                        }`}
                      >
                        {effectiveMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#FDA4AF]" />
                        )}
                      </button>
                    </>
                  ) : (
                    <>
                      {onOpenWatchPartyLobby && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenWatchPartyLobby(episode);
                          }}
                          aria-label="Open Watch Party"
                          className="h-7 px-2 rounded-full bg-gradient-to-r from-[#241A07]/95 to-black/85 border border-[#E11D48]/70 text-[#FDA4AF] text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[#E11D48] cursor-pointer transition"
                        >
                          <Users className="w-3 h-3 text-[#E11D48]" />
                          <span>Party</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsFitMode((prev) => !prev);
                        }}
                        aria-pressed={isFitMode}
                        aria-label={isFitMode ? 'Fit mode — tap for Fill' : 'Fill mode — tap for Fit'}
                        title={isFitMode ? 'Fit — tap for Fill' : 'Fill — tap for Fit'}
                        className={`h-7 px-2 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                          isFitMode
                            ? 'border-[#E11D48] bg-[#241A07]/90 text-[#FDA4AF]'
                            : 'border-white/20 bg-black/50 text-[#FDA4AF] hover:border-[#E11D48]/60'
                        }`}
                      >
                        {isFitMode ? (
                          <Scan className="w-3 h-3 text-[#E11D48]" />
                        ) : (
                          <ZoomIn className="w-3 h-3 text-[#E11D48]" />
                        )}
                        <span>{isFitMode ? 'Fit' : 'Fill'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleBrowserFullscreen();
                        }}
                        aria-label="Toggle Fullscreen"
                        title="Toggle Fullscreen"
                        className="h-7 w-7 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-[#FDA4AF] flex items-center justify-center hover:border-[#E11D48] cursor-pointer shrink-0 transition"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-[#E11D48]" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleMute();
                        }}
                        aria-pressed={!effectiveMuted}
                        aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
                        className={`h-7 w-7 rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 ${
                          effectiveMuted
                            ? 'border-white/20 bg-black/50 text-zinc-300 hover:text-white'
                            : 'border-[#E11D48]/60 bg-black/50 text-[#FDA4AF]'
                        }`}
                      >
                        {effectiveMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#E11D48]" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>
          )}

          {/* Persistent Tournament Progress Bar (Solo Watch Only — removed in Watch Party Lobbies) */}
          {!inWatchParty && (
            <div
              className={`pointer-events-none absolute inset-x-3 z-25 flex justify-center transition-all duration-300 ${
                topOverlayVisible || showUnifiedLobbyCard
                  ? 'top-[max(3.35rem,calc(env(safe-area-inset-top)+3.05rem))]'
                  : 'top-[max(0.6rem,env(safe-area-inset-top))]'
              }`}
            >
              <TournamentProgressBar
                weeklyCoins={playerWeeklyCoins}
                threshold={safeThreshold}
              />
            </div>
          )}

          {/* Floating Gold Coin Pot (+300) restricted strictly to Series Episode Watch Page (removed from Watch Party Lobby Rooms) */}
          {!inWatchParty && !watchPartyRoom && (
            <>
              <div
                className={`pointer-events-none absolute right-2.5 bottom-16 z-20 flex flex-col items-center gap-3 px-1.5 py-2.5 transition-opacity duration-200 ${CINEMA_TOOLBAR_GLASS_CLASS} ${
                  seriesDrawerOpen ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <PlaybackCoinPot
                  isPlaying={!userPaused && !nextEpUnlockOpen && !partyEndedOverlayOpen && !heroCoverVisible}
                  rewardAmount={300}
                  playbackTimeSec={currentTimeSec}
                  onClaimCoins={onClaimGiftBoxCoins}
                />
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
                    ? 'bottom-[calc(48dvh+0.75rem)] sm:bottom-[4.625rem] z-[80]'
                    : 'bottom-[4.625rem] z-20'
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
            </>
          )}

          {/* Watch Party Interactive Series Drawer Toggle Button intentionally hidden in Lobby Room */}

          {isVideoStalledOver5s && (
            <div className="pointer-events-none absolute top-[max(3.25rem,calc(env(safe-area-inset-top)+2.9rem))] right-3 z-30">
              <button
                type="button"
                onClick={() => {
                  setIsVideoStalledOver5s(false);
                  setVideoReloadNonce((prev) => prev + 1);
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

          {/* Episode Finish -> Congratulations! (+1,000 / AD Double Rewards x2 +2000) for Solo & Watch Party Library */}
          {(!inWatchParty || !isPaidCustomRoom) && (
            <DoubleRewardModal
              open={!inWatchParty && nextEpUnlockOpen}
              baseCoins={potReward}
              baseClaimLabel="Claim +1000 & Continue"
              sponsorUrl={episode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
              episodeTitle={formatEpisodeDisplayTitle(
                normalizeSeriesTitle(episode.series),
                episode.episodeLabel,
                episode.title
              )}
              onStartSponsorReward={inWatchParty ? undefined : onStartSponsorReward}
              onClaimDouble={async () => {
                if (!inWatchParty && resolvedNextEpisode && onUnlockArchiveMovieWithAd) {
                  const nextTitle = formatEpisodeDisplayTitle(
                    resolvedNextEpisode.series,
                    resolvedNextEpisode.episodeLabel,
                    resolvedNextEpisode.title
                  );
                  if (!unlockedSet.has(resolvedNextEpisode.id)) {
                    await onUnlockArchiveMovieWithAd(resolvedNextEpisode.id, nextTitle);
                  }
                  if (
                    resolvedNextEpisode.archiveIdentifier &&
                    resolvedNextEpisode.archiveIdentifier !== resolvedNextEpisode.id &&
                    !unlockedSet.has(resolvedNextEpisode.archiveIdentifier)
                  ) {
                    await onUnlockArchiveMovieWithAd(
                      resolvedNextEpisode.archiveIdentifier,
                      nextTitle
                    );
                  }
                }
                const doubledAmount = potReward * 2;
                await onAwardRef.current(episodeRef.current, doubledAmount);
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
                setPartyMovieFinished(false);
                if (inWatchParty) {
                  const nextWpEp = wpNextEpisodeAfterRewardRef.current;
                  wpNextEpisodeAfterRewardRef.current = null;
                  if (nextWpEp) {
                    const nowMs = Date.now();
                    setUserPaused(false);
                    userPausedRef.current = false;
                    isVideoPlayingRef.current = true;
                    if (watchPartyRole === 'host') {
                      const roomId = watchPartyRoomRef.current?.roomId;
                      if (roomId && durationSec >= 10) {
                        void updateWatchPartyEpisodeDuration(roomId, episode.id, durationSec);
                      }
                      if (onSwitchWatchPartyEpisode) {
                        void handleHostRequestSwitchEpisode(nextWpEp);
                      } else {
                        setLocalPartyEpisodeOverride(nextWpEp);
                        currentTimeSecRef.current = 0;
                        setCurrentTimeSec(0);
                        setSeekRequest({ time: 0, nonce: nowMs, force: true });
                      }
                    } else {
                      setLocalPartyEpisodeOverride(nextWpEp);
                      replayIgnoreUntilRef.current = nowMs + 1500;
                      setCurrentTimeSec(0);
                      currentTimeSecRef.current = 0;
                      setSeekRequest({ time: 0, nonce: nowMs, force: true });
                    }
                  } else {
                    handleTriggerWatchPartyEnded();
                  }
                  return;
                }
                setUserPaused(false);
                userPausedRef.current = false;
                isVideoPlayingRef.current = true;
                if (resolvedNextEpisode && (onSelectEpisode || onNextEpisode)) {
                  if (onSelectEpisode) {
                    onSelectEpisode(resolvedNextEpisode);
                  } else if (onNextEpisode) {
                    onNextEpisode(undefined, resolvedNextEpisode);
                  }
                } else {
                  replayIgnoreUntilRef.current = Date.now() + 2000;
                  currentTimeSecRef.current = episodeSliceStartSec;
                  setCurrentTimeSec(episodeSliceStartSec);
                  setSeekRequest({ time: episodeSliceStartSec, nonce: Date.now(), force: true });
                }
              }}
              onClaimBase={async () => {
                if (!inWatchParty && resolvedNextEpisode && onUnlockArchiveMovieWithAd) {
                  const nextTitle = formatEpisodeDisplayTitle(
                    resolvedNextEpisode.series,
                    resolvedNextEpisode.episodeLabel,
                    resolvedNextEpisode.title
                  );
                  if (!unlockedSet.has(resolvedNextEpisode.id)) {
                    await onUnlockArchiveMovieWithAd(resolvedNextEpisode.id, nextTitle);
                  }
                  if (
                    resolvedNextEpisode.archiveIdentifier &&
                    resolvedNextEpisode.archiveIdentifier !== resolvedNextEpisode.id &&
                    !unlockedSet.has(resolvedNextEpisode.archiveIdentifier)
                  ) {
                    await onUnlockArchiveMovieWithAd(
                      resolvedNextEpisode.archiveIdentifier,
                      nextTitle
                    );
                  }
                }
                await onAwardRef.current(episodeRef.current, potReward);
                const burstId = Date.now();
                setFlyingBurst({ id: burstId, amount: potReward });
                window.setTimeout(() => {
                  setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
                }, 1250);
                nextEpUnlockOpenRef.current = false;
                hasEndedRef.current = false;
                setNextEpUnlockOpen(false);
                setPartyMovieFinished(false);
                if (inWatchParty) {
                  const nextWpEp = wpNextEpisodeAfterRewardRef.current;
                  wpNextEpisodeAfterRewardRef.current = null;
                  if (nextWpEp) {
                    const nowMs = Date.now();
                    setUserPaused(false);
                    userPausedRef.current = false;
                    isVideoPlayingRef.current = true;
                    if (watchPartyRole === 'host') {
                      const roomId = watchPartyRoomRef.current?.roomId;
                      if (roomId && durationSec >= 10) {
                        void updateWatchPartyEpisodeDuration(roomId, episode.id, durationSec);
                      }
                      if (onSwitchWatchPartyEpisode) {
                        void handleHostRequestSwitchEpisode(nextWpEp);
                      } else {
                        setLocalPartyEpisodeOverride(nextWpEp);
                        currentTimeSecRef.current = 0;
                        setCurrentTimeSec(0);
                        setSeekRequest({ time: 0, nonce: nowMs, force: true });
                      }
                    } else {
                      setLocalPartyEpisodeOverride(nextWpEp);
                      replayIgnoreUntilRef.current = nowMs + 1500;
                      setCurrentTimeSec(0);
                      currentTimeSecRef.current = 0;
                      setSeekRequest({ time: 0, nonce: nowMs, force: true });
                    }
                  } else {
                    handleTriggerWatchPartyEnded();
                  }
                  return;
                }
                setUserPaused(false);
                userPausedRef.current = false;
                isVideoPlayingRef.current = true;
                if (resolvedNextEpisode && (onSelectEpisode || onNextEpisode)) {
                  if (onSelectEpisode) {
                    onSelectEpisode(resolvedNextEpisode);
                  } else if (onNextEpisode) {
                    onNextEpisode(undefined, resolvedNextEpisode);
                  }
                } else {
                  replayIgnoreUntilRef.current = Date.now() + 2000;
                  currentTimeSecRef.current = episodeSliceStartSec;
                  setCurrentTimeSec(episodeSliceStartSec);
                  setSeekRequest({ time: episodeSliceStartSec, nonce: Date.now(), force: true });
                }
              }}
            />
          )}

          {/* Active Watch Party Full-Screen Overlay: 5s Floating Chat Bubbles, Right-Side Reactions & Compact Translucent Input */}
          {inWatchParty && watchPartyRoom && !showUnifiedLobbyCard && !partyEndedOverlayOpen && (
            <WatchPartyOverlay
              room={watchPartyRoom}
              role={watchPartyRole}
              username={watchPartyUsername}
              episodes={episodes}
              episodeSwitcherOpen={partySwitcherOpen}
              onCloseEpisodeSwitcher={() => setPartySwitcherOpen(false)}
              onRequestSwitchEpisode={handleHostRequestSwitchEpisode}
              onNotify={onNotifyWatchParty}
            />
          )}

          {/* Active Watch Party Transparent Floating Timeline Scrubber (Host) + Next & Guest Sync to Host Controls */}
          {inWatchParty &&
            watchPartyRoom &&
            !showUnifiedLobbyCard &&
            !isWaitingRoom &&
            !partyEndedOverlayOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-none absolute inset-x-0 bottom-[max(3.75rem,calc(env(safe-area-inset-bottom)+3.4rem))] z-30 px-2.5 sm:px-4"
              >
                <div className="pointer-events-auto w-full flex items-center gap-2.5 bg-transparent">
                  {watchPartyRole === 'host' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        aria-label={userPaused ? 'Play Watch Party video' : 'Pause Watch Party video'}
                        className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-[0_2px_10px_rgba(0,0,0,0.45)] active:scale-95 transition"
                      >
                        {userPaused ? (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <div className="group/wpscrub relative flex-1 flex items-center h-6 touch-none">
                        <div className="pointer-events-none relative w-full h-1.5 group-hover/wpscrub:h-2 rounded-full bg-white/25 overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.55)] transition-all duration-150">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#E11D48] shadow-[0_0_10px_rgba(225,29,72,0.85)] transition-[width] duration-150 ease-linear"
                            style={{ width: `${scrubFillPct}%` }}
                          />
                        </div>
                        <input
                          type="range"
                          aria-label="Seek Watch Party playback"
                          min={0}
                          max={Math.max(1, effectiveDurationSec)}
                          step={1}
                          value={Math.min(
                            Math.max(1, effectiveDurationSec),
                            Math.max(0, Math.floor(currentTimeSec))
                          )}
                          onChange={(e) => handleScrubSeek(Number(e.target.value))}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border border-[#E11D48] shadow-[0_0_10px_rgba(225,29,72,0.95)] transition-all duration-150"
                          style={{ left: `${scrubFillPct}%` }}
                        />
                      </div>

                      <span className="font-mono-num text-[10.5px] sm:text-[11px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] tabular-nums shrink-0">
                        {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                      </span>

                      <button
                        type="button"
                        onClick={handleHostNextButtonClick}
                        aria-label={watchPartyQueueNextEpisode ? 'Play next episode' : 'Next'}
                        className="h-8 px-2.5 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/25 text-white text-[10.5px] sm:text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_2px_10px_rgba(0,0,0,0.45)] cursor-pointer active:scale-95 transition"
                      >
                        <span>Next</span>
                        <SkipForward className="w-3 h-3 fill-current shrink-0" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="relative flex-1 flex items-center h-1.5 rounded-full bg-white/25 overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.55)]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#E11D48] transition-[width] duration-150 ease-linear"
                          style={{ width: `${scrubFillPct}%` }}
                        />
                      </div>

                      <span className="font-mono-num text-[10.5px] sm:text-[11px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] tabular-nums shrink-0">
                        {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                      </span>

                      <button
                        type="button"
                        disabled={syncingGuest}
                        onClick={() => void handleGuestSyncToHostClick()}
                        className="h-8 px-2.5 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/25 text-white text-[10.5px] sm:text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_2px_10px_rgba(0,0,0,0.45)] cursor-pointer active:scale-95 disabled:opacity-60 transition"
                      >
                        <RefreshCw
                          className={`w-3 h-3 shrink-0 ${syncingGuest ? 'animate-spin' : ''}`}
                        />
                        <span>{syncingGuest ? 'Syncing...' : 'Sync to Host'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

          {/* Indigo & Black Watch Party Ended Overlay */}
          {inWatchParty && partyEndedOverlayOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Watch Party has ended"
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="relative w-full max-w-sm rounded-3xl bg-[#090A14] border border-indigo-500/60 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.95),0_0_50px_rgba(99,102,241,0.35)] ring-1 ring-inset ring-indigo-400/15 flex flex-col items-center text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-orange-600 flex items-center justify-center text-white shadow-[0_0_24px_rgba(99,102,241,0.55)]">
                  <Sparkles className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-200 border border-indigo-400/45">
                    Room Finished
                  </span>
                  <h3 className="text-lg sm:text-xl font-display font-extrabold text-white leading-snug">
                    Watch Party has ended
                  </h3>
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {sanitizeVideoTitle(episode.title)}
                  </p>
                  <p className="font-mono-num text-xs font-extrabold text-indigo-300 pt-1">
                    Closing room in {guestEndCountdownSec}s...
                  </p>
                </div>

                <div className="flex flex-col w-full gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveWatchPartyRef.current?.();
                      onOpenWatchPartyLobby?.(episode, { tab: 'create' });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-rose-600 to-indigo-500 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(99,102,241,0.45)] cursor-pointer transition"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Create New Lobby</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (onLeaveWatchPartyRef.current) {
                        onLeaveWatchPartyRef.current();
                      } else {
                        handleClose();
                      }
                    }}
                    className="w-full min-h-[44px] px-4 rounded-2xl border border-indigo-500/35 bg-white/[0.04] hover:bg-white/[0.09] text-indigo-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>Back to Home</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. Solo Watch: Cinema Bottom Vignette, Series Metadata & Slim Playback Bar */}
          {!inWatchParty && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="cinema-bottom-vignette absolute inset-x-0 bottom-0 z-30 pt-14 pb-[max(0.65rem,env(safe-area-inset-bottom))] px-3 sm:px-5"
            >
              <CinemaEpisodeMetadata
                seriesTitle={normalizeSeriesTitle(episode.series || episode.title)}
                episodeLabel={episode.episodeLabel}
                category={episode.category}
              />
              <div className="w-full max-w-2xl mx-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTogglePlayPause(e);
                  }}
                  aria-label={userPaused ? 'Play episode' : 'Pause episode'}
                  className="w-7 h-7 rounded-full bg-black/75 border border-[#E11D48]/60 text-[#FDA4AF] flex items-center justify-center shrink-0 cursor-pointer hover:border-[#E11D48] transition"
                >
                  {userPaused ? (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>

                <div className="group/scrub relative flex-1 flex items-center h-6 touch-none">
                  <div className="pointer-events-none relative w-full h-1 group-hover/scrub:h-2 group-active/scrub:h-2 rounded-full bg-white/15 overflow-hidden transition-all duration-150">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#E11D48] shadow-[0_0_10px_rgba(225,29,72,0.75)] transition-[width] duration-150 ease-linear"
                      style={{ width: `${scrubFillPct}%` }}
                    />
                    {!isPrivateLobby && previewGatePct !== null && (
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
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 group-hover/scrub:w-3.5 group-hover/scrub:h-3.5 group-active/scrub:w-3.5 group-active/scrub:h-3.5 rounded-full bg-[#FDA4AF] border border-[#FFFFFF] shadow-[0_0_10px_rgba(225,29,72,0.95)] transition-all duration-150"
                    style={{ left: `${scrubFillPct}%` }}
                  />
                </div>

                <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-zinc-200 tabular-nums shrink-0">
                  {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Ad Banner cleanly contained outside Watch Party rooms */}
        {!inWatchParty && (
          <div
            aria-label="Sponsored banner"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full h-[52px] min-h-[52px] max-h-[52px] shrink-0 border-t border-[#5C1D2E]/50 flex items-center justify-center z-20 overflow-hidden pb-[env(safe-area-inset-bottom,0px)] bg-[#0D0B0E]"
          >
            <BottomAdBanner embeddedHtml={embeddedAdHtml} />
          </div>
        )}
      </div>
      )}

      {/* Slide-Up Dark-Indigo Series Episode Grid Drawer */}
      <SeriesEpisodeGridDrawer
        open={seriesDrawerOpen}
        seriesTitle={normalizeSeriesTitle(
          watchPartyRoom?.seriesTitle || episode.series || episode.title
        )}
        episodes={sameSeriesEpisodes}
        activeEpisodeId={episode.id}
        activeIndex={activeSeriesIndex}
        onSelectEpisode={(selectedEp) => {
          setSeriesDrawerOpen(false);
          if (inWatchParty && watchPartyRoom) {
            if (watchPartyRole === 'host' && onSwitchWatchPartyEpisode) {
              setPartyMovieFinished(false);
              void handleHostRequestSwitchEpisode(selectedEp);
            } else {
              onNotifyWatchParty?.(
                'Only the Host can switch episodes in Watch Party.',
                'neutral'
              );
            }
            return;
          }
          setHeroCoverDismissed(true);
          setUserPaused(false);
          if (onSelectEpisode) {
            onSelectEpisode(selectedEp);
          } else {
            onNextEpisode?.(undefined, selectedEp);
          }
        }}
        onClose={() => setSeriesDrawerOpen(false)}
      />

      {resolvedNextEpisode &&
        resolvedNextEpisode.id !== episode.id &&
        (() => {
          const nextRaw = sanitizeMediaUrl(
            (resolvedNextEpisode.videoUrl || resolvedNextEpisode.youtubeUrl || '').trim()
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
              key={`ep-preload-${resolvedNextEpisode.id}`}
              src={nextRaw}
              preload="metadata"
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
};
