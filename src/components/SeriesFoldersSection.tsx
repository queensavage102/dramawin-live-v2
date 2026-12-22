import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Film,
  Layers,
  Play,
  Sparkles,
  Tv,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Hls from 'hls.js';
import {
  extractYouTubeId,
  formatSocialProfileUrl,
  getCanonicalVideoKey,
  getCreatorInitials,
  getEffectiveEpisodeNumber,
  getEpisodeSeriesId,
  getYouTubeFallbackThumbnailUrl,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  isLegacyBrokenEpisode,
  isStrayGojoOrAnimeInWrongSeries,
  normalizeCreatorHandle,
  normalizeSeriesGroupingKey,
  normalizeSeriesTitle,
  resolveVideoSource,
  sanitizeMediaUrl,
  sanitizePosterUrl,
} from '../constants';
import {
  ensureWatchPartyAuth,
  episodeFromWatchPartyRoom,
  getWatchPartyCapacity,
  isPaidCustomRoomData,
  isWatchPartyRoomActiveOrEnded,
  subscribePublicWatchParties,
} from '../services/watchPartyService';
import {
  CreatorProfile,
  DramaEpisode,
  DramaSeries,
  PlayerPrivate,
  WatchPartyParticipant,
  WatchPartyRoom,
} from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  ModernShowItem,
  buildLiveShowsFromCatalog,
  buildModernPlayerEpisode,
  getOfficialDramaShowsByGenre,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import {
  findApprovedCreatorForContent,
  getCreatorPublishedContent,
} from '../utils/creatorCatalog';
import { resolveEpisodeCover } from '../utils/localState';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { EpisodeWatchScreen } from './EpisodeWatchScreen';
import { SovereignBigScreenPlayer } from './SovereignBigScreenPlayer';

const HOME_GENRE_PILLS = ['All', 'Drama', 'Anime', 'Horror'] as const;

interface SeriesFoldersSectionProps {
  sections: string[];
  episodes: DramaEpisode[];
  cloudSeries?: DramaSeries[];
  catalogError?: string | null;
  privateState: PlayerPrivate;
  unlockedMovieIds?: string[];
  isAdmin?: boolean;
  referralUserId?: string;
  sponsorAdUrl?: string;
  playerWeeklyCoins: number;
  playerTotalCoins: number;
  qualificationThreshold: number;
  muted: boolean;
  resumePlaybackSignal?: number;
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
  onJoinPublicWatchRoom?: (room: WatchPartyRoom) => void | Promise<void>;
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
  onToggleMute: () => void;
  onAwardCoinPot: (episode: DramaEpisode, amount: number) => Promise<void>;
  onClaimGiftBoxCoins?: () => Promise<void>;
  onShareEpisode?: (episode: DramaEpisode) => void;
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
  onClaimHeroBonus?: () => Promise<void>;
  onMarkEpisodeWatched?: (episode: DramaEpisode) => Promise<void>;
  onUnlockArchiveMovie?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onUnlockArchiveMovieWithAd?: (identifier: string, movieTitle: string) => Promise<boolean>;
  onRecordWatchSeconds?: (deltaSeconds: number) => void;
  onRecordEpisodeCompleted?: (episodeId: string) => void;
  onPlayerOpenChange?: (isOpen: boolean) => void;
  closePlayerSignal?: number;
  onGoToBoost?: () => void;
  onOpenSpinWheel?: () => void;
  onOpenCoinStore?: () => void;
  externalWatchEpisode?: DramaEpisode | null;
  approvedCreators?: CreatorProfile[];
  followedCreatorIds?: string[];
  followPendingCreatorId?: string | null;
  onToggleFollowCreator?: (creator: CreatorProfile) => void | Promise<void>;
  onOpenCreatorProfile?: (creator: CreatorProfile) => void;
  onOpenDiscoverCreators?: () => void;
}

interface SeriesFolderGroup {
  seriesId: string;
  seriesName: string;
  category: string;
  posterUrl: string;
  fallbackYtThumb: string;
  synopsis: string;
  episodes: DramaEpisode[];
  displayEpisodeCount: number;
  isNew: boolean;
}

function containsJjkGojoRef(value?: string): boolean {
  const text = (value || '').toLowerCase();
  return (
    text.includes('gojo') ||
    text.includes('jjk-gojo') ||
    text.includes('satoru') ||
    /candy\s*man/i.test(text)
  );
}

function isStrayJjkGojoEpisodeForSeries(ep: DramaEpisode): boolean {
  return (
    isLegacyBrokenEpisode(ep) ||
    isStrayGojoOrAnimeInWrongSeries(ep) ||
    containsJjkGojoRef(ep.id) ||
    containsJjkGojoRef(ep.series) ||
    containsJjkGojoRef(ep.title) ||
    containsJjkGojoRef(ep.posterUrl) ||
    containsJjkGojoRef(ep.coverImage) ||
    containsJjkGojoRef(ep.thumbnailUrl) ||
    containsJjkGojoRef(ep.youtubeUrl) ||
    containsJjkGojoRef(ep.videoUrl)
  );
}

function resolveIsolatedEpisodeCover(ep: DramaEpisode): string {
  const raw = resolveEpisodeCover(ep);
  if (!raw || containsJjkGojoRef(raw)) return '';
  return raw;
}

const EpisodeCover: React.FC<{
  src: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
}> = ({
  src,
  fallbackSrc = '',
  alt,
  className = 'w-full h-full object-cover object-top brightness-110 contrast-105 saturate-110 transition-transform duration-300 group-hover:scale-[1.04]',
}) => {
  const cleanSrc = sanitizePosterUrl(src);
  const cleanFallback =
    sanitizePosterUrl(fallbackSrc) ||
    (cleanSrc ? getYouTubeFallbackThumbnailUrl(cleanSrc) || '' : '');
  const resolvedPrimary = useResolvedMediaUrl(cleanSrc);
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseFallback(false);
    setFailed(false);
  }, [cleanSrc, resolvedPrimary, cleanFallback]);

  const activeSrc = useFallback && cleanFallback ? cleanFallback : resolvedPrimary || cleanFallback;

  if (failed || !activeSrc) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c]" />
    );
  }

  return (
    <img
      key={activeSrc}
      src={activeSrc}
      alt=""
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        // YouTube returns a 120x90 grey stub with HTTP 200 when maxresdefault.jpg is absent
        if (
          activeSrc.includes('/maxresdefault.jpg') &&
          e.currentTarget.naturalWidth > 0 &&
          e.currentTarget.naturalWidth <= 120
        ) {
          if (!useFallback && cleanFallback && activeSrc !== cleanFallback) {
            setUseFallback(true);
          } else {
            setFailed(true);
          }
        }
      }}
      onError={(e) => {
        if (!useFallback && cleanFallback && activeSrc !== cleanFallback) {
          setUseFallback(true);
        } else {
          e.currentTarget.style.display = 'none';
          setFailed(true);
        }
      }}
      className={className}
    />
  );
};

const HeroSlidePreview: React.FC<{
  show: ModernShowItem;
  isActive: boolean;
  isPausedByModal: boolean;
  isMuted: boolean;
}> = ({ show, isActive, isPausedByModal, isMuted }) => {
  const leadEp = show.episodes?.[0];
  const rawVideoUrl = sanitizeMediaUrl(
    (leadEp?.videoUrl || leadEp?.youtubeUrl || show.videoUrl || '').trim()
  );
  const resolvedVideoUrl = useResolvedMediaUrl(rawVideoUrl);
  const effectiveVideoUrl = (resolvedVideoUrl || rawVideoUrl || '').trim();
  const videoSource = useMemo(
    () => resolveVideoSource(effectiveVideoUrl),
    [effectiveVideoUrl]
  );

  const rawPoster = sanitizePosterUrl(
    show.coverUrl || leadEp?.posterUrl || leadEp?.thumbnailUrl || leadEp?.coverImage || ''
  );
  const resolvedPoster = useResolvedMediaUrl(rawPoster);
  const posterUrl = resolvedPoster || getYouTubeFallbackThumbnailUrl(rawPoster) || undefined;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const shouldRenderVideo =
    isActive &&
    !isPausedByModal &&
    !videoFailed &&
    videoSource.kind === 'direct' &&
    Boolean(effectiveVideoUrl);

  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [effectiveVideoUrl, isActive]);

  useEffect(() => {
    if (!shouldRenderVideo) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const isHls = /\.m3u8(\?|#|$)/i.test(effectiveVideoUrl);
    let hlsInstance: Hls | null = null;

    if (isHls && !videoEl.canPlayType('application/vnd.apple.mpegurl') && Hls.isSupported()) {
      hlsInstance = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsInstance.loadSource(effectiveVideoUrl);
      hlsInstance.attachMedia(videoEl);
      hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
        videoEl.muted = isMutedRef.current;
        void videoEl.play().catch(() => {});
      });
      hlsInstance.on(Hls.Events.ERROR, (_evt, data) => {
        if (data?.fatal) {
          setVideoFailed(true);
        }
      });
    } else {
      videoEl.muted = isMutedRef.current;
      void videoEl.play().catch(() => {});
    }

    return () => {
      if (hlsInstance) {
        hlsInstance.destroy();
      }
      videoEl.pause();
    };
  }, [shouldRenderVideo, effectiveVideoUrl]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.muted = isMuted;
    if (!isMuted && videoEl.paused && shouldRenderVideo) {
      void videoEl.play().catch(() => {});
    }
  }, [isMuted, shouldRenderVideo]);

  const isHlsStream = /\.m3u8(\?|#|$)/i.test(effectiveVideoUrl);

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c]">
      <EpisodeCover
        src={show.coverUrl}
        fallbackSrc={getYouTubeFallbackThumbnailUrl(show.coverUrl) || ''}
        alt=""
        className={`w-full h-full object-cover object-top opacity-100 brightness-125 contrast-105 saturate-110 transition-opacity duration-500 ${
          isActive && !videoReady ? 'hero-ken-burns' : ''
        }`}
      />
      {shouldRenderVideo && (
        <video
          ref={videoRef}
          key={`hero-preview-${show.id}-${effectiveVideoUrl}`}
          src={isHlsStream ? undefined : effectiveVideoUrl}
          poster={posterUrl}
          autoPlay
          muted={isMuted}
          loop
          playsInline
          preload="auto"
          onCanPlay={() => setVideoReady(true)}
          onPlaying={() => setVideoReady(true)}
          onError={() => setVideoFailed(true)}
          className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-opacity duration-500 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const ModernShowPosterCard: React.FC<{
  show: ModernShowItem;
  isUnlocked: boolean;
  onWatch: (show: ModernShowItem) => void;
  scrollable?: boolean;
}> = ({ show, isUnlocked, onWatch, scrollable = false }) => {
  const hasArchiveLock = Boolean(show.episodes?.[0]?.archiveIdentifier);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onWatch(show)}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onWatch(show);
        }
      }}
      className={`group relative aspect-[2/3] rounded-2xl bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c] border border-white/[0.12] hover:border-amber-400/70 overflow-hidden transition-all shadow-[0_12px_32px_rgba(0,0,0,0.62)] flex flex-col justify-between cursor-pointer ${
        scrollable ? 'w-40 shrink-0 snap-start' : 'w-full'
      }`}
    >
      {show.coverUrl ? (
        <img
          src={show.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 w-full h-full object-cover object-top brightness-110 contrast-105 saturate-110 transition-transform duration-500 group-hover:scale-[1.05]"
        />
      ) : null}

      {/* Light Bottom-Only Scrim so Dark Posters Remain Vivid & Sharp */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-black/88 via-black/42 to-transparent" />

      {/* Top Badges: Genre + Unlock Status */}
      <div className="relative z-10 p-2.5 flex items-center justify-between gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/20 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
          {show.genre}
        </span>

        {isUnlocked && hasArchiveLock ? (
          <span className="px-2 py-0.5 rounded-md bg-emerald-950/85 backdrop-blur-md border border-emerald-400/50 text-[10px] font-bold text-emerald-200 inline-flex items-center gap-1 shadow-sm">
            <Unlock className="w-2.5 h-2.5" />
            <span>Unlocked</span>
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-indigo-400/45 font-mono-num text-[10px] font-bold text-indigo-100 shadow-sm">
            HD
          </span>
        )}
      </div>

      {/* Bottom Title + Watch CTA */}
      <div className="relative z-10 p-2.5 sm:p-3 pt-6 bg-gradient-to-t from-black/80 via-black/35 to-transparent space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-mono-num font-bold text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {show.episodesLabel}
            </span>
          </div>
          <h3 className="text-sm font-display font-extrabold text-white line-clamp-2 leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,1)] group-hover:text-amber-300 transition-colors">
            {sanitizeVideoTitle(show.title)}
          </h3>
          <p className="text-[11px] text-zinc-200 line-clamp-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
            {show.tagline}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onWatch(show);
          }}
          className="w-full min-h-[40px] px-3 rounded-xl gold-gradient-bg text-[#181307] text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Watch</span>
        </button>
      </div>
    </div>
  );
};

