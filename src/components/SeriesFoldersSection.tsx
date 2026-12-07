import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Film,
  Heart,
  Layers,
  Lock,
  Play,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  extractYouTubeId,
  getCanonicalVideoKey,
  getEpisodeSeriesId,
  getYouTubeFallbackThumbnailUrl,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  isLegacyBrokenEpisode,
  isStrayGojoOrAnimeInWrongSeries,
  normalizeCreatorHandle,
  resolveVideoSource,
  sanitizePosterUrl,
  toSeriesId,
} from '../constants';
import { episodeFromWatchPartyRoom, isWatchPartyRoomActiveOrEnded } from '../services/watchPartyService';
import { DramaEpisode, DramaSeries, PlayerPrivate, WatchPartyParticipant, WatchPartyRoom } from '../types';
import {
  MODERN_GENRES,
  ModernGenre,
  ModernShowItem,
  buildLiveShowsFromCatalog,
  buildModernPlayerEpisode,
  getOfficialDramaShowsByGenre,
  sanitizeVideoTitle,
} from '../utils/modernCatalog';
import { resolveEpisodeCover } from '../utils/localState';
import { useResolvedMediaUrl } from '../utils/mediaStore';
import { EpisodeWatchScreen } from './EpisodeWatchScreen';
import { SovereignBigScreenPlayer } from './SovereignBigScreenPlayer';

