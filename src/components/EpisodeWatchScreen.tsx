import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Coins,
  Copy,
  Crown,
  ExternalLink,
  Film,
  Loader2,
  Lock,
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
  Unlock,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
  Maximize2,
} from 'lucide-react';
import { buildYouTubeNoCookieEmbedUrl } from '../../api/_dramaFeedCore';
import {
  COIN_POT_BASE_REWARD,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_SPONSOR_URL,
  MONETAG_AD_URL,
  WATCH_PARTY_COINS_MULTIPLIER,
  WATCH_PARTY_ENTRY_AD_SECONDS,
  WATCH_PARTY_ENTRY_COIN_COST,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  extractYouTubeId,
  getCanonicalVideoKey,
  getCleanDailymotionId,
  getEpisodeSeriesId,
  isValidDailymotionId,
  normalizeCreatorHandle,
  resolveVideoSource,
  sanitizeMediaUrl,
  sanitizePosterUrl,
} from '../constants';
import {
  computeWatchPartyLiveTime,
  fetchWatchPartyRoom,
  getLocalWatchPartyPlaybackSnapshot,
  getWatchPartyClientUid,
  isWatchPartyRoomActiveOrEnded,
  saveLocalWatchPartyPlaybackSnapshot,
} from '../services/watchPartyService';
import { DramaEpisode, WatchPartyParticipant, WatchPartyRoom } from '../types';
import {
  FULL_EPISODE_UNLOCK_COINS,
  PREVIEW_FREE_SECONDS,
  formatEpisodeDisplayTitle,
  markYouTubeVideoInvalid,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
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
import { GoldenCoinPotWidget } from './GoldenCoinPotWidget';
import { IsolatedHtml5Video, IsolatedYouTubeIframe } from './IsolatedYouTubeIframe';
import { LuckySpinFloatingButton } from './LuckySpinFloatingButton';
import { MovieUnlockOverlay } from './MovieUnlockOverlay';
import { RealisticGoldCoin } from './RealisticGoldCoin';
import {
  WATCH_PARTY_AD_EXITED_EARLY_MESSAGE,
  WatchPartyEntryAdModal,
} from './WatchPartyEntryAdModal';
import { WatchPartyOverlay } from './WatchPartyOverlay';

interface EpisodeWatchScreenProps {
  episode: DramaEpisode;
  episodes?: DramaEpisode[];
  unlockedMovieIds?: string[];
  referralUserId?: string;
  sponsorAdUrl?: string;
  playerWeeklyCoins: number;
  playerTotalCoins: number;
  qualificationThreshold: number;
  muted: boolean;
  resumePlaybackSignal?: number;
  hasNextEpisode?: boolean;
  nextEpisodeLabel?: string;
  isArchiveLocked?: boolean;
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
  watchPartyYoutubeId?: string;
  watchPartyDailymotionId?: string;
  watchPartyCurrentTime?: number;
  playerTimeGetterRef?: React.MutableRefObject<(() => number | null) | null>;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onPreviewLimitReached?: () => void;
  onSliceEndReached?: () => void;
  onPlayingChange?: (playing: boolean) => void;
  onNativePause?: (pausedAtTime: number) => void;
  onVideoEnded?: () => void;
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
    const rawVideoUrl = sanitizeMediaUrl((episode.videoUrl || episode.youtubeUrl || '').trim());
    const customStart =
      typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
        ? Math.max(0, Math.floor(episode.startTime))
        : undefined;

    const initialMutedRef = useRef(muted);
    const videoSource = useMemo(
      () =>
        resolveVideoSource(rawVideoUrl, {
          startSeconds: customStart,
          muted: initialMutedRef.current,
          autoplay: true,
        }),
      [rawVideoUrl, customStart]
    );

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

    const wpInitialPausedRef = useRef(paused);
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
        typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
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
        } else if (!inWatchParty) {
          iframeReadyRef.current = false;
          isYtPlayerReadyRef.current = false;
          knownDurationRef.current = 0;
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

      if (inWatchParty && !seekRequest.force && isYouTubeActive) {
        const localTime = getYouTubePlayerTime(ytPlayerRef.current) ?? savedTimeRef.current;
        if (Math.abs(localTime - target) <= 3) {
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
    }, [seekRequest, videoSource.kind, inWatchParty, resolvedWatchPartyYoutubeId, attemptDirectVideoPlay]);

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

      if (isDirect && videoRef.current && Number.isFinite(videoRef.current.currentTime)) {
        savedTimeRef.current = videoRef.current.currentTime;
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
          if (pausedRef.current || inWatchParty) return;
          if (isDirect && videoRef.current) {
            try {
              videoRef.current.load();
              void videoRef.current.play().catch(() => {});
            } catch {
              // Remount via retryCount increment handles fallback
            }
          }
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
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, paused ? 'pause' : 'play');
      }

      if (videoRef.current) {
        videoRef.current.muted = autoplayMutedFallbackRef.current || muted;
        videoRef.current.volume = 1;
        videoRef.current.playbackRate = playbackRate;
        if (paused) {
          if (Number.isFinite(videoRef.current.currentTime) && videoRef.current.currentTime > 0) {
            savedTimeRef.current = videoRef.current.currentTime;
          }
          setIsDirectBuffering(false);
          videoRef.current.pause();
          clearRecoveryTimers();
          clearStallPill();
        } else {
          const currentElTime = Number.isFinite(videoRef.current.currentTime)
            ? videoRef.current.currentTime
            : 0;
          const explicitSeek = pendingSeekRef.current;
          if (explicitSeek !== null) {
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
    }, [
      paused,
      resumePlaybackSignal,
      videoSource.kind,
      inWatchParty,
      resolvedWatchPartyYoutubeId,
      resolvedDirectUrl,
      muted,
      playbackRate,
      retryCount,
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
            if (episodeSliceEndSecRef.current > 0 && sec >= episodeSliceEndSecRef.current) {
              savedTimeRef.current = episodeSliceEndSecRef.current;
              postVimeoCommand(iframeRef.current, 'pause');
              clearRecoveryTimers();
              clearStallPill();
              onPlayingChangeRef.current?.(false);
              onSliceEndReachedRef.current?.();
              return;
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
          if (currentYouTubeId) {
            markYouTubeVideoInvalid(currentYouTubeId);
          }
          if (onFallbackNextEpisodeRef.current) {
            onFallbackNextEpisodeRef.current(currentYouTubeId || undefined);
            return;
          }
          setRecoveryFailed(true);
          setIsRecovering(false);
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
            if (episodeSliceEndSecRef.current > 0 && ytTime >= episodeSliceEndSecRef.current) {
              savedTimeRef.current = episodeSliceEndSecRef.current;
              postYouTubeCommand(iframeRef.current, 'pauseVideo');
              clearRecoveryTimers();
              clearStallPill();
              onPlayingChangeRef.current?.(false);
              onSliceEndReachedRef.current?.();
              return;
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
          onVideoEndedRef.current?.();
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
                if (live === null || Math.abs(live - pendingSeekRef.current) > 3) {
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
              if (live === null || Math.abs(live - target) > 3) {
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
            onVideoEndedRef.current?.();
          }
        },
        onError: (code) => {
          if (![2, 5, 100, 101, 150, 153].includes(code)) return;
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          const failedId = latestWpVideoIdRef.current || mountVideoId;
          if (failedId) {
            markYouTubeVideoInvalid(failedId);
          }
          if (onFallbackNextEpisodeRef.current) {
            onFallbackNextEpisodeRef.current(failedId || undefined);
            return;
          }
          setRecoveryFailed(true);
          setIsRecovering(false);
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
            if (live === null || Math.abs(live - targetSeek) > 3) {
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
              if (live === null || Math.abs(live - target) > 3) {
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
          if (currentYouTubeId) {
            markYouTubeVideoInvalid(currentYouTubeId);
          }
          if (onFallbackNextEpisodeRef.current) {
            onFallbackNextEpisodeRef.current(currentYouTubeId || undefined);
            return;
          }
          setRecoveryFailed(true);
          setIsRecovering(false);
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

        if (episodeSliceEndSecRef.current > 0 && ytTime >= episodeSliceEndSecRef.current) {
          savedTimeRef.current = episodeSliceEndSecRef.current;
          try {
            ytPlayerRef.current.pauseVideo?.();
          } catch {
            // Ignore transient YT pause errors
          }
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          onSliceEndReachedRef.current?.();
          return;
        }

        if (!pausedRef.current && (ytPlayerRef.current.getPlayerState?.() === 1 || ytTime > savedTimeRef.current + 0.05)) {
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
        if (sourceKindRef.current === 'youtube' || inWatchParty) {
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
    }, [clearStallPill, inWatchParty]);

    const handleVideoLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
      e.currentTarget.muted = autoplayMutedFallbackRef.current || mutedRef.current;
      e.currentTarget.volume = 1;
      e.currentTarget.playbackRate = playbackRateRef.current;
      if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
        knownDurationRef.current = e.currentTarget.duration;
        onTimeUpdateRef.current?.(e.currentTarget.currentTime || 0, e.currentTarget.duration);
      }
      const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
      if (targetSeek > 0.5 && Number.isFinite(e.currentTarget.duration)) {
        const targetTime = Math.min(targetSeek, Math.max(0, e.currentTarget.duration - 1));
        try {
          e.currentTarget.currentTime = targetTime;
          pendingSeekRef.current = null;
        } catch {
          // Ignore seek errors before readyState
        }
      }
      if (pausedRef.current) {
        e.currentTarget.pause();
      } else if (e.currentTarget.paused) {
        attemptDirectVideoPlay(e.currentTarget);
      }
    }, [attemptDirectVideoPlay]);

    const handleVideoCanPlay = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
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
      setIsRecovering(false);
      setRecoveryFailed(false);
      if (pausedRef.current && videoRef.current) {
        videoRef.current.pause();
        return;
      }
      if (videoRef.current) {
        const vid = videoRef.current;
        const vidDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : knownDurationRef.current;
        if (vidDur > 0) knownDurationRef.current = vidDur;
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
          Number.isFinite(e.currentTarget.duration)
        ) {
          try {
            const clamped = Math.min(
              targetSeek,
              Math.max(0, e.currentTarget.duration - 0.5)
            );
            e.currentTarget.currentTime = clamped;
            savedTimeRef.current = clamped;
            pendingSeekRef.current = null;
          } catch {
            // Ignore seek errors
          }
        } else if (currentElTime >= 0.25) {
          savedTimeRef.current = currentElTime;
          pendingSeekRef.current = null;
        }
        clearRecoveryTimers();
        clearStallPill();
        setIsRecovering(false);
        setRecoveryFailed(false);
        onPlayingChangeRef.current?.(true);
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
        if (episodeSliceEndSecRef.current > 0 && nowTime >= episodeSliceEndSecRef.current) {
          savedTimeRef.current = episodeSliceEndSecRef.current;
          e.currentTarget.pause();
          clearRecoveryTimers();
          clearStallPill();
          onPlayingChangeRef.current?.(false);
          onSliceEndReachedRef.current?.();
          return;
        }
        if (nowTime >= 0) {
          savedTimeRef.current = nowTime;
          onTimeUpdateRef.current?.(nowTime, knownDurationRef.current);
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
      clearRecoveryTimers();
      clearStallPill();
      if (sourceKindRef.current === 'direct') {
        if (!directCacheBustRef.current && resolvedDirectUrl) {
          const token = String(Date.now());
          directCacheBustRef.current = token;
          setDirectCacheBustToken(token);
          setRecoveryFailed(false);
          setIsRecovering(false);
          setIsDirectBuffering(true);
          return;
        }
        onPlayingChangeRef.current?.(false);
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(true);
        return;
      }
      onPlayingChangeRef.current?.(false);
      if (currentYouTubeId) {
        markYouTubeVideoInvalid(currentYouTubeId);
      }
      if (onFallbackNextEpisodeRef.current) {
        onFallbackNextEpisodeRef.current(currentYouTubeId || undefined);
      } else {
        setIsDirectBuffering(false);
        setIsRecovering(false);
        setRecoveryFailed(true);
      }
    }, [clearRecoveryTimers, clearStallPill, currentYouTubeId, resolvedDirectUrl]);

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

    const handleVideoEnded = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsDirectBuffering(false);
      onPlayingChangeRef.current?.(false);
      onVideoEndedRef.current?.();
    }, [clearRecoveryTimers, clearStallPill]);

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

    const showBufferingSpinner = !recoveryFailed && (isRecovering || (isDirectBuffering && !paused));

    const recoveryOverlay = (showBufferingSpinner || recoveryFailed) && (
      <div
        className={`absolute inset-0 z-30 flex items-center justify-center p-6 ${
          recoveryFailed ? 'pointer-events-auto bg-[#060608]/90 backdrop-blur-sm' : 'pointer-events-none'
        }`}
      >
        {recoveryFailed ? (
          <div className="relative flex flex-col items-center text-center gap-3 max-w-xs rounded-2xl border border-amber-400/40 bg-black/85 p-5 shadow-2xl">
            <AlertTriangle className="w-8 h-8 text-amber-400" />
            <div className="space-y-1">
              <p className="text-sm font-extrabold text-[#FFF8E7]">Stream Unavailable</p>
              <p className="text-xs text-zinc-400">
                This stream may be temporarily unavailable or restricted from embedding. Tap retry or skip to another episode.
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
                className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#181307] text-xs font-extrabold shadow-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Stream</span>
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
          <div className="w-12 h-12 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF37]/60 flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.75)]">
            <Loader2 className="w-6 h-6 animate-spin text-[#FBBF24]" />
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
        <div className="absolute inset-0 w-screen h-[100dvh] z-0 overflow-hidden bg-black flex items-center justify-center">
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
      videoSource.kind === 'vimeo' ||
      videoSource.kind === 'odysee' ||
      videoSource.kind === 'iframe'
    ) {
      return (
        <div className="absolute inset-0 w-screen h-[100dvh] z-0 overflow-hidden bg-black flex items-center justify-center">
          <IsolatedYouTubeIframe
            iframeRef={iframeRef}
            iframeKey={`${episode.id}-${videoSource.url}-r${retryCount}`}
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
        <div className="absolute inset-0 w-screen h-[100dvh] z-0 bg-black overflow-hidden flex items-center justify-center">
          {hasPoster && paused && (
            <img
              src={resolvedPosterUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover filter blur-md opacity-60"
            />
          )}
          <IsolatedHtml5Video
            videoRef={videoRef}
            videoKey={`${episode.id}-${effectiveDirectUrl}-r${retryCount}`}
            src={effectiveDirectUrl}
            poster={hasPoster ? resolvedPosterUrl : undefined}
            autoPlay
            controls={false}
            loop={false}
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            muted={muted}
            onLoadStart={() => {
              setRecoveryFailed(false);
              if (!pausedRef.current) {
                setIsDirectBuffering(true);
              }
            }}
            onLoadedMetadata={handleVideoLoadedMetadata}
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
            className={`relative z-[1] ${directVideoClassName}`}
          />
          {recoveryOverlay}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-br from-[#261b08] via-[#131118] to-[#060608]">
        {hasPoster && (
          <img
            src={resolvedPosterUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30 blur-sm"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-black/60" />
        <div className="relative z-10 flex flex-col items-center gap-3 max-w-sm">
          <Film className="w-10 h-10 text-[#D4AF37]" />
          <p className="text-sm font-bold text-[#FFF8E7]">Video Unavailable</p>
          <p className="text-xs text-[#C4BDB0]">
            This video is unavailable or geo-blocked. Switch episodes or check another title.
          </p>
          {onFallbackNextEpisode && (
            <button
              type="button"
              onClick={() => onFallbackNextEpisode(currentYouTubeId || undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#181307] text-xs font-extrabold shadow-lg cursor-pointer"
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
  episode,
  episodes = [],
  unlockedMovieIds = [],
  sponsorAdUrl,
  playerWeeklyCoins,
  playerTotalCoins,
  qualificationThreshold,
  muted,
  resumePlaybackSignal = 0,
  hasNextEpisode = false,
  isArchiveLocked = false,
  watchPartyRoom = null,
  watchPartyRole = 'guest',
  watchPartyViewerCount = 1,
  watchPartyParticipants = [],
  watchPartyUsername = 'Player',
  isWatchPartyEntryUnlocked = true,
  onUnlockWatchPartyWithAd,
  onUnlockWatchPartyWithCoins,
  onOpenWatchPartyLobby,
  onCreateAndShareLobby,
  onLeaveWatchParty,
  onEndWatchParty,
  onFinishWatchParty,
  onStartWatchParty,
  onToggleWatchPartyReady,
  onSyncHostPlayback,
  onSwitchWatchPartyEpisode,
  onDeductSuperReactionCoins,
  onNotifyWatchParty,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onGoToBoost,
  onOpenSpinWheel,
  onOpenCoinStore,
  onNextEpisode,
  onSelectEpisode,
  onToggleMute,
  onAwardCoinPot,
  onStartSponsorReward,
  onMarkEpisodeWatched,
  onClose,
}) => {
  const inWatchParty = Boolean(watchPartyRoom && isWatchPartyRoomActiveOrEnded(watchPartyRoom));
  const isPartyEndedStatus = Boolean(inWatchParty && watchPartyRoom?.status === 'ended');
  const isWaitingRoom = Boolean(inWatchParty && watchPartyRoom?.status === 'waiting');
  const isPartyEntryUnlocked = !inWatchParty || isWatchPartyEntryUnlocked;
  const showUnifiedLobbyCard = Boolean(
    inWatchParty && watchPartyRoom && !isPartyEntryUnlocked && !isPartyEndedStatus
  );
  const isPrivateLobby =
    inWatchParty && Boolean(watchPartyRoom?.isPrivate === true || watchPartyRoom?.isPublic === false);
  // When inside any Watch Lobby, disable 5-minute archive lock so synced playback plays uninterrupted
  const effectiveArchiveLocked = isArchiveLocked && !inWatchParty;
  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);
  const potReward = COIN_POT_BASE_REWARD;
  const safeThreshold = Math.max(500000, qualificationThreshold || 500000);
  const weeklyPct = Math.min(100, Math.max(0, (playerWeeklyCoins / safeThreshold) * 100));

  const [ringProgress, setRingProgress] = useState(0);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [previewLockOpen, setPreviewLockOpen] = useState(false);
  const [nextEpUnlockOpen, setNextEpUnlockOpen] = useState(false);
  const [previewReplayNonce, setPreviewReplayNonce] = useState(0);
  const [flyingBurst, setFlyingBurst] = useState<{ id: number; amount: number } | null>(null);
  const [isExpandedFull, setIsExpandedFull] = useState(false);
  const [isFitMode, setIsFitMode] = useState(false);

  const stageIsDirectVideo = useMemo(() => {
    const raw = sanitizeMediaUrl((episode.videoUrl || episode.youtubeUrl || '').trim());
    return resolveVideoSource(raw).kind === 'direct' || (episode.videoUrl || '').startsWith('media://');
  }, [episode.videoUrl, episode.youtubeUrl]);
  const initialPartyLiveSec = useMemo(() => {
    if (!inWatchParty || !watchPartyRoom || watchPartyRoom.status === 'waiting') {
      return 0;
    }
    const roomLive = computeWatchPartyLiveTime(watchPartyRoom);
    const snap = getLocalWatchPartyPlaybackSnapshot(
      watchPartyRoom.roomId,
      watchPartyRoom.episodeId
    );
    if (
      snap &&
      watchPartyRole === 'host' &&
      Date.now() - snap.savedAtMs < 10 * 60 * 1000 &&
      snap.currentTime > 0 &&
      snap.savedAtMs > (watchPartyRoom.playbackUpdatedAtMs || 0) + 1000
    ) {
      return snap.currentTime;
    }
    return roomLive;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [userPaused, setUserPaused] = useState(
    () =>
      inWatchParty && watchPartyRoom
        ? watchPartyRoom.status === 'waiting' ||
          watchPartyRoom.status === 'ended' ||
          !isPartyEntryUnlocked ||
          !watchPartyRoom.isPlaying
        : false
  );
  const [guestLocalPaused, setGuestLocalPaused] = useState(false);
  const [syncingGuest, setSyncingGuest] = useState(false);
  const [startingWatchParty, setStartingWatchParty] = useState(false);
  const [togglingReady, setTogglingReady] = useState(false);
  const [spendingPartyCoins, setSpendingPartyCoins] = useState(false);
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [videoReloadNonce, setVideoReloadNonce] = useState(0);
  const [isVideoStalledOver5s, setIsVideoStalledOver5s] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(initialPartyLiveSec);
  const [durationSec, setDurationSec] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ time: number; nonce: number; force?: boolean } | null>(null);
  const playerTimeGetterRef = useRef<(() => number | null) | null>(null);
  const [partySwitcherOpen, setPartySwitcherOpen] = useState(false);
  const [partyTapToUnmute, setPartyTapToUnmute] = useState<boolean>(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [partyMovieFinished, setPartyMovieFinished] = useState(false);
  const [partyEndedOverlayOpen, setPartyEndedOverlayOpen] = useState(() => isPartyEndedStatus);
  const [guestEndCountdownSec, setGuestEndCountdownSec] = useState(5);
  const [outroCountdownSec, setOutroCountdownSec] = useState(5);
  const [sponsorBreakOpen, setSponsorBreakOpen] = useState(false);
  const [sponsorBreakSecondsLeft, setSponsorBreakSecondsLeft] = useState(5);
  const [pendingSponsorNextAction, setPendingSponsorNextAction] = useState<'solo' | 'party_host' | null>(null);
  const [topOverlayVisible, setTopOverlayVisible] = useState(true);
  const topOverlayHideTimerRef = useRef<number | null>(null);
  const effectiveDurationSecRef = useRef<number>(0);
  const partyMovieFinishedRef = useRef(false);
  const partyEndedOverlayOpenRef = useRef(isPartyEndedStatus);
  const sponsorBreakOpenRef = useRef(false);
  const replayIgnoreUntilRef = useRef(0);
  const lastLocalSnapshotWriteRef = useRef(0);

  const [localPartyOfferOpen, setLocalPartyOfferOpen] = useState(false);
  const [partyAdEarlyError, setPartyAdEarlyError] = useState<string | null>(null);
  const onUnlockWatchPartyWithAdRef = useRef(onUnlockWatchPartyWithAd);
  useEffect(() => {
    onUnlockWatchPartyWithAdRef.current = onUnlockWatchPartyWithAd;
  }, [onUnlockWatchPartyWithAd]);

  useEffect(() => {
    setLocalPartyOfferOpen(false);
    setPartyAdEarlyError(null);
    setSpendingPartyCoins(false);
  }, [inWatchParty, watchPartyRoom?.roomId]);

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
    sponsorBreakOpenRef.current = sponsorBreakOpen;
  }, [sponsorBreakOpen]);

  useEffect(() => {
    setPartyTapToUnmute(false);
    setPartyMovieFinished(false);
    setOutroCountdownSec(5);
    setGuestLocalPaused(false);
    if (!isPartyEndedStatus) {
      setPartyEndedOverlayOpen(false);
    }
    setSponsorBreakOpen(false);
    setSponsorBreakSecondsLeft(5);
    setPendingSponsorNextAction(null);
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
  const awardingRef = useRef(false);
  const rewardModalOpenRef = useRef(false);
  const previewLockOpenRef = useRef(false);
  const nextEpUnlockOpenRef = useRef(false);
  const previewElapsedMsRef = useRef(0);
  const watchSecondsBufferRef = useRef(0);
  const resetPotTimerRef = useRef(false);
  const lastRemoteTimeUpdateRef = useRef(0);
  const episodeCompletedFiredRef = useRef(false);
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
        rewardModalOpenRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        sponsorBreakOpenRef.current ||
        partyEndedOverlayOpenRef.current
      )
        return;

      if (room.status === 'waiting') {
        setUserPaused(true);
        isVideoPlayingRef.current = false;
        currentTimeSecRef.current = 0;
        setCurrentTimeSec(0);
        return;
      }

      const hostPlaying = Boolean(room.isPlaying);
      setUserPaused(!hostPlaying);
      isVideoPlayingRef.current = hostPlaying;
      if (forceSeek) {
        setGuestLocalPaused(false);
      }

      const episodeChanged = prevGuestEpisodeIdRef.current !== room.episodeId;
      prevGuestEpisodeIdRef.current = room.episodeId;
      if (episodeChanged) {
        setGuestLocalPaused(false);
      }

      const targetTime = computeWatchPartyLiveTime(room);
      const playerLocalTime = playerTimeGetterRef.current?.();
      const localTime =
        typeof playerLocalTime === 'number' && Number.isFinite(playerLocalTime)
          ? playerLocalTime
          : currentTimeSecRef.current;
      const drift = Math.abs(localTime - targetTime);

      if (forceSeek || episodeChanged || (hostPlaying && drift > 3.0) || (!hostPlaying && drift > 3.0)) {
        currentTimeSecRef.current = targetTime;
        setCurrentTimeSec(targetTime);
        setSeekRequest({
          time: targetTime,
          nonce: Date.now(),
          force: forceSeek || episodeChanged || hostPlaying,
        });
      }

      if (hostPlaying) {
        setPartyMovieFinished(false);
      }
    },
    []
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
    isFinalSeriesEpisode,
  } = useMemo(() => {
    const list = episodes || [];
    if (list.length === 0) {
      return {
        seriesEpNumber: 1,
        seriesEpTotal: 1,
        resolvedNextEpisode: null as DramaEpisode | null,
        watchPartyQueueNextEpisode: null as DramaEpisode | null,
        isFinalSeriesEpisode: true,
      };
    }
    const activeSeriesId = watchPartyRoom?.seriesId || getEpisodeSeriesId(episode);
    const sameSeries = list
      .filter((e) => getEpisodeSeriesId(e) === activeSeriesId)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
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
        : typeof episode.sortOrder === 'number' && episode.sortOrder > 0
          ? episode.sortOrder
          : typeof watchPartyRoom?.episodeIndex === 'number' && watchPartyRoom.episodeIndex >= 0
            ? watchPartyRoom.episodeIndex + 1
            : 1;
    const total = Math.max(pool.length, epNum);

    let nextEp: DramaEpisode | null = null;
    let wpNextEp: DramaEpisode | null = null;
    let finalInSeries = false;
    if (idxInPool >= 0 && idxInPool + 1 < pool.length) {
      nextEp = pool[idxInPool + 1];
    } else {
      const nextBySort = pool.find((e) => (e.sortOrder || 0) > (episode.sortOrder || 0));
      if (nextBySort) {
        nextEp = nextBySort;
      } else {
        finalInSeries = true;
        const otherSeries = list.filter((e) => getEpisodeSeriesId(e) !== activeSeriesId);
        if (otherSeries.length > 0) {
          nextEp = otherSeries[0];
        }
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
    } else if (wpCurIdx < 0) {
      wpNextEp =
        wpUniqueQueue.find(
          (e) =>
            e.id !== episode.id &&
            (!activeVKey ||
              getCanonicalVideoKey(e.videoUrl || e.youtubeUrl) !== activeVKey) &&
            (e.sortOrder || 0) > (episode.sortOrder || 0)
        ) || null;
    }

    return {
      seriesEpNumber: epNum,
      seriesEpTotal: total,
      resolvedNextEpisode: nextEp,
      watchPartyQueueNextEpisode: wpNextEp,
      isFinalSeriesEpisode: finalInSeries,
    };
  }, [episodes, episode, watchPartyRoom?.seriesId, watchPartyRoom?.episodeIndex]);

  const episodeStartSec =
    !inWatchParty &&
    typeof episode.startTime === 'number' &&
    Number.isFinite(episode.startTime)
      ? Math.max(0, Math.floor(episode.startTime))
      : 0;

  const hasExplicitSlice =
    !inWatchParty &&
    ((typeof episode.endTime === 'number' && Number.isFinite(episode.endTime) && episode.endTime > 0) ||
      episodeStartSec > 0);

  const episodeSliceStartSec = hasExplicitSlice
    ? typeof episode.endTime === 'number' && episode.endTime > 0
      ? Math.max(0, Math.floor(episode.endTime) - PREVIEW_FREE_SECONDS)
      : Math.max(0, Math.floor(episodeStartSec / PREVIEW_FREE_SECONDS) * PREVIEW_FREE_SECONDS)
    : 0;

  const episodeSliceEndSec = hasExplicitSlice
    ? typeof episode.endTime === 'number' && episode.endTime > episodeSliceStartSec
      ? Math.floor(episode.endTime)
      : episodeSliceStartSec + PREVIEW_FREE_SECONDS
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
    setSponsorBreakOpen(false);
    setPartySwitcherOpen(false);
    partyEndedOverlayOpenRef.current = true;
    setPartyEndedOverlayOpen(true);
    setGuestEndCountdownSec(5);
    if (inWatchParty && watchPartyRole === 'host') {
      void onFinishWatchPartyRef.current?.(finalTime);
    }
  }, [inWatchParty, watchPartyRole]);

  const handleSliceBoundaryReached = useCallback(() => {
    if (effectiveArchiveLocked) return;
    if (
      nextEpUnlockOpenRef.current ||
      partyMovieFinishedRef.current ||
      partyEndedOverlayOpenRef.current ||
      sponsorBreakOpenRef.current
    ) {
      return;
    }
    markEpisodeFullyCompleted();
    setUserPaused(true);
    userPausedRef.current = true;
    isVideoPlayingRef.current = false;

    if (inWatchParty) {
      if (!watchPartyQueueNextEpisode || watchPartyRoomRef.current?.status === 'ended') {
        handleTriggerWatchPartyEnded();
        return;
      }
      const boundarySec = currentTimeSecRef.current;
      if (watchPartyRole === 'host') {
        onSyncHostPlaybackRef.current?.({
          isPlaying: false,
          currentTime: boundarySec,
          basePosition: boundarySec,
          startedAt: Date.now(),
        });
      }
      setOutroCountdownSec(5);
      setPartyMovieFinished(true);
      return;
    }

    const boundarySec = episodeSliceEndRef.current || currentTimeSecRef.current;
    if (
      resolvedNextEpisode &&
      !unlockedSet.has(resolvedNextEpisode.id) &&
      (onUnlockArchiveMovie || onUnlockArchiveMovieWithAd)
    ) {
      nextEpUnlockOpenRef.current = true;
      setNextEpUnlockOpen(true);
      return;
    }

    setOutroCountdownSec(5);
    setPartyMovieFinished(true);
    void boundarySec;
  }, [
    effectiveArchiveLocked,
    markEpisodeFullyCompleted,
    inWatchParty,
    watchPartyRole,
    watchPartyQueueNextEpisode,
    handleTriggerWatchPartyEnded,
    resolvedNextEpisode,
    unlockedSet,
    onUnlockArchiveMovie,
    onUnlockArchiveMovieWithAd,
  ]);

  const handleSliceBoundaryReachedRef = useRef(handleSliceBoundaryReached);
  useEffect(() => {
    handleSliceBoundaryReachedRef.current = handleSliceBoundaryReached;
  }, [handleSliceBoundaryReached]);

  // Sync Watch Party Ended state from Firestore so all connected clients see the Indigo & Black Ended overlay
  useEffect(() => {
    if (!isPartyEndedStatus) return;
    setUserPaused(true);
    userPausedRef.current = true;
    isVideoPlayingRef.current = false;
    setGuestLocalPaused(false);
    setPartyMovieFinished(false);
    setSponsorBreakOpen(false);
    setPartySwitcherOpen(false);
    if (!partyEndedOverlayOpenRef.current) {
      partyEndedOverlayOpenRef.current = true;
      setPartyEndedOverlayOpen(true);
      setGuestEndCountdownSec(5);
    }
  }, [isPartyEndedStatus]);

  // Automatically close/disconnect guests from a finished Watch Party room after 5 seconds
  useEffect(() => {
    if (!partyEndedOverlayOpen || !inWatchParty || watchPartyRole !== 'guest') return;
    setGuestEndCountdownSec(5);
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
  }, [partyEndedOverlayOpen, inWatchParty, watchPartyRole]);

  // 5-second 'Episode Complete' countdown timer (Watch Party queued series episode advance only)
  useEffect(() => {
    if (
      !inWatchParty ||
      !partyMovieFinished ||
      partyEndedOverlayOpen ||
      sponsorBreakOpen ||
      partySwitcherOpen ||
      !watchPartyQueueNextEpisode
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setOutroCountdownSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (watchPartyRole === 'host' && onSwitchWatchPartyEpisode) {
            setPartyMovieFinished(false);
            void handleHostRequestSwitchEpisode(watchPartyQueueNextEpisode);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    partyMovieFinished,
    partyEndedOverlayOpen,
    sponsorBreakOpen,
    partySwitcherOpen,
    watchPartyQueueNextEpisode,
    inWatchParty,
    watchPartyRole,
    onSwitchWatchPartyEpisode,
    handleHostRequestSwitchEpisode,
  ]);

  // Structured 'Sponsor Break (5s)' visible countdown timer before auto-starting next episode
  useEffect(() => {
    if (!sponsorBreakOpen) return;
    const timer = window.setInterval(() => {
      setSponsorBreakSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setSponsorBreakOpen(false);
          if (
            resolvedNextEpisode &&
            !unlockedSet.has(resolvedNextEpisode.id) &&
            onUnlockArchiveMovieWithAd
          ) {
            void onUnlockArchiveMovieWithAd(
              resolvedNextEpisode.id,
              formatEpisodeDisplayTitle(
                resolvedNextEpisode.series,
                resolvedNextEpisode.episodeLabel,
                resolvedNextEpisode.title
              )
            );
          }
          if (pendingSponsorNextAction === 'solo') {
            onNextEpisode?.();
          } else if (pendingSponsorNextAction === 'party_host' && resolvedNextEpisode) {
            void handleHostRequestSwitchEpisode(resolvedNextEpisode);
          }
          setPendingSponsorNextAction(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    sponsorBreakOpen,
    pendingSponsorNextAction,
    resolvedNextEpisode,
    unlockedSet,
    onUnlockArchiveMovieWithAd,
    onNextEpisode,
    handleHostRequestSwitchEpisode,
  ]);

  const handlePlayingChange = useCallback(
    (playing: boolean) => {
      if (
        !rewardModalOpenRef.current &&
        !previewLockOpenRef.current &&
        !nextEpUnlockOpenRef.current &&
        !soloMonetagOpenRef.current &&
        !partyMovieFinishedRef.current &&
        !partyEndedOverlayOpenRef.current &&
        !sponsorBreakOpenRef.current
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
    rewardModalOpen ||
    previewLockOpen ||
    nextEpUnlockOpen ||
    partyMovieFinished ||
    partyEndedOverlayOpen ||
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
        onNotifyWatchParty?.(
          `Synced to Host (${targetRoom.hostName || 'Host'}) at ${formatPlaybackClock(computeWatchPartyLiveTime(targetRoom))}`,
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
  }, [inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState, onNotifyWatchParty]);

  const handleHostNextButtonClick = useCallback(() => {
    if (!inWatchParty || watchPartyRole !== 'host') return;
    if (watchPartyQueueNextEpisode && onSwitchWatchPartyEpisode) {
      setPartyMovieFinished(false);
      void handleHostRequestSwitchEpisode(watchPartyQueueNextEpisode);
      return;
    }
    handleTriggerWatchPartyEnded();
  }, [
    inWatchParty,
    watchPartyRole,
    watchPartyQueueNextEpisode,
    onSwitchWatchPartyEpisode,
    handleHostRequestSwitchEpisode,
    handleTriggerWatchPartyEnded,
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
          startedAt: Date.now(),
        });
      }
    },
    [inWatchParty, watchPartyRole]
  );

  const handleTogglePlayPause = useCallback(() => {
    revealTopOverlay();
    if (showUnifiedLobbyCard || partyEndedOverlayOpenRef.current) return;
    if (
      rewardModalOpenRef.current ||
      previewLockOpenRef.current ||
      nextEpUnlockOpenRef.current ||
      partyMovieFinishedRef.current ||
      sponsorBreakOpenRef.current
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
    const nowMs = Date.now();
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
        startedAt: nowMs,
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

  const handleVideoEnded = useCallback(() => {
    handleSliceBoundaryReachedRef.current();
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
          !rewardModalOpenRef.current &&
          !previewLockOpenRef.current &&
          !nextEpUnlockOpenRef.current &&
          !partyMovieFinishedRef.current &&
          !partyEndedOverlayOpenRef.current &&
          !sponsorBreakOpenRef.current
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
      }

      const sliceEnd = episodeSliceEndRef.current;
      if (!effectiveArchiveLocked && sliceEnd > 0) {
        if (timeSec >= Math.max(sliceEnd - 45, sliceEnd * 0.85)) {
          markEpisodeFullyCompleted();
        }
        const sliceTriggerSec =
          !durSec || sliceEnd >= durSec - 5 ? Math.max(1, sliceEnd - 5) : sliceEnd - 0.25;
        if (timeSec >= sliceTriggerSec) {
          currentTimeSecRef.current = sliceEnd;
          setCurrentTimeSec(sliceEnd);
          handleSliceBoundaryReachedRef.current();
          return;
        }
      } else if (!effectiveArchiveLocked && Number.isFinite(durSec) && durSec >= 10) {
        if (timeSec >= durSec * 0.85) {
          markEpisodeFullyCompleted();
        }
        if (!inWatchParty && timeSec >= durSec - 5) {
          handleSliceBoundaryReachedRef.current();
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
      if (effectiveArchiveLocked && target >= PREVIEW_FREE_SECONDS) {
        const clamped = PREVIEW_FREE_SECONDS - 1;
        currentTimeSecRef.current = clamped;
        setCurrentTimeSec(clamped);
        previewElapsedMsRef.current = PREVIEW_FREE_SECONDS * 1000;
        setSeekRequest({ time: clamped, nonce: Date.now() });
        previewLockOpenRef.current = true;
        isVideoPlayingRef.current = false;
        setPreviewLockOpen(true);
        return;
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
          startedAt: nowMs,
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
      setUserPaused(true);
      isVideoPlayingRef.current = false;
      currentTimeSecRef.current = 0;
      setCurrentTimeSec(0);
      return;
    }
    if (prevStatus === 'waiting' && (nextStatus === 'playing' || nextStatus === 'active')) {
      const targetStartSec = computeWatchPartyLiveTime(watchPartyRoom);
      setPartyMovieFinished(false);
      setUserPaused(!isPartyEntryUnlocked || !watchPartyRoom.isPlaying);
      isVideoPlayingRef.current = Boolean(isPartyEntryUnlocked && watchPartyRoom.isPlaying);
      currentTimeSecRef.current = targetStartSec;
      setCurrentTimeSec(targetStartSec);
      setSeekRequest({ time: targetStartSec, nonce: Date.now(), force: true });
    }
  }, [inWatchParty, watchPartyRoom, watchPartyRole, isPartyEntryUnlocked]);

  // Resume synced live playback as soon as a guest unlocks an already-playing Watch Party room
  const prevPartyEntryUnlockedRef = useRef(isPartyEntryUnlocked);
  useEffect(() => {
    const prevUnlocked = prevPartyEntryUnlockedRef.current;
    prevPartyEntryUnlockedRef.current = isPartyEntryUnlocked;
    if (!prevUnlocked && isPartyEntryUnlocked && inWatchParty && watchPartyRoom && !isWaitingRoom) {
      const targetTime = computeWatchPartyLiveTime(watchPartyRoom);
      setUserPaused(!watchPartyRoom.isPlaying);
      isVideoPlayingRef.current = Boolean(watchPartyRoom.isPlaying);
      currentTimeSecRef.current = targetTime;
      setCurrentTimeSec(targetTime);
      setSeekRequest({ time: targetTime, nonce: Date.now(), force: true });
    }
  }, [isPartyEntryUnlocked, inWatchParty, watchPartyRoom, isWaitingRoom]);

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
    watchPartyRoom?.youtubeId,
    watchPartyRoom?.videoUrl,
    watchPartyRoom?.dmId,
    watchPartyRoom?.dailymotionId,
    watchPartyRoom?.isPlaying,
    watchPartyRoom?.currentTime,
    watchPartyRoom?.basePosition,
    watchPartyRoom?.startedAt,
    watchPartyRoom?.playbackUpdatedAtMs,
    syncGuestToRoomState,
  ]);

  // Immediate live catch-up when returning from rewarded ad, WhatsApp share, or tab switch (Host & Guest)
  useEffect(() => {
    if (!inWatchParty || !watchPartyRoom?.roomId) return;
    if (resumePlaybackSignal <= 0) return;
    const roomId = watchPartyRoom.roomId;
    void fetchWatchPartyRoom(roomId)
      .then((latestRoom) => {
        const targetRoom = latestRoom || watchPartyRoomRef.current;
        if (!targetRoom) return;
        if (targetRoom.status === 'waiting') {
          setUserPaused(true);
          isVideoPlayingRef.current = false;
          currentTimeSecRef.current = 0;
          setCurrentTimeSec(0);
          return;
        }
        if (watchPartyRole === 'guest') {
          syncGuestToRoomState(targetRoom, false);
        } else {
          const liveTime = computeWatchPartyLiveTime(targetRoom);
          const localTime = playerTimeGetterRef.current?.() ?? currentTimeSecRef.current;
          setUserPaused(!targetRoom.isPlaying);
          isVideoPlayingRef.current = Boolean(targetRoom.isPlaying);
          if (Math.abs(localTime - liveTime) > 3) {
            currentTimeSecRef.current = liveTime;
            setCurrentTimeSec(liveTime);
            setSeekRequest({ time: liveTime, nonce: Date.now() });
          }
        }
      })
      .catch(() => {
        if (watchPartyRole === 'guest') {
          syncGuestToRoomState(watchPartyRoomRef.current, false);
        }
      });
  }, [resumePlaybackSignal, inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState]);

  useEffect(() => {
    if (!inWatchParty || !watchPartyRoom?.roomId) return;
    const roomId = watchPartyRoom.roomId;
    const catchUpOnReturn = () => {
      if (document.visibilityState !== 'visible') return;
      void fetchWatchPartyRoom(roomId)
        .then((latestRoom) => {
          const targetRoom = latestRoom || watchPartyRoomRef.current;
          if (!targetRoom) return;
          if (targetRoom.status === 'waiting') {
            setUserPaused(true);
            isVideoPlayingRef.current = false;
            currentTimeSecRef.current = 0;
            setCurrentTimeSec(0);
            return;
          }
          if (watchPartyRole === 'guest') {
            syncGuestToRoomState(targetRoom, false);
          } else {
            const liveTime = computeWatchPartyLiveTime(targetRoom);
            const playerLocalTime = playerTimeGetterRef.current?.();
            const localTime =
              typeof playerLocalTime === 'number' && Number.isFinite(playerLocalTime)
                ? playerLocalTime
                : currentTimeSecRef.current;
            if (Math.abs(localTime - liveTime) > 3) {
              currentTimeSecRef.current = liveTime;
              setCurrentTimeSec(liveTime);
              setUserPaused(!targetRoom.isPlaying);
              isVideoPlayingRef.current = Boolean(targetRoom.isPlaying);
              setSeekRequest({ time: liveTime, nonce: Date.now() });
            }
          }
        })
        .catch(() => {
          if (watchPartyRole === 'guest') {
            syncGuestToRoomState(watchPartyRoomRef.current, false);
          }
        });
    };
    document.addEventListener('visibilitychange', catchUpOnReturn);
    window.addEventListener('focus', catchUpOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', catchUpOnReturn);
      window.removeEventListener('focus', catchUpOnReturn);
    };
  }, [inWatchParty, watchPartyRole, watchPartyRoom?.roomId, syncGuestToRoomState]);

  // Host periodic playback sync heartbeat every 2 seconds + pagehide/visibility persistence
  useEffect(() => {
    if (!inWatchParty || watchPartyRole !== 'host' || isWaitingRoom || isPartyEndedStatus) return;
    const emitSync = () => {
      if (
        watchPartyRoomRef.current?.status === 'waiting' ||
        watchPartyRoomRef.current?.status === 'ended' ||
        partyEndedOverlayOpenRef.current
      )
        return;
      if (rewardModalOpenRef.current || previewLockOpenRef.current || nextEpUnlockOpenRef.current) return;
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
        startedAt: Date.now(),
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
    }, 2000);
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', emitSync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', emitSync);
    };
  }, [inWatchParty, watchPartyRole, isWaitingRoom, isPartyEndedStatus, episode.id]);

  const prevResetKeyRef = useRef<string>('');
  useEffect(() => {
    const resetKey = `${episode.id}:${episode.startTime ?? 0}:${watchPartyRoom?.roomId ?? ''}:${inWatchParty ? 1 : 0}`;
    const isFirstRun = prevResetKeyRef.current === '';
    prevResetKeyRef.current = resetKey;

    const activeRoom = watchPartyRoomRef.current;
    const initialPartyPaused =
      inWatchParty && activeRoom
        ? activeRoom.status === 'waiting' ||
          activeRoom.status === 'ended' ||
          !isWatchPartyEntryUnlocked ||
          !activeRoom.isPlaying
        : false;
    const episodeChapterStart =
      typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
        ? Math.max(0, Math.floor(episode.startTime))
        : 0;
    let initialPartyTime =
      inWatchParty && activeRoom
        ? activeRoom.status === 'waiting'
          ? 0
          : computeWatchPartyLiveTime(activeRoom)
        : episodeChapterStart;

    if (inWatchParty && activeRoom && watchPartyRole === 'host' && activeRoom.status !== 'waiting') {
      const snap = getLocalWatchPartyPlaybackSnapshot(activeRoom.roomId, activeRoom.episodeId);
      if (
        snap &&
        Date.now() - snap.savedAtMs < 10 * 60 * 1000 &&
        snap.currentTime > 0 &&
        snap.savedAtMs > (activeRoom.playbackUpdatedAtMs || 0) + 1000
      ) {
        initialPartyTime = snap.currentTime;
      }
    }

    isVideoPlayingRef.current = false;
    rewardModalOpenRef.current = false;
    previewLockOpenRef.current = false;
    nextEpUnlockOpenRef.current = false;
    soloMonetagOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
    previewElapsedMsRef.current = 0;
    lastRemoteTimeUpdateRef.current = 0;
    episodeCompletedFiredRef.current = false;
    activeEpisodeWatchMsRef.current = 0;
    setPartyMovieFinished(false);
    setOutroCountdownSec(5);
    setGuestLocalPaused(false);
    setSponsorBreakOpen(false);
    setSponsorBreakSecondsLeft(5);
    setPendingSponsorNextAction(null);
    setRewardModalOpen(false);
    setPreviewLockOpen(false);
    setNextEpUnlockOpen(false);
    setPreviewReplayNonce(0);
    setRingProgress(0);
    setIsFitMode(!inWatchParty);
    setUserPaused(initialPartyPaused);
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
        document.visibilityState !== 'visible' ||
        !isVideoPlayingRef.current ||
        rewardModalOpenRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        partyMovieFinishedRef.current ||
        sponsorBreakOpenRef.current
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
          const durLimit = effectiveDurationSecRef.current;
          const outroTrigger = durLimit >= 15 ? durLimit - 5 : durLimit;
          if (!effectiveArchiveLocked && !inWatchParty && durLimit > 10 && next >= outroTrigger) {
            currentTimeSecRef.current = next;
            handleSliceBoundaryReachedRef.current();
            return next;
          }
          const clamped = effectiveArchiveLocked ? Math.min(PREVIEW_FREE_SECONDS, next) : next;
          currentTimeSecRef.current = clamped;
          return clamped;
        });
      }

      if (!effectiveArchiveLocked) return;
      previewElapsedMsRef.current += delta;
      if (previewElapsedMsRef.current >= limitMs && !previewLockOpenRef.current) {
        previewLockOpenRef.current = true;
        isVideoPlayingRef.current = false;
        setPreviewLockOpen(true);
      }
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

  const soloMonetagOpenRef = useRef(false);
  const rewardCreditedViaOfferRef = useRef(false);
  const rewardClaimedThisCycleRef = useRef(false);
  const userPausedRef = useRef(userPaused);
  const showUnifiedLobbyCardRef = useRef(showUnifiedLobbyCard);
  const onStartSponsorRewardRef = useRef(onStartSponsorReward);

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  useEffect(() => {
    showUnifiedLobbyCardRef.current = showUnifiedLobbyCard;
  }, [showUnifiedLobbyCard]);

  useEffect(() => {
    onStartSponsorRewardRef.current = onStartSponsorReward;
  }, [onStartSponsorReward]);

  const awardCoinsOnly = async (amount: number) => {
    if (awardingRef.current || rewardClaimedThisCycleRef.current) return;
    awardingRef.current = true;
    rewardClaimedThisCycleRef.current = true;

    try {
      await onAwardRef.current(episodeRef.current, amount);
      const burstId = Date.now();
      setFlyingBurst({ id: burstId, amount });
      window.setTimeout(() => {
        setFlyingBurst((curr) => (curr?.id === burstId ? null : curr));
      }, 1250);
    } finally {
      awardingRef.current = false;
    }
  };

  // Unified 120-second (2-minute) Active Playback Coin Ring (Solo Only - Disabled in Watch Party Lobby)
  useEffect(() => {
    if (inWatchParty || watchPartyRoom) {
      setRingProgress(0);
      setRewardModalOpen(false);
      soloMonetagOpenRef.current = false;
      rewardCreditedViaOfferRef.current = false;
      rewardClaimedThisCycleRef.current = false;
      return;
    }

    const cycleMs = 120_000;
    let elapsedMs = 0;
    let lastTick = Date.now();
    rewardModalOpenRef.current = false;
    resetPotTimerRef.current = false;
    soloMonetagOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
    rewardClaimedThisCycleRef.current = false;
    setRewardModalOpen(false);
    setRingProgress(0);

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      if (resetPotTimerRef.current) {
        elapsedMs = 0;
        resetPotTimerRef.current = false;
      }

      if (
        inWatchParty ||
        Boolean(watchPartyRoomRef.current) ||
        showUnifiedLobbyCardRef.current ||
        document.visibilityState !== 'visible' ||
        userPausedRef.current ||
        !isVideoPlayingRef.current ||
        rewardModalOpenRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        soloMonetagOpenRef.current ||
        partyMovieFinishedRef.current ||
        sponsorBreakOpenRef.current
      ) {
        return;
      }

      elapsedMs += delta;
      watchSecondsBufferRef.current += delta;
      if (watchSecondsBufferRef.current >= 5000) {
        const wholeSeconds = Math.floor(watchSecondsBufferRef.current / 1000);
        watchSecondsBufferRef.current -= wholeSeconds * 1000;
        onRecordWatchSecondsRef.current?.(wholeSeconds);
      }

      const pct = Math.min(100, (elapsedMs / cycleMs) * 100);
      setRingProgress(pct);

      if (pct >= 100 && !soloMonetagOpenRef.current && !rewardModalOpenRef.current) {
        elapsedMs = 0;
        setRingProgress(100);
        isVideoPlayingRef.current = false;
        setUserPaused(true);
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
  }, [episode.id, inWatchParty, watchPartyRoom, showUnifiedLobbyCard, isPrivateLobby, potReward]);

  const handleStagePreviewLimitReached = useCallback(() => {
    if (!effectiveArchiveLocked) return;
    previewLockOpenRef.current = true;
    isVideoPlayingRef.current = false;
    setPreviewLockOpen(true);
  }, [effectiveArchiveLocked]);

  const handleContinueAfterAd = () => {
    rewardModalOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
    rewardClaimedThisCycleRef.current = false;
    resetPotTimerRef.current = true;
    setRewardModalOpen(false);
    setRingProgress(0);
    setUserPaused(false);
  };

  const handleClaimBaseReward = async (amount: number) => {
    if (rewardClaimedThisCycleRef.current) {
      handleContinueAfterAd();
      return;
    }
    await awardCoinsOnly(amount);
    handleContinueAfterAd();
  };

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
    episodeSliceEndSec > 0
      ? episodeSliceEndSec
      : durationSec > 0
        ? durationSec
        : inWatchParty
          ? Math.max(
              typeof episode.totalDurationSeconds === 'number' && episode.totalDurationSeconds > 0
                ? episode.totalDurationSeconds
                : 1,
              Math.ceil(currentTimeSec)
            )
          : Math.max(PREVIEW_FREE_SECONDS, Math.ceil(currentTimeSec));

  useEffect(() => {
    effectiveDurationSecRef.current = effectiveDurationSec;
  }, [effectiveDurationSec]);

  const sliceSpanSec = Math.max(1, effectiveDurationSec - episodeSliceStartSec);
  const displayElapsedSec = Math.min(sliceSpanSec, Math.max(0, currentTimeSec - episodeSliceStartSec));
  const scrubFillPct = Math.min(100, Math.max(0, (displayElapsedSec / sliceSpanSec) * 100));
  const previewGatePct =
    !inWatchParty && isArchiveLocked && sliceSpanSec > 0
      ? Math.min(100, Math.max(0, (PREVIEW_FREE_SECONDS / sliceSpanSec) * 100))
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={episode.title}
      className={`fixed inset-0 w-screen h-[100dvh] bg-black overflow-hidden ${
        isExpandedFull ? 'z-[75]' : 'z-50'
      }`}
    >
      <div
        ref={playerContainerRef}
        className="fixed inset-0 w-screen h-[100dvh] bg-black overflow-hidden"
      >
        {/* Top Coin Pot Progress Bar (Solo Watch Only) */}
        {!inWatchParty && !watchPartyRoom && (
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
        )}
        {/* 1. Full-Screen Video Stage (Fills 100% of screen height behind transparent header & controls) */}
        <div
          onPointerDown={revealTopOverlay}
          className="absolute inset-0 w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center z-0"
        >
          <WatchVideoStage
            episode={episode}
            fitMode={isFitMode}
            paused={
              userPaused ||
              (inWatchParty && watchPartyRole === 'guest' && guestLocalPaused) ||
              showUnifiedLobbyCard ||
              rewardModalOpen ||
              previewLockOpen ||
              nextEpUnlockOpen ||
              partyMovieFinished ||
              partyEndedOverlayOpen ||
              isPartyEndedStatus ||
              sponsorBreakOpen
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
            watchPartyYoutubeId={watchPartyRoom?.youtubeVideoId || watchPartyRoom?.youtubeId}
            watchPartyDailymotionId={watchPartyRoom?.dailymotionId || watchPartyRoom?.dmId}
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
              onNextEpisode || (inWatchParty && watchPartyRole === 'host' && onSwitchWatchPartyEpisode)
                ? handleStageFallbackNextEpisode
                : undefined
            }
            onAutoplayMutedFallback={handleAutoplayMutedFallback}
          />

          {/* Brand Watermark Overlay Alternating Upper-Left / Upper-Right Every 20s */}
          <BrandWatermarkOverlay topClassName="top-[max(4.75rem,calc(env(safe-area-inset-top)+4rem))]" />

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
              ) : userPaused && !showUnifiedLobbyCard && !previewLockOpen && !nextEpUnlockOpen && !rewardModalOpen && !partyEndedOverlayOpen ? (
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
              onClick={handleTogglePlayPause}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  handleTogglePlayPause();
                }
              }}
              aria-label={userPaused ? 'Play episode' : 'Pause episode'}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="w-full h-full bg-transparent cursor-pointer flex items-center justify-center focus:outline-none"
            >
              {userPaused && !showUnifiedLobbyCard && !previewLockOpen && !nextEpUnlockOpen && !rewardModalOpen ? (
                <span className="w-16 h-16 rounded-full bg-black/75 backdrop-blur-md border-2 border-[#D4AF37] text-[#FCE7A2] flex items-center justify-center shadow-[0_0_28px_rgba(212,175,55,0.45)] transition-transform">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </span>
              ) : tapFeedback === 'play' ? (
                <span className="w-14 h-14 rounded-full bg-black/70 backdrop-blur-md border border-[#D4AF37]/80 text-[#FCE7A2] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.35)] pointer-events-none">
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
            const roomCapacity = isPrivateLobby
              ? WATCH_PARTY_PRIVATE_CAPACITY
              : WATCH_PARTY_PUBLIC_CAPACITY;
            const myParticipant = displayedParticipants.find((p) => p.uid === currentUid);
            const isMyGuestReady = Boolean(myParticipant?.isReady);
            const getInitials = (name: string) =>
              (name || 'P')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || '')
                .join('') || 'P';

            const canAffordCoins = playerTotalCoins >= WATCH_PARTY_ENTRY_COIN_COST;
            const shortfall = Math.max(0, WATCH_PARTY_ENTRY_COIN_COST - playerTotalCoins);

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="fixed inset-0 z-[25] bg-black/88 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
              >
                <div className="relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/55 bg-gradient-to-b from-[#1B150A]/95 via-[#0E0E14]/95 to-black/95 p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] space-y-4 text-center my-auto">
                  <button
                    type="button"
                    onClick={inWatchParty && onLeaveWatchParty ? onLeaveWatchParty : handleClose}
                    aria-label="Leave Watch Party Lobby"
                    className="absolute top-3.5 left-3.5 h-9 w-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer transition"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {watchPartyRole === 'host' && onEndWatchParty && (
                    <button
                      type="button"
                      onClick={() => void onEndWatchParty()}
                      aria-label="End Party"
                      className="absolute top-3.5 right-3.5 h-9 px-3 rounded-full bg-rose-950/75 hover:bg-rose-900/85 border border-rose-400/50 text-[11px] font-black text-rose-200 inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>End Party</span>
                    </button>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
                      <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
                      <span>
                        {!isPartyEntryUnlocked
                          ? 'Watch Party Lobby'
                          : watchPartyRole === 'host'
                            ? 'Ready to Start'
                            : 'Waiting for Host to Start...'}
                      </span>
                    </span>
                    <h2 className="text-base sm:text-lg font-display font-extrabold text-white line-clamp-2 pt-0.5">
                      {formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
                    </h2>
                    {normalizeCreatorHandle(episode.creatorHandle) && (
                      <div className="pt-0.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                          Created by {normalizeCreatorHandle(episode.creatorHandle)}
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] font-medium text-zinc-400">
                      {isPrivateLobby ? 'Private Screening Room' : 'Public Watch Party Room'} · Synced Playback
                    </p>
                  </div>

                  {/* Room Code & One-Tap Share Button */}
                  <div className="rounded-2xl bg-black/70 border border-[#D4AF37]/40 p-3 flex items-center justify-between gap-2">
                    <div className="text-left min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Room Code
                      </p>
                      <p className="font-mono-num text-lg sm:text-xl font-black tracking-widest text-[#FCE7A2] truncate">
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
                      className="min-h-[40px] px-3.5 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:brightness-105 active:scale-95 transition"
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
                  <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-left space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#FBBF24]" />
                        <span>Joined Viewers</span>
                      </span>
                      <span className="font-mono-num text-[#FCE7A2]">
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
                                  ? 'gold-gradient-bg text-[#181307] border-[#FFF3B0] shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                                  : isReady
                                    ? 'bg-emerald-500/25 text-emerald-100 border-emerald-400/75'
                                    : 'bg-zinc-800 text-zinc-200 border-white/25'
                              }`}
                            >
                              {getInitials(participant.username)}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0E0E14] flex items-center justify-center ${
                                isReady ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                            >
                              {isHostParticipant && <Crown className="w-2 h-2 text-[#0E0E14]" />}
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
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs"
                          >
                            <span className="inline-flex items-center gap-2 font-bold text-white truncate min-w-0">
                              <span
                                className={`w-6 h-6 rounded-full text-[9px] font-black flex items-center justify-center shrink-0 ${
                                  isHostParticipant
                                    ? 'gold-gradient-bg text-[#181307]'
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
                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${
                                  isHostParticipant
                                    ? 'bg-amber-400/20 text-[#FCE7A2] border border-amber-400/40'
                                    : 'bg-white/10 text-zinc-300'
                                }`}
                              >
                                {isHostParticipant && <Crown className="w-2.5 h-2.5 text-[#FBBF24]" />}
                                <span>{isHostParticipant ? 'Host' : 'Guest'}</span>
                              </span>

                              {!isHostParticipant && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 border ${
                                    isReady
                                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                                      : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                                  }`}
                                >
                                  {isReady ? <Check className="w-2.5 h-2.5" /> : null}
                                  <span>{isReady ? 'Ready' : 'Waiting'}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unified Gate Action: 20s Anti-Cheat Ad OR 2,000 Coins BEFORE unlock -> Host Start / Guest Wait AFTER unlock */}
                  {!isPartyEntryUnlocked ? (
                    <div className="space-y-2.5">
                      <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-400 font-medium">Your Wallet</span>
                        <span className="inline-flex items-center gap-1.5 font-mono-num font-extrabold text-[#FCE7A2]">
                          <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                          <span>{playerTotalCoins.toLocaleString()} Coins</span>
                        </span>
                      </div>

                      {partyAdEarlyError && (
                        <div
                          role="alert"
                          className="rounded-xl bg-rose-950/80 border border-rose-400/65 px-3 py-2.5 text-xs font-bold text-rose-200 flex items-center gap-2 text-left"
                        >
                          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                          <span>{partyAdEarlyError}</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={spendingPartyCoins}
                        onClick={() => {
                          try {
                            window.open(MONETAG_AD_URL, '_blank', 'noopener,noreferrer');
                          } catch {
                            // Mobile popup blockers handled by Open Partner Offer inside modal
                          }
                          setPartyAdEarlyError(null);
                          setLocalPartyOfferOpen(true);
                        }}
                        className="w-full min-h-[50px] px-4 rounded-2xl gold-gradient-bg text-[#181307] text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer disabled:opacity-60 transition"
                      >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>Watch {WATCH_PARTY_ENTRY_AD_SECONDS}s Ad to Enter</span>
                        <Play className="w-4 h-4 fill-current shrink-0" />
                      </button>

                      {onUnlockWatchPartyWithCoins && (
                        <div className="space-y-1">
                          <button
                            type="button"
                            disabled={!canAffordCoins || spendingPartyCoins}
                            onClick={async () => {
                              if (!canAffordCoins || spendingPartyCoins) return;
                              setPartyAdEarlyError(null);
                              setSpendingPartyCoins(true);
                              try {
                                await onUnlockWatchPartyWithCoins(watchPartyRoom);
                              } finally {
                                setSpendingPartyCoins(false);
                              }
                            }}
                            className={`w-full min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold inline-flex items-center justify-center gap-2 transition ${
                              canAffordCoins
                                ? 'bg-[#1A160B] hover:bg-[#241E0F] border-[#D4AF37]/70 text-[#FCE7A2] cursor-pointer active:scale-[0.98]'
                                : 'bg-white/[0.04] border-white/10 text-zinc-500 cursor-not-allowed'
                            }`}
                          >
                            {spendingPartyCoins ? (
                              <Loader2 className="w-4 h-4 animate-spin text-[#FBBF24]" />
                            ) : (
                              <Coins className="w-4 h-4 text-[#FBBF24] shrink-0" />
                            )}
                            <span>
                              {spendingPartyCoins
                                ? 'Unlocking Room...'
                                : `Spend ${WATCH_PARTY_ENTRY_COIN_COST.toLocaleString()} Coins · Enter Room`}
                            </span>
                          </button>
                          {!canAffordCoins && (
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                              <p className="text-[11px] font-medium text-amber-200/80">
                                Need {shortfall.toLocaleString()} more Coins — or watch {WATCH_PARTY_ENTRY_AD_SECONDS}s Ad above
                              </p>
                              {onOpenCoinStore && (
                                <button
                                  type="button"
                                  onClick={onOpenCoinStore}
                                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 text-zinc-950 text-[11px] font-black hover:brightness-105 active:scale-95 transition cursor-pointer whitespace-nowrap"
                                >
                                  Get Coins
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : watchPartyRole === 'host' ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={startingWatchParty}
                        onClick={() => void handleStartWatchPartyClick()}
                        className="w-full min-h-[52px] px-5 rounded-2xl bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FF007F] text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(255,42,109,0.55)] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 cursor-pointer transition"
                      >
                        {startingWatchParty ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Starting for Everyone...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current shrink-0" />
                            <span>▶ Start Video for Everyone</span>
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
                              : 'gold-gradient-bg text-[#181307] shadow-[0_8px_24px_rgba(251,191,36,0.45)] hover:brightness-105'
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

                      <div className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-amber-400/35 text-[#FCE7A2] text-xs font-bold inline-flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300 shrink-0" />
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
            !previewLockOpen &&
            !nextEpUnlockOpen &&
            !rewardModalOpen &&
            !partyMovieFinished &&
            !partyEndedOverlayOpen &&
            !sponsorBreakOpen && (
            <div className="pointer-events-none absolute inset-0 z-[26] flex items-center justify-center px-4 bg-transparent">
              <button
                type="button"
                onClick={handleUnmuteFromOverlay}
                aria-label="Tap to unmute audio"
                className="pointer-events-auto px-5 py-2.5 rounded-full bg-black/85 backdrop-blur-md border border-[#D4AF37]/80 text-[#FCE7A2] text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-[0_8px_32px_rgba(0,0,0,0.85)] hover:brightness-110 active:scale-95 cursor-pointer focus:outline-none transition animate-pulse"
              >
                <Volume2 className="w-4 h-4 text-[#FBBF24]" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* 2. Floating Transparent Header (Watch Party & Solo: Back, Room Code, Fill/Fit, Fullscreen, Mute) */}
          {!showUnifiedLobbyCard && (
            <header
              onPointerDown={revealTopOverlay}
              className={`absolute inset-x-0 top-0 z-30 px-2.5 sm:px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-6 bg-gradient-to-b from-black/75 via-black/35 to-transparent transition-all duration-300 ${
                topOverlayVisible
                  ? 'opacity-100 translate-y-0 pointer-events-none'
                  : 'opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <div
                className={`w-full px-0.5 py-0.5 flex items-center justify-between gap-2 ${
                  topOverlayVisible ? 'pointer-events-auto' : 'pointer-events-none'
                }`}
              >
                {/* Left: Back Button + Room Code & Live Viewer Count (or Solo Title) */}
                <div className="min-w-0 flex-1 flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={inWatchParty && onLeaveWatchParty ? onLeaveWatchParty : handleClose}
                    aria-label={inWatchParty ? 'Leave watch party' : 'Back to catalog'}
                    className="h-9 w-9 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white hover:border-[#FBBF24] cursor-pointer shrink-0 transition"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {inWatchParty && watchPartyRoom ? (
                    <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">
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
                        className="h-8 px-2.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/20 hover:border-[#D4AF37]/70 inline-flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition"
                      >
                        <Radio className="w-3 h-3 text-emerald-400 animate-pulse shrink-0" />
                        <span className="font-mono-num text-[11px] font-black text-[#FCE7A2]">
                          {inviteCopied ? 'Copied!' : watchPartyRoom.roomCode || watchPartyRoom.roomId}
                        </span>
                        {inviteCopied ? (
                          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 text-amber-300/80 shrink-0" />
                        )}
                      </button>
                      <span className="h-8 px-2.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 font-mono-num text-[11px] font-bold text-white inline-flex items-center gap-1 shrink-0">
                        <Users className="w-3 h-3 text-[#FBBF24]" />
                        <span>
                          {Math.max(1, watchPartyViewerCount)}/{isPrivateLobby ? WATCH_PARTY_PRIVATE_CAPACITY : WATCH_PARTY_PUBLIC_CAPACITY}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <div className="min-w-0 flex-1 flex flex-col items-start gap-0.5">
                      <h1 className="w-full min-w-0 text-[11px] sm:text-xs font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate">
                        {formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
                      </h1>
                      {normalizeCreatorHandle(episode.creatorHandle) && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[10px] sm:text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)] backdrop-blur-md">
                          Created by {normalizeCreatorHandle(episode.creatorHandle)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {inWatchParty && watchPartyRoom ? (
                    <>
                      {watchPartyRole === 'host' && onSwitchWatchPartyEpisode && (
                        <button
                          type="button"
                          onClick={() => setPartySwitcherOpen(true)}
                          aria-label="Switch Episode"
                          title="Switch Episode"
                          className="h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-[#FCE7A2] text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                        >
                          <Tv className="w-3.5 h-3.5 text-amber-300" />
                          <span className="hidden sm:inline">Episodes</span>
                        </button>
                      )}

                      {watchPartyRole === 'host' && onEndWatchParty && (
                        <button
                          type="button"
                          onClick={() => void onEndWatchParty()}
                          aria-label="End Party"
                          title="End Party for Everyone"
                          className="h-9 px-2.5 rounded-full bg-rose-950/80 hover:bg-rose-900/90 backdrop-blur-md border border-rose-400/60 text-rose-100 text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
                        >
                          <Power className="w-3.5 h-3.5 text-rose-300" />
                          <span>End Party</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsFitMode((prev) => !prev)}
                        aria-pressed={isFitMode}
                        aria-label={isFitMode ? 'Fit mode — tap for Fill' : 'Fill mode — tap for Fit'}
                        title={isFitMode ? 'Fit — tap for Fill' : 'Fill — tap for Fit'}
                        className={`h-9 px-2.5 rounded-full border text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                          isFitMode
                            ? 'border-[#FBBF24] bg-[#241A07]/90 text-[#FFF3B0]'
                            : 'border-white/20 bg-black/50 text-[#FCE7A2] hover:border-[#D4AF37]/60'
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
                        onClick={handleToggleBrowserFullscreen}
                        aria-label="Toggle Fullscreen"
                        title="Toggle Fullscreen"
                        className="h-9 w-9 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-[#FCE7A2] flex items-center justify-center hover:border-[#FBBF24] cursor-pointer shrink-0 transition"
                      >
                        <Maximize2 className="w-4 h-4 text-[#D4AF37]" />
                      </button>

                      <button
                        type="button"
                        onClick={handleWatchPartyToggleMute}
                        aria-pressed={!effectiveMuted}
                        aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
                        className={`h-9 w-9 rounded-full backdrop-blur-md border flex items-center justify-center transition cursor-pointer shrink-0 ${
                          effectiveMuted
                            ? 'border-white/20 bg-black/55 text-zinc-200 hover:text-white'
                            : 'border-[#D4AF37]/65 bg-black/55 text-[#FCE7A2]'
                        }`}
                      >
                        {effectiveMuted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                        )}
                      </button>
                    </>
                  ) : (
                    <>
                      {onOpenWatchPartyLobby && (
                        <button
                          type="button"
                          onClick={() => onOpenWatchPartyLobby(episode)}
                          aria-label="Open Watch Party"
                          className="h-7 px-2 rounded-full bg-gradient-to-r from-[#241A07]/95 to-black/85 border border-[#D4AF37]/70 text-[#FCE7A2] text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[#FBBF24] cursor-pointer transition"
                        >
                          <Users className="w-3 h-3 text-[#FBBF24]" />
                          <span>Party</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsFitMode((prev) => !prev)}
                        aria-pressed={isFitMode}
                        aria-label={isFitMode ? 'Fit mode — tap for Fill' : 'Fill mode — tap for Fit'}
                        title={isFitMode ? 'Fit — tap for Fill' : 'Fill — tap for Fit'}
                        className={`h-7 px-2 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                          isFitMode
                            ? 'border-[#FBBF24] bg-[#241A07]/90 text-[#FFF3B0]'
                            : 'border-white/20 bg-black/50 text-[#FCE7A2] hover:border-[#D4AF37]/60'
                        }`}
                      >
                        {isFitMode ? (
                          <Scan className="w-3 h-3 text-[#FBBF24]" />
                        ) : (
                          <ZoomIn className="w-3 h-3 text-[#D4AF37]" />
                        )}
                        <span>{isFitMode ? 'Fit' : 'Fill'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleBrowserFullscreen}
                        aria-label="Toggle Fullscreen"
                        title="Toggle Fullscreen"
                        className="h-7 w-7 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-[#FCE7A2] flex items-center justify-center hover:border-[#FBBF24] cursor-pointer shrink-0 transition"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                      </button>

                      <button
                        type="button"
                        onClick={onToggleMute}
                        aria-pressed={!effectiveMuted}
                        aria-label={effectiveMuted ? 'Unmute video' : 'Mute video'}
                        className={`h-7 w-7 rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 ${
                          effectiveMuted
                            ? 'border-white/20 bg-black/50 text-zinc-300 hover:text-white'
                            : 'border-[#D4AF37]/60 bg-black/50 text-[#FCE7A2]'
                        }`}
                      >
                        {effectiveMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </header>
          )}

          {/* Persistent Floating Golden Coin Pot + SPIN Button Stack (Solo Watch Page Only - completely hidden in Public & Private Lobby Rooms) */}
          {!inWatchParty && !watchPartyRoom && (
            <div className="pointer-events-none fixed right-3 bottom-44 z-20 flex flex-col items-center gap-3.5">
              <GoldenCoinPotWidget
                progress={ringProgress}
                rewardAmount={potReward}
                isInWatchLobby={Boolean(inWatchParty || watchPartyRoom)}
                activeLobby={Boolean(inWatchParty || watchPartyRoom)}
                isActive={
                  !userPaused &&
                  !rewardModalOpen &&
                  !previewLockOpen &&
                  !nextEpUnlockOpen &&
                  !sponsorBreakOpen
                }
              />
              {onOpenSpinWheel && <LuckySpinFloatingButton onClick={onOpenSpinWheel} />}
            </div>
          )}

          {isVideoStalledOver5s && (
            <div className="pointer-events-none absolute top-[max(3.25rem,calc(env(safe-area-inset-top)+2.9rem))] right-3 z-30">
              <button
                type="button"
                onClick={() => {
                  setIsVideoStalledOver5s(false);
                  setVideoReloadNonce((prev) => prev + 1);
                }}
                className="pointer-events-auto min-h-[28px] px-2.5 rounded-full bg-black/80 hover:bg-black/95 backdrop-blur-md border border-[#D4AF37]/60 text-[11px] font-bold text-[#FCE7A2] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_12px_rgba(212,175,55,0.28)] transition"
              >
                <RotateCcw className="w-3 h-3 text-[#D4AF37] shrink-0" />
                <span>Reload</span>
              </button>
            </div>
          )}

          {/* Flying Coin Burst Feedback (Solo Watch Page Only) */}
          {!inWatchParty && !watchPartyRoom && flyingBurst && (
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

          {/* Floating Preview Pill on Solo Watch Player */}
          {!inWatchParty && !watchPartyRoom && !previewLockOpen && !rewardModalOpen && (
            <div
              className={`absolute left-3.5 z-25 pointer-events-auto ${
                normalizeCreatorHandle(episode.creatorHandle)
                  ? 'top-[max(4.85rem,calc(env(safe-area-inset-top)+4.1rem))]'
                  : 'top-[max(4rem,calc(env(safe-area-inset-top)+3.25rem))]'
              }`}
            >
              <button
                type="button"
                onClick={() => onOpenWatchPartyLobby?.(episode, { tab: 'create' })}
                className="min-h-[36px] px-3 rounded-full bg-black/65 backdrop-blur-md border border-indigo-500/40 hover:border-indigo-400 text-indigo-100 text-[11px] font-bold inline-flex items-center gap-1.5 shadow-[0_4px_16px_rgba(99,102,241,0.3)] hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
              >
                <span>🎬</span>
                <span>5-Min Preview · Watch Full Movie in Lobby</span>
                <span className="text-indigo-300 font-extrabold">→</span>
              </button>
            </div>
          )}

          {/* 5-Minute Cliffhanger End-of-Preview Overlay (Solo Only) */}
          {!inWatchParty && previewLockOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Preview Ended — Watch Full Movie in Lobby"
              className="absolute inset-0 z-[60] bg-[#07080F]/92 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative w-full max-w-sm rounded-3xl bg-[#111322] border border-indigo-500/40 shadow-[0_0_60px_rgba(99,102,241,0.3)] p-6 text-center space-y-5 overflow-hidden">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
                  <Users className="w-7 h-7" />
                </div>

                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-[10px] font-black uppercase tracking-wider text-indigo-300">
                    <Sparkles className="w-3 h-3 text-violet-400" />
                    <span>5-Min Preview Ended</span>
                  </span>
                  <h3 className="text-lg sm:text-xl font-display font-bold text-white leading-snug">
                    Preview Ended — Watch the Full 1h 45m Movie in a Watch Lobby!
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Stream the complete movie live &amp; invite friends to chat with you
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      setPreviewLockOpen(false);
                      previewLockOpenRef.current = false;
                      if (onCreateAndShareLobby) {
                        await onCreateAndShareLobby(episode);
                      } else {
                        onOpenWatchPartyLobby?.(episode, { tab: 'create' });
                      }
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/35 cursor-pointer transition"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>Create Lobby &amp; Invite Friends</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPreviewLockOpen(false);
                      previewLockOpenRef.current = false;
                      onOpenWatchPartyLobby?.(episode, { tab: 'join' });
                    }}
                    className="w-full min-h-[44px] px-4 rounded-2xl bg-[#07080F] border border-indigo-500/30 hover:border-indigo-400 text-indigo-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Join Public Lobby</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      previewElapsedMsRef.current = 0;
                      previewLockOpenRef.current = false;
                      setCurrentTimeSec(episodeSliceStartSec);
                      currentTimeSecRef.current = episodeSliceStartSec;
                      setPreviewLockOpen(false);
                      isVideoPlayingRef.current = true;
                      setPreviewReplayNonce((prev) => prev + 1);
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer pt-1"
                  >
                    Replay Preview
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5-Minute Episode Boundary -> "Episode Finished — Unlock Next Ep" (Solo Only) */}
          {resolvedNextEpisode && !inWatchParty && (
            <MovieUnlockOverlay
              open={nextEpUnlockOpen && !effectiveArchiveLocked}
              movieTitle={formatEpisodeDisplayTitle(
                resolvedNextEpisode.series,
                resolvedNextEpisode.episodeLabel,
                resolvedNextEpisode.title
              )}
              playerTotalCoins={playerTotalCoins}
              sponsorUrl={episode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
              unlockCost={FULL_EPISODE_UNLOCK_COINS}
              badgeText="5-Minute Episode Ended"
              headlineText="Episode Finished — Unlock Next Ep"
              unlockButtonText={`Spend ${FULL_EPISODE_UNLOCK_COINS.toLocaleString()} Coins · Unlock Next Ep`}
              replayButtonText="Replay Episode"
              onStartSponsorReward={onStartSponsorReward}
              onUnlock={async () => {
                if (!onUnlockArchiveMovie) return false;
                const ok = await onUnlockArchiveMovie(
                  resolvedNextEpisode.id,
                  formatEpisodeDisplayTitle(
                    resolvedNextEpisode.series,
                    resolvedNextEpisode.episodeLabel,
                    resolvedNextEpisode.title
                  )
                );
                if (ok) {
                  nextEpUnlockOpenRef.current = false;
                  setNextEpUnlockOpen(false);
                  if (onNextEpisode) {
                    onNextEpisode();
                  }
                }
                return ok;
              }}
              onUnlockWithAd={
                onUnlockArchiveMovieWithAd
                  ? async () => {
                      const ok = await onUnlockArchiveMovieWithAd(
                        resolvedNextEpisode.id,
                        formatEpisodeDisplayTitle(
                          resolvedNextEpisode.series,
                          resolvedNextEpisode.episodeLabel,
                          resolvedNextEpisode.title
                        )
                      );
                      if (ok) {
                        nextEpUnlockOpenRef.current = false;
                        setNextEpUnlockOpen(false);
                        if (onNextEpisode) {
                          onNextEpisode();
                        }
                      }
                      return ok;
                    }
                  : undefined
              }
              onReplayPreview={() => {
                nextEpUnlockOpenRef.current = false;
                setNextEpUnlockOpen(false);
                setPartyMovieFinished(false);
                setCurrentTimeSec(episodeSliceStartSec);
                currentTimeSecRef.current = episodeSliceStartSec;
                setUserPaused(false);
                isVideoPlayingRef.current = true;
                setSeekRequest({ time: episodeSliceStartSec, nonce: Date.now() });
              }}
              onGoToBoost={
                onGoToBoost
                  ? () => {
                      handleClose();
                      onGoToBoost();
                    }
                  : undefined
              }
              onClose={() => {
                nextEpUnlockOpenRef.current = false;
                setNextEpUnlockOpen(false);
                setPartyMovieFinished(true);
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

          {/* Active Watch Party Timeline Scrubber (Host) + Next & Guest Sync to Host Bar */}
          {inWatchParty &&
            watchPartyRoom &&
            !showUnifiedLobbyCard &&
            !isWaitingRoom &&
            !partyEndedOverlayOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-none absolute inset-x-0 bottom-[max(3.6rem,calc(env(safe-area-inset-bottom)+3.25rem))] z-30 px-3 sm:px-4"
              >
                <div className="pointer-events-auto w-full rounded-2xl bg-[#090B16]/85 backdrop-blur-md border border-indigo-500/35 px-2.5 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.65)] flex items-center gap-2">
                  {watchPartyRole === 'host' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        aria-label={userPaused ? 'Play Watch Party video' : 'Pause Watch Party video'}
                        className="w-8 h-8 rounded-full bg-indigo-600/90 hover:bg-indigo-500 border border-indigo-300/50 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-md active:scale-95 transition"
                      >
                        {userPaused ? (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <div className="group/wpscrub relative flex-1 flex items-center h-6 touch-none">
                        <div className="pointer-events-none relative w-full h-1.5 group-hover/wpscrub:h-2 rounded-full bg-white/15 overflow-hidden transition-all duration-150">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-400 shadow-[0_0_10px_rgba(129,140,248,0.85)] transition-[width] duration-150 ease-linear"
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
                          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-indigo-200 border border-indigo-950 shadow-[0_0_10px_rgba(129,140,248,0.95)] transition-all duration-150"
                          style={{ left: `${scrubFillPct}%` }}
                        />
                      </div>

                      <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-indigo-100 tabular-nums shrink-0">
                        {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                      </span>

                      <button
                        type="button"
                        onClick={handleHostNextButtonClick}
                        aria-label={watchPartyQueueNextEpisode ? 'Play next episode' : 'Next'}
                        className="min-h-[30px] px-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 border border-indigo-400/50 text-white text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(99,102,241,0.45)] cursor-pointer active:scale-95 transition"
                      >
                        <span>Next</span>
                        <SkipForward className="w-3 h-3 fill-current shrink-0" />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="relative flex-1 flex items-center h-2 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-[width] duration-150 ease-linear"
                          style={{ width: `${scrubFillPct}%` }}
                        />
                      </div>

                      <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-indigo-200/90 tabular-nums shrink-0">
                        {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                      </span>

                      <button
                        type="button"
                        disabled={syncingGuest}
                        onClick={() => void handleGuestSyncToHostClick()}
                        className="min-h-[30px] px-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 border border-indigo-400/50 text-white text-[10px] sm:text-[11px] font-black inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_14px_rgba(99,102,241,0.5)] cursor-pointer active:scale-95 disabled:opacity-60 transition"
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
              aria-label="Watch Party Ended — Thanks for Watching!"
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="relative w-full max-w-sm rounded-3xl bg-[#090A14] border border-indigo-500/60 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.95),0_0_50px_rgba(99,102,241,0.35)] ring-1 ring-inset ring-indigo-400/15 flex flex-col items-center text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-[0_0_24px_rgba(99,102,241,0.55)]">
                  <Sparkles className="w-7 h-7" />
                </div>

                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-200 border border-indigo-400/45">
                    Room Finished
                  </span>
                  <h3 className="text-lg sm:text-xl font-display font-extrabold text-white leading-snug">
                    Watch Party Ended — Thanks for Watching!
                  </h3>
                  <p className="text-xs text-slate-300 line-clamp-2">
                    {sanitizeVideoTitle(episode.title)}
                  </p>
                  {watchPartyRole === 'guest' && (
                    <p className="font-mono-num text-xs font-extrabold text-indigo-300 pt-1">
                      Closing room in {guestEndCountdownSec}s...
                    </p>
                  )}
                </div>

                <div className="flex flex-col w-full gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveWatchPartyRef.current?.();
                      onOpenWatchPartyLobby?.(episode, { tab: 'create' });
                    }}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 hover:brightness-110 active:scale-[0.98] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(99,102,241,0.45)] cursor-pointer transition"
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

          {/* End-of-Episode Overlay (Solo & Multi-Episode Watch Party Queue): Dark-gold 'Episode Complete' card */}
          {partyMovieFinished && !partyEndedOverlayOpen && !sponsorBreakOpen && !effectiveArchiveLocked && (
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
                    {sanitizeVideoTitle(episode.title)}
                  </h3>
                  {(inWatchParty ? watchPartyQueueNextEpisode : resolvedNextEpisode) ? (
                    <div className="space-y-1 pt-0.5">
                      <p className="text-xs font-semibold text-zinc-300 line-clamp-1">
                        Up next:{' '}
                        {formatEpisodeDisplayTitle(
                          (inWatchParty ? watchPartyQueueNextEpisode : resolvedNextEpisode)!.series,
                          (inWatchParty ? watchPartyQueueNextEpisode : resolvedNextEpisode)!.episodeLabel,
                          (inWatchParty ? watchPartyQueueNextEpisode : resolvedNextEpisode)!.title
                        )}
                      </p>
                      <p className="font-mono-num text-xs font-extrabold text-[#FBBF24]">
                        {inWatchParty
                          ? watchPartyRole === 'guest'
                            ? `Next Episode starting in ${outroCountdownSec}s... (Synced with Host)`
                            : `Next Episode starting in ${outroCountdownSec}s...`
                          : 'Confirm below to advance to the next episode'}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      You finished this title! Return to the lobby to pick another drama.
                    </p>
                  )}
                </div>

                <div className="flex flex-col w-full gap-2 pt-1">
                  {inWatchParty &&
                  watchPartyRole === 'host' &&
                  watchPartyQueueNextEpisode &&
                  onSwitchWatchPartyEpisode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPartyMovieFinished(false);
                        void handleHostRequestSwitchEpisode(watchPartyQueueNextEpisode);
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.45)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4 fill-current shrink-0" />
                      <span>Play Next Now</span>
                    </button>
                  ) : !inWatchParty && resolvedNextEpisode && onNextEpisode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPartyMovieFinished(false);
                        setSponsorBreakOpen(false);
                        if (!unlockedSet.has(resolvedNextEpisode.id) && onUnlockArchiveMovieWithAd) {
                          void onUnlockArchiveMovieWithAd(
                            resolvedNextEpisode.id,
                            formatEpisodeDisplayTitle(
                              resolvedNextEpisode.series,
                              resolvedNextEpisode.episodeLabel,
                              resolvedNextEpisode.title
                            )
                          );
                        }
                        if (onSelectEpisode && resolvedNextEpisode) {
                          onSelectEpisode(resolvedNextEpisode);
                        }
                        onNextEpisode(undefined, resolvedNextEpisode);
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(251,191,36,0.45)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4 fill-current shrink-0" />
                      <span>Play Next Now</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/50 bg-white/[0.07] hover:bg-white/[0.13] text-[#FCE7A2] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span>Back to Lobby</span>
                  </button>

                  {(!inWatchParty || watchPartyRole === 'host') && (
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      {inWatchParty && watchPartyRole === 'host' && (
                        <button
                          type="button"
                          onClick={() => setPartySwitcherOpen(true)}
                          className="min-h-[36px] px-3 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Tv className="w-3.5 h-3.5 text-amber-300" />
                          <span>Pick Another Title</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          replayIgnoreUntilRef.current = Date.now() + 2000;
                          setPartyMovieFinished(false);
                          setOutroCountdownSec(5);
                          setCurrentTimeSec(episodeStartSec);
                          currentTimeSecRef.current = episodeStartSec;
                          setUserPaused(false);
                          isVideoPlayingRef.current = true;
                          setSeekRequest({ time: episodeStartSec, nonce: Date.now(), force: true });
                          if (inWatchParty && watchPartyRole === 'host') {
                            onSyncHostPlaybackRef.current?.({
                              isPlaying: true,
                              currentTime: episodeStartSec,
                              basePosition: episodeStartSec,
                              startedAt: Date.now(),
                            });
                          }
                        }}
                        className="min-h-[36px] px-3 rounded-xl text-zinc-400 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Replay Episode</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Structured Interstitial Modal: 'Sponsor Break (5s)' (Solo Watch Only — Hidden in Watch Party) */}
          {!inWatchParty && sponsorBreakOpen && (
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
                    {resolvedNextEpisode
                      ? `Next episode "${formatEpisodeDisplayTitle(resolvedNextEpisode.series, resolvedNextEpisode.episodeLabel, resolvedNextEpisode.title)}" starting in ${sponsorBreakSecondsLeft}s...`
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

                <button
                  type="button"
                  onClick={handleClose}
                  className="text-[11px] font-semibold text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  Back to Lobby
                </button>
              </div>
            </div>
          )}
          {/* 3. Solo Watch: Floating Dark-Gradient Bottom Overlay (Scrubber + Next Ep + BottomAdBanner directly above BottomNavBar) */}
          {!inWatchParty && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/75 to-transparent pt-6 pb-[max(0.65rem,env(safe-area-inset-bottom))] px-2.5 sm:px-4 flex flex-col gap-1"
            >
              <div className="w-full flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  aria-label={userPaused ? 'Play episode' : 'Pause episode'}
                  className="w-7 h-7 rounded-full bg-black/75 border border-[#D4AF37]/60 text-[#FCE7A2] flex items-center justify-center shrink-0 cursor-pointer hover:border-[#FBBF24] transition"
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
                      className="h-full rounded-full bg-gradient-to-r from-[#FF5E00] via-[#FF2A6D] to-[#FBBF24] shadow-[0_0_10px_rgba(251,191,36,0.75)] transition-[width] duration-150 ease-linear"
                      style={{ width: `${scrubFillPct}%` }}
                    />
                    {!isPrivateLobby && previewGatePct !== null && (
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
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 group-hover/scrub:w-3.5 group-hover/scrub:h-3.5 group-active/scrub:w-3.5 group-active/scrub:h-3.5 rounded-full bg-[#FCE7A2] border border-[#181307] shadow-[0_0_10px_rgba(251,191,36,0.95)] transition-all duration-150"
                    style={{ left: `${scrubFillPct}%` }}
                  />
                </div>

                <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-zinc-400 tabular-nums shrink-0">
                  {formatPlaybackClock(displayElapsedSec)} / {formatPlaybackClock(sliceSpanSec)}
                </span>

                {effectiveArchiveLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      previewLockOpenRef.current = true;
                      isVideoPlayingRef.current = false;
                      setPreviewLockOpen(true);
                    }}
                    className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Unlock Full ({FULL_EPISODE_UNLOCK_COINS})</span>
                  </button>
                ) : onNextEpisode && hasNextEpisode ? (
                  <button
                    type="button"
                    onClick={() => onNextEpisode()}
                    className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
                  >
                    <span>Next Ep</span>
                    <SkipForward className="w-3 h-3 fill-current shrink-0" />
                  </button>
                ) : episode.archiveIdentifier ? (
                  <span className="min-h-[26px] px-2 rounded-full bg-emerald-950/85 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    <Unlock className="w-3 h-3 shrink-0" />
                    <span>Unlocked</span>
                  </span>
                ) : null}
              </div>

              <div className="w-full flex flex-col items-center justify-center">
                <BottomAdBanner />
                <p className="text-[9px] text-zinc-400 text-center mt-0.5 leading-tight px-2">
                  18+ Only • Winners know when to stop • National Responsible Gambling: 0800 006 008
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Celebratory Coin Ring Complete (+1000 / AD Double Rewards x2 +2000) Modal (Solo Watch Page Only) */}
      {!inWatchParty && !watchPartyRoom && (
        <DoubleRewardModal
          open={rewardModalOpen}
          baseCoins={potReward}
          sponsorUrl={episode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
          episodeTitle={`${episode.series} — ${episode.episodeLabel}`}
          onStartSponsorReward={onStartSponsorReward}
          onClaimDouble={() => {
            if (rewardClaimedThisCycleRef.current) return Promise.resolve();
            return awardCoinsOnly(potReward * 2);
          }}
          onContinueAfterAd={handleContinueAfterAd}
          onCancelAd={handleContinueAfterAd}
          onClaimBase={() => handleClaimBaseReward(potReward)}
          onWatchMovieInLobby={async () => {
            setRewardModalOpen(false);
            if (onCreateAndShareLobby) {
              await onCreateAndShareLobby(episode);
            } else {
              onOpenWatchPartyLobby?.(episode, { tab: 'create' });
            }
          }}
        />
      )}

      <WatchPartyEntryAdModal
        open={localPartyOfferOpen && !isPartyEntryUnlocked}
        roomCode={watchPartyRoom?.roomCode || watchPartyRoom?.roomId}
        roomTitle={watchPartyRoom?.title || watchPartyRoom?.episodeTitle}
        sponsorUrl={episode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
        playerCoins={playerTotalCoins}
        entryCoinCost={WATCH_PARTY_ENTRY_COIN_COST}
        onComplete={async () => {
          setLocalPartyOfferOpen(false);
          setPartyAdEarlyError(null);
          const activeRoom = watchPartyRoomRef.current;
          if (activeRoom) {
            await Promise.resolve(onUnlockWatchPartyWithAdRef.current?.(activeRoom));
          }
        }}
        onEnterWithCoins={
          watchPartyRoom && onUnlockWatchPartyWithCoins
            ? async () => {
                const ok = await onUnlockWatchPartyWithCoins(watchPartyRoom);
                if (ok) {
                  setLocalPartyOfferOpen(false);
                  setPartyAdEarlyError(null);
                }
                return ok;
              }
            : undefined
        }
        onOpenCoinStore={onOpenCoinStore}
        onEarlyExit={(msg) => {
          setPartyAdEarlyError(msg || WATCH_PARTY_AD_EXITED_EARLY_MESSAGE);
        }}
        onCancel={() => setLocalPartyOfferOpen(false)}
      />
    </div>
  );
};