const CreatorSpotlightAvatar: React.FC<{
  creator: CreatorProfile;
  sizeClass?: string;
}> = ({ creator, sizeClass = 'w-11 h-11 sm:w-12 sm:h-12' }) => {
  const cleanUrl = sanitizePosterUrl(creator.avatarUrl || '');
  const resolved = useResolvedMediaUrl(cleanUrl);
  const [imgError, setImgError] = useState(false);

  if (resolved && !imgError) {
    return (
      <img
        src={resolved}
        alt={creator.displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-xl object-cover border border-[#D4AF37]/55 shadow-md shadow-black/60 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl bg-gradient-to-br from-indigo-950 via-[#151328] to-[#2B200B] border border-[#D4AF37]/50 flex items-center justify-center font-display font-bold text-xs sm:text-sm text-[#FCE7A2] shrink-0`}
    >
      {getCreatorInitials(creator.displayName, creator.handle)}
    </div>
  );
};


export const SeriesFoldersSection: React.FC<SeriesFoldersSectionProps> = ({
  sections,
  episodes,
  cloudSeries = [],
  catalogError = null,
  privateState,
  unlockedMovieIds = [],
  referralUserId,
  sponsorAdUrl,
  playerWeeklyCoins,
  playerTotalCoins,
  qualificationThreshold,
  muted,
  resumePlaybackSignal,
  watchPartyRoom = null,
  watchPartyRole = 'guest',
  watchPartyViewerCount = 1,
  watchPartyParticipants = [],
  watchPartyUsername = 'Player',
  isWatchPartyEntryUnlocked = true,
  onUnlockWatchPartyWithAd,
  onUnlockWatchPartyWithCoins,
  onOpenWatchPartyLobby,
  onJoinPublicWatchRoom,
  onCreateAndShareLobby,
  onLeaveWatchParty,
  onEndWatchParty,
  onFinishWatchParty,
  onStartWatchParty,
  onToggleWatchPartyReady,
  onSyncHostPlayback,
  onSwitchWatchPartyEpisode,
  onDeductSuperReactionCoins,
  onWatchBonusAd,
  onNotifyWatchParty,
  onToggleMute,
  onAwardCoinPot,
  onClaimGiftBoxCoins,
  onShareEpisode,
  onStartSponsorReward,
  onMarkEpisodeWatched,
  onUnlockArchiveMovie,
  onUnlockArchiveMovieWithAd,
  onRecordWatchSeconds,
  onRecordEpisodeCompleted,
  onPlayerOpenChange,
  closePlayerSignal = 0,
  onGoToBoost,
  onOpenSpinWheel,
  onOpenCoinStore,
  externalWatchEpisode = null,
  approvedCreators = [],
  followedCreatorIds = [],
  followPendingCreatorId = null,
  onToggleFollowCreator,
  onOpenCreatorProfile,
  onOpenDiscoverCreators,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [previewShow, setPreviewShow] = useState<ModernShowItem | null>(null);
  const [activePlayerEpisode, setActivePlayerEpisode] = useState<DramaEpisode | null>(null);
  const [vipCodeCopied, setVipCodeCopied] = useState(false);
  const [livePublicRooms, setLivePublicRooms] = useState<WatchPartyRoom[]>([]);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (!onOpenWatchPartyLobby) return;
    let active = true;
    let unsub: (() => void) | null = null;
    void ensureWatchPartyAuth()
      .then(() => {
        if (!active) return;
        unsub = subscribePublicWatchParties(
          (rooms) => {
            if (active) setLivePublicRooms(rooms.slice(0, 3));
          },
          () => {
            if (active) setLivePublicRooms([]);
          }
        );
      })
      .catch(() => {
        if (active) setLivePublicRooms([]);
      });

    return () => {
      active = false;
      unsub?.();
    };
  }, [onOpenWatchPartyLobby]);

  const handleCopyVipCode = (e: React.MouseEvent) => {
    e.stopPropagation();
    const code = 'ADMIN_VIP';
    const markCopied = () => {
      setVipCodeCopied(true);
      onNotifyWatchParty?.('Copied!', 'gold');
      window.setTimeout(() => setVipCodeCopied(false), 2000);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(markCopied).catch(() => {
        try {
          const ta = document.createElement('textarea');
          ta.value = code;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {
          // Ignore clipboard fallback error
        }
        markCopied();
      });
      return;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      // Ignore clipboard fallback error
    }
    markCopied();
  };
  const [sovereignPlayerOpen, setSovereignPlayerOpen] = useState(false);
  const [sovereignInitialIndex, setSovereignInitialIndex] = useState(0);
  const [bigScreenEpisodes, setBigScreenEpisodes] = useState<DramaEpisode[] | null>(null);

  const isVerticalBigScreenSeries = (_seriesId?: string, category?: string) => {
    const cat = (category || '').trim().toLowerCase();
    return cat === 'anime' || cat === 'romance' || cat === 'horror';
  };

  const combinedEpisodesForPlayerRef = useRef<DramaEpisode[]>([]);

  useEffect(() => {
    if (externalWatchEpisode) {
      const targetGroupKey = normalizeSeriesGroupingKey(
        externalWatchEpisode.series,
        externalWatchEpisode.seriesId
      );
      if (isVerticalBigScreenSeries(targetGroupKey, externalWatchEpisode.category)) {
        setActivePlayerEpisode(null);
        const seriesEps = combinedEpisodesForPlayerRef.current
          .filter(
            (ep) => normalizeSeriesGroupingKey(ep.series, ep.seriesId) === targetGroupKey
          )
          .sort((a, b) => {
            const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
            return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
          });
        const list = seriesEps.length > 0 ? seriesEps : [externalWatchEpisode];
        const idx = list.findIndex((ep) => ep.id === externalWatchEpisode.id);
        setBigScreenEpisodes(list);
        setSovereignInitialIndex(
          idx >= 0 ? idx : Math.max(0, getEffectiveEpisodeNumber(externalWatchEpisode) - 1)
        );
        setSovereignPlayerOpen(true);
      } else {
        setSovereignPlayerOpen(false);
        setBigScreenEpisodes(null);
        setActivePlayerEpisode(externalWatchEpisode);
      }
    }
  }, [externalWatchEpisode]);

  const [heroIndex, setHeroIndex] = useState(0);
  const liveShows = useMemo(
    () => buildLiveShowsFromCatalog(episodes, cloudSeries, sections),
    [episodes, cloudSeries, sections]
  );

  const visibleApprovedCreators = useMemo(
    () => approvedCreators.filter((c) => c.approved && c.isPublic),
    [approvedCreators]
  );

  const featuredCreators = useMemo(() => {
    const flagged = visibleApprovedCreators.filter((c) => c.isFeatured);
    if (flagged.length > 0) return flagged.slice(0, 8);
    return visibleApprovedCreators.slice(0, 6);
  }, [visibleApprovedCreators]);

  const followedCreatorSet = useMemo(() => new Set(followedCreatorIds), [followedCreatorIds]);

  const creatorContentMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCreatorPublishedContent>>();
    visibleApprovedCreators.forEach((creator) => {
      map.set(
        creator.creatorId,
        getCreatorPublishedContent(creator, liveShows, episodes, cloudSeries)
      );
    });
    return map;
  }, [visibleApprovedCreators, liveShows, episodes, cloudSeries]);

  const heroSlides = useMemo(
    () =>
      liveShows.map((show) => ({
        key: show.id,
        label: show.title,
        show,
      })),
    [liveShows]
  );

  const [activePlayerProviderShow, setActivePlayerProviderShow] = useState<ModernShowItem | null>(null);
  const [directLaunchFromHero, setDirectLaunchFromHero] = useState(false);

  useEffect(() => {
    if (heroIndex >= heroSlides.length && heroSlides.length > 0) {
      setHeroIndex(0);
    }
  }, [heroIndex, heroSlides.length]);

  const heroTouchStartX = useRef<number | null>(null);
  const heroScrollRef = useRef<HTMLDivElement | null>(null);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
  const [heroPreviewMuted, setHeroPreviewMuted] = useState(true);

  const activeHeroHasVideo = useMemo(() => {
    const activeSlide = heroSlides[heroIndex];
    if (!activeSlide) return false;
    const leadEp = activeSlide.show.episodes?.[0];
    const rawUrl = sanitizeMediaUrl(
      (leadEp?.videoUrl || leadEp?.youtubeUrl || activeSlide.show.videoUrl || '').trim()
    );
    return resolveVideoSource(rawUrl).kind === 'direct' || rawUrl.startsWith('media://');
  }, [heroSlides, heroIndex]);

  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);

  const wpActiveOrEnded = isWatchPartyRoomActiveOrEnded(watchPartyRoom);
  const wpEpisodeMetaKey = watchPartyRoom
    ? [
        watchPartyRoom.roomId,
        watchPartyRoom.roomType,
        watchPartyRoom.isPaid ? '1' : '0',
        watchPartyRoom.customVideoUrl,
        watchPartyRoom.episodeId,
        watchPartyRoom.title,
        watchPartyRoom.episodeTitle,
        watchPartyRoom.seriesId,
        watchPartyRoom.seriesTitle,
        watchPartyRoom.episodeLabel,
        watchPartyRoom.episodeNumber,
        watchPartyRoom.episodeIndex,
        watchPartyRoom.category,
        watchPartyRoom.youtubeVideoId,
        watchPartyRoom.youtubeId,
        watchPartyRoom.dmId,
        watchPartyRoom.dailymotionId,
        watchPartyRoom.videoUrl,
        watchPartyRoom.coverImage,
        watchPartyRoom.archiveIdentifier,
        watchPartyRoom.hostName,
      ].join('|')
    : '';

  const watchPartyDerivedEpisode = useMemo(() => {
    if (!wpActiveOrEnded || !watchPartyRoom) return null;
    return episodeFromWatchPartyRoom(watchPartyRoom);
    // Recompute only when room media/identity metadata changes, never on playback timestamp heartbeats
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wpActiveOrEnded, wpEpisodeMetaKey]);

  const effectivePlayerEpisode = useMemo(() => {
    if (watchPartyDerivedEpisode) {
      return watchPartyDerivedEpisode;
    }
    return activePlayerEpisode;
  }, [watchPartyDerivedEpisode, activePlayerEpisode]);

  useEffect(() => {
    if (wpActiveOrEnded) {
      setSelectedSeriesId(null);
      setPreviewShow(null);
      setSovereignPlayerOpen(false);
    }
  }, [wpActiveOrEnded]);

  useEffect(() => {
    onPlayerOpenChange?.(Boolean(effectivePlayerEpisode || sovereignPlayerOpen || previewShow));
  }, [effectivePlayerEpisode, sovereignPlayerOpen, previewShow, onPlayerOpenChange]);

  const prevCloseSignalRef = useRef(closePlayerSignal);

  useEffect(() => {
    if (closePlayerSignal > prevCloseSignalRef.current) {
      prevCloseSignalRef.current = closePlayerSignal;
      setActivePlayerEpisode(null);
      setSovereignPlayerOpen(false);
      setPreviewShow(null);
      setSelectedSeriesId(null);
    } else {
      prevCloseSignalRef.current = closePlayerSignal;
    }
  }, [closePlayerSignal]);

  const modernShows = useMemo(
    () =>
      getOfficialDramaShowsByGenre(selectedCategory as ModernGenre, liveShows).filter(
        (show) => (show.episodes?.length || 0) >= 1
      ),
    [selectedCategory, liveShows]
  );

  const combinedEpisodesForPlayer = useMemo(() => {
    const map = new Map<string, DramaEpisode>();
    episodes.forEach((ep) => {
      if (ep?.id && !map.has(ep.id) && !isStrayJjkGojoEpisodeForSeries(ep)) {
        map.set(ep.id, ep);
      }
    });
    return Array.from(map.values());
  }, [episodes]);

  useEffect(() => {
    combinedEpisodesForPlayerRef.current = combinedEpisodesForPlayer;
  }, [combinedEpisodesForPlayer]);

  const launchModernShowPlayback = (
    show: ModernShowItem,
    startEpisodeIndex = 0,
    fromHero = false
  ) => {
    const targetSeriesId = show.seriesId || show.id;
    const epList =
      show.episodes && show.episodes.length > 0
        ? show.episodes
        : [buildModernPlayerEpisode(show)];
    const safeIdx = Math.max(0, Math.min(startEpisodeIndex, epList.length - 1));
    setDirectLaunchFromHero(fromHero);
    if (fromHero && muted) {
      onToggleMute();
    }
    setPreviewShow(null);
    if (isVerticalBigScreenSeries(targetSeriesId, show.genre)) {
      setSelectedSeriesId(null);
      setActivePlayerEpisode(null);
      setActivePlayerProviderShow(show);
      setBigScreenEpisodes(epList);
      setSovereignInitialIndex(safeIdx);
      setSovereignPlayerOpen(true);
      return;
    }
    setSelectedSeriesId(null);
    setActivePlayerEpisode(epList[safeIdx] || epList[0]);
  };

  const handleWatchModernShow = (show: ModernShowItem, fromHero = false) => {
    launchModernShowPlayback(show, 0, fromHero);
  };

  const watchedEpisodeIdSet = useMemo(() => {
    const set = new Set<string>();
    (privateState?.watchedEpisodeIds || []).forEach((entry) => {
      if (typeof entry !== 'string') return;
      const clean = entry.trim();
      if (!clean) return;
      const sepIdx = clean.indexOf('::');
      set.add(sepIdx >= 0 ? clean.slice(0, sepIdx) : clean);
    });
    return set;
  }, [privateState?.watchedEpisodeIds]);

  // Build deduplicated distinct Series folders grouped by normalized Series Title / Key
  const seriesGroups: SeriesFolderGroup[] = useMemo(() => {
    const map = new Map<string, { displayName: string; episodes: DramaEpisode[] }>();

    sections.forEach((secName) => {
      const rawClean = secName.trim().replace(/\s+/g, ' ');
      if (!rawClean || containsJjkGojoRef(rawClean)) return;
      const cleanName = normalizeSeriesTitle(rawClean);
      const sId = normalizeSeriesGroupingKey(rawClean);
      if (!map.has(sId)) {
        map.set(sId, { displayName: cleanName, episodes: [] });
      }
    });

    episodes.forEach((ep) => {
      if (!ep?.id || isStrayJjkGojoEpisodeForSeries(ep)) return;
      const resolved = resolveVideoSource((ep.videoUrl || ep.youtubeUrl || '').trim());
      if (resolved.kind === 'empty') return;
      const rawSeries = (ep.series || '').trim().replace(/\s+/g, ' ') || 'Featured Series';
      const cleanName = normalizeSeriesTitle(rawSeries);
      const sId = normalizeSeriesGroupingKey(rawSeries, ep.seriesId);
      const entry = map.get(sId) || { displayName: cleanName, episodes: [] };

      if (
        cleanName &&
        cleanName.toLowerCase() !== 'featured series' &&
        (entry.displayName.toLowerCase() === 'featured series' ||
          cleanName.length < entry.displayName.length)
      ) {
        entry.displayName = cleanName;
      }

      if (!entry.episodes.some((existing) => existing.id === ep.id)) {
        entry.episodes.push(ep);
      }
      map.set(sId, entry);
    });

    const cloudSeriesById = new Map<string, DramaSeries>();
    const cloudSeriesByNormalizedKey = new Map<string, DramaSeries>();
    cloudSeries.forEach((s) => {
      if (s?.seriesId) {
        cloudSeriesById.set(s.seriesId, s);
      }
      const normKey = normalizeSeriesGroupingKey(s?.title, s?.seriesId);
      if (normKey && !cloudSeriesByNormalizedKey.has(normKey)) {
        cloudSeriesByNormalizedKey.set(normKey, s);
      }
    });

    return Array.from(map.entries()).map(([seriesId, { displayName, episodes: groupEps }], idx) => {
      const filteredEps = groupEps
        .filter((ep) => !isStrayJjkGojoEpisodeForSeries(ep))
        .sort((a, b) => {
          const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
          return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
        });

      const cloudMeta =
        cloudSeriesById.get(seriesId) || cloudSeriesByNormalizedKey.get(seriesId);
      const lead = filteredEps[0];
      const explicitCategory =
        filteredEps.map((ep) => ep.category?.trim()).find(Boolean) ||
        cloudMeta?.category?.trim();
      const category = inferEpisodeCategory(displayName, lead?.title, explicitCategory);
      const rawCloudPoster = cloudMeta?.posterUrl || cloudMeta?.coverImage || '';
      const cloudPoster =
        rawCloudPoster && !containsJjkGojoRef(rawCloudPoster)
          ? sanitizePosterUrl(rawCloudPoster)
          : '';
      const epPoster =
        filteredEps.map((ep) => resolveIsolatedEpisodeCover(ep)).find(Boolean) || '';
      const firstVideoUrl = filteredEps
        .map((ep) => (ep.videoUrl || ep.youtubeUrl || '').trim())
        .find(Boolean);
      const rawYtThumb = firstVideoUrl ? getYouTubeThumbnailUrl(firstVideoUrl) || '' : '';
      const cleanAutoYt =
        rawYtThumb && !containsJjkGojoRef(rawYtThumb) ? sanitizePosterUrl(rawYtThumb) : '';
      const resolvedPoster = cloudPoster || epPoster || cleanAutoYt || '';
      const rawFallbackYt =
        resolvedPoster || firstVideoUrl
          ? getYouTubeFallbackThumbnailUrl(resolvedPoster || firstVideoUrl) || ''
          : '';
      const fallbackYtThumb =
        rawFallbackYt && !containsJjkGojoRef(rawFallbackYt)
          ? sanitizePosterUrl(rawFallbackYt)
          : '';

      const displayEpisodeCount = filteredEps.length;

      return {
        seriesId,
        seriesName: displayName,
        category,
        posterUrl: resolvedPoster,
        fallbackYtThumb,
        synopsis:
          lead?.synopsis || cloudMeta?.synopsis || `${displayName} full-length drama collection.`,
        episodes: filteredEps,
        displayEpisodeCount,
        isNew: idx < 4,
      };
    }).filter((group) => group.episodes.length >= 1);
  }, [sections, episodes, cloudSeries]);

  const activeSeriesGroup = useMemo(() => {
    if (!selectedSeriesId) return null;
    const normalizedSelectedKey = normalizeSeriesGroupingKey(undefined, selectedSeriesId);
    const baseGroup =
      seriesGroups.find(
        (g) => g.seriesId === selectedSeriesId || g.seriesId === normalizedSelectedKey
      ) || null;
    if (baseGroup) {
      const seenIds = new Set<string>();
      const strictlyFiltered = episodes
        .filter((ep) => {
          if (!ep?.id || seenIds.has(ep.id)) return false;
          if (
            normalizeSeriesGroupingKey(ep.series, ep.seriesId) !== baseGroup.seriesId &&
            getEpisodeSeriesId(ep) !== selectedSeriesId
          ) {
            return false;
          }
          if (isStrayJjkGojoEpisodeForSeries(ep)) return false;
          seenIds.add(ep.id);
          return true;
        })
        .sort((a, b) => {
          const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
          return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
        });

      return {
        ...baseGroup,
        episodes: strictlyFiltered.length > 0 ? strictlyFiltered : baseGroup.episodes,
      };
    }

    const modernMatch = liveShows.find(
      (show) => (show.seriesId || show.id) === selectedSeriesId
    );
    if (!modernMatch) return null;
    const modernEps =
      modernMatch.episodes && modernMatch.episodes.length > 0
        ? [...modernMatch.episodes].sort((a, b) => {
            const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
            return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
          })
        : [buildModernPlayerEpisode(modernMatch)];
    return {
      seriesId: modernMatch.seriesId || modernMatch.id,
      seriesName: modernMatch.title,
      category: modernMatch.genre,
      posterUrl: modernMatch.coverUrl,
      fallbackYtThumb: getYouTubeFallbackThumbnailUrl(modernMatch.coverUrl) || modernMatch.coverUrl,
      synopsis: modernMatch.description,
      episodes: modernEps,
      displayEpisodeCount: modernEps.length,
      isNew: false,
    };
  }, [seriesGroups, liveShows, selectedSeriesId, episodes]);

  const isModalOpen = Boolean(activeSeriesGroup || previewShow || effectivePlayerEpisode || sovereignPlayerOpen);

  useEffect(() => {
    if (heroSlides.length <= 1 || isHeroHovered || isModalOpen) return;
    const interval = window.setInterval(() => {
      const next = (heroIndex + 1) % heroSlides.length;
      setHeroIndex(next);
      if (heroScrollRef.current) {
        heroScrollRef.current.scrollTo({ left: next * heroScrollRef.current.clientWidth, behavior: 'smooth' });
      }
    }, 7000);
    return () => window.clearInterval(interval);
  }, [heroSlides.length, heroIndex, isHeroHovered, isModalOpen]);
  useEffect(() => {
    if (!isModalOpen || typeof document === 'undefined') return;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlOverflow = htmlEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevBodyOverscroll = bodyEl.style.overscrollBehavior;

    htmlEl.style.overflow = 'hidden';
    bodyEl.style.overflow = 'hidden';
    bodyEl.style.overscrollBehavior = 'none';

    return () => {
      htmlEl.style.overflow = prevHtmlOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
      bodyEl.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isModalOpen]);

  useEffect(() => {
    if ((!activeSeriesGroup && !previewShow) || activePlayerEpisode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeSeriesGroup) {
          setSelectedSeriesId(null);
        } else if (previewShow) {
          setPreviewShow(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSeriesGroup, previewShow, activePlayerEpisode]);

  const nextEpisodeForActivePlayer = useMemo(() => {
    if (!activePlayerEpisode || activePlayerEpisode.archiveIdentifier) return null;
    const activeGroupKey = normalizeSeriesGroupingKey(
      activePlayerEpisode.series,
      activePlayerEpisode.seriesId
    );
    const sameSeries = combinedEpisodesForPlayer
      .filter((ep) => normalizeSeriesGroupingKey(ep.series, ep.seriesId) === activeGroupKey)
      .sort((a, b) => {
        const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
        return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
      });
    if (sameSeries.length > 1) {
      const activeVKey = getCanonicalVideoKey(activePlayerEpisode.videoUrl || activePlayerEpisode.youtubeUrl);
      const sIdx = sameSeries.findIndex((ep) => {
        if (ep.id === activePlayerEpisode.id) return true;
        const vKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
        if (activeVKey && vKey && activeVKey === vKey) {
          const s1 = typeof ep.startTime === 'number' ? Math.floor(ep.startTime) : 0;
          const s2 = typeof activePlayerEpisode.startTime === 'number' ? Math.floor(activePlayerEpisode.startTime) : 0;
          return s1 === s2;
        }
        return false;
      });
      if (sIdx >= 0 && sIdx + 1 < sameSeries.length) {
        return sameSeries[sIdx + 1];
      }
      const currEpNum = getEffectiveEpisodeNumber(activePlayerEpisode);
      const nextByOrder = sameSeries.find(
        (ep) => getEffectiveEpisodeNumber(ep) > currEpNum
      );
      if (nextByOrder) {
        return nextByOrder;
      }
    }
    return null;
  }, [activePlayerEpisode, combinedEpisodesForPlayer]);

  return (
    <>
      <section className="space-y-1.5 pb-36 sm:pb-40">
        {catalogError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/85 border border-rose-500/50 px-3.5 py-2.5 text-left flex items-start gap-2.5 shadow-lg"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-bold text-rose-200">
                Firestore Catalog Query Error
              </p>
              <p className="text-[11px] font-mono text-rose-100/90 break-words leading-snug">
                {catalogError}
              </p>
            </div>
          </div>
        )}
        {/* 1. Full-Bleed Featured Hero Banner */}
        {heroSlides.length > 0 ? (
          <div className="mt-0 space-y-1">
            <div
              onMouseEnter={() => setIsHeroHovered(true)}
              onMouseLeave={() => setIsHeroHovered(false)}
              onTouchStart={() => setIsHeroHovered(true)}
              onTouchEnd={() => setIsHeroHovered(false)}
              className="relative w-full aspect-[4/3] min-h-[300px] sm:aspect-auto sm:h-[360px] rounded-2xl overflow-hidden border border-white/[0.1] bg-[#111116] shadow-[0_16px_48px_rgba(0,0,0,0.7)] group"
            >
              <div
                ref={heroScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const index = Math.round(el.scrollLeft / el.clientWidth);
                  if (index >= 0 && index < heroSlides.length && index !== heroIndex) {
                    setHeroIndex(index);
                  }
                }}
                onTouchStart={(e) => {
                  setIsHeroHovered(true);
                  const touch = e.touches[0];
                  if (touch) {
                    (e.currentTarget as any)._touchStartX = touch.clientX;
                  }
                }}
                onTouchEnd={(e) => {
                  setIsHeroHovered(false);
                  const touch = e.changedTouches[0];
                  const startX = (e.currentTarget as any)._touchStartX;
                  if (touch && typeof startX === 'number') {
                    const diff = touch.clientX - startX;
                    if (Math.abs(diff) > 40) {
                      const next = diff < 0
                        ? (heroIndex + 1) % heroSlides.length
                        : (heroIndex - 1 + heroSlides.length) % heroSlides.length;
                      setHeroIndex(next);
                      heroScrollRef.current?.scrollTo({ left: next * heroScrollRef.current.clientWidth, behavior: 'smooth' });
                    }
                  }
                }}
                className="absolute inset-0 flex overflow-x-auto snap-x snap-mandatory no-scrollbar w-full h-full scroll-smooth"
              >
                {heroSlides.map((slide, idx) => (
                  <div
                    key={slide.key}
                    className="relative w-full h-full shrink-0 snap-start overflow-hidden pointer-events-auto"
                  >
                    <HeroSlidePreview
                      show={slide.show}
                      isActive={heroIndex === idx}
                      isPausedByModal={isModalOpen}
                      isMuted={heroPreviewMuted}
                    />

                    <button
                      type="button"
                      onClick={() => {
                        handleWatchModernShow(slide.show, true);
                      }}
                      aria-label={`Watch ${sanitizeVideoTitle(slide.show.title)} now`}
                      className="relative z-10 w-full h-full text-left block cursor-pointer group bg-transparent"
                    >
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div className="absolute bottom-3 left-3.5 right-3.5 sm:bottom-5 sm:left-6 sm:right-6 flex items-end justify-between gap-3">
                        <div className="min-w-0 max-w-2xl space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-black/75 text-white backdrop-blur-md border border-white/25 text-[10px] font-bold uppercase tracking-wider shadow-sm">
                              {slide.show.genre}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-md border border-[#D4AF37]/55 text-[10px] font-mono-num font-semibold text-[#FCE7A2] shadow-sm">
                              {slide.show.episodesLabel}
                            </span>
                          </div>
                          <h1 className="text-lg sm:text-3xl font-display font-bold text-white line-clamp-2 leading-tight text-balance drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                            {sanitizeVideoTitle(slide.show.title)}
                          </h1>
                          <p className="text-xs text-zinc-100 line-clamp-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                            {slide.show.tagline}
                          </p>
                        </div>

                        <span className="shrink-0 px-3.5 py-2 rounded-full gold-gradient-bg text-[#181307] text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow-[0_6px_20px_rgba(212,175,55,0.45)] group-hover:brightness-105 transition">
                          <span>Watch Now</span>
                          <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        </span>
                      </div>
                    </button>
                  </div>
                ))}
              </div>

              {activeHeroHasVideo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroPreviewMuted((prev) => !prev);
                  }}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => e.stopPropagation()}
                  aria-pressed={!heroPreviewMuted}
                  aria-label={heroPreviewMuted ? 'Unmute preview video' : 'Mute preview video'}
                  title={heroPreviewMuted ? 'Unmute preview' : 'Mute preview'}
                  className={`absolute top-3 right-3 z-20 w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.55)] cursor-pointer active:scale-95 transition ${
                    heroPreviewMuted
                      ? 'bg-black/55 border-white/25 text-white hover:border-amber-400/60'
                      : 'bg-black/65 border-[#D4AF37]/70 text-[#FCE7A2] shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                  }`}
                >
                  {heroPreviewMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#FBBF24]" />
                  )}
                </button>
              )}

              {heroSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (heroIndex - 1 + heroSlides.length) % heroSlides.length;
                      setHeroIndex(next);
                      heroScrollRef.current?.scrollTo({ left: next * heroScrollRef.current.clientWidth, behavior: 'smooth' });
                    }}
                    aria-label="Previous featured slide"
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white items-center justify-center hover:border-amber-400/50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (heroIndex + 1) % heroSlides.length;
                      setHeroIndex(next);
                      heroScrollRef.current?.scrollTo({ left: next * heroScrollRef.current.clientWidth, behavior: 'smooth' });
                    }}
                    aria-label="Next featured slide"
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white items-center justify-center hover:border-amber-400/50 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Centered Glowing Pill Pagination Dots */}
            {heroSlides.length > 1 && (
              <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Hero slides">
                {heroSlides.map((slide, idx) => {
                  const active = idx === heroIndex;
                  return (
                    <button
                      key={slide.key}
                      type="button"
                      onClick={() => {
                        setHeroIndex(idx);
                        heroScrollRef.current?.scrollTo({ left: idx * heroScrollRef.current.clientWidth, behavior: 'smooth' });
                      }}
                      aria-label={`Slide ${idx + 1}: ${slide.label}`}
                      aria-selected={active}
                      className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                        active
                          ? 'w-7 bg-gradient-to-r from-[#FCE7A2] via-[#D4AF37] to-[#B58E29] shadow-[0_0_12px_rgba(212,175,55,0.85)]'
                          : 'w-2 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* 3. Standout Watch Party Lobby Card */}
        {onOpenWatchPartyLobby && (() => {
          const findCatalogCover = (keywords: string[], fallbackIndex: number): { cover: string; ep: DramaEpisode | null } => {
            const match = episodes.find((ep) => {
              const hay = `${ep.category || ''} ${ep.series || ''} ${ep.title || ''}`.toLowerCase();
              const cover = sanitizePosterUrl(ep.coverImage || ep.posterUrl || ep.thumbnailUrl || '');
              return Boolean(cover && cover !== 'none' && keywords.some((kw) => hay.includes(kw)));
            });
            if (match) {
              return {
                cover: sanitizePosterUrl(match.coverImage || match.posterUrl || match.thumbnailUrl || ''),
                ep: match,
              };
            }
            const withCover = episodes.filter((ep) => {
              const cover = sanitizePosterUrl(ep.coverImage || ep.posterUrl || ep.thumbnailUrl || '');
              return Boolean(cover && cover !== 'none');
            });
            const picked = withCover[fallbackIndex % Math.max(1, withCover.length)] || null;
            return {
              cover: picked
                ? sanitizePosterUrl(picked.coverImage || picked.posterUrl || picked.thumbnailUrl || '')
                : '',
              ep: picked,
            };
          };

          const thrillerFallback = findCatalogCover(['horror', 'thriller', 'mystery', 'sci-fi'], 0);
          const animeFallback = findCatalogCover(['anime', 'manga', 'action'], 1);
          const movieFallback = findCatalogCover(['drama', 'romance', 'movie'], 2);

          type LobbyStripItem = {
            id: string;
            title: string;
            watchingText: string;
            coverImage: string;
            isVip: boolean;
            liveRoom: WatchPartyRoom | null;
            fallbackEpisode: DramaEpisode | null;
            iconKind: 'crown' | 'sparkles' | 'film';
          };

          const lobbyStripItems: LobbyStripItem[] =
            livePublicRooms.length > 0
              ? livePublicRooms.slice(0, 3).map((room) => ({
                  id: room.roomId,
                  title: room.title || room.episodeTitle || room.seriesTitle || 'Watch Party',
                  watchingText: `${Math.max(1, room.viewerCount || 1)} watching`,
                  coverImage: sanitizePosterUrl(room.coverImage || ''),
                  isVip: isPaidCustomRoomData(room),
                  liveRoom: room,
                  fallbackEpisode: null,
                  iconKind: isPaidCustomRoomData(room) ? 'crown' : 'film',
                }))
              : [
                  {
                    id: 'default-ai-thrillers',
                    title: 'Late Night AI Thrillers',
                    watchingText: '12 watching',
                    coverImage: thrillerFallback.cover,
                    isVip: false,
                    liveRoom: null,
                    fallbackEpisode: thrillerFallback.ep,
                    iconKind: 'sparkles',
                  },
                  {
                    id: 'default-anime-room',
                    title: 'Anime Watch Room',
                    watchingText: '8 watching',
                    coverImage: animeFallback.cover,
                    isVip: false,
                    liveRoom: null,
                    fallbackEpisode: animeFallback.ep,
                    iconKind: 'film',
                  },
                  {
                    id: 'default-open-movie',
                    title: 'Open Movie Lobby',
                    watchingText: '5 watching',
                    coverImage: movieFallback.cover,
                    isVip: true,
                    liveRoom: null,
                    fallbackEpisode: movieFallback.ep,
                    iconKind: 'crown',
                  },
                ];

          return (
            <div className="pt-1 pb-1.5">
              <div className="watch-party-banner-glow relative rounded-2xl p-[1.5px]">
                <div
                  data-tour-id="tour-watch-party"
                  className="group relative w-full rounded-[calc(1rem-1.5px)] overflow-hidden text-left px-3.5 sm:px-5 pt-3.5 pb-3 space-y-3 bg-gradient-to-br from-[#0B0E17] via-[#171133] to-[#0D1A2B] border border-violet-500/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                >
                  {/* Ambient Radial Midnight/Violet/Cyan Glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_10%_18%,rgba(34,211,238,0.16)_0%,transparent_45%),radial-gradient(circle_at_90%_20%,rgba(124,58,237,0.28)_0%,transparent_48%)]"
                  />

                  {/* Animated Diagonal Light-Beam Shimmer Sweep */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[calc(1rem-1.5px)]">
                    <div className="watch-party-banner-shimmer absolute inset-y-0 left-0 w-[55%]" />
                  </div>

                  {/* Top Half: Full-Width Compact Header + Side-by-Side Buttons */}
                  <div className="relative z-10 space-y-2.5">
                    <div className="flex items-start gap-2.5 sm:gap-3">
                      <div className="relative shrink-0 mt-0.5">
                        <div className="p-[1.5px] rounded-xl bg-gradient-to-br from-violet-500 via-indigo-400/70 to-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.25)]">
                          <div className="w-10 h-10 rounded-[10.5px] bg-[#0B0E17]/85 backdrop-blur-md flex items-center justify-center text-cyan-300 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]">
                            <Users className="w-5 h-5 drop-shadow-[0_0_8px_rgba(34,211,238,0.75)]" />
                          </div>
                        </div>
                        <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5 z-20">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 ring-2 ring-[#0B0E17]" />
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-base sm:text-lg font-display font-extrabold text-white tracking-tight leading-none">
                            Watch Party
                          </h2>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/40 text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
                            LIVE SYNC
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-gradient-to-r from-[#D4AF37]/20 to-violet-500/20 text-[#FCE7A2] border border-[#D4AF37]/45 text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
                            FREE VIP PASS
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] font-medium text-slate-300 leading-snug max-w-2xl">
                          Bring your own movie/video URL to watch synced with friends.
                        </p>
                      </div>
                    </div>

                    {/* Side-by-Side Action Buttons Row */}
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <button
                        type="button"
                        onClick={handleCopyVipCode}
                        className="flex-1 sm:flex-none min-h-[38px] px-3 sm:px-4 rounded-full bg-gradient-to-r from-[#D4AF37]/12 via-violet-500/15 to-[#D4AF37]/12 hover:from-[#D4AF37]/22 hover:to-violet-500/25 border border-[#D4AF37]/55 text-[#FCE7A2] text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
                      >
                        {vipCodeCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                            <span className="text-emerald-200">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                            <span>Copy ADMIN_VIP</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenWatchPartyLobby(null)}
                        className="watch-party-cta-aura relative overflow-hidden flex-1 sm:flex-none min-h-[38px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-violet-600 via-indigo-500 to-cyan-500 hover:brightness-110 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-[0.98] transition shadow-[0_6px_20px_rgba(99,102,241,0.35)]"
                      >
                        <span aria-hidden="true" className="watch-party-btn-shine pointer-events-none absolute inset-y-0 left-0 w-[68%]" />
                        <span className="relative z-10">Host / Join</span>
                        <Play className="relative z-10 w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current shrink-0" />
                      </button>
                    </div>
                  </div>

                  {/* Subtle Divider */}
                  <div className="relative z-10 border-t border-white/10" />

                  {/* Bottom Half: Embedded Sleek Live Lobbies Mini-Row */}
                  <div className="relative z-10 space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                        </span>
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-slate-200">
                          Live Lobbies
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWatchPartyLobby(null, { tab: 'join' })}
                        className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer transition-colors"
                      >
                        <span>View All</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar sm:grid sm:grid-cols-3 sm:overflow-visible">
                      {lobbyStripItems.map((item) => {
                        const isJoining = item.liveRoom ? joiningRoomId === item.liveRoom.roomId : false;

                        return (
                          <div
                            key={item.id}
                            className={`min-w-[228px] sm:min-w-0 shrink-0 sm:shrink rounded-xl p-2 bg-black/35 backdrop-blur-md border flex items-center gap-2.5 transition-colors ${
                              item.isVip
                                ? 'border-violet-400/40 hover:border-[#D4AF37]/55'
                                : 'border-white/[0.1] hover:border-cyan-400/45'
                            }`}
                          >
                            {/* Small Thumbnail Preview */}
                            <div className="relative w-11 h-12 rounded-lg overflow-hidden bg-gradient-to-br from-violet-950 via-[#151832] to-[#080B14] border border-white/10 shrink-0 flex items-center justify-center">
                              {item.coverImage && item.coverImage !== 'none' ? (
                                <img
                                  src={item.coverImage}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : item.iconKind === 'crown' ? (
                                <Crown className="w-4 h-4 text-[#FCE7A2]" />
                              ) : item.iconKind === 'sparkles' ? (
                                <Sparkles className="w-4 h-4 text-violet-300" />
                              ) : (
                                <Film className="w-4 h-4 text-cyan-300" />
                              )}
                            </div>

                            {/* Lobby Meta + One-Tap Join */}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[8.5px] font-black uppercase tracking-wider text-emerald-300 leading-none">
                                  <span className="relative flex h-1.5 w-1.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85" />
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
                                  </span>
                                  <span>LIVE</span>
                                </span>
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[9px] font-mono-num font-semibold text-slate-300 leading-none">
                                  {item.watchingText}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-extrabold text-white truncate leading-tight">
                                  {item.title}
                                </p>
                                <button
                                  type="button"
                                  disabled={isJoining}
                                  onClick={async () => {
                                    if (item.liveRoom && onJoinPublicWatchRoom) {
                                      setJoiningRoomId(item.liveRoom.roomId);
                                      try {
                                        await onJoinPublicWatchRoom(item.liveRoom);
                                      } finally {
                                        setJoiningRoomId(null);
                                      }
                                      return;
                                    }
                                    onOpenWatchPartyLobby(item.fallbackEpisode, {
                                      tab: 'join',
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-violet-600/90 to-cyan-500/90 hover:from-violet-500 hover:to-cyan-400 disabled:opacity-60 text-white text-[10px] font-extrabold whitespace-nowrap cursor-pointer shrink-0 transition"
                                >
                                  {isJoining ? '...' : 'Join'}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 4. Featured Creators Strip (Below Watch Party Banner, Above Genre Grid) */}
        {featuredCreators.length > 0 && (
          <div className="pt-1 pb-1.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500/25 to-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#FCE7A2]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-display font-extrabold text-[#F6F2E9] tracking-tight truncate">
                    Featured Creators
                  </h2>
                </div>
              </div>

              {onOpenDiscoverCreators && (
                <button
                  type="button"
                  onClick={onOpenDiscoverCreators}
                  className="min-h-[32px] px-3 rounded-lg bg-indigo-950/60 border border-indigo-400/35 hover:border-[#D4AF37]/55 text-[11px] font-bold text-indigo-200 hover:text-[#FCE7A2] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0"
                >
                  <span>Discover All ({visibleApprovedCreators.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 snap-x">
              {featuredCreators.map((creator) => {
                const stats = creatorContentMap.get(creator.creatorId);
                const isFollowing = followedCreatorSet.has(creator.creatorId);
                const isPending = followPendingCreatorId === creator.creatorId;
                const socialHandleBadge =
                  creator.socialLinks?.tiktok ||
                  creator.socialLinks?.youtube ||
                  creator.socialLinks?.instagram ||
                  creator.socialLinks?.x ||
                  '';

                return (
                  <div
                    key={creator.creatorId}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenCreatorProfile?.(creator)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenCreatorProfile?.(creator);
                      }
                    }}
                    className="group min-w-[238px] max-w-[260px] sm:min-w-[258px] shrink-0 snap-start rounded-2xl bg-gradient-to-br from-[#0F1021] via-[#0B0B12] to-[#141008] border border-indigo-500/30 hover:border-[#D4AF37]/60 p-3 flex flex-col justify-between gap-2.5 shadow-lg shadow-black/50 cursor-pointer transition-all"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CreatorSpotlightAvatar creator={creator} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs sm:text-sm font-display font-bold text-[#F6F2E9] group-hover:text-[#FCE7A2] transition-colors truncate">
                            {creator.displayName}
                          </h3>
                        </div>
                        <p className="text-[11px] font-semibold text-indigo-300 truncate">
                          {creator.handle}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] font-mono-num text-[#A69F91]">
                          <span>{stats?.seriesCount || 0} Series</span>
                          <span>•</span>
                          <span>{stats?.episodeCount || 0} Videos</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                      <span className="text-[10px] font-mono-num text-[#E8C96D] truncate">
                        {creator.followerCount.toLocaleString()} followers
                        {socialHandleBadge ? ` · ${socialHandleBadge}` : ''}
                      </span>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleFollowCreator?.(creator);
                        }}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition disabled:opacity-60 ${
                          isFollowing
                            ? 'bg-indigo-500/20 border border-indigo-400/50 text-indigo-100'
                            : 'gold-gradient-bg text-[#181307] shadow-sm shadow-[#D4AF37]/25 hover:brightness-105'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3 h-3 text-[#FCE7A2]" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Category Filter Pills (All, Drama, Anime, Horror) */}
        <div
          role="tablist"
          aria-label="Filter shows by genre"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pt-1"
        >
          {HOME_GENRE_PILLS.map((genre) => {
            const isSelected = selectedCategory.toLowerCase() === genre.toLowerCase();
            return (
              <button
                key={genre}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCategory(genre)}
                className={`min-h-[40px] px-4 rounded-full border text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 border-amber-200 text-zinc-950 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                    : 'bg-white/[0.05] border-white/[0.1] text-zinc-300 hover:text-white hover:border-amber-400/40'
                }`}
              >
                {genre === 'All' && <Layers className="w-3.5 h-3.5" />}
                <span>{genre}</span>
              </button>
            );
          })}
        </div>

        {/* 2-Column Vertical Grid of Series Cards */}
        {modernShows.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-2xl bg-[#0D0D13] border border-white/[0.08] max-w-xl mx-auto space-y-2.5 shadow-2xl">
            <Film className="w-9 h-9 text-amber-400/70 mx-auto" />
            <p className="text-base font-semibold text-white font-display">
              No {selectedCategory === 'All' ? '' : `${selectedCategory} `}series available yet
            </p>
            {catalogError ? (
              <div className="mt-2 rounded-lg bg-rose-950/70 border border-rose-500/40 px-3 py-2 text-left">
                <p className="text-[11px] font-bold text-rose-300 mb-0.5">
                  Firestore Error Details:
                </p>
                <p className="text-[11px] font-mono text-rose-100 break-words leading-relaxed">
                  {catalogError}
                </p>
              </div>
            ) : (
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                Add episodes in Admin or switch genre tabs above to keep watching DramaWin Originals.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pb-6">
            {modernShows.map((show) => (
              <ModernShowPosterCard
                key={show.id}
                show={show}
                scrollable={false}
                isUnlocked={unlockedSet.has(show.id)}
                onWatch={handleWatchModernShow}
              />
            ))}
          </div>
        )}

        {/* 5. Discover Creators Section */}
        <div className="pt-2 pb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-950 via-[#151326] to-[#2B200B] border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-[#FCE7A2]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-display font-extrabold text-[#F6F2E9] tracking-tight leading-tight">
                  Discover Creators
                </h2>
                <p className="text-[11px] text-[#A69F91]">
                  Browse approved DramaWin partner creators, watch their series, and follow your favorites
                </p>
              </div>
            </div>

            {onOpenDiscoverCreators && visibleApprovedCreators.length > 0 && (
              <button
                type="button"
                onClick={onOpenDiscoverCreators}
                className="min-h-[36px] px-3.5 rounded-xl bg-indigo-950/65 border border-indigo-400/40 hover:border-[#D4AF37]/60 text-xs font-bold text-indigo-100 hover:text-[#FCE7A2] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>Browse All Creators</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {visibleApprovedCreators.length === 0 ? (
            <div className="rounded-2xl bg-[#0D0D13] border border-indigo-500/25 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-display font-bold text-[#F6F2E9]">
                  Approved Creators Coming Soon
                </p>
                <p className="text-xs text-[#A69F91] max-w-xl leading-relaxed">
                  Only admin-approved DramaWin partner creators and their published series appear here. Check back soon as new creator channels go live.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-950/60 border border-indigo-400/35 text-[11px] font-semibold text-indigo-200 shrink-0 self-start sm:self-auto">
                <Sparkles className="w-3.5 h-3.5 text-[#FCE7A2]" />
                <span>Curated Lineup</span>
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleApprovedCreators.map((creator) => {
                const stats = creatorContentMap.get(creator.creatorId);
                const isFollowing = followedCreatorSet.has(creator.creatorId);
                const isPending = followPendingCreatorId === creator.creatorId;
                const socialBadges = (
                  [
                    { label: 'TikTok', value: creator.socialLinks?.tiktok, key: 'tiktok' as const },
                    { label: 'YouTube', value: creator.socialLinks?.youtube, key: 'youtube' as const },
                    { label: 'IG', value: creator.socialLinks?.instagram, key: 'instagram' as const },
                    { label: 'X', value: creator.socialLinks?.x, key: 'x' as const },
                  ] as const
                ).filter((s) => Boolean(s.value));

                return (
                  <div
                    key={creator.creatorId}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenCreatorProfile?.(creator)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenCreatorProfile?.(creator);
                      }
                    }}
                    className="group rounded-2xl bg-[#0B0C14] border border-white/[0.1] hover:border-[#D4AF37]/55 p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all shadow-lg shadow-black/40"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CreatorSpotlightAvatar creator={creator} sizeClass="w-12 h-12" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="text-sm font-display font-bold text-[#F6F2E9] group-hover:text-[#FCE7A2] transition-colors truncate">
                                {creator.displayName}
                              </h3>
                              {creator.isFeatured && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9px] font-bold uppercase tracking-wider text-[#FCE7A2]">
                                  Featured
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-indigo-300 truncate">
                              {creator.handle}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleFollowCreator?.(creator);
                          }}
                          className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition disabled:opacity-60 ${
                            isFollowing
                              ? 'bg-indigo-500/20 border border-indigo-400/50 text-indigo-100'
                              : 'gold-gradient-bg text-[#181307] hover:brightness-105'
                          }`}
                        >
                          {isFollowing ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-[#FCE7A2]" />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      </div>

                      {creator.bio && (
                        <p className="text-xs text-[#A69F91] line-clamp-2 leading-relaxed">
                          {creator.bio}
                        </p>
                      )}

                      {socialBadges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {socialBadges.slice(0, 3).map((social) => {
                            const href = formatSocialProfileUrl(social.key, social.value);
                            return href ? (
                              <a
                                key={social.key}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.09] hover:border-indigo-400/45 text-[10px] font-medium text-indigo-200 truncate max-w-[140px]"
                              >
                                {social.label}: {social.value}
                              </a>
                            ) : (
                              <span
                                key={social.key}
                                className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.09] text-[10px] font-medium text-indigo-200 truncate max-w-[140px]"
                              >
                                {social.label}: {social.value}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-white/[0.07] space-y-2">
                      {stats && stats.seriesList.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {stats.seriesList.slice(0, 2).map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-950/60 border border-indigo-400/30 text-[10px] font-semibold text-indigo-100 truncate max-w-[165px]"
                            >
                              <Tv className="w-2.5 h-2.5 text-[#D4AF37] shrink-0" />
                              <span className="truncate">{s.title}</span>
                            </span>
                          ))}
                          {stats.seriesList.length > 2 && (
                            <span className="px-1.5 py-0.5 text-[10px] text-[#A69F91] font-mono-num">
                              +{stats.seriesList.length - 2} more
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#8D867A]">
                          New releases arriving soon
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono-num text-[#E8C96D]">
                          {stats?.seriesCount || 0} Series · {stats?.episodeCount || 0} Videos ·{' '}
                          {creator.followerCount.toLocaleString()} Followers
                        </span>
                        <span className="font-semibold text-indigo-300 group-hover:text-[#FCE7A2] inline-flex items-center gap-0.5">
                          <span>View Library</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Universal Indigo & Black Series Detail Landing Page */}
      {previewShow && !effectivePlayerEpisode && !sovereignPlayerOpen && (() => {
        const activePreviewShow =
          liveShows.find((s) => s.id === previewShow.id) || previewShow;
        const seriesEpisodes =
          activePreviewShow.episodes && activePreviewShow.episodes.length > 0
            ? activePreviewShow.episodes
            : [buildModernPlayerEpisode(activePreviewShow)];
        const epCount = seriesEpisodes.length;
        const targetSeriesKey = activePreviewShow.seriesId || activePreviewShow.id;
        const seriesCloudMeta = cloudSeries.find(
          (s) =>
            s.seriesId === targetSeriesKey ||
            normalizeSeriesGroupingKey(s.title, s.seriesId) === targetSeriesKey
        );
        const seriesCreatorId =
          seriesEpisodes.find((ep) => ep.creatorId)?.creatorId ||
          seriesCloudMeta?.creatorId ||
          activePreviewShow.creatorId;
        const seriesCreatorHandle = normalizeCreatorHandle(
          seriesEpisodes.find((ep) => ep.creatorHandle)?.creatorHandle ||
            seriesCloudMeta?.creatorHandle ||
            activePreviewShow.creatorHandle
        );
        const matchedPreviewCreator = findApprovedCreatorForContent(visibleApprovedCreators, {
          creatorId: seriesCreatorId,
          creatorHandle: seriesCreatorHandle,
        });
        const previewBadgeLabel =
          seriesCreatorHandle || matchedPreviewCreator?.handle || matchedPreviewCreator?.displayName || '';
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={sanitizeVideoTitle(activePreviewShow.title)}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreviewShow(null);
            }}
            className="fixed inset-0 z-[52] w-screen h-[100dvh] bg-[#03040A]/95 backdrop-blur-md flex items-center justify-center sm:p-6 overflow-hidden"
          >
            <div className="relative w-full max-w-xl h-full sm:h-[min(92dvh,800px)] sm:rounded-[28px] sm:border sm:border-indigo-500/30 bg-[#05060E] overflow-hidden flex flex-col justify-between shadow-[0_32px_90px_rgba(0,0,0,0.96),0_0_65px_rgba(79,70,229,0.22)]">
              {/* Full-Bleed Hero Poster */}
              <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#141229] via-[#0B0D1D] to-[#03040A]">
                <EpisodeCover
                  src={activePreviewShow.coverUrl}
                  fallbackSrc={getYouTubeFallbackThumbnailUrl(activePreviewShow.coverUrl) || ''}
                  alt={sanitizeVideoTitle(activePreviewShow.title)}
                  className="w-full h-full object-cover object-top"
                />
              </div>

              {/* Seamless Top Vignette & Dark-Indigo-to-Black Bottom Gradient */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#04050D]/80 via-[#07091B]/35 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[68%] bg-gradient-to-t from-[#03040A] via-[#0B0D24]/92 to-transparent" />

              {/* Frosted-Glass Top Pills: Back, Genre Badge, Dynamic Episode Count */}
              <div className="relative z-10 px-4 pt-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewShow(null)}
                  aria-label="Back to Home"
                  className="min-h-[44px] px-3.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:border-indigo-400/75 hover:bg-indigo-950/60 active:scale-95 transition cursor-pointer shadow-lg shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back</span>
                </button>

                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-[11px] font-bold uppercase tracking-wider text-indigo-100 whitespace-nowrap">
                    {activePreviewShow.genre}
                  </span>
                  <span className="px-3 py-1.5 rounded-full bg-indigo-950/70 backdrop-blur-md border border-indigo-400/45 font-mono-num text-[11px] font-bold text-indigo-200 whitespace-nowrap">
                    {epCount} {epCount === 1 ? 'Episode' : 'Episodes'}
                  </span>
                </div>
              </div>

              {/* Higher Docked Content: Title, Synopsis, Side-by-Side Watch Now + Episodes, Dynamic EP Pills */}
              <div className="relative z-10 px-5 pt-10 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.5rem))] space-y-4">
                <div className="space-y-2">
                  {previewBadgeLabel && (
                    <div>
                      {matchedPreviewCreator && onOpenCreatorProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewShow(null);
                            onOpenCreatorProfile(matchedPreviewCreator);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 hover:border-[#D4AF37]/70 text-[11px] font-semibold tracking-wide text-indigo-200 hover:text-[#FCE7A2] shadow-[0_0_12px_rgba(99,102,241,0.35)] cursor-pointer transition-colors"
                        >
                          <span>Created by {previewBadgeLabel}</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)]">
                          Created by {previewBadgeLabel}
                        </span>
                      )}
                    </div>
                  )}

                  <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-white tracking-tight leading-[1.12] text-balance drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                    {sanitizeVideoTitle(activePreviewShow.title)}
                  </h1>

                  <p className="text-xs sm:text-sm text-indigo-100/80 leading-relaxed line-clamp-2">
                    {activePreviewShow.description || activePreviewShow.tagline}
                  </p>
                </div>

                {/* Higher Side-by-Side Indigo-to-Violet Watch Now Pill + Frosted Episodes Button */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => launchModernShowPlayback(activePreviewShow, 0)}
                    className="flex-1 min-h-[50px] px-5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_12px_32px_rgba(99,102,241,0.48)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current shrink-0" />
                    <span>Watch Now</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPreviewShow(null);
                      setSelectedSeriesId(targetSeriesKey);
                    }}
                    aria-label={`Episodes (${epCount})`}
                    className="min-h-[50px] px-5 rounded-full bg-white/10 backdrop-blur-md border border-indigo-400/35 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:border-indigo-300/70 hover:bg-indigo-500/20 active:scale-[0.98] transition cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Layers className="w-4 h-4 text-indigo-300 shrink-0" />
                    <span>Episodes</span>
                  </button>
                </div>

                {/* Dynamic Clickable Episode Pills (EP 01, EP 02, EP 03, ...) Generated from Firestore Episodes */}
                <div
                  aria-label="Choose episode"
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5"
                >
                  {seriesEpisodes.map((ep, idx) => {
                    const epNum = idx + 1;
                    const pillLabel = `EP ${String(epNum).padStart(2, '0')}`;
                    const isWatched = watchedEpisodeIdSet.has(ep.id);
                    return (
                      <button
                        key={ep.id || `${targetSeriesKey}-ep-${idx}`}
                        type="button"
                        onClick={() => launchModernShowPlayback(activePreviewShow, idx)}
                        className={`min-h-[44px] px-4 rounded-full font-mono-num text-xs font-bold whitespace-nowrap shrink-0 border transition cursor-pointer active:scale-95 ${
                          idx === 0
                            ? 'bg-gradient-to-r from-indigo-600/50 to-violet-600/50 border-indigo-400/75 text-white shadow-[0_0_16px_rgba(99,102,241,0.35)] hover:brightness-110'
                            : isWatched
                              ? 'bg-emerald-950/55 border-emerald-400/45 text-emerald-200 hover:border-indigo-400/70'
                              : 'bg-white/[0.08] backdrop-blur-md border-indigo-400/30 text-indigo-100 hover:bg-indigo-500/25 hover:border-indigo-300/70'
                        }`}
                      >
                        {pillLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Episode Selection Modal (Indigo & Black Theme; strictly filtered by exact seriesId) */}
      {activeSeriesGroup && !effectivePlayerEpisode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSeriesGroup.seriesName}
          className="fixed inset-0 z-[55] bg-[#03040A]/85 backdrop-blur-md flex items-center justify-center px-3.5 py-4 pb-20 sm:p-6 overscroll-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedSeriesId(null);
            }
          }}
        >
          <div
            key={activeSeriesGroup.seriesId}
            className="w-full max-w-2xl max-h-[84dvh] sm:max-h-[82dvh] bg-[#070812] border border-indigo-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.95),0_0_45px_rgba(79,70,229,0.2)]"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-indigo-500/20 flex items-center justify-between gap-3 shrink-0 bg-[#0B0D1D]">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-mono-num text-indigo-300">
                  {activeSeriesGroup.category} · {activeSeriesGroup.episodes.length}{' '}
                  {activeSeriesGroup.episodes.length === 1 ? 'Episode' : 'Episodes'} · Watch &amp; earn +1,000/+2,000 Coins
                </p>
                <h2 className="text-base sm:text-xl font-display font-bold text-white truncate">
                  {activeSeriesGroup.seriesName}
                </h2>
                {(() => {
                  const seriesCloudMatch = cloudSeries.find(
                    (s) =>
                      s.seriesId === activeSeriesGroup.seriesId ||
                      normalizeSeriesGroupingKey(s.title, s.seriesId) ===
                        activeSeriesGroup.seriesId
                  );
                  const seriesCreatorId =
                    activeSeriesGroup.episodes.find((ep) => ep.creatorId)?.creatorId ||
                    seriesCloudMatch?.creatorId;
                  const seriesCreator = normalizeCreatorHandle(
                    activeSeriesGroup.episodes.find((ep) => ep.creatorHandle)?.creatorHandle ||
                      seriesCloudMatch?.creatorHandle
                  );
                  const matchedCreator = findApprovedCreatorForContent(visibleApprovedCreators, {
                    creatorId: seriesCreatorId,
                    creatorHandle: seriesCreator,
                  });
                  const badgeLabel =
                    seriesCreator || matchedCreator?.handle || matchedCreator?.displayName || '';
                  if (!badgeLabel) return null;
                  return (
                    <div className="pt-1">
                      {matchedCreator && onOpenCreatorProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSeriesId(null);
                            onOpenCreatorProfile(matchedCreator);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 hover:border-[#D4AF37]/70 text-[11px] font-semibold tracking-wide text-indigo-200 hover:text-[#FCE7A2] shadow-[0_0_12px_rgba(99,102,241,0.35)] cursor-pointer transition-colors"
                        >
                          <span>Created by {badgeLabel}</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)]">
                          Created by {badgeLabel}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={() => setSelectedSeriesId(null)}
                aria-label="Close series drawer"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-indigo-400/25 flex items-center justify-center text-indigo-200 hover:text-white hover:border-indigo-400/70 shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeSeriesGroup.episodes.length === 0 ? (
              <div className="p-6 sm:p-8 text-center space-y-2">
                <Film className="w-8 h-8 text-indigo-400/70 mx-auto" />
                <p className="text-sm font-semibold text-white">No episodes in this folder yet</p>
                <p className="text-xs text-zinc-400">
                  Open /admin and select &ldquo;{activeSeriesGroup.seriesName}&rdquo; to publish episodes here.
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain scroll-smooth p-3.5 sm:p-5 space-y-3">
                {activeSeriesGroup.episodes.map((episode) => {
                  const rawCover = sanitizePosterUrl(resolveIsolatedEpisodeCover(episode));
                  const epVideo = (episode.videoUrl || episode.youtubeUrl || '').trim();
                  const rawYtFallback = epVideo ? getYouTubeThumbnailUrl(epVideo) || '' : '';
                  const validYtMaxres =
                    rawYtFallback && !containsJjkGojoRef(rawYtFallback)
                      ? sanitizePosterUrl(rawYtFallback)
                      : '';
                  const coverSrc = rawCover || validYtMaxres || activeSeriesGroup.posterUrl;
                  const ytFallback =
                    sanitizePosterUrl(
                      getYouTubeFallbackThumbnailUrl(coverSrc || epVideo) || ''
                    ) ||
                    activeSeriesGroup.fallbackYtThumb ||
                    activeSeriesGroup.posterUrl;
                  const isWatched = watchedEpisodeIdSet.has(episode.id);

                  return (
                    <button
                      key={episode.id}
                      type="button"
                      onClick={() => {
                        const clickedCategory = (
                          episode.category ||
                          activeSeriesGroup.category ||
                          ''
                        )
                          .trim()
                          .toLowerCase();
                        if (isVerticalBigScreenSeries(activeSeriesGroup.seriesId, clickedCategory)) {
                          const epIdx = activeSeriesGroup.episodes.findIndex((e) => e.id === episode.id);
                          setSelectedSeriesId(null);
                          setActivePlayerEpisode(null);
                          setBigScreenEpisodes(activeSeriesGroup.episodes);
                          setSovereignInitialIndex(Math.max(0, epIdx));
                          setSovereignPlayerOpen(true);
                          return;
                        }
                        setSelectedSeriesId(null);
                        setActivePlayerEpisode(episode);
                      }}
                      className={`w-full text-left group p-3 sm:p-3.5 rounded-xl bg-[#0C0E1B] border hover:border-indigo-400/60 hover:bg-[#111428] active:scale-[0.995] flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 transition-all cursor-pointer ${
                        isWatched ? 'border-emerald-500/35' : 'border-indigo-500/20'
                      }`}
                    >
                      <div className="relative w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-[#060711] border border-indigo-500/20 shrink-0">
                        <EpisodeCover
                          key={`${episode.id}::${coverSrc}::${ytFallback}`}
                          src={coverSrc}
                          fallbackSrc={ytFallback}
                          alt={episode.title}
                        />
                        {isWatched && (
                          <span
                            title="Watched"
                            aria-label="Watched"
                            className="absolute top-2 right-2 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/75 border border-emerald-400/50 text-emerald-300 backdrop-blur-sm shadow-sm"
                          >
                            <Check className="w-3 h-3 stroke-[2.75]" />
                            <span className="text-[10px] font-semibold tracking-tight leading-none">
                              Watched
                            </span>
                          </span>
                        )}
                        <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-indigo-950/85 border border-indigo-400/65 flex items-center justify-center text-indigo-200 shadow-[0_0_16px_rgba(99,102,241,0.4)]">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono-num font-semibold text-indigo-300 truncate">
                            {episode.episodeLabel}
                          </span>
                          <span className="font-mono-num font-bold text-indigo-200 shrink-0">
                            +1,000 / +2,000 Coins
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-display font-bold text-white group-hover:text-indigo-300 transition-colors line-clamp-1">
                          {sanitizeVideoTitle(episode.title)}
                        </h3>

                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {episode.synopsis}
                        </p>

                        <div className="pt-1 flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Clock className="w-3.5 h-3.5 text-indigo-400" />
                            {episode.duration}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-300">
                            <span>Watch Now</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Episode Watch Screen */}
      {effectivePlayerEpisode && (
        <EpisodeWatchScreen
          key={
            wpActiveOrEnded && watchPartyRoom
              ? `party-${watchPartyRoom.roomId}`
              : effectivePlayerEpisode.id
          }
          episode={(() => {
            if (effectivePlayerEpisode.archiveIdentifier) {
              return effectivePlayerEpisode;
            }
            const matched = combinedEpisodesForPlayer.find((ep) => ep.id === effectivePlayerEpisode.id);
            if (wpActiveOrEnded) {
              return {
                ...effectivePlayerEpisode,
                startTime: 0,
                endTime: undefined,
                totalDurationSeconds:
                  matched?.totalDurationSeconds ?? effectivePlayerEpisode.totalDurationSeconds,
              };
            }
            return matched || effectivePlayerEpisode;
          })()}
          episodes={combinedEpisodesForPlayer}
          unlockedMovieIds={unlockedMovieIds}
          referralUserId={referralUserId}
          sponsorAdUrl={sponsorAdUrl}
          playerWeeklyCoins={playerWeeklyCoins}
          playerTotalCoins={playerTotalCoins}
          qualificationThreshold={qualificationThreshold}
          muted={muted}
          resumePlaybackSignal={resumePlaybackSignal}
          hasNextEpisode={Boolean(nextEpisodeForActivePlayer)}
          nextEpisodeLabel={nextEpisodeForActivePlayer?.episodeLabel}
          autoStartPlayback={directLaunchFromHero}
          isArchiveLocked={Boolean(
            effectivePlayerEpisode.archiveIdentifier &&
              !unlockedSet.has(effectivePlayerEpisode.archiveIdentifier)
          )}
          watchPartyRoom={watchPartyRoom}
          watchPartyRole={watchPartyRole}
          watchPartyViewerCount={watchPartyViewerCount}
          watchPartyParticipants={watchPartyParticipants}
          watchPartyUsername={watchPartyUsername}
          isWatchPartyEntryUnlocked={isWatchPartyEntryUnlocked}
          onUnlockWatchPartyWithAd={onUnlockWatchPartyWithAd}
          onUnlockWatchPartyWithCoins={onUnlockWatchPartyWithCoins}
          onOpenWatchPartyLobby={onOpenWatchPartyLobby}
          onCreateAndShareLobby={onCreateAndShareLobby}
          onLeaveWatchParty={onLeaveWatchParty}
          onEndWatchParty={onEndWatchParty}
          onFinishWatchParty={onFinishWatchParty}
          onStartWatchParty={onStartWatchParty}
          onToggleWatchPartyReady={onToggleWatchPartyReady}
          onSyncHostPlayback={onSyncHostPlayback}
          onSwitchWatchPartyEpisode={onSwitchWatchPartyEpisode}
          onDeductSuperReactionCoins={onDeductSuperReactionCoins}
          onWatchBonusAd={onWatchBonusAd}
          onNotifyWatchParty={onNotifyWatchParty}
          onUnlockArchiveMovie={onUnlockArchiveMovie}
          onUnlockArchiveMovieWithAd={onUnlockArchiveMovieWithAd}
          onRecordWatchSeconds={onRecordWatchSeconds}
          onRecordEpisodeCompleted={onRecordEpisodeCompleted}
          onGoToBoost={onGoToBoost}
          onOpenSpinWheel={onOpenSpinWheel}
          onOpenCoinStore={onOpenCoinStore}
          onNextEpisode={(failedVideoId?: string, targetEpisode?: DramaEpisode) => {
            if (failedVideoId) {
              const currGroupKey = activePlayerEpisode
                ? normalizeSeriesGroupingKey(activePlayerEpisode.series, activePlayerEpisode.seriesId)
                : '';
              const sameSeriesPool = combinedEpisodesForPlayer.filter((ep) => {
                if (ep.id === activePlayerEpisode?.id) return false;
                if (
                  currGroupKey &&
                  normalizeSeriesGroupingKey(ep.series, ep.seriesId) !== currGroupKey
                ) {
                  return false;
                }
                const epYt = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
                return epYt !== failedVideoId;
              });
              const currIdx = activePlayerEpisode
                ? sameSeriesPool.findIndex(
                    (ep) =>
                      getEffectiveEpisodeNumber(ep) >
                      getEffectiveEpisodeNumber(activePlayerEpisode)
                  )
                : -1;
              const nextCandidate =
                currIdx >= 0 ? sameSeriesPool[currIdx] : sameSeriesPool[0] || null;
              if (nextCandidate) {
                setActivePlayerEpisode(nextCandidate);
                if (selectedSeriesId) {
                  setSelectedSeriesId(getEpisodeSeriesId(nextCandidate));
                }
              }
              return;
            }
            const candidate = targetEpisode || nextEpisodeForActivePlayer;
            if (!candidate) return;
            setActivePlayerEpisode(candidate);
            if (selectedSeriesId) {
              setSelectedSeriesId(getEpisodeSeriesId(candidate));
            }
          }}
          onSelectEpisode={(ep: DramaEpisode) => {
            setActivePlayerEpisode(ep);
            if (selectedSeriesId) {
              setSelectedSeriesId(getEpisodeSeriesId(ep));
            }
          }}
          onShareEpisode={onShareEpisode}
          onClaimGiftBoxCoins={onClaimGiftBoxCoins}
          onToggleMute={onToggleMute}
          onAwardCoinPot={onAwardCoinPot}
          onStartSponsorReward={onStartSponsorReward}
          onMarkEpisodeWatched={onMarkEpisodeWatched}
          approvedCreators={visibleApprovedCreators}
          onOpenCreatorProfile={onOpenCreatorProfile}
          onClose={() => {
            setDirectLaunchFromHero(false);
            setActivePlayerEpisode(null);
            if (watchPartyRoom) {
              onLeaveWatchParty?.();
            }
          }}
        />
      )}

      {/* Clean Full-Viewport 100dvh Native HTML5 Big-Screen Player (Anime, Romance, Horror) */}
      <SovereignBigScreenPlayer
        open={sovereignPlayerOpen}
        episodes={
          bigScreenEpisodes && bigScreenEpisodes.length > 0
            ? bigScreenEpisodes
            : activePlayerProviderShow?.episodes && activePlayerProviderShow.episodes.length > 0
              ? activePlayerProviderShow.episodes
              : combinedEpisodesForPlayer
        }
        initialEpisodeIndex={sovereignInitialIndex}
        autoStartPlayback={directLaunchFromHero}
        unlockedMovieIds={unlockedMovieIds}
        playerTotalCoins={playerTotalCoins}
        sponsorAdUrl={sponsorAdUrl}
        onAwardCoinPot={onAwardCoinPot}
        onStartSponsorReward={onStartSponsorReward}
        onUnlockArchiveMovie={onUnlockArchiveMovie}
        onUnlockArchiveMovieWithAd={onUnlockArchiveMovieWithAd}
        onGoToBoost={onGoToBoost}
        onOpenSpinWheel={onOpenSpinWheel}
        onRecordWatchSeconds={onRecordWatchSeconds}
        onMarkEpisodeWatched={onMarkEpisodeWatched}
        onRecordEpisodeCompleted={onRecordEpisodeCompleted}
        onClose={() => {
          setDirectLaunchFromHero(false);
          setSovereignPlayerOpen(false);
          setBigScreenEpisodes(null);
        }}
      />
    </>
  );
};