interface SeriesFoldersSectionProps {
  sections: string[];
  episodes: DramaEpisode[];
  cloudSeries?: DramaSeries[];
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
  className = 'w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]',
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
          className="absolute inset-0 w-full h-full object-cover object-top brightness-105 saturate-115 transition-transform duration-500 group-hover:scale-[1.05]"
        />
      ) : null}

      {/* Measured Dark Gradient Scrim + Strong Bottom Backdrop for Poster Readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/25" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black via-black/85 to-transparent" />

      {/* Top Badges: Genre + Unlock Status */}
      <div className="relative z-10 p-2.5 flex items-center justify-between gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/20 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
          {show.genre}
        </span>

        {!hasArchiveLock ? (
          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-[#D4AF37]/45 font-mono-num text-[10px] font-bold text-[#FCE7A2] shadow-sm">
            HD
          </span>
        ) : isUnlocked ? (
          <span className="px-2 py-0.5 rounded-md bg-emerald-950/85 backdrop-blur-md border border-emerald-400/50 text-[10px] font-bold text-emerald-200 inline-flex items-center gap-1 shadow-sm">
            <Unlock className="w-2.5 h-2.5" />
            <span>Unlocked</span>
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-[#D4AF37]/45 font-mono-num text-[10px] font-bold text-[#FCE7A2] inline-flex items-center gap-1 shadow-sm">
            <Lock className="w-2.5 h-2.5 text-[#FBBF24]" />
            <span>5m Free</span>
          </span>
        )}
      </div>

      {/* Bottom Title + Watch CTA */}
      <div className="relative z-10 p-2.5 sm:p-3 pt-6 bg-gradient-to-t from-black via-black/85 to-transparent space-y-2">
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


export const SeriesFoldersSection: React.FC<SeriesFoldersSectionProps> = ({
  sections,
  episodes,
  cloudSeries = [],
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
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [previewShow, setPreviewShow] = useState<ModernShowItem | null>(null);
  const [previewLikesMap, setPreviewLikesMap] = useState<Record<string, boolean>>({});
  const [activePlayerEpisode, setActivePlayerEpisode] = useState<DramaEpisode | null>(null);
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
      const targetSeriesId = getEpisodeSeriesId(externalWatchEpisode);
      if (isVerticalBigScreenSeries(targetSeriesId, externalWatchEpisode.category)) {
        setActivePlayerEpisode(null);
        const seriesEps = combinedEpisodesForPlayerRef.current
          .filter((ep) => getEpisodeSeriesId(ep) === targetSeriesId)
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        const list = seriesEps.length > 0 ? seriesEps : [externalWatchEpisode];
        const idx = list.findIndex((ep) => ep.id === externalWatchEpisode.id);
        setBigScreenEpisodes(list);
        setSovereignInitialIndex(
          idx >= 0 ? idx : Math.max(0, (externalWatchEpisode.sortOrder || 1) - 1)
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

  useEffect(() => {
    if (heroIndex >= heroSlides.length && heroSlides.length > 0) {
      setHeroIndex(0);
    }
  }, [heroIndex, heroSlides.length]);

  const heroTouchStartX = useRef<number | null>(null);
  const heroScrollRef = useRef<HTMLDivElement | null>(null);
  const [isHeroHovered, setIsHeroHovered] = useState(false);

  useEffect(() => {
    if (heroSlides.length <= 1 || isHeroHovered) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => {
        const next = (prev + 1) % heroSlides.length;
        if (heroScrollRef.current) {
          heroScrollRef.current.scrollTo({
            left: next * heroScrollRef.current.clientWidth,
            behavior: 'smooth',
          });
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, isHeroHovered]);

  const unlockedSet = useMemo(() => new Set(unlockedMovieIds), [unlockedMovieIds]);

  const wpActiveOrEnded = isWatchPartyRoomActiveOrEnded(watchPartyRoom);
  const wpEpisodeMetaKey = watchPartyRoom
    ? [
        watchPartyRoom.roomId,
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

  const availableCategories = useMemo(() => {
    const seen = new Set<string>(['all']);
    const list: string[] = ['All'];
    for (const genre of MODERN_GENRES) {
      const key = genre.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(genre);
      }
    }
    for (const show of liveShows) {
      const rawCat = (show.category || show.genre || '').trim();
      if (!rawCat) continue;
      const key = rawCat.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(rawCat);
      }
    }
    return list;
  }, [liveShows]);

  const modernShows = useMemo(
    () =>
      getOfficialDramaShowsByGenre(selectedCategory as ModernGenre, liveShows).filter(
        (show) => (show.episodes?.length || 0) >= 1
      ),
    [selectedCategory, liveShows]
  );

  const groupedCategoryRows = useMemo(() => {
    const map = new Map<string, { category: string; shows: ModernShowItem[] }>();
    for (const show of modernShows) {
      const rawLabel = (show.category || show.genre || 'Drama').trim() || 'Drama';
      const normalizedKey = rawLabel.toLowerCase();
      const existing = map.get(normalizedKey);
      if (existing) {
        existing.shows.push(show);
      } else {
        map.set(normalizedKey, { category: rawLabel, shows: [show] });
      }
    }
    return Array.from(map.values());
  }, [modernShows]);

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

  const launchModernShowPlayback = (show: ModernShowItem) => {
    const targetSeriesId = show.seriesId || show.id;
    setPreviewShow(null);
    if (isVerticalBigScreenSeries(targetSeriesId, show.genre)) {
      setSelectedSeriesId(null);
      setActivePlayerEpisode(null);
      setActivePlayerProviderShow(show);
      setBigScreenEpisodes(
        show.episodes && show.episodes.length > 0 ? show.episodes : [buildModernPlayerEpisode(show)]
      );
      setSovereignInitialIndex(0);
      setSovereignPlayerOpen(true);
      return;
    }
    setSelectedSeriesId(null);
    setActivePlayerEpisode(
      show.episodes && show.episodes.length > 0 ? show.episodes[0] : buildModernPlayerEpisode(show)
    );
  };

  const handleWatchModernShow = (show: ModernShowItem) => {
    setPreviewShow(show);
  };

  const getShowPreviewMetrics = (show: ModernShowItem) => {
    let hash = 0;
    const key = show.id || show.title;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    const baseViews = 42000 + (hash % 280000);
    const liked = Boolean(previewLikesMap[show.id]);
    const baseLikes = Math.round(baseViews * 0.14) + (liked ? 1 : 0);
    const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K` : String(n));
    return {
      viewsLabel: `${fmt(baseViews)} views`,
      likesLabel: fmt(baseLikes),
      liked,
    };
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

  // Build deduplicated distinct custom /admin Series folders with genuinely playable episodes
  const seriesGroups: SeriesFolderGroup[] = useMemo(() => {
    const map = new Map<string, { displayName: string; episodes: DramaEpisode[] }>();

    sections.forEach((secName) => {
      const clean = secName.trim().replace(/\s+/g, ' ');
      if (!clean || containsJjkGojoRef(clean)) return;
      const sId = toSeriesId(clean);
      if (!map.has(sId)) {
        map.set(sId, { displayName: clean, episodes: [] });
      }
    });

    episodes.forEach((ep) => {
      if (!ep?.id || isStrayJjkGojoEpisodeForSeries(ep)) return;
      const resolved = resolveVideoSource((ep.videoUrl || ep.youtubeUrl || '').trim());
      if (resolved.kind === 'empty') return;
      const clean = (ep.series || '').trim().replace(/\s+/g, ' ') || 'Featured Series';
      const sId = getEpisodeSeriesId({ series: clean, seriesId: ep.seriesId });
      const entry = map.get(sId) || { displayName: clean, episodes: [] };

      const epVideoKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
      const epStartSec =
        typeof ep.startTime === 'number' && Number.isFinite(ep.startTime) ? Math.floor(ep.startTime) : 0;
      const epSig = `${(ep.episodeLabel || '').trim().toLowerCase()}::${(
        ep.videoUrl ||
        ep.youtubeUrl ||
        ep.title ||
        ''
      )
        .trim()
        .toLowerCase()}::${epStartSec}`;

      const alreadyHas = entry.episodes.some((existing) => {
        if (existing.id === ep.id) return true;
        const exStartSec =
          typeof existing.startTime === 'number' && Number.isFinite(existing.startTime)
            ? Math.floor(existing.startTime)
            : 0;
        if (
          epVideoKey &&
          getCanonicalVideoKey(existing.videoUrl || existing.youtubeUrl) === epVideoKey &&
          exStartSec === epStartSec
        ) {
          return true;
        }
        const exSig = `${(existing.episodeLabel || '').trim().toLowerCase()}::${(
          existing.videoUrl ||
          existing.youtubeUrl ||
          existing.title ||
          ''
        )
          .trim()
          .toLowerCase()}`;
        return epSig !== '::' && exSig === epSig;
      });

      if (!alreadyHas) {
        entry.episodes.push(ep);
      }
      map.set(sId, entry);
    });

    const cloudSeriesById = new Map<string, DramaSeries>();
    cloudSeries.forEach((s) => {
      if (s?.seriesId) {
        cloudSeriesById.set(s.seriesId, s);
      }
    });

    return Array.from(map.entries()).map(([seriesId, { displayName, episodes: groupEps }], idx) => {
      const filteredEps = groupEps
        .filter((ep) => {
          return (
            getEpisodeSeriesId(ep) === seriesId &&
            !isStrayJjkGojoEpisodeForSeries(ep)
          );
        })
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

      const cloudMeta = cloudSeriesById.get(seriesId);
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
    const baseGroup = seriesGroups.find((g) => g.seriesId === selectedSeriesId) || null;
    if (baseGroup) {
      const seenIds = new Set<string>();
      const seenVideoKeys = new Set<string>();
      const strictlyFiltered = episodes
        .filter((ep) => {
          if (!ep?.id || seenIds.has(ep.id)) return false;
          if (getEpisodeSeriesId(ep) !== baseGroup.seriesId) return false;
          if (isStrayJjkGojoEpisodeForSeries(ep)) return false;
          const vKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
          const startSec =
            typeof ep.startTime === 'number' && Number.isFinite(ep.startTime)
              ? Math.floor(ep.startTime)
              : 0;
          const chapterSig = vKey ? `${vKey}::${startSec}` : '';
          if (chapterSig) {
            if (seenVideoKeys.has(chapterSig)) return false;
            seenVideoKeys.add(chapterSig);
          }
          seenIds.add(ep.id);
          return true;
        })
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

      return {
        ...baseGroup,
        episodes: strictlyFiltered,
      };
    }

    const modernMatch = liveShows.find(
      (show) => (show.seriesId || show.id) === selectedSeriesId
    );
    if (!modernMatch) return null;
    const modernEps =
      modernMatch.episodes && modernMatch.episodes.length > 0
        ? [...modernMatch.episodes].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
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
    const activeSeriesId = getEpisodeSeriesId(activePlayerEpisode);
    const sameSeries = combinedEpisodesForPlayer
      .filter((ep) => getEpisodeSeriesId(ep) === activeSeriesId)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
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
      const nextBySortOrder = sameSeries.find(
        (ep) => (ep.sortOrder || 0) > (activePlayerEpisode.sortOrder || 0)
      );
      if (nextBySortOrder) {
        return nextBySortOrder;
      }
    }
    const otherSeries = combinedEpisodesForPlayer.filter(
      (ep) => getEpisodeSeriesId(ep) !== activeSeriesId
    );
    if (otherSeries.length > 0) {
      return otherSeries[0];
    }
    return null;
  }, [activePlayerEpisode, combinedEpisodesForPlayer]);

  return (
    <>
      <section className="space-y-1.5 pb-36 sm:pb-40">
        <style>{`
          @keyframes kenBurnsZoom {
            0% { transform: scale(1.0); }
            100% { transform: scale(1.08); }
          }
        `}</style>
        {/* 1. Full-Bleed Featured Hero Banner */}
        {heroSlides.length > 0 ? (
          <div className="mt-0 space-y-1">
            <div
              onMouseEnter={() => setIsHeroHovered(true)}
              onMouseLeave={() => setIsHeroHovered(false)}
              onTouchStart={() => setIsHeroHovered(true)}
              onTouchEnd={() => setIsHeroHovered(false)}
              className="relative w-full h-[275px] sm:h-[315px] rounded-2xl overflow-hidden border border-white/[0.1] bg-[#111116] shadow-[0_16px_48px_rgba(0,0,0,0.7)] group"
            >
              <div
                ref={heroScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const index = Math.round(el.scrollLeft / el.clientWidth);
                  if (index >= 0 && index < heroSlides.length) {
                    setHeroIndex(index);
                  }
                }}
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar w-full h-full scroll-smooth"
              >
                {heroSlides.map((slide, idx) => (
                  <div
                    key={slide.key}
                    className="relative w-full h-full shrink-0 snap-start overflow-hidden"
                  >
                    <div
                      className="absolute inset-0 w-full h-full overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c]"
                      style={{ animation: 'kenBurnsZoom 7s ease-in-out infinite alternate' }}
                    >
                      <EpisodeCover
                        key={`hero-show-${idx}-${slide.show.id}`}
                        src={slide.show.coverUrl}
                        fallbackSrc={getYouTubeFallbackThumbnailUrl(slide.show.coverUrl) || ''}
                        alt=""
                        className="w-full h-full object-cover object-top opacity-100 brightness-105 contrast-105 saturate-115"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleWatchModernShow(slide.show);
                      }}
                      className="relative z-10 w-full h-full text-left block cursor-pointer group bg-transparent"
                    >
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-black/95 via-black/55 to-transparent" />
                      <div className="absolute bottom-3 left-3.5 right-3.5 sm:bottom-4 sm:left-6 sm:right-6 flex items-end justify-between gap-3">
                        <div className="min-w-0 max-w-2xl space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-black/80 text-white backdrop-blur-md border border-white/25 text-[10px] font-bold uppercase tracking-wider shadow-sm">
                              {slide.show.genre}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-md border border-[#D4AF37]/55 text-[10px] font-mono-num font-semibold text-[#FCE7A2] shadow-sm">
                              {slide.show.episodesLabel}
                            </span>
                          </div>
                          <h1 className="text-lg sm:text-3xl font-display font-bold text-white line-clamp-2 leading-tight text-balance drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                            {sanitizeVideoTitle(slide.show.title)}
                          </h1>
                          <p className="text-xs text-zinc-200 line-clamp-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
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

        {/* 2. Top Genre Filter Pills (All + Available Categories) */}
        <div
          role="tablist"
          aria-label="Filter shows by genre"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          {availableCategories.map((genre) => {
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

        {/* 3. Standout Watch Party Lobby Banner (Below Category Pills) */}
        {onOpenWatchPartyLobby && (
          <div className="pt-1 pb-1.5">
            <button
              type="button"
              data-tour-id="tour-watch-party"
              onClick={() => onOpenWatchPartyLobby(null)}
              className="group relative w-full min-h-[92px] sm:min-h-[104px] rounded-2xl overflow-hidden text-left cursor-pointer px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 sm:gap-4 bg-[linear-gradient(135deg,#240B36_0%,#4A148C_52%,#1A237E_100%)] border border-[#00F5D4]/75 watch-party-banner-glow active:scale-[0.995] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00F5D4]"
            >
              {/* Frosted-Glass Inner Highlight Overlay + Radial Ambient Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-2xl bg-white/[0.03] backdrop-blur-[2px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(0,245,212,0.20)_0%,transparent_44%),radial-gradient(circle_at_88%_35%,rgba(168,85,247,0.30)_0%,transparent_48%)]"
              />

              {/* Animated Diagonal Light-Beam Shimmer Sweep */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                <div className="watch-party-banner-shimmer absolute inset-y-0 left-0 w-[65%]" />
              </div>

              {/* Left: Glowing Cyan Watch Party Icon Badge (with Pulse Ring) + Center Title & Subtitle */}
              <div className="relative z-10 flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <div className="relative shrink-0">
                  <span
                    aria-hidden="true"
                    className="watch-party-icon-ring pointer-events-none absolute -inset-1 rounded-2xl border border-[#00F5D4]/70 shadow-[0_0_12px_rgba(0,245,212,0.45)]"
                  />
                  <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#091836]/85 border border-[#00F5D4]/80 text-[#00F5D4] flex items-center justify-center shadow-[0_0_20px_rgba(0,245,212,0.48),inset_0_1px_1px_rgba(255,255,255,0.28)] group-hover:scale-105 transition-transform">
                    <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                    <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00F5D4] opacity-80" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00F5D4] border border-[#091836]" />
                    </span>
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-0.5 sm:space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm sm:text-base font-display font-extrabold text-white tracking-tight leading-none drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
                      Watch Party
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#091836]/85 border border-[#00F5D4]/75 text-[10px] font-black uppercase tracking-wider text-[#7CFDF0] shadow-[0_0_14px_rgba(0,245,212,0.34),inset_0_1px_1px_rgba(255,255,255,0.2)] whitespace-nowrap">
                      1.5X COINS
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs font-medium text-cyan-100/90 line-clamp-1">
                    Watch in sync with friends, chat live &amp; earn extra coins
                  </p>
                </div>
              </div>

              {/* Right: Electric Cyan-to-Violet Host / Join Button with Glossy Shine */}
              <span className="relative z-10 shrink-0 overflow-hidden px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#00F5D4] via-[#38BDF8] to-[#8B5CF6] text-[#070618] text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap shadow-[0_0_22px_rgba(0,245,212,0.5),0_4px_16px_rgba(139,92,246,0.48),inset_0_1px_1px_rgba(255,255,255,0.65)] group-hover:brightness-110 group-hover:shadow-[0_0_28px_rgba(0,245,212,0.68),0_4px_20px_rgba(139,92,246,0.6),inset_0_1px_1px_rgba(255,255,255,0.8)] transition-all">
                <span aria-hidden="true" className="watch-party-btn-shine pointer-events-none absolute inset-y-0 left-0 w-[70%]" />
                <span className="relative z-10">Host / Join</span>
                <Play className="relative z-10 w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current shrink-0" />
              </span>
            </button>
          </div>
        )}

        {/* 4. Sideways-Scrolling Category Rows */}
        <div className="space-y-5 sm:space-y-6">
          {groupedCategoryRows.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-2xl bg-[#0D0D13] border border-white/[0.08] max-w-xl mx-auto space-y-2.5 shadow-2xl">
              <Film className="w-9 h-9 text-amber-400/70 mx-auto" />
              <p className="text-base font-semibold text-white font-display">
                No {selectedCategory === 'All' ? '' : `${selectedCategory} `}series available yet
              </p>
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                Add episodes in Admin or switch genre tabs above to keep watching DramaWin Originals.
              </p>
            </div>
          ) : (
            groupedCategoryRows.map((group) => (
              <div key={`cat-row-${group.category}`} className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 px-1">
                  <h2 className="text-base sm:text-lg font-display font-extrabold bg-gradient-to-r from-[#FFF3B0] via-[#FBBF24] to-[#D4AF37] bg-clip-text text-transparent tracking-tight">
                    {group.category}
                  </h2>
                  <span className="font-mono-num text-[11px] font-semibold text-amber-300/80">
                    {group.shows.length} {group.shows.length === 1 ? 'Title' : 'Titles'}
                  </span>
                </div>

                <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 no-scrollbar">
                  {group.shows.map((show) => (
                    <ModernShowPosterCard
                      key={`${group.category}-${show.id}`}
                      show={show}
                      scrollable
                      isUnlocked={unlockedSet.has(show.id)}
                      onWatch={handleWatchModernShow}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Full-Screen Cover Preview Modal (opens before video playback) */}
      {previewShow && !effectivePlayerEpisode && !sovereignPlayerOpen && (() => {
        const { viewsLabel, likesLabel, liked } = getShowPreviewMetrics(previewShow);
        const epCount = previewShow.episodes?.length || 0;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={sanitizeVideoTitle(previewShow.title)}
            className="fixed inset-0 z-[52] w-screen h-[100dvh] bg-black overflow-hidden flex flex-col justify-between"
          >
            {/* Full-bleed poster artwork */}
            <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c]">
              <EpisodeCover
                src={previewShow.coverUrl}
                fallbackSrc={getYouTubeFallbackThumbnailUrl(previewShow.coverUrl) || ''}
                alt={sanitizeVideoTitle(previewShow.title)}
                className="w-full h-full object-cover object-top"
              />
            </div>

            {/* Translucent top scrim + deep bottom vignette for readable metadata */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] bg-gradient-to-t from-black via-black/90 to-transparent" />

            {/* Top Floating Back Button & Genre Pill */}
            <div className="relative z-10 px-4 pt-[max(1rem,env(safe-area-inset-top))] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPreviewShow(null)}
                aria-label="Back to Home"
                className="min-h-[44px] px-3.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:border-amber-400/60 active:scale-95 transition cursor-pointer shadow-lg"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/20 text-[11px] font-bold uppercase tracking-wider text-white shadow">
                  {previewShow.genre}
                </span>
                <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-[#D4AF37]/50 text-[11px] font-mono-num font-bold text-[#FCE7A2] shadow">
                  {previewShow.episodesLabel}
                </span>
              </div>
            </div>

            {/* Bottom Metadata & Gold Watch Now CTA */}
            <div className="relative z-10 px-5 sm:px-8 pb-[max(1.75rem,env(safe-area-inset-bottom))] max-w-2xl w-full mx-auto space-y-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-zinc-200">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15">
                    <Eye className="w-3.5 h-3.5 text-amber-300" />
                    <span className="font-mono-num">{viewsLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewLikesMap((prev) => ({
                        ...prev,
                        [previewShow.id]: !prev[previewShow.id],
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md border transition cursor-pointer ${
                      liked
                        ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                        : 'bg-black/55 border-white/15 text-zinc-200 hover:border-rose-400/45'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-rose-400 text-rose-400' : 'text-rose-300'}`} />
                    <span className="font-mono-num">{likesLabel}</span>
                  </button>
                </div>

                <h1 className="text-2xl sm:text-4xl font-display font-extrabold text-white leading-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
                  {sanitizeVideoTitle(previewShow.title)}
                </h1>

                <p className="text-sm sm:text-base text-zinc-200 leading-relaxed line-clamp-4 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                  {previewShow.description || previewShow.tagline}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => launchModernShowPlayback(previewShow)}
                  className="flex-1 min-h-[54px] px-6 rounded-2xl gold-gradient-bg text-[#181307] text-base font-black inline-flex items-center justify-center gap-2 shadow-[0_12px_32px_rgba(212,175,55,0.5)] hover:brightness-105 active:scale-[0.98] transition cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>Watch Now</span>
                </button>

                {epCount > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = previewShow.seriesId || previewShow.id;
                      setPreviewShow(null);
                      setSelectedSeriesId(targetId);
                    }}
                    className="min-h-[54px] px-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:border-amber-400/60 active:scale-[0.98] transition cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-amber-300" />
                    <span>All Episodes ({epCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Episode Selection Modal (Strictly filtered by exact seriesId; hidden when player active) */}
      {activeSeriesGroup && !effectivePlayerEpisode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeSeriesGroup.seriesName}
          className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center px-3.5 py-4 pb-20 sm:p-6 overscroll-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedSeriesId(null);
            }
          }}
        >
          <div
            key={activeSeriesGroup.seriesId}
            className="w-full max-w-2xl max-h-[84dvh] sm:max-h-[82dvh] bg-[#0B0B0F] border border-amber-400/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.92)]"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 bg-[#0D0D13]">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-mono-num text-amber-300">
                  {activeSeriesGroup.category} · {activeSeriesGroup.episodes.length}{' '}
                  {activeSeriesGroup.episodes.length === 1 ? 'Episode' : 'Episodes'} · Watch &amp; earn +300/+600 Coins
                </p>
                <h2 className="text-base sm:text-xl font-display font-bold text-white truncate">
                  {activeSeriesGroup.seriesName}
                </h2>
                {(() => {
                  const seriesCreator = normalizeCreatorHandle(
                    activeSeriesGroup.episodes.find((ep) => ep.creatorHandle)?.creatorHandle ||
                      cloudSeries.find((s) => s.seriesId === activeSeriesGroup.seriesId)?.creatorHandle
                  );
                  return seriesCreator ? (
                    <div className="pt-1">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)]">
                        Created by {seriesCreator}
                      </span>
                    </div>
                  ) : null;
                })()}
              </div>

              <button
                type="button"
                onClick={() => setSelectedSeriesId(null)}
                aria-label="Close series drawer"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white hover:border-amber-400/45 shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeSeriesGroup.episodes.length === 0 ? (
              <div className="p-6 sm:p-8 text-center space-y-2">
                <Film className="w-8 h-8 text-amber-400/60 mx-auto" />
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
                      className={`w-full text-left group p-3 sm:p-3.5 rounded-xl bg-[#121218] border hover:border-amber-400/45 hover:bg-[#16161E] active:scale-[0.995] flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 transition-all cursor-pointer ${
                        isWatched ? 'border-emerald-500/25' : 'border-white/[0.08]'
                      }`}
                    >
                      <div className="relative w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-[#08080C] border border-white/[0.08] shrink-0">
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
                        <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-black/70 border border-amber-400/60 flex items-center justify-center text-amber-300">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono-num font-semibold text-amber-300 truncate">
                            {episode.episodeLabel}
                          </span>
                          <span className="font-mono-num font-bold text-amber-200 shrink-0">
                            +1,000 / +2,000 Coins
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-display font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-1">
                          {sanitizeVideoTitle(episode.title)}
                        </h3>

                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {episode.synopsis}
                        </p>

                        <div className="pt-1 flex items-center justify-between text-[11px] text-zinc-500">
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            {episode.duration}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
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
          hasNextEpisode={Boolean(nextEpisodeForActivePlayer || combinedEpisodesForPlayer.length > 1)}
          nextEpisodeLabel={nextEpisodeForActivePlayer?.episodeLabel}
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
              const filteredPool = combinedEpisodesForPlayer.filter((ep) => {
                if (ep.id === activePlayerEpisode?.id) return false;
                const epYt = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
                return epYt !== failedVideoId;
              });
              const currIdx = activePlayerEpisode
                ? combinedEpisodesForPlayer.findIndex((ep) => ep.id === activePlayerEpisode.id)
                : -1;
              const afterCandidate =
                currIdx >= 0
                  ? combinedEpisodesForPlayer.slice(currIdx + 1).find((ep) => {
                      const epYt = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
                      return epYt !== failedVideoId;
                    })
                  : undefined;
              const nextCandidate = afterCandidate || filteredPool[0] || null;
              if (nextCandidate) {
                setActivePlayerEpisode(nextCandidate);
                if (selectedSeriesId) {
                  setSelectedSeriesId(getEpisodeSeriesId(nextCandidate));
                }
              } else {
                setActivePlayerEpisode(null);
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
          onClose={() => {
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
          setSovereignPlayerOpen(false);
          setBigScreenEpisodes(null);
        }}
      />
    </>
  );
};
