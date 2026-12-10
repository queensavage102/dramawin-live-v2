import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Layers,
  Play,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  extractYouTubeId,
  getCanonicalVideoKey,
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
  sanitizePosterUrl,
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
  className = 'w-full h-full object-cover brightness-110 contrast-105 saturate-110 transition-transform duration-300 group-hover:scale-[1.04]',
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

  const launchModernShowPlayback = (show: ModernShowItem, startEpisodeIndex = 0) => {
    const targetSeriesId = show.seriesId || show.id;
    const epList =
      show.episodes && show.episodes.length > 0
        ? show.episodes
        : [buildModernPlayerEpisode(show)];
    const safeIdx = Math.max(0, Math.min(startEpisodeIndex, epList.length - 1));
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

  const handleWatchModernShow = (show: ModernShowItem) => {
    launchModernShowPlayback(show, 0);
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
    const otherSeries = combinedEpisodesForPlayer.filter(
      (ep) => normalizeSeriesGroupingKey(ep.series, ep.seriesId) !== activeGroupKey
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
                        className="w-full h-full object-cover object-top opacity-100 brightness-110 contrast-105 saturate-110"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleWatchModernShow(slide.show);
                      }}
                      className="relative z-10 w-full h-full text-left block cursor-pointer group bg-transparent"
                    >
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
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
            <div className="relative rounded-2xl p-[1.5px] overflow-hidden bg-cyan-400/20 shadow-[0_0_25px_rgba(34,211,238,0.35)]">
              <div
                aria-hidden="true"
                className="watch-party-border-beam pointer-events-none absolute left-1/2 top-1/2 w-[200%] aspect-square"
              />
              <button
                type="button"
                data-tour-id="tour-watch-party"
                onClick={() => onOpenWatchPartyLobby(null)}
                className="group relative z-[1] w-full min-h-[92px] sm:min-h-[104px] rounded-[calc(1rem-1.5px)] overflow-hidden text-left cursor-pointer px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 sm:gap-4 bg-gradient-to-r from-[#251b63] via-[#3b289c] to-[#1d3b7a] active:scale-[0.995] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                {/* Frosted-Glass Inner Highlight Overlay + Radial Ambient Glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[calc(1rem-1.5px)] bg-white/[0.03] backdrop-blur-[2px] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(0,245,212,0.20)_0%,transparent_44%),radial-gradient(circle_at_88%_35%,rgba(168,85,247,0.30)_0%,transparent_48%)]"
                />

                {/* Animated Diagonal Light-Beam Shimmer Sweep */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[calc(1rem-1.5px)]">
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
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
                        WATCH TOGETHER
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs font-medium text-cyan-100/90 line-clamp-1">
                      Watch in sync with friends, chat live &amp; earn extra coins
                    </p>
                  </div>
                </div>

                {/* Right: Cyan-to-Blue Host / Join Button with Glossy Shine */}
                <span className="relative z-10 shrink-0 overflow-hidden px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-bold shadow-md shadow-cyan-500/30 text-[11px] sm:text-xs inline-flex items-center gap-1.5 whitespace-nowrap group-hover:brightness-110 transition-all">
                  <span aria-hidden="true" className="watch-party-btn-shine pointer-events-none absolute inset-y-0 left-0 w-[70%]" />
                  <span className="relative z-10">Host / Join</span>
                  <Play className="relative z-10 w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current shrink-0" />
                </span>
              </button>
            </div>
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
        const seriesCreatorHandle = normalizeCreatorHandle(
          seriesEpisodes.find((ep) => ep.creatorHandle)?.creatorHandle ||
            seriesCloudMeta?.creatorHandle
        );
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
                  {seriesCreatorHandle && (
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-950/85 border border-indigo-400/50 text-[11px] font-semibold tracking-wide text-indigo-200 shadow-[0_0_12px_rgba(99,102,241,0.35)]">
                        Created by {seriesCreatorHandle}
                      </span>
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
                  const seriesCreator = normalizeCreatorHandle(
                    activeSeriesGroup.episodes.find((ep) => ep.creatorHandle)?.creatorHandle ||
                      cloudSeries.find(
                        (s) =>
                          s.seriesId === activeSeriesGroup.seriesId ||
                          normalizeSeriesGroupingKey(s.title, s.seriesId) ===
                            activeSeriesGroup.seriesId
                      )?.creatorHandle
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
