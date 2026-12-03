import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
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
  resolveVideoSource,
  sanitizePosterUrl,
  toSeriesId,
} from '../constants';
import { episodeFromWatchPartyRoom, isWatchPartyRoomOpen } from '../services/watchPartyService';
import { DramaEpisode, DramaSeries, PlayerPrivate, WatchPartyParticipant, WatchPartyRoom } from '../types';
import {
  R2_SOVEREIGN_EP1_THUMB,
  R2_SOVEREIGN_SERIES_ID,
  R2_RIVALS_BROTHER_SERIES_ID,
  R2_RIVALS_BROTHER_COVER,
} from '../../api/_dramaFeedCore';
import {
  MODERN_GENRES,
  ModernGenre,
  ModernShowItem,
  buildModernPlayerEpisode,
  fetchOfficialYouTubeDramaFeed,
  getAllOfficialDramaEpisodes,
  getCachedOfficialDramaShows,
  getLastDramaFeedError,
  getOfficialDramaShowsByGenre,
  getOfficialFallbackShows,
  getSynchronousBlindfoldedSovereignShow,
  getSynchronousRivalsBrotherShow,
  sanitizeVideoTitle,
  subscribeInvalidYouTubeVideos,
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
  onOpenWatchPartyLobby?: (currentEpisode?: DramaEpisode | null) => void;
  onLeaveWatchParty?: () => void;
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

const VerticalPosterCard: React.FC<{
  group: SeriesFolderGroup;
  scrollable?: boolean;
  onOpen: (seriesId: string) => void;
}> = ({ group, scrollable = false, onOpen }) => {
  return (
    <button
      type="button"
      onClick={() => onOpen(group.seriesId)}
      className={`group relative aspect-[2/3] text-left rounded-2xl bg-[#111116] border border-white/[0.08] hover:border-amber-400/50 overflow-hidden transition-all active:scale-[0.98] cursor-pointer ${
        scrollable
          ? 'w-[152px] sm:w-[176px] shrink-0 snap-start'
          : 'w-full'
      }`}
    >
      {/* Full-Bleed 2:3 Vertical Cover Image */}
      <EpisodeCover
        key={`${group.seriesId}::${group.posterUrl}`}
        src={group.posterUrl}
        fallbackSrc={group.fallbackYtThumb}
        alt={group.seriesName}
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />

      {/* Dark Bottom Gradient for Text Readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/20" />

      {/* Top Corner: Varied Episode Count */}
      <div className="absolute top-2.5 right-2.5">
        <span className="px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-md border border-white/15 font-mono-num text-[11px] font-semibold text-white/95 tracking-tight shadow-sm">
          {group.displayEpisodeCount} {group.displayEpisodeCount === 1 ? 'Ep' : 'Eps'}
        </span>
      </div>

      {/* Bottom: Show Title */}
      <div className="absolute inset-x-0 bottom-0 p-3">
        <h3 className="text-[13px] sm:text-sm font-display font-bold text-white line-clamp-2 leading-snug drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] group-hover:text-amber-300 transition-colors">
          {group.seriesName}
        </h3>
      </div>
    </button>
  );
};

const ModernShowPosterCard: React.FC<{
  show: ModernShowItem;
  isUnlocked: boolean;
  onWatch: (show: ModernShowItem) => void;
  scrollable?: boolean;
}> = ({ show, isUnlocked, onWatch, scrollable = false }) => {
  const isSovereign =
    show.id === R2_SOVEREIGN_SERIES_ID || show.seriesId === R2_SOVEREIGN_SERIES_ID;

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
        scrollable ? 'w-[155px] sm:w-[185px] shrink-0 snap-start' : 'w-full'
      }`}
    >
      {show.coverUrl ? (
        <img
          src={show.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading={isSovereign ? 'eager' : 'lazy'}
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className={`absolute inset-0 w-full h-full object-cover ${
            isSovereign ? 'object-top' : 'object-center'
          } brightness-105 saturate-115 transition-transform duration-500 group-hover:scale-[1.05]`}
        />
      ) : null}

      {/* Measured Dark Gradient Scrim for Poster Readability */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-black/25" />

      {/* Top Badges: Genre + Unlock Status */}
      <div className="relative z-10 p-2.5 flex items-center justify-between gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/20 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
          {show.genre}
        </span>

        {isSovereign ? (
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
      <div className="relative z-10 p-2.5 sm:p-3 space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-mono-num font-bold text-amber-300/95">
              {show.episodesLabel}
            </span>
          </div>
          <h3 className="text-[15px] sm:text-base font-display font-extrabold text-white line-clamp-2 leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] group-hover:text-amber-300 transition-colors">
            {sanitizeVideoTitle(show.title)}
          </h3>
          <p className="text-[11px] text-zinc-200/85 line-clamp-1">
            {show.tagline}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onWatch(show);
          }}
          className="w-full min-h-[42px] px-3.5 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(212,175,55,0.45)] hover:brightness-105 active:scale-[0.98] cursor-pointer transition"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Watch</span>
        </button>
      </div>
    </div>
  );
};

const HOME_CATEGORY_ROWS: Array<{ genre: ModernGenre; label: string; accent: string }> = [
  { genre: 'Romance', label: 'Romance Series & Movies', accent: 'from-pink-500 to-rose-500' },
  { genre: 'Horror', label: 'Horror & Suspense Series', accent: 'from-red-600 to-purple-700' },
  { genre: 'Thriller', label: 'Thriller & Mystery Series', accent: 'from-amber-400 to-yellow-600' },
  { genre: 'Anime', label: 'Anime & Fantasy Series', accent: 'from-purple-500 to-cyan-400' },
];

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
  onLeaveWatchParty,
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
  externalWatchEpisode = null,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ModernGenre>('All');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [activePlayerEpisode, setActivePlayerEpisode] = useState<DramaEpisode | null>(null);
  const [sovereignPlayerOpen, setSovereignPlayerOpen] = useState(false);
  const [sovereignInitialIndex, setSovereignInitialIndex] = useState(0);
  const [bigScreenEpisodes, setBigScreenEpisodes] = useState<DramaEpisode[] | null>(null);

  const isVerticalBigScreenSeries = (seriesId?: string, category?: string) => {
    const cat = (category || '').trim().toLowerCase();
    return (
      seriesId === R2_SOVEREIGN_SERIES_ID ||
      seriesId === R2_RIVALS_BROTHER_SERIES_ID ||
      cat === 'horror'
    );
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
  const [officialShows, setOfficialShows] = useState<ModernShowItem[]>(
    () => getCachedOfficialDramaShows() || getOfficialFallbackShows()
  );
  const [feedError, setFeedError] = useState<string | null>(() => getLastDramaFeedError());
  const sovereignShow = useMemo(
    () =>
      officialShows.find(
        (s) => s.id === R2_SOVEREIGN_SERIES_ID || s.seriesId === R2_SOVEREIGN_SERIES_ID
      ) || getSynchronousBlindfoldedSovereignShow(),
    [officialShows]
  );

  const rivalsShow = useMemo(
    () =>
      officialShows.find(
        (s) => s.id === R2_RIVALS_BROTHER_SERIES_ID || s.seriesId === R2_RIVALS_BROTHER_SERIES_ID
      ) || getSynchronousRivalsBrotherShow(),
    [officialShows]
  );

  const heroSlides = useMemo(() => {
    const originals = [rivalsShow, sovereignShow].filter(Boolean);
    const selected: ModernShowItem[] = [...originals];
    const seenIds = new Set<string>(selected.map((s) => s.id));

    for (const show of officialShows) {
      if (!seenIds.has(show.id)) {
        seenIds.add(show.id);
        selected.push(show);
      }
    }

    return selected.map((show) => ({
      key: show.id,
      label: show.title,
      show,
    }));
  }, [officialShows, sovereignShow, rivalsShow]);

  const [activePlayerProviderShow, setActivePlayerProviderShow] = useState<ModernShowItem>(sovereignShow);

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

  const effectivePlayerEpisode = useMemo(() => {
    if (isWatchPartyRoomOpen(watchPartyRoom)) {
      return episodeFromWatchPartyRoom(watchPartyRoom!);
    }
    return activePlayerEpisode;
  }, [watchPartyRoom, activePlayerEpisode]);

  useEffect(() => {
    if (isWatchPartyRoomOpen(watchPartyRoom)) {
      setSelectedSeriesId(null);
      setSovereignPlayerOpen(false);
    }
  }, [watchPartyRoom]);

  useEffect(() => {
    onPlayerOpenChange?.(Boolean(effectivePlayerEpisode || sovereignPlayerOpen));
  }, [effectivePlayerEpisode, sovereignPlayerOpen, onPlayerOpenChange]);

  const prevCloseSignalRef = useRef(closePlayerSignal);

  useEffect(() => {
    if (closePlayerSignal > prevCloseSignalRef.current) {
      prevCloseSignalRef.current = closePlayerSignal;
      setActivePlayerEpisode(null);
      setSovereignPlayerOpen(false);
      setSelectedSeriesId(null);
      onLeaveWatchParty?.();
    } else {
      prevCloseSignalRef.current = closePlayerSignal;
    }
  }, [closePlayerSignal, onLeaveWatchParty]);

  useEffect(() => {
    const cached = getCachedOfficialDramaShows();
    if (cached && cached.length > 0) {
      setOfficialShows(cached);
      setFeedError(null);
    }
    const controller = new AbortController();
    fetchOfficialYouTubeDramaFeed(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          if (items.length > 0) {
            setOfficialShows(items);
            setFeedError(null);
          } else if (!cached || cached.length === 0) {
            setFeedError(getLastDramaFeedError());
          }
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && (!cached || cached.length === 0)) {
          setFeedError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return subscribeInvalidYouTubeVideos((badYtId) => {
      setOfficialShows((prev) =>
        prev.filter(
          (show) =>
            show.youtubeId !== badYtId && extractYouTubeId(show.videoUrl || '') !== badYtId
        )
      );
    });
  }, []);

  const modernShows = useMemo(
    () =>
      getOfficialDramaShowsByGenre(selectedCategory, officialShows).filter(
        (show) => (show.episodes?.length || 0) >= 1
      ),
    [selectedCategory, officialShows]
  );

  const combinedEpisodesForPlayer = useMemo(() => {
    const map = new Map<string, DramaEpisode>();
    episodes.forEach((ep) => {
      if (ep?.id && !map.has(ep.id)) map.set(ep.id, ep);
    });
    getAllOfficialDramaEpisodes(officialShows).forEach((ep) => {
      if (ep?.id && !map.has(ep.id)) map.set(ep.id, ep);
    });
    return Array.from(map.values());
  }, [episodes, officialShows]);



  useEffect(() => {
    combinedEpisodesForPlayerRef.current = combinedEpisodesForPlayer;
  }, [combinedEpisodesForPlayer]);

  const sovereignEpisodes = useMemo(
    () =>
      sovereignShow.episodes && sovereignShow.episodes.length > 0
        ? sovereignShow.episodes
        : [buildModernPlayerEpisode(sovereignShow)],
    [sovereignShow]
  );

  const handleWatchModernShow = (show: ModernShowItem) => {
    const targetSeriesId = show.seriesId || show.id;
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
    if (show.episodes && show.episodes.length > 1) {
      setSelectedSeriesId(targetSeriesId);
      return;
    }
    setSelectedSeriesId(null);
    setActivePlayerEpisode(buildModernPlayerEpisode(show));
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



  const playableSeriesGroups = useMemo(
    () => seriesGroups.filter((g) => g.episodes.length > 0),
    [seriesGroups]
  );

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

    const modernMatch = officialShows.find(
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
  }, [seriesGroups, officialShows, selectedSeriesId, episodes]);

  const isModalOpen = Boolean(activeSeriesGroup || effectivePlayerEpisode || sovereignPlayerOpen);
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
    if (!activeSeriesGroup || activePlayerEpisode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSeriesId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSeriesGroup, activePlayerEpisode]);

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

  const activeHero = heroSlides[heroIndex] || heroSlides[0] || null;
  const activeHeroIsSovereign = Boolean(
    activeHero &&
      (activeHero.show.id === R2_SOVEREIGN_SERIES_ID ||
        activeHero.show.seriesId === R2_SOVEREIGN_SERIES_ID)
  );

  return (
    <>
      <section className="space-y-1.5 pb-36 sm:pb-40">
        <style>{`
          @keyframes kenBurnsZoom {
            0% { transform: scale(1.0); }
            100% { transform: scale(1.08); }
          }
        `}</style>
        {/* 1. Full-Bleed Priority Featured Hero Banner (#1 Pinned: Blindfolded Sovereign) */}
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
                {heroSlides.map((slide, idx) => {
                  const isSovereign = slide.show.id === R2_SOVEREIGN_SERIES_ID || slide.show.seriesId === R2_SOVEREIGN_SERIES_ID;
                  const isRivals = slide.show.id === R2_RIVALS_BROTHER_SERIES_ID || slide.show.seriesId === R2_RIVALS_BROTHER_SERIES_ID;
                  return (
                    <div
                      key={slide.key}
                      className="relative w-full h-full shrink-0 snap-start overflow-hidden"
                    >
                      <div
                        className="absolute inset-0 w-full h-full overflow-hidden bg-gradient-to-br from-[#261b08] via-[#131118] to-[#08080c]"
                        style={{ animation: 'kenBurnsZoom 7s ease-in-out infinite alternate' }}
                      >
                        {isSovereign ? (
                          <img
                            src={slide.show.coverUrl || R2_SOVEREIGN_EP1_THUMB}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top opacity-100 brightness-105 contrast-105 saturate-115"
                          />
                        ) : isRivals ? (
                          <img
                            src={slide.show.coverUrl || R2_RIVALS_BROTHER_COVER}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top opacity-100 brightness-105 contrast-105 saturate-115"
                          />
                        ) : (
                          <EpisodeCover
                            key={`hero-show-${idx}-${slide.show.id}`}
                            src={slide.show.coverUrl}
                            fallbackSrc={getYouTubeFallbackThumbnailUrl(slide.show.coverUrl) || ''}
                            alt=""
                            className="w-full h-full object-cover object-top opacity-100 brightness-105 contrast-105 saturate-115"
                          />
                        )}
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
                  );
                })}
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
                    aria-label="Previous featured series"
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
                    aria-label="Next featured series"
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

        {/* Prominent Live Watch Party (1.5X COINS) Banner with Vibrant Animated Rainbow Neon Glow */}
        {onOpenWatchPartyLobby && (
          <div className="relative mt-1 p-[2px] rounded-2xl watch-party-neon-border group transition-all duration-300">
            <div className="rounded-[14px] bg-slate-950/85 backdrop-blur-xl px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3 shadow-[0_12px_36px_rgba(0,0,0,0.7)] border border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-amber-400 via-fuchsia-500 to-cyan-400 p-[1.5px] shrink-0 shadow-[0_0_18px_rgba(0,240,255,0.4)] flex items-center justify-center">
                  <span className="w-full h-full rounded-[10px] bg-[#0d0c14] flex items-center justify-center">
                    <Users className="w-5 h-5 text-amber-300" />
                  </span>
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <p className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                      Watch Party
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-zinc-950 text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(251,191,36,0.6)] shrink-0">
                      1.5X Coins
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-zinc-300 truncate">
                    Watch in sync with friends, live chat &amp; Gold Super-Reactions
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenWatchPartyLobby(null)}
                className="min-h-[40px] px-4 sm:px-5 rounded-xl gold-gradient-bg text-[#181307] text-xs sm:text-sm font-black whitespace-nowrap shrink-0 shadow-[0_0_20px_rgba(251,191,36,0.4)] hover:brightness-110 active:scale-[0.98] cursor-pointer transition-all"
              >
                Host / Join
              </button>
            </div>
          </div>
        )}

        {/* 2. Top Genre Filter Pills (All, Horror, Romance, Drama, Anime) */}
        <div
          role="tablist"
          aria-label="Filter shows by genre"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          {MODERN_GENRES.map((genre) => {
            const isSelected = selectedCategory === genre;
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

        {/* 3. Custom Admin Series + Modern Curated Catalog */}
        <div className="space-y-4 sm:space-y-5">
          {playableSeriesGroups.length > 0 &&
            (selectedCategory === 'All' ||
              playableSeriesGroups.some(
                (g) => g.category.toLowerCase() === selectedCategory.toLowerCase()
              )) && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-300 to-fuchsia-500 shrink-0" />
                  <h3 className="text-base sm:text-lg font-display font-bold text-white">
                    DramaWin Originals
                  </h3>
                </div>
                <div className="flex gap-2.5 sm:gap-4 overflow-x-auto pb-1.5 snap-x snap-mandatory scroll-smooth">
                  {playableSeriesGroups
                    .filter(
                      (g) =>
                        selectedCategory === 'All' ||
                        g.category.toLowerCase() === selectedCategory.toLowerCase()
                    )
                    .map((group) => (
                      <VerticalPosterCard
                        key={group.seriesId}
                        group={group}
                        scrollable
                        onOpen={(sid) => {
                          if (isVerticalBigScreenSeries(group.seriesId, group.category)) {
                            setSelectedSeriesId(null);
                            setActivePlayerEpisode(null);
                            setBigScreenEpisodes(group.episodes);
                            setSovereignInitialIndex(0);
                            setSovereignPlayerOpen(true);
                          } else {
                            setSelectedSeriesId(sid);
                          }
                        }}
                      />
                    ))}
                </div>
              </div>
            )}

          {/* Modern Curated Streaming Catalog */}
          <div className="space-y-6 sm:space-y-8">
            {modernShows.length === 0 &&
            !playableSeriesGroups.some(
              (g) =>
                selectedCategory === 'All' ||
                g.category.toLowerCase() === selectedCategory.toLowerCase()
            ) ? (
              <div className="py-12 px-4 text-center rounded-2xl bg-[#0D0D13] border border-white/[0.08] max-w-xl mx-auto space-y-2.5 shadow-2xl">
                <Film className="w-9 h-9 text-amber-400/70 mx-auto" />
                <p className="text-base font-semibold text-white font-display">
                  No {selectedCategory === 'All' ? '' : `${selectedCategory} `}series available yet
                </p>
                <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Add episodes in Admin or switch genre tabs above to keep watching DramaWin Originals.
                </p>
              </div>
            ) : selectedCategory === 'All' ? (
              <div className="space-y-6 sm:space-y-8">
                {HOME_CATEGORY_ROWS.map((row) => {
                  const catShows = officialShows.filter(
                    (show) =>
                      show.genre.toLowerCase() === row.genre.toLowerCase() &&
                      (show.episodes?.length || 0) >= 1
                  );
                  if (catShows.length === 0) return null;
                  return (
                    <div key={row.genre} className="space-y-2.5 sm:space-y-3">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1.5 h-5 rounded-full bg-gradient-to-b ${row.accent} shrink-0`}
                          />
                          <h3 className="text-base sm:text-lg font-display font-bold text-white">
                            {row.label}
                          </h3>
                          <span className="font-mono-num text-xs text-amber-300/90 font-semibold">
                            ({catShows.length})
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-zinc-400">
                          First 5m Free · 500 Coins Next Ep
                        </span>
                      </div>
                      <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory scroll-smooth">
                        {catShows.map((show) => (
                          <ModernShowPosterCard
                            key={`${row.genre}-${show.id}`}
                            show={show}
                            scrollable
                            isUnlocked={unlockedSet.has(show.id)}
                            onWatch={handleWatchModernShow}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : modernShows.length > 0 ? (
              <div className="space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-300 to-yellow-500 shrink-0" />
                    <h2 className="text-base sm:text-lg font-display font-bold text-white">
                      {selectedCategory} Series &amp; Movies
                    </h2>
                    <span className="font-mono-num text-xs text-amber-300/90 font-semibold">
                      ({modernShows.length})
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-zinc-400">
                    First 5m Free · 500 Coins Next Ep
                  </span>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory scroll-smooth">
                  {modernShows.map((show) => (
                    <ModernShowPosterCard
                      key={`${selectedCategory}-${show.id}`}
                      show={show}
                      scrollable
                      isUnlocked={unlockedSet.has(show.id)}
                      onWatch={handleWatchModernShow}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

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
            isWatchPartyRoomOpen(watchPartyRoom)
              ? `party-${watchPartyRoom!.roomId}`
              : effectivePlayerEpisode.id
          }
          episode={(() => {
            if (effectivePlayerEpisode.archiveIdentifier) {
              return effectivePlayerEpisode;
            }
            const matched = combinedEpisodesForPlayer.find((ep) => ep.id === effectivePlayerEpisode.id);
            if (isWatchPartyRoomOpen(watchPartyRoom)) {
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
          onLeaveWatchParty={onLeaveWatchParty}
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
            : activePlayerProviderShow.episodes && activePlayerProviderShow.episodes.length > 0
              ? activePlayerProviderShow.episodes
              : sovereignEpisodes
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
