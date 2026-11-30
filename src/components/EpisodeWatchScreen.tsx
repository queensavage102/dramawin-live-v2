import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Crown,
  Film,
  Loader2,
  Lock,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scan,
  Share2,
  SkipForward,
  Tv,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
} from 'lucide-react';
import { buildYouTubeNoCookieEmbedUrl } from '../../api/_dramaFeedCore';
import {
  COIN_POT_BASE_REWARD,
  DAILYMOTION_PLAYER_ID,
  DEFAULT_SPONSOR_URL,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  buildWatchPartyInviteLink,
  extractYouTubeId,
  getCleanDailymotionId,
  getEpisodeSeriesId,
  isValidDailymotionId,
  resolveVideoSource,
  sanitizeMediaUrl,
} from '../constants';
import {
  computeWatchPartyLiveTime,
  fetchWatchPartyRoom,
  isWatchPartyRoomOpen,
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
  getYouTubePlayerDuration,
  getYouTubePlayerTime,
  YTPlayerInstance,
} from '../utils/youtubeIframeApi';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { BottomAdBanner } from './BottomAdBanner';
import { DoubleRewardModal } from './DoubleRewardModal';
import { IsolatedHtml5Video, IsolatedYouTubeIframe } from './IsolatedYouTubeIframe';
import { MovieUnlockOverlay } from './MovieUnlockOverlay';
import { RealisticGoldCoin } from './RealisticGoldCoin';
import {
  WatchPartyOverlay,
  WatchPartyReactionDock,
} from './WatchPartyOverlay';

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
  onOpenWatchPartyLobby?: (currentEpisode: DramaEpisode) => void;
  onLeaveWatchParty?: () => void;
  onStartWatchParty?: () => Promise<void>;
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
  onNextEpisode?: (failedVideoId?: string) => void;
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
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  onVideoEnded?: () => void;
  onStallStateChange?: (stalledOver5s: boolean) => void;
  onFallbackNextEpisode?: (failedVideoId?: string) => void;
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
    onVideoEnded,
    onStallStateChange,
    onFallbackNextEpisode,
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
      // Capture start offset strictly when Watch Party videoId or explicit manual reload changes (never on 1s ticks, pause, mute, or seek)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolvedWatchPartyYoutubeId, resolvedWatchPartyDailymotionId, manualReloadNonce]);

    const wpYtSrc = useMemo(() => {
      if (!resolvedWatchPartyYoutubeId) return '';
      return buildYouTubeNoCookieEmbedUrl(resolvedWatchPartyYoutubeId, wpMountStartSec, {
        autoplay: !wpInitialPausedRef.current,
        muted: true,
      });
    }, [resolvedWatchPartyYoutubeId, wpMountStartSec]);

    const resolvedDirectUrl = useResolvedMediaUrl(
      videoSource.kind === 'direct' ? videoSource.url : ''
    );

    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const onPlayingChangeRef = useRef(onPlayingChange);
    const onVideoEndedRef = useRef(onVideoEnded);
    const onStallStateChangeRef = useRef(onStallStateChange);
    const onPreviewLimitReachedRef = useRef(onPreviewLimitReached);
    const onSliceEndReachedRef = useRef(onSliceEndReached);
    const onFallbackNextEpisodeRef = useRef(onFallbackNextEpisode);
    const onTimeUpdateRef = useRef(onTimeUpdate);
    const isPreviewLockedRef = useRef(isPreviewLocked);
    const episodeSliceEndSecRef = useRef(episodeSliceEndSec);
    const mutedRef = useRef(muted);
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

    const [retryCount, setRetryCount] = useState(0);
    const [isRecovering, setIsRecovering] = useState(false);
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
    const prevStageEpisodeIdRef = useRef(episode.id);
    const prevStageInWpRef = useRef(inWatchParty);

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
      const isInitialStageMount =
        prevStageEpisodeIdRef.current === episode.id &&
        prevStageInWpRef.current === inWatchParty &&
        prevWpYtIdRef.current === resolvedWatchPartyYoutubeId &&
        prevRawVideoUrlRef.current === rawVideoUrl;

      const chapterStart =
        typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
          ? Math.max(0, Math.floor(episode.startTime))
          : 0;
      const wpSameIframe =
        inWatchParty &&
        Boolean(resolvedWatchPartyYoutubeId) &&
        prevWpYtIdRef.current === resolvedWatchPartyYoutubeId;
      const sameRawUrl = prevRawVideoUrlRef.current === rawVideoUrl;

      prevStageEpisodeIdRef.current = episode.id;
      prevStageInWpRef.current = inWatchParty;
      prevWpYtIdRef.current = resolvedWatchPartyYoutubeId;
      prevRawVideoUrlRef.current = rawVideoUrl;

      if (isInitialStageMount && inWatchParty) {
        savedTimeRef.current = Math.max(chapterStart, latestWatchPartyTimeRef.current);
        pendingSeekRef.current = null;
      } else {
        savedTimeRef.current = chapterStart;
        pendingSeekRef.current = chapterStart;
        if (wpSameIframe && iframeReadyRef.current && (videoSource.kind === 'youtube' || resolvedWatchPartyYoutubeId)) {
          if (ytPlayerRef.current?.seekTo) {
            ytPlayerRef.current.seekTo(chapterStart, true);
            if (pausedRef.current) ytPlayerRef.current.pauseVideo?.();
            else ytPlayerRef.current.playVideo?.();
          } else {
            postYouTubeCommand(iframeRef.current, 'seekTo', [chapterStart, true]);
            postYouTubeCommand(iframeRef.current, pausedRef.current ? 'pauseVideo' : 'playVideo');
          }
          pendingSeekRef.current = null;
        } else if (!wpSameIframe && !sameRawUrl) {
          iframeReadyRef.current = false;
          knownDurationRef.current = 0;
        } else if (!inWatchParty) {
          iframeReadyRef.current = false;
          knownDurationRef.current = 0;
        }
      }
      lastProgressTimeRef.current = -1;
      if (!wpSameIframe && !sameRawUrl) {
        introSkippedKeyRef.current = '';
      }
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
        if (ytPlayerRef.current?.seekTo) {
          ytPlayerRef.current.seekTo(target, true);
          if (pausedRef.current) {
            ytPlayerRef.current.pauseVideo?.();
          } else {
            ytPlayerRef.current.playVideo?.();
          }
          pendingSeekRef.current = null;
        } else {
          postYouTubeCommand(iframeRef.current, 'seekTo', [target, true]);
          postYouTubeCommand(iframeRef.current, pausedRef.current ? 'pauseVideo' : 'playVideo');
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setCurrentTime', target);
        postVimeoCommand(iframeRef.current, pausedRef.current ? 'pause' : 'play');
      }
      if (videoRef.current) {
        try {
          const maxTime = Number.isFinite(videoRef.current.duration)
            ? Math.max(0, videoRef.current.duration - 0.5)
            : target;
          videoRef.current.currentTime = Math.min(target, maxTime);
          pendingSeekRef.current = null;
        } catch {
          // Ignore seek errors before readyState
        }
      }
    }, [seekRequest, videoSource.kind, inWatchParty, resolvedWatchPartyYoutubeId]);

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
      setIsRecovering(true);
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
        if (!paused && wasPaused && !inWatchParty && savedTimeRef.current > 0.5) {
          if (ytPlayerRef.current?.seekTo) {
            ytPlayerRef.current.seekTo(savedTimeRef.current, true);
          } else {
            postYouTubeCommand(iframeRef.current, 'seekTo', [savedTimeRef.current, true]);
          }
        }
        if (paused) {
          if (ytPlayerRef.current?.pauseVideo) {
            ytPlayerRef.current.pauseVideo();
          } else {
            postYouTubeCommand(iframeRef.current, 'pauseVideo');
          }
        } else {
          if (ytPlayerRef.current?.playVideo) {
            ytPlayerRef.current.playVideo();
          } else {
            postYouTubeCommand(iframeRef.current, 'playVideo');
          }
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, paused ? 'pause' : 'play');
      }

      if (videoRef.current) {
        videoRef.current.muted = muted;
        videoRef.current.volume = 1;
        videoRef.current.playbackRate = playbackRate;
        if (paused) {
          if (Number.isFinite(videoRef.current.currentTime) && videoRef.current.currentTime > 0) {
            savedTimeRef.current = videoRef.current.currentTime;
          }
          videoRef.current.pause();
          clearRecoveryTimers();
          clearStallPill();
        } else {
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
              // Ignore seek errors before readyState
            }
          }
          void videoRef.current.play().catch((err: unknown) => {
            if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
              videoRef.current.muted = true;
              void videoRef.current.play().catch(() => {});
            }
          });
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
    ]);

    useEffect(() => {
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));
      if (isYouTubeActive) {
        if (muted) {
          ytPlayerRef.current?.mute?.();
          postYouTubeCommand(iframeRef.current, 'mute');
        } else {
          ytPlayerRef.current?.unMute?.();
          ytPlayerRef.current?.setVolume?.(100);
          postYouTubeCommand(iframeRef.current, 'unMute');
          postYouTubeCommand(iframeRef.current, 'setVolume', [100]);
        }
      } else if (videoSource.kind === 'vimeo') {
        postVimeoCommand(iframeRef.current, 'setMuted', muted);
        postVimeoCommand(iframeRef.current, 'setVolume', muted ? 0 : 1);
      }
      if (videoRef.current) {
        videoRef.current.muted = muted;
        videoRef.current.volume = 1;
      }
    }, [muted, videoSource.kind, inWatchParty, resolvedWatchPartyYoutubeId, resolvedDirectUrl]);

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

    // Official YouTube IFrame API listener (YT.Player) keyed strictly on videoId in Watch Party so 1s ticks never reload iframe
    const ytAttachIdentity = inWatchParty
      ? resolvedWatchPartyYoutubeId
      : `${episode.id}:${videoSource.url}`;
    useEffect(() => {
      const isYouTubeActive =
        videoSource.kind === 'youtube' || (inWatchParty && Boolean(resolvedWatchPartyYoutubeId));
      if (!isYouTubeActive || !iframeRef.current) {
        ytPlayerRef.current = null;
        return;
      }
      const detach = attachYouTubeIframeApiPlayer(iframeRef.current, {
        onReady: (player) => {
          ytPlayerRef.current = player;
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
          }
        },
        onStateChange: (state, player) => {
          ytPlayerRef.current = player;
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
            if (!pausedRef.current && !inWatchParty) {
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
        ytPlayerRef.current = null;
        detach();
      };
    }, [
      videoSource.kind,
      inWatchParty,
      resolvedWatchPartyYoutubeId,
      ytAttachIdentity,
      currentYouTubeId,
      manualReloadNonce,
      retryCount,
      clearRecoveryTimers,
      clearStallPill,
      scheduleStallPill,
      maybeAutoSkipLongIntro,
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
      e.currentTarget.muted = mutedRef.current;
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
        void e.currentTarget.play().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
            videoRef.current.muted = true;
            void videoRef.current.play().catch(() => {});
          }
        });
      }
    }, []);

    const handleVideoCanPlay = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      setIsRecovering(false);
      setRecoveryFailed(false);
      if (videoRef.current && !pausedRef.current && videoRef.current.paused) {
        void videoRef.current.play().catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'NotAllowedError' && videoRef.current) {
            videoRef.current.muted = true;
            void videoRef.current.play().catch(() => {});
          }
        });
      }
    }, [clearRecoveryTimers, clearStallPill]);

    const handleVideoPlaying = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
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
        e.currentTarget.muted = mutedRef.current;
        e.currentTarget.volume = 1;
        e.currentTarget.playbackRate = playbackRateRef.current;
        const targetSeek = pendingSeekRef.current ?? savedTimeRef.current;
        if (
          targetSeek > 0.5 &&
          Math.abs(e.currentTarget.currentTime - targetSeek) > 1.2 &&
          Number.isFinite(e.currentTarget.duration)
        ) {
          try {
            e.currentTarget.currentTime = Math.min(
              targetSeek,
              Math.max(0, e.currentTarget.duration - 0.5)
            );
            pendingSeekRef.current = null;
          } catch {
            // Ignore seek errors
          }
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
        scheduleStallPill();
        if (stallTimerRef.current === null) {
          stallTimerRef.current = window.setTimeout(() => {
            stallTimerRef.current = null;
            triggerAutoRecover(true);
          }, 4500);
        }
      }
    }, [triggerAutoRecover, scheduleStallPill]);

    const handleVideoError = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      onPlayingChangeRef.current?.(false);
      if (currentYouTubeId) {
        markYouTubeVideoInvalid(currentYouTubeId);
      }
      if (onFallbackNextEpisodeRef.current) {
        onFallbackNextEpisodeRef.current(currentYouTubeId || undefined);
      } else {
        setIsRecovering(false);
        setRecoveryFailed(true);
      }
    }, [clearRecoveryTimers, clearStallPill, currentYouTubeId]);

    const handleVideoPause = useCallback(
      (e: React.SyntheticEvent<HTMLVideoElement>) => {
        if (e.currentTarget.currentTime > 0) {
          savedTimeRef.current = e.currentTarget.currentTime;
        }
        clearRecoveryTimers();
        clearStallPill();
        onPlayingChangeRef.current?.(false);
      },
      [clearRecoveryTimers, clearStallPill]
    );

    const handleVideoEnded = useCallback(() => {
      clearRecoveryTimers();
      clearStallPill();
      onPlayingChangeRef.current?.(false);
      onVideoEndedRef.current?.();
    }, [clearRecoveryTimers, clearStallPill]);

    const iframeClassName =
      'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center transition-transform duration-300 ease-out';

    const directVideoClassName = fitMode
      ? 'pointer-events-none absolute inset-0 z-0 w-full h-full bg-transparent object-contain scale-100 origin-center transition-transform duration-300 ease-out'
      : 'pointer-events-none absolute inset-0 z-0 w-full h-full bg-transparent object-cover scale-100 origin-center transition-transform duration-300 ease-out';

    const hasPoster = Boolean(episode.coverImage && episode.coverImage !== 'none');

    const recoveryOverlay = (isRecovering || recoveryFailed) && (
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
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/75 border border-amber-400/40 text-amber-200 text-xs font-semibold backdrop-blur-md">
            <RotateCcw className="w-3.5 h-3.5 animate-spin text-amber-300" />
            <span>Reconnecting video...</span>
          </div>
        )}
      </div>
    );

    const wpIframeClassName =
      'pointer-events-none absolute inset-0 z-0 w-full h-full border-0 block bg-black origin-center transition-transform duration-300 ease-out';

    const iframeScaleStyle = useMemo<React.CSSProperties>(
      () => ({
        transform: fitMode ? 'scale(1.50)' : 'scale(1.85)',
      }),
      [fitMode]
    );

    if (inWatchParty && resolvedWatchPartyYoutubeId && wpYtSrc) {
      return (
        <div className="relative flex-1 w-full h-full min-h-0 overflow-hidden bg-black flex items-center justify-center">
          <IsolatedYouTubeIframe
            iframeRef={iframeRef}
            iframeKey={`wp-yt-${resolvedWatchPartyYoutubeId}-${manualReloadNonce}`}
            src={wpYtSrc}
            title={sanitizeVideoTitle(episode.title)}
            onLoad={handleIframeLoad}
            onError={handleVideoError}
            referrerPolicy="strict-origin-when-cross-origin"
            allow={YOUTUBE_IFRAME_ALLOW}
            allowFullScreen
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
        <div className="relative flex-1 w-full h-full min-h-0 overflow-hidden bg-black flex items-center justify-center">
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

    if (videoSource.kind === 'direct' && resolvedDirectUrl) {
      return (
        <div className="relative w-full h-full flex-1 min-h-0 bg-black overflow-hidden flex items-center justify-center [container-type:size]">
          <IsolatedHtml5Video
            videoRef={videoRef}
            videoKey={`${episode.id}-${resolvedDirectUrl}-r${retryCount}`}
            src={resolvedDirectUrl}
            poster={hasPoster ? episode.coverImage : undefined}
            autoPlay
            muted={muted}
            onLoadedMetadata={handleVideoLoadedMetadata}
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
            className={directVideoClassName}
          />
          {recoveryOverlay}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-[#060608]">
        {hasPoster && (
          <img
            src={episode.coverImage}
            alt={episode.title}
            referrerPolicy="no-referrer"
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
  onOpenWatchPartyLobby,
  onLeaveWatchParty,
  onStartWatchParty,
  onSyncHostPlayback,
  onSwitchWatchPartyEpisode,
  onDeductSuperReactionCoins,
  onNotifyWatchParty,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onGoToBoost,
  onNextEpisode,
  onToggleMute,
  onAwardCoinPot,
  onStartSponsorReward,
  onMarkEpisodeWatched,
  onClose,
}) => {
  const inWatchParty = Boolean(watchPartyRoom && isWatchPartyRoomOpen(watchPartyRoom));
  const isWaitingRoom = Boolean(inWatchParty && watchPartyRoom?.status === 'waiting');
  const isPrivateLobby =
    inWatchParty && Boolean(watchPartyRoom?.isPrivate === true || watchPartyRoom?.isPublic === false);
  // When inside any Watch Lobby, disable 5-minute archive lock so synced playback plays uninterrupted
  const effectiveArchiveLocked = isArchiveLocked && !inWatchParty;
  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);
  const coinPotMultiplier = 1;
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
  const initialPartyLiveSec = useMemo(
    () =>
      inWatchParty && watchPartyRoom && watchPartyRoom.status !== 'waiting'
        ? computeWatchPartyLiveTime(watchPartyRoom)
        : 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [userPaused, setUserPaused] = useState(
    () =>
      inWatchParty && watchPartyRoom
        ? watchPartyRoom.status === 'waiting' || !watchPartyRoom.isPlaying
        : false
  );
  const [startingWatchParty, setStartingWatchParty] = useState(false);
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [videoReloadNonce, setVideoReloadNonce] = useState(0);
  const [isVideoStalledOver5s, setIsVideoStalledOver5s] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(initialPartyLiveSec);
  const [durationSec, setDurationSec] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{ time: number; nonce: number; force?: boolean } | null>(null);
  const playerTimeGetterRef = useRef<(() => number | null) | null>(null);
  const [partySwitcherOpen, setPartySwitcherOpen] = useState(false);
  const [partyChatDrawerOpen, setPartyChatDrawerOpen] = useState(false);
  const [partyUnreadCount, setPartyUnreadCount] = useState(0);
  const [partyTapToUnmute, setPartyTapToUnmute] = useState<boolean>(() => inWatchParty);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [partyMovieFinished, setPartyMovieFinished] = useState(false);
  const effectiveDurationSecRef = useRef<number>(0);

  useEffect(() => {
    setPartyChatDrawerOpen(false);
    setPartyUnreadCount(0);
    setPartyTapToUnmute(inWatchParty);
    setPartyMovieFinished(false);
    setNextEpUnlockOpen(false);
    setStartingWatchParty(false);
  }, [inWatchParty, watchPartyRoom?.roomId, episode.id]);

  const effectiveMuted = inWatchParty ? partyTapToUnmute || muted : muted;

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
    onToggleMute();
  }, [inWatchParty, partyTapToUnmute, muted, onToggleMute]);

  const handleShareInviteLink = useCallback(() => {
    if (!watchPartyRoom) return;
    const inviteUrl = buildWatchPartyInviteLink(watchPartyRoom.roomId);
    const copyFallback = () => {
      try {
        const el = document.createElement('textarea');
        el.value = inviteUrl;
        el.setAttribute('readonly', '');
        el.className = 'sr-only';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setInviteCopied(true);
        onNotifyWatchParty?.(
          `Invite link copied! (?room=${watchPartyRoom.roomId})`,
          'gold'
        );
        window.setTimeout(() => setInviteCopied(false), 2000);
      } catch {
        onOpenWatchPartyLobby?.(episode);
      }
    };

    const runNativeShare = () => {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        void navigator
          .share({
            title: `Join my Watch Party (${watchPartyRoom.roomId})`,
            text: `Watch "${episode.title}" live with me in DramaWin Watch Party (${watchPartyRoom.roomId})!`,
            url: inviteUrl,
          })
          .catch(() => {});
      }
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(inviteUrl)
        .then(() => {
          setInviteCopied(true);
          onNotifyWatchParty?.(
            `Invite link copied! (?room=${watchPartyRoom.roomId})`,
            'gold'
          );
          window.setTimeout(() => setInviteCopied(false), 2000);
          runNativeShare();
        })
        .catch(() => {
          copyFallback();
          runNativeShare();
        });
    } else {
      copyFallback();
      runNativeShare();
    }
  }, [watchPartyRoom, episode, onNotifyWatchParty, onOpenWatchPartyLobby]);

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
  const coinPotMultiplierRef = useRef(coinPotMultiplier);
  const onAwardRef = useRef(onAwardCoinPot);
  const onMarkEpisodeWatchedRef = useRef(onMarkEpisodeWatched);
  const onRecordWatchSecondsRef = useRef(onRecordWatchSeconds);
  const onRecordEpisodeCompletedRef = useRef(onRecordEpisodeCompleted);
  const onSyncHostPlaybackRef = useRef(onSyncHostPlayback);
  const episodeRef = useRef(episode);
  const isVideoPlayingRef = useRef(false);

  const watchPartyRoomRef = useRef(watchPartyRoom);

  useEffect(() => {
    watchPartyRoomRef.current = watchPartyRoom;
  }, [watchPartyRoom]);

  useEffect(() => {
    coinPotMultiplierRef.current = coinPotMultiplier;
  }, [coinPotMultiplier]);

  useEffect(() => {
    onSyncHostPlaybackRef.current = onSyncHostPlayback;
  }, [onSyncHostPlayback]);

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
      if (!room || !isWatchPartyRoomOpen(room)) return;
      if (rewardModalOpenRef.current || previewLockOpenRef.current || nextEpUnlockOpenRef.current) return;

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

      const episodeChanged = prevGuestEpisodeIdRef.current !== room.episodeId;
      prevGuestEpisodeIdRef.current = room.episodeId;

      const targetTime = computeWatchPartyLiveTime(room);
      const playerLocalTime = playerTimeGetterRef.current?.();
      const localTime =
        typeof playerLocalTime === 'number' && Number.isFinite(playerLocalTime)
          ? playerLocalTime
          : currentTimeSecRef.current;
      const drift = Math.abs(localTime - targetTime);

      if (forceSeek || episodeChanged || drift > 3) {
        currentTimeSecRef.current = targetTime;
        setCurrentTimeSec(targetTime);
        setSeekRequest({
          time: targetTime,
          nonce: Date.now(),
          force: forceSeek || episodeChanged,
        });
      }

      const durLimit = effectiveDurationSecRef.current;
      if (!hostPlaying && durLimit > 10 && targetTime >= durLimit - 2) {
        setPartyMovieFinished(true);
      } else if (hostPlaying) {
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
      setUserPaused(false);
      isVideoPlayingRef.current = true;
      currentTimeSecRef.current = 0;
      setCurrentTimeSec(0);
    } finally {
      setStartingWatchParty(false);
    }
  }, [inWatchParty, watchPartyRole, startingWatchParty, onStartWatchParty]);

  const { seriesEpNumber, seriesEpTotal, resolvedNextEpisode, isFinalSeriesEpisode } = useMemo(() => {
    const list = episodes || [];
    if (list.length === 0) {
      return {
        seriesEpNumber: 1,
        seriesEpTotal: 1,
        resolvedNextEpisode: null as DramaEpisode | null,
        isFinalSeriesEpisode: true,
      };
    }
    const activeSeriesId = watchPartyRoom?.seriesId || getEpisodeSeriesId(episode);
    const sameSeries = list
      .filter((e) => getEpisodeSeriesId(e) === activeSeriesId)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const pool = sameSeries.length > 0 ? sameSeries : [episode];
    let idxInPool = pool.findIndex((e) => e.id === episode.id);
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
        : typeof watchPartyRoom?.episodeIndex === 'number' && watchPartyRoom.episodeIndex >= 0
          ? watchPartyRoom.episodeIndex + 1
          : 1;
    const total = Math.max(pool.length, epNum);

    let nextEp: DramaEpisode | null = null;
    let finalInSeries = false;
    if (idxInPool >= 0 && idxInPool + 1 < pool.length) {
      nextEp = pool[idxInPool + 1];
    } else {
      finalInSeries = true;
      const otherSeries = list.filter((e) => getEpisodeSeriesId(e) !== activeSeriesId);
      if (otherSeries.length > 0) {
        nextEp = otherSeries[0];
      }
    }
    if (nextEp && nextEp.id === episode.id) {
      nextEp = null;
    }
    return {
      seriesEpNumber: epNum,
      seriesEpTotal: total,
      resolvedNextEpisode: nextEp,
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

  const handleSliceBoundaryReached = useCallback(() => {
    if (effectiveArchiveLocked) return;
    if (nextEpUnlockOpenRef.current || partyMovieFinished) return;
    markEpisodeFullyCompleted();
    setUserPaused(true);
    isVideoPlayingRef.current = false;

    const boundarySec = episodeSliceEndRef.current || currentTimeSecRef.current;
    if (inWatchParty && watchPartyRole === 'host') {
      onSyncHostPlaybackRef.current?.({
        isPlaying: false,
        currentTime: boundarySec,
        basePosition: boundarySec,
        startedAt: Date.now(),
      });
    }

    const canPromptNextEpUnlock =
      !inWatchParty &&
      Boolean(resolvedNextEpisode) &&
      !isFinalSeriesEpisode &&
      !unlockedSet.has(resolvedNextEpisode!.id) &&
      Boolean(onUnlockArchiveMovie || onUnlockArchiveMovieWithAd);

    if (canPromptNextEpUnlock) {
      nextEpUnlockOpenRef.current = true;
      setNextEpUnlockOpen(true);
    } else if (
      !inWatchParty &&
      resolvedNextEpisode &&
      !isFinalSeriesEpisode &&
      unlockedSet.has(resolvedNextEpisode.id) &&
      onNextEpisode
    ) {
      onNextEpisode();
    } else {
      setPartyMovieFinished(true);
    }
  }, [
    effectiveArchiveLocked,
    partyMovieFinished,
    markEpisodeFullyCompleted,
    inWatchParty,
    watchPartyRole,
    resolvedNextEpisode,
    isFinalSeriesEpisode,
    unlockedSet,
    onUnlockArchiveMovie,
    onUnlockArchiveMovieWithAd,
    onNextEpisode,
  ]);

  const handleSliceBoundaryReachedRef = useRef(handleSliceBoundaryReached);
  useEffect(() => {
    handleSliceBoundaryReachedRef.current = handleSliceBoundaryReached;
  }, [handleSliceBoundaryReached]);

  const handlePlayingChange = useCallback(
    (playing: boolean) => {
      if (
        !rewardModalOpenRef.current &&
        !previewLockOpenRef.current &&
        !nextEpUnlockOpenRef.current &&
        !soloMonetagOpenRef.current
      ) {
        isVideoPlayingRef.current = playing;
      }
    },
    []
  );

  const handleTogglePlayPause = useCallback(() => {
    if (isWaitingRoom) return;
    if (rewardModalOpenRef.current || previewLockOpenRef.current || nextEpUnlockOpenRef.current) return;
    if (inWatchParty && watchPartyRole === 'guest') {
      onNotifyWatchParty?.(
        `Synced to Host (${watchPartyRoom?.hostName || 'Host'})`,
        'neutral'
      );
      return;
    }
    const nextPaused = !userPaused;
    const nowMs = Date.now();
    setUserPaused(nextPaused);
    isVideoPlayingRef.current = !nextPaused;
    if (inWatchParty && watchPartyRole === 'host') {
      const liveTime = playerTimeGetterRef.current?.();
      const syncPos =
        typeof liveTime === 'number' && Number.isFinite(liveTime)
          ? liveTime
          : currentTimeSecRef.current;
      currentTimeSecRef.current = syncPos;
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
  }, [isWaitingRoom, inWatchParty, watchPartyRole, watchPartyRoom?.hostName, userPaused, onNotifyWatchParty]);

  const handleVideoEnded = useCallback(() => {
    handleSliceBoundaryReachedRef.current();
  }, []);

  const handleStageTimeUpdate = useCallback(
    (timeSec: number, durSec: number) => {
      lastRemoteTimeUpdateRef.current = Date.now();
      if (Number.isFinite(timeSec) && timeSec >= 0) {
        currentTimeSecRef.current = timeSec;
        setCurrentTimeSec(timeSec);
      }
      if (Number.isFinite(durSec) && durSec > 0) {
        setDurationSec(durSec);
      }

      const sliceEnd = episodeSliceEndRef.current;
      if (!effectiveArchiveLocked && sliceEnd > 0) {
        if (timeSec >= Math.max(sliceEnd - 45, sliceEnd * 0.85)) {
          markEpisodeFullyCompleted();
        }
        if (timeSec >= sliceEnd - 0.25) {
          currentTimeSecRef.current = sliceEnd;
          setCurrentTimeSec(sliceEnd);
          handleSliceBoundaryReachedRef.current();
          return;
        }
      } else if (Number.isFinite(durSec) && durSec >= 10) {
        if (timeSec >= durSec * 0.85) {
          markEpisodeFullyCompleted();
        }
        if (timeSec >= durSec - 1) {
          handleSliceBoundaryReachedRef.current();
        }
      }
    },
    [effectiveArchiveLocked, markEpisodeFullyCompleted]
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
        onSyncHostPlaybackRef.current?.({
          isPlaying: !userPaused,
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
    if (prevStatus === 'waiting' && nextStatus === 'playing') {
      setPartyMovieFinished(false);
      setUserPaused(false);
      isVideoPlayingRef.current = true;
      currentTimeSecRef.current = 0;
      setCurrentTimeSec(0);
      setSeekRequest({ time: 0, nonce: Date.now(), force: false });
    }
  }, [inWatchParty, watchPartyRoom]);

  // Sync Guest playback (play/pause + drift correction) to Host WatchPartyRoom state
  useEffect(() => {
    if (!inWatchParty || watchPartyRole !== 'guest' || !watchPartyRoom) return;
    syncGuestToRoomState(watchPartyRoom, false);
  }, [
    inWatchParty,
    watchPartyRole,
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

  // Host periodic playback sync heartbeat every 5 seconds (disabled while status === 'waiting')
  useEffect(() => {
    if (!inWatchParty || watchPartyRole !== 'host' || isWaitingRoom) return;
    const emitSync = () => {
      if (watchPartyRoomRef.current?.status === 'waiting') return;
      if (rewardModalOpenRef.current || previewLockOpenRef.current || nextEpUnlockOpenRef.current) return;
      const liveTime = playerTimeGetterRef.current?.();
      const syncPos =
        typeof liveTime === 'number' && Number.isFinite(liveTime)
          ? liveTime
          : currentTimeSecRef.current;
      currentTimeSecRef.current = syncPos;
      onSyncHostPlaybackRef.current?.({
        isPlaying: !userPaused,
        currentTime: syncPos,
        basePosition: syncPos,
        startedAt: Date.now(),
      });
    };
    const timer = window.setInterval(emitSync, 5000);
    return () => window.clearInterval(timer);
  }, [inWatchParty, watchPartyRole, isWaitingRoom, userPaused, episode.id]);

  const prevResetKeyRef = useRef<string>('');
  useEffect(() => {
    const resetKey = `${episode.id}:${episode.startTime ?? 0}:${watchPartyRoom?.roomId ?? ''}:${inWatchParty ? 1 : 0}`;
    const isFirstRun = prevResetKeyRef.current === '';
    prevResetKeyRef.current = resetKey;

    const activeRoom = watchPartyRoomRef.current;
    const initialPartyPaused =
      inWatchParty && activeRoom
        ? activeRoom.status === 'waiting' || !activeRoom.isPlaying
        : false;
    const episodeChapterStart =
      typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
        ? Math.max(0, Math.floor(episode.startTime))
        : 0;
    const initialPartyTime =
      inWatchParty && activeRoom
        ? activeRoom.status === 'waiting'
          ? 0
          : computeWatchPartyLiveTime(activeRoom)
        : episodeChapterStart;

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
    setRewardModalOpen(false);
    setPreviewLockOpen(false);
    setNextEpUnlockOpen(false);
    setPreviewReplayNonce(0);
    setRingProgress(0);
    setIsFitMode(false);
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
  }, [episode.id, episode.startTime, watchPartyRoom?.roomId, inWatchParty]);

  // 5-minute free preview timer & local fallback scrub clock (enforces ep.endTime slice boundary)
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
        nextEpUnlockOpenRef.current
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
          if (!effectiveArchiveLocked && !inWatchParty && durLimit > 10 && next >= durLimit) {
            currentTimeSecRef.current = durLimit;
            handleSliceBoundaryReachedRef.current();
            return durLimit;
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
  const userPausedRef = useRef(userPaused);
  const onStartSponsorRewardRef = useRef(onStartSponsorReward);

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  useEffect(() => {
    onStartSponsorRewardRef.current = onStartSponsorReward;
  }, [onStartSponsorReward]);

  const awardCoinsOnly = async (amount: number) => {
    if (awardingRef.current) return;
    awardingRef.current = true;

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

  // Unified 180-second (3-minute) Active Playback Coin Ring -> 10s Featured Partner Offer -> +1,000 Coins -> COIN RING COMPLETE Modal (Solo Watch ONLY; strictly disabled in Watch Party Lobby)
  useEffect(() => {
    if (inWatchParty) {
      setRingProgress(0);
      setRewardModalOpen(false);
      soloMonetagOpenRef.current = false;
      rewardCreditedViaOfferRef.current = false;
      return;
    }

    const cycleMs = 180_000;
    let elapsedMs = 0;
    let lastTick = Date.now();
    rewardModalOpenRef.current = false;
    resetPotTimerRef.current = false;
    soloMonetagOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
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
        document.visibilityState !== 'visible' ||
        userPausedRef.current ||
        !isVideoPlayingRef.current ||
        rewardModalOpenRef.current ||
        previewLockOpenRef.current ||
        nextEpUnlockOpenRef.current ||
        soloMonetagOpenRef.current
      ) {
        return;
      }

      elapsedMs += delta * coinPotMultiplierRef.current;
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

        if (onStartSponsorRewardRef.current) {
          soloMonetagOpenRef.current = true;
          onStartSponsorRewardRef.current(
            async () => {
              soloMonetagOpenRef.current = false;
              await awardCoinsOnly(potReward);
              rewardCreditedViaOfferRef.current = true;
              rewardModalOpenRef.current = true;
              isVideoPlayingRef.current = false;
              setUserPaused(true);
              setRewardModalOpen(true);
            },
            {
              claimLabel: `Claim +${potReward.toLocaleString()} Coins`,
              readyHeadline: `Sponsor Ad Complete • +${potReward.toLocaleString()} Coins Credited!`,
              countdownSeconds: 10,
              autoClaimOnComplete: true,
              onCancel: () => {
                soloMonetagOpenRef.current = false;
                rewardCreditedViaOfferRef.current = false;
                resetPotTimerRef.current = true;
                setRingProgress(0);
                setUserPaused(false);
              },
            }
          );
        } else {
          rewardCreditedViaOfferRef.current = false;
          rewardModalOpenRef.current = true;
          setRewardModalOpen(true);
        }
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
  }, [episode.id, inWatchParty, isPrivateLobby, potReward]);

  const handleStagePreviewLimitReached = useCallback(() => {
    if (!effectiveArchiveLocked) return;
    previewLockOpenRef.current = true;
    isVideoPlayingRef.current = false;
    setPreviewLockOpen(true);
  }, [effectiveArchiveLocked]);

  const handleContinueAfterAd = () => {
    rewardModalOpenRef.current = false;
    rewardCreditedViaOfferRef.current = false;
    resetPotTimerRef.current = true;
    setRewardModalOpen(false);
    setRingProgress(0);
    setUserPaused(false);
  };

  const handleClaimBaseReward = async (amount: number) => {
    if (rewardCreditedViaOfferRef.current) {
      rewardCreditedViaOfferRef.current = false;
    } else {
      await awardCoinsOnly(amount);
    }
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

  const ringSize = 36;
  const strokeWidth = 3;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringProgress / 100);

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
      className={
        inWatchParty
          ? `fixed inset-0 h-[100dvh] w-screen overflow-hidden flex flex-col bg-black ${
              isExpandedFull ? 'z-[75]' : 'z-50'
            }`
          : `fixed inset-0 h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#070709] ${
              isExpandedFull
                ? 'z-[75]'
                : 'z-[35] pb-[calc(4rem+env(safe-area-inset-bottom,0px))]'
            }`
      }
    >
      <div
        ref={playerContainerRef}
        className={`relative flex-1 min-h-0 w-full flex flex-col overflow-hidden ${
          inWatchParty ? 'bg-black' : 'bg-[#060608]'
        }`}
      >
        {/* 1. Full-Screen Video Stage (Fills full height between top floating glass header and bottom playback bar) */}
        <div className="relative flex-1 w-full min-h-0 flex flex-col items-center justify-center overflow-hidden bg-black">
          <WatchVideoStage
            episode={episode}
            fitMode={isFitMode}
            paused={userPaused || isWaitingRoom || rewardModalOpen || previewLockOpen || nextEpUnlockOpen}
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
            watchPartyYoutubeId={watchPartyRoom?.youtubeId}
            watchPartyDailymotionId={watchPartyRoom?.dailymotionId || watchPartyRoom?.dmId}
            watchPartyCurrentTime={initialPartyLiveSec}
            playerTimeGetterRef={playerTimeGetterRef}
            onTimeUpdate={handleStageTimeUpdate}
            onPreviewLimitReached={handleStagePreviewLimitReached}
            onSliceEndReached={handleSliceBoundaryReached}
            onPlayingChange={handlePlayingChange}
            onVideoEnded={handleVideoEnded}
            onStallStateChange={setIsVideoStalledOver5s}
            onFallbackNextEpisode={
              onNextEpisode || (inWatchParty && watchPartyRole === 'host' && onSwitchWatchPartyEpisode)
                ? handleStageFallbackNextEpisode
                : undefined
            }
          />

          {/* Transparent Interactive Tap Shield Overlay <div> (z-index: 10 over iframe; routes clicks to play/pause) */}
          {inWatchParty && watchPartyRole === 'guest' ? (
            <div
              onClick={handleTogglePlayPause}
              style={{ position: 'absolute', inset: 0, zIndex: 10 }}
              className="pointer-events-auto w-full h-full bg-transparent flex items-center justify-center"
            >
              {userPaused && !isWaitingRoom && !previewLockOpen && !nextEpUnlockOpen && !rewardModalOpen && (
                <div className="px-4 py-2 rounded-full bg-black/75 backdrop-blur-md border border-emerald-400/50 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-2 shadow-xl">
                  <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                  <span>Paused by Host · Synced with Host</span>
                </div>
              )}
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
              {userPaused && !isWaitingRoom && !previewLockOpen && !nextEpUnlockOpen && !rewardModalOpen ? (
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

          {/* Waiting Room Overlay (status === 'waiting'): Room Code, Share, Joined Participants, Host Start Button */}
          {isWaitingRoom && watchPartyRoom && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 z-[22] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
            >
              <div className="w-full max-w-sm rounded-3xl border border-[#D4AF37]/55 bg-gradient-to-b from-[#1B150A]/95 via-[#0E0E14]/95 to-black/95 p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.9)] space-y-4 text-center">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-[10px] font-black uppercase tracking-widest text-[#FCE7A2]">
                    <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
                    <span>Waiting Room · Paused at 00:00</span>
                  </span>
                  <h2 className="text-base sm:text-lg font-display font-extrabold text-white line-clamp-2 pt-1">
                    {formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
                  </h2>
                </div>

                {/* Room Code & Share Button */}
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
                    onClick={handleShareInviteLink}
                    className="min-h-[40px] px-3.5 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:brightness-105 active:scale-95 transition"
                  >
                    {inviteCopied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-900" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                    <span>{inviteCopied ? 'Copied!' : 'Share'}</span>
                  </button>
                </div>

                {/* Real-time List of Joined Participants */}
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-left space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#FBBF24]" />
                      <span>Joined Participants</span>
                    </span>
                    <span className="font-mono-num text-[#FCE7A2]">
                      {Math.max(1, watchPartyParticipants.length || watchPartyViewerCount)} /{' '}
                      {isPrivateLobby ? WATCH_PARTY_PRIVATE_CAPACITY : WATCH_PARTY_PUBLIC_CAPACITY}
                    </span>
                  </div>

                  <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                    {(watchPartyParticipants.length > 0
                      ? watchPartyParticipants
                      : [
                          {
                            roomId: watchPartyRoom.roomId,
                            uid: watchPartyRoom.hostUid,
                            username: watchPartyRoom.hostName || 'Host',
                            role: 'host' as const,
                            lastSeenMs: Date.now(),
                          },
                        ]
                    ).map((participant) => (
                      <div
                        key={participant.uid}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/[0.08] text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-white truncate">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                          <span className="truncate">{participant.username}</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 inline-flex items-center gap-1 ${
                            participant.role === 'host'
                              ? 'bg-amber-400/20 text-[#FCE7A2] border border-amber-400/40'
                              : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          {participant.role === 'host' && <Crown className="w-2.5 h-2.5 text-[#FBBF24]" />}
                          <span>{participant.role === 'host' ? 'Host' : 'Guest'}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Host Start Watch Party Button OR Guest Waiting Banner */}
                {watchPartyRole === 'host' ? (
                  <button
                    type="button"
                    disabled={startingWatchParty}
                    onClick={() => void handleStartWatchPartyClick()}
                    className="w-full min-h-[50px] px-5 rounded-2xl gold-gradient-bg text-[#181307] text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(251,191,36,0.5)] hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer transition"
                  >
                    {startingWatchParty ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Starting Watch Party...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Start Watch Party</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="w-full min-h-[48px] px-4 rounded-2xl bg-white/[0.07] border border-amber-400/35 text-[#FCE7A2] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Waiting for host to start...</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Mobile Safari/Chrome Autoplay Unblock: Crisp 'Tap to Unmute' Button */}
          {inWatchParty && !isWaitingRoom && effectiveMuted && !userPaused && !previewLockOpen && !nextEpUnlockOpen && !rewardModalOpen && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[25] flex items-center justify-center px-4 bg-transparent">
              <button
                type="button"
                onClick={handleUnmuteFromOverlay}
                aria-label="Tap to unmute Watch Party audio"
                className="pointer-events-auto px-5 py-2.5 rounded-full gold-gradient-bg border-2 border-[#FFF3B0] text-[#181307] text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-[0_0_28px_rgba(251,191,36,0.65)] hover:brightness-105 active:scale-95 cursor-pointer focus:outline-none transition"
              >
                <Volume2 className="w-4 h-4" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* 2. Single Compact Floating Glass Header (Solo Watch & Watch Party Lobby) */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 px-2 sm:px-3 pt-[max(0.4rem,env(safe-area-inset-top))] pb-1">
            <div className="pointer-events-auto w-full rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 px-2 py-1 shadow-[0_6px_22px_rgba(0,0,0,0.55)] flex items-center justify-between gap-1.5">
              {/* Left: Back Button + Room/Ep + Title */}
              <div className="min-w-0 flex-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={inWatchParty && onLeaveWatchParty ? onLeaveWatchParty : handleClose}
                  aria-label={inWatchParty ? 'Leave watch party' : 'Back to catalog'}
                  className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-black/60 border border-[#D4AF37]/45 flex items-center justify-center text-[#FCE7A2] hover:border-[#FBBF24] cursor-pointer shrink-0 transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>

                {inWatchParty && watchPartyRoom ? (
                  <div className="min-w-0 flex items-center gap-1 overflow-hidden">
                    <Radio className="w-2.5 h-2.5 text-emerald-400 animate-pulse shrink-0" />
                    <span className="font-mono-num text-[10px] font-black text-[#FCE7A2] shrink-0">
                      {watchPartyRoom.roomId}
                    </span>
                    <span className="hidden xs:inline px-1.5 py-0.5 rounded-full bg-white/[0.08] font-mono-num text-[9px] font-bold text-zinc-200 shrink-0">
                      {Math.max(1, watchPartyViewerCount)}/{isPrivateLobby ? WATCH_PARTY_PRIVATE_CAPACITY : WATCH_PARTY_PUBLIC_CAPACITY}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 font-mono-num text-[9px] font-extrabold text-[#FCE7A2] shrink-0">
                      Ep {seriesEpNumber}/{seriesEpTotal}
                    </span>
                    <h1 className="hidden sm:block text-xs font-display font-bold uppercase tracking-wide text-[#FFF8E7] truncate">
                      {formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
                    </h1>
                  </div>
                ) : (
                  <h1 className="min-w-0 text-[11px] sm:text-xs font-display font-extrabold uppercase tracking-wide text-[#FFF8E7] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate">
                    {formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
                  </h1>
                )}
              </div>

              {/* Right: Lobby Actions, Fit/Fill, Mute (Coin Bars/Badges Strictly Hidden in Watch Party) */}
              <div className="flex items-center gap-1 shrink-0">
                {inWatchParty && watchPartyRoom ? (
                  <>
                    {watchPartyRole === 'host' && onSwitchWatchPartyEpisode && (
                      <button
                        type="button"
                        onClick={() => setPartySwitcherOpen(true)}
                        aria-label="Switch Episode"
                        title="Switch Episode"
                        className="h-7 px-1.5 rounded-full bg-white/[0.08] border border-[#D4AF37]/50 text-[#FCE7A2] text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        <Tv className="w-3 h-3 text-amber-300" />
                        <span className="hidden sm:inline">Ep</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleShareInviteLink}
                      aria-label="Share Watch Party invite"
                      title="Share invite link"
                      className="h-7 px-2 rounded-full gold-gradient-bg text-[#181307] text-[9px] sm:text-[10px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {inviteCopied ? (
                        <Check className="w-3 h-3 text-emerald-900" />
                      ) : (
                        <Share2 className="w-3 h-3" />
                      )}
                      <span className="hidden sm:inline">{inviteCopied ? 'Copied!' : 'Share'}</span>
                    </button>
                  </>
                ) : (
                  onOpenWatchPartyLobby && (
                    <button
                      type="button"
                      onClick={() => onOpenWatchPartyLobby(episode)}
                      aria-label="Open Watch Party"
                      className="h-7 px-2 rounded-full bg-gradient-to-r from-[#241A07]/95 to-black/85 border border-[#D4AF37]/70 text-[#FCE7A2] text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[#FBBF24] cursor-pointer transition"
                    >
                      <Users className="w-3 h-3 text-[#FBBF24]" />
                      <span>Party</span>
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => setIsFitMode((prev) => !prev)}
                  aria-pressed={isFitMode}
                  aria-label={isFitMode ? 'Fit mode — tap for Fill' : 'Fill mode — tap for Fit'}
                  title={isFitMode ? 'Fit (1.50x) — tap for Fill (1.85x)' : 'Fill (1.85x) — tap for Fit (1.50x)'}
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
                  onClick={inWatchParty ? handleWatchPartyToggleMute : onToggleMute}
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

                {/* Slim 0 / 500,000 Tournament Bar + +1000 Coin Badge (Solo Watch ONLY; completely removed inside Watch Party Lobby) */}
                {!inWatchParty && (
                  <div
                    aria-label={`Tournament ${playerWeeklyCoins.toLocaleString()} of ${safeThreshold.toLocaleString()} and Coin Pot +${potReward}`}
                    className="flex items-center gap-1.5 pl-1.5 pr-0.5 py-0.5 rounded-full bg-black/55 border border-[#D4AF37]/40 shrink-0"
                  >
                    <div className="flex flex-col items-end gap-0.5 min-w-[46px] sm:min-w-[68px]">
                      <span className="font-mono-num text-[8px] sm:text-[9px] font-bold text-amber-200 leading-none tabular-nums whitespace-nowrap">
                        {playerWeeklyCoins.toLocaleString()} / {safeThreshold.toLocaleString()}
                      </span>
                      <div
                        role="progressbar"
                        aria-valuenow={Math.round(weeklyPct)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Sunday Tournament Progress"
                        className="w-full h-1 rounded-full bg-white/20 overflow-hidden"
                      >
                        <div
                          className="h-full rounded-full gold-gradient-bg transition-[width] duration-300 ease-out"
                          style={{ width: `${Math.min(100, Math.max(0, weeklyPct))}%` }}
                        />
                      </div>
                    </div>

                    <div className="relative w-7 h-7 rounded-full bg-black/75 flex items-center justify-center shrink-0">
                      <svg
                        width={28}
                        height={28}
                        viewBox={`0 0 ${ringSize} ${ringSize}`}
                        className="-rotate-90 absolute inset-0"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id="watch-coin-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#FFF7CC" />
                            <stop offset="50%" stopColor="#D4AF37" />
                            <stop offset="100%" stopColor="#A88220" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx={ringSize / 2}
                          cy={ringSize / 2}
                          r={radius}
                          fill="none"
                          stroke="rgba(255,255,255,0.16)"
                          strokeWidth={strokeWidth}
                        />
                        <circle
                          cx={ringSize / 2}
                          cy={ringSize / 2}
                          r={radius}
                          fill="none"
                          stroke="url(#watch-coin-ring-grad)"
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className="transition-[stroke-dashoffset] duration-150 ease-linear"
                        />
                      </svg>
                      <span className="font-mono-num text-[7.5px] font-black text-amber-200 leading-none">
                        +{potReward}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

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

          {/* Flying Coin Burst Feedback (Solo Watch Only) */}
          {!inWatchParty && flyingBurst && (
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

          {/* 5-Minute Free Preview -> 15s Monetag Direct Link or Spend 500 Coins Lock Overlay (Solo Only) */}
          <MovieUnlockOverlay
            open={!inWatchParty && previewLockOpen && effectiveArchiveLocked}
            movieTitle={formatEpisodeDisplayTitle(episode.series, episode.episodeLabel, episode.title)}
            playerTotalCoins={playerTotalCoins}
            unlockCost={FULL_EPISODE_UNLOCK_COINS}
            badgeText="5-Minute Free Preview Ended"
            headlineText="Unlock Full Episode"
            replayButtonText="Replay Preview"
            onUnlock={async () => {
              if (!episode.archiveIdentifier || !onUnlockArchiveMovie) return false;
              const ok = await onUnlockArchiveMovie(
                episode.archiveIdentifier,
                sanitizeVideoTitle(episode.title) || episode.title
              );
              if (ok) {
                previewLockOpenRef.current = false;
                setPreviewLockOpen(false);
                isVideoPlayingRef.current = true;
              }
              return ok;
            }}
            onUnlockWithAd={
              onUnlockArchiveMovieWithAd && episode.archiveIdentifier
                ? async () => {
                    const ok = await onUnlockArchiveMovieWithAd(
                      episode.archiveIdentifier!,
                      sanitizeVideoTitle(episode.title) || episode.title
                    );
                    if (ok) {
                      previewLockOpenRef.current = false;
                      setPreviewLockOpen(false);
                      isVideoPlayingRef.current = true;
                    }
                    return ok;
                  }
                : undefined
            }
            onReplayPreview={() => {
              previewElapsedMsRef.current = 0;
              previewLockOpenRef.current = false;
              setCurrentTimeSec(episodeSliceStartSec);
              currentTimeSecRef.current = episodeSliceStartSec;
              setPreviewLockOpen(false);
              isVideoPlayingRef.current = true;
              setPreviewReplayNonce((prev) => prev + 1);
            }}
            onGoToBoost={
              onGoToBoost
                ? () => {
                    handleClose();
                    onGoToBoost();
                  }
                : undefined
            }
            onClose={handleClose}
          />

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
              unlockCost={FULL_EPISODE_UNLOCK_COINS}
              badgeText="5-Minute Episode Ended"
              headlineText="Episode Finished — Unlock Next Ep"
              unlockButtonText={`Spend ${FULL_EPISODE_UNLOCK_COINS.toLocaleString()} Coins · Unlock Next Ep`}
              replayButtonText="Replay Episode"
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

          {/* Live Watch Party Floating Chat Overlay, Collapsible Chat Drawer, Reactions & Host Switcher */}
          {inWatchParty && watchPartyRoom && (
            <WatchPartyOverlay
              room={watchPartyRoom}
              role={watchPartyRole}
              username={watchPartyUsername}
              viewerCount={watchPartyViewerCount}
              episodes={episodes}
              episodeSwitcherOpen={partySwitcherOpen}
              chatDrawerOpen={partyChatDrawerOpen}
              onCloseChatDrawer={() => setPartyChatDrawerOpen(false)}
              onCloseEpisodeSwitcher={() => setPartySwitcherOpen(false)}
              onRequestSwitchEpisode={handleHostRequestSwitchEpisode}
              onNotify={onNotifyWatchParty}
              onIncomingChatPing={() => setPartyUnreadCount((prev) => prev + 1)}
            />
          )}

          {/* Watch Party Movie/Episode Finished Overlay: Host picks next / switches; Guests see synced status */}
          {inWatchParty && partyMovieFinished && (
            <div className="absolute inset-0 z-40 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200">
              <div className="relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/50 bg-gradient-to-b from-[#1c160b]/95 via-[#0d0d12]/95 to-black/95 p-5 sm:p-6 shadow-2xl flex flex-col items-center text-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl gold-gradient-bg flex items-center justify-center text-black shadow-[0_0_20px_rgba(251,191,36,0.5)]">
                  <Film className="w-7 h-7" />
                </div>

                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    {isFinalSeriesEpisode ? 'Series Complete' : 'Episode Finished'}
                  </span>
                  <h3 className="text-base sm:text-lg font-display font-extrabold text-[#FFF8E7] leading-tight">
                    {sanitizeVideoTitle(episode.title)}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {watchPartyRole === 'host'
                      ? isFinalSeriesEpisode
                        ? 'Final episode complete! Start the next series or pick another title.'
                        : `Continue watching ${sanitizeVideoTitle(episode.series)} (${sanitizeVideoTitle(episode.episodeLabel)}) or pick another title!`
                      : `Waiting for Host (${watchPartyRoom?.hostName || 'Host'}) to play the next episode...`}
                  </p>
                </div>

                {watchPartyRole === 'host' ? (
                  <div className="flex flex-col w-full gap-2 pt-1">
                    {resolvedNextEpisode && onSwitchWatchPartyEpisode && (
                      <button
                        type="button"
                        onClick={() => {
                          setPartyMovieFinished(false);
                          void handleHostRequestSwitchEpisode(resolvedNextEpisode);
                        }}
                        className="w-full min-h-[44px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black inline-flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(251,191,36,0.4)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4 fill-current" />
                        <span className="truncate">
                          {isFinalSeriesEpisode
                            ? `Watch Next Series: ${sanitizeVideoTitle(resolvedNextEpisode.series || resolvedNextEpisode.title)}`
                            : `Play Next: ${formatEpisodeDisplayTitle(resolvedNextEpisode.series, resolvedNextEpisode.episodeLabel, resolvedNextEpisode.title)}`}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setPartySwitcherOpen(true);
                      }}
                      className="w-full min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/60 bg-white/[0.08] hover:bg-white/[0.14] text-[#FCE7A2] text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                    >
                      <Tv className="w-4 h-4 text-amber-300" />
                      <span>Pick Another Title</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPartyMovieFinished(false);
                        setCurrentTimeSec(episodeStartSec);
                        currentTimeSecRef.current = episodeStartSec;
                        setUserPaused(false);
                        isVideoPlayingRef.current = true;
                        setSeekRequest({ time: episodeStartSec, nonce: Date.now() });
                        onSyncHostPlaybackRef.current?.({
                          isPlaying: true,
                          currentTime: episodeStartSec,
                          basePosition: episodeStartSec,
                          startedAt: Date.now(),
                        });
                      }}
                      className="w-full min-h-[36px] px-4 rounded-xl text-zinc-400 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay Episode</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 pt-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-zinc-300">
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                      <span>Party Host is selecting the next episode...</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Solo Episode/Series Finished Overlay */}
          {!inWatchParty && partyMovieFinished && !effectiveArchiveLocked && (
            <div className="absolute inset-0 z-40 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-200">
              <div className="relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/50 bg-gradient-to-b from-[#1c160b]/95 via-[#0d0d12]/95 to-black/95 p-5 sm:p-6 shadow-2xl flex flex-col items-center text-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl gold-gradient-bg flex items-center justify-center text-black shadow-[0_0_20px_rgba(251,191,36,0.5)]">
                  <Film className="w-7 h-7" />
                </div>

                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30">
                    {isFinalSeriesEpisode ? 'Series Complete' : 'Episode Finished'}
                  </span>
                  <h3 className="text-base sm:text-lg font-display font-extrabold text-[#FFF8E7] leading-tight">
                    {sanitizeVideoTitle(episode.title)}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {isFinalSeriesEpisode
                      ? 'You finished every episode in this series! Continue with another trending show.'
                      : `Up next in ${sanitizeVideoTitle(episode.series)}: ${sanitizeVideoTitle(resolvedNextEpisode?.episodeLabel || 'Next Episode')}`}
                  </p>
                </div>

                <div className="flex flex-col w-full gap-2 pt-1">
                  {onNextEpisode && hasNextEpisode && resolvedNextEpisode && (
                    <button
                      type="button"
                      onClick={() => {
                        setPartyMovieFinished(false);
                        onNextEpisode();
                      }}
                      className="w-full min-h-[44px] px-4 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black inline-flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(251,191,36,0.4)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4 fill-current" />
                      <span className="truncate">
                        {isFinalSeriesEpisode
                          ? `Watch Next Series: ${sanitizeVideoTitle(resolvedNextEpisode.series || resolvedNextEpisode.title)}`
                          : `Play Next: ${formatEpisodeDisplayTitle(resolvedNextEpisode.series, resolvedNextEpisode.episodeLabel, resolvedNextEpisode.title)}`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setPartyMovieFinished(false);
                      setCurrentTimeSec(episodeStartSec);
                      currentTimeSecRef.current = episodeStartSec;
                      setUserPaused(false);
                      isVideoPlayingRef.current = true;
                      setSeekRequest({ time: episodeStartSec, nonce: Date.now() });
                    }}
                    className="w-full min-h-[38px] px-4 rounded-xl border border-white/15 bg-white/[0.06] text-zinc-200 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay Episode</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 4. Playback Bar (Host/Solo Interactive Controls; Guests See Read-Only Synced with Host Bar) */}
        <div className="shrink-0 relative z-20 w-full bg-[#0B0A10]/95 backdrop-blur-md border-t border-[#D4AF37]/30 px-2.5 sm:px-4 py-1 flex items-center gap-2">
          {inWatchParty && watchPartyRole === 'guest' ? (
            <span className="min-h-[26px] px-2.5 rounded-full bg-emerald-950/85 border border-emerald-400/50 text-emerald-200 text-[10px] font-black inline-flex items-center gap-1.5 shrink-0">
              <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span>Synced with Host</span>
            </span>
          ) : (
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
          )}

          <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#FCE7A2] tabular-nums shrink-0">
            {formatPlaybackClock(displayElapsedSec)}
          </span>

          <div className="relative flex-1 flex items-center h-6">
            <div className="pointer-events-none relative w-full h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full gold-gradient-bg shadow-[0_0_10px_rgba(251,191,36,0.75)] transition-[width] duration-150 ease-linear"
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
            {!(inWatchParty && watchPartyRole === 'guest') && (
              <>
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
              </>
            )}
          </div>

          <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-zinc-400 tabular-nums shrink-0">
            {formatPlaybackClock(sliceSpanSec)}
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
          ) : inWatchParty && watchPartyRole === 'host' && resolvedNextEpisode && onSwitchWatchPartyEpisode ? (
            <button
              type="button"
              onClick={() => handleHostRequestSwitchEpisode(resolvedNextEpisode)}
              className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
            >
              <span>Next Ep</span>
              <SkipForward className="w-3 h-3 fill-current shrink-0" />
            </button>
          ) : onNextEpisode && hasNextEpisode && !inWatchParty ? (
            <button
              type="button"
              onClick={() => onNextEpisode()}
              className="min-h-[28px] px-2.5 rounded-full gold-gradient-bg text-[#181307] text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(251,191,36,0.4)] cursor-pointer"
            >
              <span>Next Ep</span>
              <SkipForward className="w-3 h-3 fill-current shrink-0" />
            </button>
          ) : episode.archiveIdentifier || isPrivateLobby ? (
            <span className="min-h-[26px] px-2 rounded-full bg-emerald-950/85 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              <Unlock className="w-3 h-3 shrink-0" />
              <span>{isPrivateLobby ? 'VIP Screening' : 'Unlocked'}</span>
            </span>
          ) : null}
        </div>

        {/* 4b. Compact Watch Party Bottom Bar: 💬 Chat + Free Quick Emojis */}
        {inWatchParty && watchPartyRoom && (
          <WatchPartyReactionDock
            room={watchPartyRoom}
            username={watchPartyUsername}
            chatDrawerOpen={partyChatDrawerOpen}
            unreadChatCount={partyUnreadCount}
            onToggleChatDrawer={() => {
              setPartyChatDrawerOpen((prev) => {
                const next = !prev;
                if (next) setPartyUnreadCount(0);
                return next;
              });
            }}
            onNotify={onNotifyWatchParty}
          />
        )}

        {/* 5. Pinned Bottom 320x50px Adsterra/Monetag Banner (Hidden in Watch Party so zero banner bleed) */}
        {!inWatchParty && (
          <footer className="shrink-0 relative z-20 w-full bg-[#09090b] border-t border-[#D4AF37]/30 px-3 pt-1 pb-1 flex flex-col items-center justify-center">
            <BottomAdBanner />
            <p className="text-[9px] sm:text-[10px] text-zinc-400 text-center mt-0.5 leading-tight px-2">
              18+ Only • Winners know when to stop • National Responsible Gambling: 0800 006 008
            </p>
          </footer>
        )}
      </div>

      {/* Celebratory Coin Ring Complete (+300 / AD Double Rewards x2 +600) Modal (Solo Watch Only) */}
      {!inWatchParty && (
        <DoubleRewardModal
          open={rewardModalOpen}
          baseCoins={potReward}
          sponsorUrl={episode.sponsorUrl || sponsorAdUrl || DEFAULT_SPONSOR_URL}
          episodeTitle={`${episode.series} — ${episode.episodeLabel}`}
          onStartSponsorTimer={() => onStartSponsorReward?.()}
          onClaimDouble={() => {
            if (rewardCreditedViaOfferRef.current) {
              rewardCreditedViaOfferRef.current = false;
              return awardCoinsOnly(potReward);
            }
            return awardCoinsOnly(potReward * 2);
          }}
          onContinueAfterAd={handleContinueAfterAd}
          onCancelAd={handleContinueAfterAd}
          onClaimBase={() => handleClaimBaseReward(potReward)}
        />
      )}
    </div>
  );
};
