import { getFallbackDramaSeries } from '../api/_dramaFeedCore';
import { DramaEpisode, DramaSeries, StreakDaySpec, WeekDayKey } from './types';

export const BRAND_NAME = 'DRAMA WIN TOURNAMENT';
export const MONETAG_LINK = 'https://uplcm.com/4/12320047';
export const DEFAULT_SPONSOR_URL = MONETAG_LINK;
export const PUBLIC_APP_SHARE_ORIGIN = 'https://drama-win-tornement.vercel.app';
export const REFERRAL_REWARD_COINS = 1000;
export const WATCH_PARTY_COINS_MULTIPLIER = 1.5;
export const WATCH_PARTY_SUPER_COST = 100;
export const WATCH_PARTY_VOLUNTARY_AD_COINS = 200;
export const WATCH_PARTY_ENTRY_COIN_COST = 1000;
export const WATCH_PARTY_ENTRY_AD_COUNT = 3;
export const WATCH_PARTY_PUBLIC_CAPACITY = 25;
export const WATCH_PARTY_PRIVATE_CAPACITY = 8;
export const WATCH_PARTY_FREE_EMOJIS = ['😂', '😱', '❤️'] as const;
export const WATCH_PARTY_EMOJIS = WATCH_PARTY_FREE_EMOJIS;
export const WATCH_PARTY_VIP_REACTIONS = [
  { emoji: '🔥', label: 'Firestorm', cost: 100 },
  { emoji: '👑', label: 'Royal Shoutout', cost: 250 },
] as const;

export function buildPersonalInviteLink(userId: string): string {
  const cleanId = encodeURIComponent((userId || '').trim());
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : PUBLIC_APP_SHARE_ORIGIN;
  return cleanId ? `${origin}/?ref=${cleanId}` : origin;
}

export function buildWatchPartyInviteLink(roomId: string): string {
  const cleanRoom = encodeURIComponent((roomId || '').trim().toUpperCase());
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : PUBLIC_APP_SHARE_ORIGIN;
  return cleanRoom ? `${origin}/?room=${cleanRoom}` : origin;
}

export const ADMIN_PASSCODE = 'Gideon_123';
export const ADMIN_NOTIFICATION_EMAIL = 'gerinaicker04@gmail.com';
export const DEFAULT_POOL_PRIZE_ZAR = 50;
export const DEFAULT_POOL_TARGET_COINS = 500000;
export const DEFAULT_QUALIFICATION_THRESHOLD = 500000;
export const DAILY_GOAL_COINS = 500;
export const DAILY_GIFT_COINS = 50;
export const KEEP_WATCHING_COINS = 100;
export const BANNER_AD_COINS = 25;
export const BANNER_COOLDOWN_MS = 15000;
export const VIDEO_MIN_WATCH_SECONDS = 30;
export const COIN_POT_CYCLE_SECONDS = 60;
export const COIN_POT_BASE_REWARD = 1000;
export const COIN_POT_MIN_COINS = 100;
export const COIN_POT_MAX_COINS = 2000;
export const DEFAULT_VIDEO_START_SECONDS = 28;
export const MYSTERY_ENTRY_COST = 250;
export const MYSTERY_CYCLE_BOXES = 12;
export const R3_MYSTERY_CYCLE_ADS = MYSTERY_CYCLE_BOXES;
export const R3_BOOST_ZAR = 0;
export const DEFAULT_REAL_AD_SCRIPT = `<a href="https://uplcm.com/4/12320047" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:center;justify-content:center;width:320px;height:50px;background:#120f08;border:1px solid rgba(212,175,55,0.45);border-radius:10px;color:#FCE7A2;font-family:sans-serif;font-size:12px;font-weight:700;text-decoration:none;">🔥 Featured Partner Offer — Visit Sponsor ↗</a>`;
export const DEFAULT_LIVE_TICKER_NAMES = [
  'Thabo M.',
  'Lerato K.',
  'Zinhle N.',
  'Sipho D.',
  'Amina P.',
];

export const SEEDED_TOURNAMENT_PLAYERS = [
  { uid: 'seed-thabo-m', username: 'Thabo M.', coins: 412500, weeklyCoins: 374500, streakCount: 6 },
  { uid: 'seed-lerato-k', username: 'Lerato K.', coins: 356200, weeklyCoins: 318200, streakCount: 5 },
  { uid: 'seed-zinhle-n', username: 'Zinhle N.', coins: 291800, weeklyCoins: 264800, streakCount: 5 },
  { uid: 'seed-sipho-d', username: 'Sipho D.', coins: 248400, weeklyCoins: 215400, streakCount: 4 },
  { uid: 'seed-amina-p', username: 'Amina P.', coins: 194900, weeklyCoins: 168900, streakCount: 4 },
  { uid: 'seed-kabelo-r', username: 'Kabelo R.', coins: 138300, weeklyCoins: 112300, streakCount: 3 },
  { uid: 'seed-naledi-s', username: 'Naledi S.', coins: 84750, weeklyCoins: 68750, streakCount: 2 },
  { uid: 'seed-bongani-t', username: 'Bongani T.', coins: 31600, weeklyCoins: 24600, streakCount: 1 },
];

const LEGACY_SEEDED_EPISODE_IDS = new Set([
  'ep-dm-delicious-short-01',
  'ep-dm-two-wolves-02',
  'ep-dm-november-03',
  'ep-dm-massimo-04',
  'ep-dm-horror-short-05',
  'ep-dm-love-interrupted-06',
  'ep-dm-anime-academy-07',
]);

export const LEGACY_PLACEHOLDER_EPISODE_IDS = [
  ...LEGACY_SEEDED_EPISODE_IDS,
  'ep-velvet-crown-01',
  'ep-obsidian-heir-04',
  'ep-golden-alibi-02',
  'ep-silent-dynasty-07',
  'rang-ngao-ep-01',
  'rang-ngao-ep-02',
  'rang-ngao-ep-03',
  'rang-ngao-ep-04',
  'rang-ngao-ep-05',
  'rang-ngao-ep-05-09',
  'featured-drama-playlist-01',
  'royal-romance-series-01',
  'jjk-gojo-special-01',
  'ep-jujutsu-kaisen-abridged-0',
  'ep-dark-moon-blood-altar-01',
  'ep-two-girls-disguised-as-boys-01',
  'ep-he-chose-ugliest-bride-01',
  'ep-my-bride-is-a-man-01',
  'ep-love-fantasy-romance-comedy-kdrama-01',
  'ep-dumped-gold-digging-ex-billionaire-01',
  'ep-dm-delicious-short-01',
  'ep-dm-two-wolves-02',
  'ep-dm-november-03',
  'ep-dm-massimo-04',
  'ep-dm-horror-short-05',
  'ep-dm-love-interrupted-06',
  'ep-dm-anime-academy-07',
];

export const LEGACY_BROKEN_SERIES_NAMES = [
  'Rang Ngao (แรงเงา) [ENG SUB]',
  'Featured Drama Playlist',
  'Royal Romance Series',
  'Jujutsu Kaisen — Gojo Special',
];

const LEGACY_SEEDED_SERIES_IDS = new Set([
  'series-delicious-short',
  'series-two-wolves',
  'series-november',
  'series-massimo',
  'series-midnight-shadow-horror',
  'series-love-interrupted',
  'series-academy-story-anime',
]);
const LEGACY_SEEDED_SERIES_NAMES = new Set([
  'delicious short',
  'two wolves',
  'november',
  'massimo',
  'midnight shadow horror',
  'love interrupted',
  'academy story anime',
]);
const LEGACY_SEEDED_TITLES = new Set([
  'delicious short (full episodes) - short drama',
  'two wolves - short drama (full episodes)',
  'november (full episodes) - short drama',
  'massimo (full episodes) - short drama',
  'horror short film — midnight shadow',
  'love interrupted - romance short film',
  'academy story ep 01 - anime episode',
]);

export function isLegacySeededCatalogEpisode(
  episode: Partial<DramaEpisode> | null | undefined
): boolean {
  if (!episode) return false;
  if (episode.id && LEGACY_SEEDED_EPISODE_IDS.has(episode.id)) return true;
  if (
    episode.seriesId &&
    LEGACY_SEEDED_SERIES_IDS.has(episode.seriesId.trim().toLowerCase())
  ) {
    return true;
  }
  const seriesName = (episode.series || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (LEGACY_SEEDED_SERIES_NAMES.has(seriesName)) return true;
  const title = (episode.title || '').trim().replace(/\s+/g, ' ').toLowerCase();
  return LEGACY_SEEDED_TITLES.has(title);
}

export const DRAMA_CATEGORIES = [
  'Drama',
  'Horror',
  'Anime',
  'Comedy',
  'Romance',
  'Thriller',
  'Action',
  'Sci-Fi',
] as const;

export function toSeriesId(seriesName: string): string {
  const slug = seriesName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 68);
  return `series-${slug || 'featured'}`;
}

export function getEpisodeSeriesId(
  ep: Pick<Partial<DramaEpisode>, 'series' | 'seriesId'>
): string {
  const explicit = (ep.seriesId || '').trim();
  if (explicit) return explicit;
  return toSeriesId(ep.series?.trim() || 'Featured Series');
}

export function inferEpisodeCategory(
  series?: string,
  title?: string,
  explicitCategory?: string
): string {
  const cleanExplicit = (explicitCategory || '').trim();
  if (cleanExplicit) return cleanExplicit.slice(0, 32);
  const text = `${series || ''} ${title || ''}`.toLowerCase();
  if (/candy\s*man|horror|ghost|haunt|conjuring|demon|nightmare|terror/.test(text)) {
    return 'Horror';
  }
  if (/anime|jujutsu|gojo|naruto|one piece|bleach|shonen|manga/.test(text)) {
    return 'Anime';
  }
  if (/comedy|funny|sitcom|parody|laugh/.test(text)) {
    return 'Comedy';
  }
  if (/romance|love|wedding|bride|crush|kiss/.test(text)) {
    return 'Romance';
  }
  if (/thriller|mystery|crime|detective|murder|revenge|alibi/.test(text)) {
    return 'Thriller';
  }
  if (/action|fight|assassin|martial|warrior/.test(text)) {
    return 'Action';
  }
  if (/sci-fi|scifi|cyber|space|alien|future/.test(text)) {
    return 'Sci-Fi';
  }
  return 'Drama';
}

export function isStrayGojoOrAnimeInWrongSeries(
  ep: Partial<DramaEpisode> | null | undefined
): boolean {
  if (!ep) return false;
  const seriesText = (ep.series || '').toLowerCase();
  const isExplicitAnimeCategory =
    (ep.category || '').trim().toLowerCase() === 'anime' && !seriesText.includes('candy man');
  const seriesIsAnimeOrGojo =
    isExplicitAnimeCategory ||
    seriesText.includes('jujutsu') ||
    seriesText.includes('gojo') ||
    seriesText.includes('jjk') ||
    seriesText.includes('anime');
  if (seriesIsAnimeOrGojo) return false;

  const titleAndMedia = `${ep.id || ''} ${ep.title || ''} ${ep.posterUrl || ''} ${ep.coverImage || ''} ${ep.thumbnailUrl || ''} ${ep.youtubeUrl || ''} ${ep.videoUrl || ''}`.toLowerCase();
  return (
    titleAndMedia.includes('gojo') ||
    titleAndMedia.includes('jujutsu') ||
    titleAndMedia.includes('jjk-gojo') ||
    titleAndMedia.includes('satoru') ||
    (seriesText.includes('candy man') && (ep.category || '').trim().toLowerCase() === 'anime')
  );
}

export function isLegacyBrokenEpisode(ep: Partial<DramaEpisode> | null | undefined): boolean {
  if (!ep) return true;
  if (ep.id && LEGACY_PLACEHOLDER_EPISODE_IDS.includes(ep.id)) return true;
  if (isLegacySeededCatalogEpisode(ep)) return true;
  if (isStrayGojoOrAnimeInWrongSeries(ep)) return true;
  const video = (ep.videoUrl || ep.youtubeUrl || '').trim();
  if (video.includes('PLJnfGa7ztjGs')) return true;
  if (video.toLowerCase().includes('xby7b5e')) return true;
  if (video && isYouTubeDomainOnly(video)) return true;
  const seriesName = (ep.series || '').trim();
  if (seriesName === 'Rang Ngao (แรงเงา) [ENG SUB]') return true;
  if (
    LEGACY_BROKEN_SERIES_NAMES.includes(seriesName) &&
    (!ep.id || !ep.id.startsWith('ep-') || LEGACY_PLACEHOLDER_EPISODE_IDS.includes(ep.id))
  ) {
    return true;
  }
  return false;
}

export function normalizeEpisodeStartSeconds(value?: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(36000, Math.floor(value)));
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(36000, Math.floor(parsed)));
    }
  }
  return DEFAULT_VIDEO_START_SECONDS;
}

export function getCanonicalVideoKey(rawUrl?: string): string {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return '';
  const yt = extractYouTubeMedia(cleaned);
  if (yt.videoId) return `yt:${yt.videoId}`;
  if (yt.playlistId) return `ytpl:${yt.playlistId}`;
  const dmId = extractDailymotionVideoId(cleaned);
  if (dmId) return `dm:${dmId.toLowerCase()}`;
  const vimeo = extractVimeoVideoId(cleaned);
  if (vimeo) return `vimeo:${vimeo.id}`;
  const ia = extractInternetArchiveInfo(cleaned);
  if (ia?.directFileUrl) return `iafile:${ia.directFileUrl.toLowerCase()}`;
  if (ia?.identifier) return `ia:${ia.identifier.toLowerCase()}`;
  const odysee = extractOdyseeInfo(cleaned);
  if (odysee?.canonicalKey) return odysee.canonicalKey;
  return cleaned.toLowerCase();
}

export function deduplicateEpisodeList(list: DramaEpisode[]): DramaEpisode[] {
  const seenIds = new Set<string>();
  const seenSeriesVideo = new Set<string>();
  const sorted = [...list].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  const result: DramaEpisode[] = [];

  for (const ep of sorted) {
    if (!ep || isLegacyBrokenEpisode(ep)) continue;
    if (ep.id && seenIds.has(ep.id)) continue;

    const seriesId = getEpisodeSeriesId(ep);
    const videoKey = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
    if (videoKey) {
      const startSec =
        typeof ep.startTime === 'number' && Number.isFinite(ep.startTime)
          ? Math.max(0, Math.floor(ep.startTime))
          : 0;
      const sig = `${seriesId}::${videoKey}::${startSec}`;
      if (seenSeriesVideo.has(sig)) continue;
      seenSeriesVideo.add(sig);
    }

    if (ep.id) seenIds.add(ep.id);
    result.push(ep);
  }

  return result;
}

export const STREAK_DAYS: StreakDaySpec[] = [
  { key: 'Mon', label: 'Monday', reward: 100 },
  { key: 'Tue', label: 'Tuesday', reward: 125 },
  { key: 'Wed', label: 'Wednesday', reward: 150 },
  { key: 'Thu', label: 'Thursday', reward: 175 },
  { key: 'Fri', label: 'Friday', reward: 200 },
  { key: 'Sat', label: 'Saturday', reward: 250 },
  { key: 'Sun', label: 'Sunday', reward: 300 },
];

export const CATALOG_VERSION = 3;
export const CATALOG_VERSION_STORAGE_KEY = 'dramawin_catalog_version';

export interface HardcodedCatalogData {
  series: Omit<DramaSeries, 'createdAt' | 'updatedAt'>[];
  episodes: DramaEpisode[];
  officialSeriesIds: Set<string>;
  officialEpisodeIds: Set<string>;
}

export function getHardcodedCatalogData(): HardcodedCatalogData {
  const feedSeriesList = getFallbackDramaSeries();
  const series: Omit<DramaSeries, 'createdAt' | 'updatedAt'>[] = [];
  const episodes: DramaEpisode[] = [];
  const officialSeriesIds = new Set<string>();
  const officialEpisodeIds = new Set<string>();
  let globalSortOrder = 1;

  feedSeriesList.forEach((feedSeries, seriesIdx) => {
    const cleanSeriesTitle = (feedSeries.title || 'Featured Series').trim().slice(0, 60);
    const cleanSeriesId = (feedSeries.seriesId || toSeriesId(cleanSeriesTitle)).trim().slice(0, 80);
    const seriesCategory = (
      feedSeries.genre || inferEpisodeCategory(cleanSeriesTitle)
    )
      .trim()
      .slice(0, 32);
    const seriesCover = sanitizePosterUrl(feedSeries.coverUrl || '') || '';
    const epIds: string[] = [];
    let firstSynopsis = '';

    const sortedFeedEps = [...(feedSeries.episodes || [])].sort(
      (a, b) => (a.episodeNumber || 0) - (b.episodeNumber || 0)
    );

    sortedFeedEps.forEach((ep, epIdx) => {
      const sortOrder = globalSortOrder++;
      const cleanEpId = ep.id.trim();
      const streamUrl = sanitizeMediaUrl(ep.embedUrl || '').slice(0, 500);
      const poster = sanitizePosterUrl(ep.thumbnailUrl || seriesCover || '') || '';
      const epLabel = (
        ep.episodeLabel || `EP ${String(ep.episodeNumber || epIdx + 1).padStart(2, '0')}`
      )
        .trim()
        .slice(0, 24);
      const cleanTitle = (ep.title || `${cleanSeriesTitle} — ${epLabel}`).trim().slice(0, 100);
      const synopsis = (
        ep.description || `${cleanSeriesTitle} — ${epLabel} streaming in HD on DramaWin.`
      )
        .trim()
        .slice(0, 240);
      if (!firstSynopsis) firstSynopsis = synopsis;

      const mappedEp: DramaEpisode = {
        id: cleanEpId,
        title: cleanTitle,
        series: cleanSeriesTitle,
        seriesId: cleanSeriesId,
        category: seriesCategory,
        episodeLabel: epLabel,
        duration: 'Full HD',
        rewardCoins: COIN_POT_BASE_REWARD,
        posterUrl: poster,
        coverImage: poster || 'none',
        thumbnailUrl: poster,
        synopsis,
        sponsorUrl: DEFAULT_SPONSOR_URL,
        youtubeUrl: streamUrl,
        videoUrl: streamUrl,
        startTime:
          typeof ep.startTime === 'number' && Number.isFinite(ep.startTime)
            ? Math.max(0, Math.floor(ep.startTime))
            : 0,
        endTime:
          typeof ep.endTime === 'number' && Number.isFinite(ep.endTime) && ep.endTime > 0
            ? Math.floor(ep.endTime)
            : 600,
        totalDurationSeconds:
          typeof ep.totalSeconds === 'number' &&
          Number.isFinite(ep.totalSeconds) &&
          ep.totalSeconds > 0
            ? Math.floor(ep.totalSeconds)
            : undefined,
        sortOrder,
        isPublic: true,
        updatedAtMs: CATALOG_VERSION * 1_000_000_000_000 + sortOrder,
        subtitles: ep.subtitles,
      };

      episodes.push(mappedEp);
      epIds.push(cleanEpId);
      officialEpisodeIds.add(cleanEpId);
    });

    officialSeriesIds.add(cleanSeriesId);
    series.push({
      id: cleanSeriesId,
      seriesId: cleanSeriesId,
      title: cleanSeriesTitle,
      category: seriesCategory,
      posterUrl: seriesCover,
      coverImage: seriesCover || 'none',
      synopsis: (firstSynopsis || `${cleanSeriesTitle} streaming in HD on DramaWin.`).slice(0, 240),
      episodeIds: epIds,
      sortOrder: seriesIdx + 1,
      isPublic: true,
    });
  });

  return {
    series,
    episodes,
    officialSeriesIds,
    officialEpisodeIds,
  };
}

export const CURATED_DEFAULT_EPISODES: DramaEpisode[] = getHardcodedCatalogData().episodes;

export function upsertHardcodedCatalogIntoEpisodes(
  currentEpisodes: DramaEpisode[],
  options?: { replaceAllInOfficialSeries?: boolean }
): DramaEpisode[] {
  const { episodes: hardcodedEpisodes, officialSeriesIds, officialEpisodeIds } =
    getHardcodedCatalogData();

  const hardcodedLabelsBySeries = new Set(
    hardcodedEpisodes.map(
      (ep) => `${getEpisodeSeriesId(ep)}::${(ep.episodeLabel || '').trim().toLowerCase()}`
    )
  );
  const hardcodedVideoKeysBySeries = new Set(
    hardcodedEpisodes
      .map((ep) => {
        const key = getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl);
        return key ? `${getEpisodeSeriesId(ep)}::${key}` : '';
      })
      .filter(Boolean)
  );

  const byId = new Map<string, DramaEpisode>();
  for (const ep of hardcodedEpisodes) {
    byId.set(ep.id, { ...ep });
  }

  for (const existingEp of currentEpisodes) {
    if (!existingEp?.id || isLegacyBrokenEpisode(existingEp)) continue;
    if (officialEpisodeIds.has(existingEp.id)) {
      continue;
    }
    const existingSeriesId = getEpisodeSeriesId(existingEp);
    if (options?.replaceAllInOfficialSeries && officialSeriesIds.has(existingSeriesId)) {
      continue;
    }
    const labelKey = `${existingSeriesId}::${(existingEp.episodeLabel || '').trim().toLowerCase()}`;
    if (officialSeriesIds.has(existingSeriesId) && hardcodedLabelsBySeries.has(labelKey)) {
      continue;
    }
    const videoKey = getCanonicalVideoKey(existingEp.videoUrl || existingEp.youtubeUrl);
    if (videoKey && hardcodedVideoKeysBySeries.has(`${existingSeriesId}::${videoKey}`)) {
      continue;
    }
    byId.set(existingEp.id, existingEp);
  }

  return deduplicateEpisodeList(Array.from(byId.values())).sort(
    (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
  );
}

export function upsertHardcodedCatalogIntoSeries(cloudSeriesList: DramaSeries[]): DramaSeries[] {
  const { series: hardcodedSeries, officialSeriesIds } = getHardcodedCatalogData();
  const bySeriesId = new Map<string, DramaSeries>();

  for (const s of hardcodedSeries) {
    bySeriesId.set(s.seriesId, { ...s });
  }

  for (const existing of cloudSeriesList) {
    if (!existing) continue;
    const sId = (existing.seriesId || existing.id || '').trim();
    if (!sId || officialSeriesIds.has(sId)) continue;
    bySeriesId.set(sId, existing);
  }

  return Array.from(bySeriesId.values()).sort(
    (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
  );
}

const LOCAL_STORAGE_MIGRATION_KEY = 'dramawin_catalog_v18_validated_api';

export function forceSaveDefaultEpisodesToLocalStorage(): DramaEpisode[] {
  const { series, episodes } = getHardcodedCatalogData();
  const defaultSections = series.map((s) => s.title);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem('dramawin_episodes', JSON.stringify(episodes));
      window.localStorage.setItem('dramawin_sections_v1', JSON.stringify(defaultSections));
      window.localStorage.setItem(CATALOG_VERSION_STORAGE_KEY, String(CATALOG_VERSION));
      window.localStorage.setItem(LOCAL_STORAGE_MIGRATION_KEY, 'true');
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }
  return episodes.map((ep) => ({ ...ep }));
}

export function getLocalFallbackEpisodes(): DramaEpisode[] {
  const { episodes: defaultEpisodes } = getHardcodedCatalogData();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaultEpisodes.map((ep) => ({ ...ep }));
  }
  try {
    const raw = window.localStorage.getItem('dramawin_episodes');
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(parsed)) {
      const cleaned = (parsed as DramaEpisode[]).filter((ep) => !isLegacyBrokenEpisode(ep));
      return upsertHardcodedCatalogIntoEpisodes(cleaned);
    }
  } catch {
    // Fall through to hardcoded catalog
  }
  return defaultEpisodes.map((ep) => ({ ...ep }));
}

export function syncLocalStorageCatalogMigration(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const rawVersion = window.localStorage.getItem(CATALOG_VERSION_STORAGE_KEY);
    const savedVersion = rawVersion ? Number.parseInt(rawVersion, 10) : 0;
    const versionMismatch = !Number.isFinite(savedVersion) || savedVersion !== CATALOG_VERSION;
    const alreadyMigrated = window.localStorage.getItem(LOCAL_STORAGE_MIGRATION_KEY);

    if (!alreadyMigrated || versionMismatch) {
      for (const legacyKey of [
        'dramawin_official_yt_rss_v1',
        'dramawin_official_yt_rss_v2_chapters',
        'drama_catalog_v2',
        'drama_catalog_clean_v3',
        'drama_clean_v4',
        'drama_validated_v5',
      ]) {
        try {
          window.sessionStorage?.removeItem(legacyKey);
          window.localStorage.removeItem(legacyKey);
        } catch {
          // Ignore
        }
      }
    }

    const {
      series: hardcodedSeries,
      officialSeriesIds,
      officialEpisodeIds,
    } = getHardcodedCatalogData();

    let deletedSet = new Set<string>();
    try {
      const rawDeleted = window.localStorage.getItem('dramawin_deleted_ids_v1');
      const parsedDeleted = rawDeleted ? (JSON.parse(rawDeleted) as unknown) : [];
      if (Array.isArray(parsedDeleted)) {
        deletedSet = new Set(
          parsedDeleted.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        );
      }
    } catch {
      deletedSet = new Set<string>();
    }

    // Never allow old deleted markers to block official hardcoded series/episodes
    let deletedMutated = false;
    for (const id of Array.from(deletedSet)) {
      if (officialEpisodeIds.has(id) || officialSeriesIds.has(id)) {
        deletedSet.delete(id);
        deletedMutated = true;
      }
    }
    if (deletedMutated) {
      window.localStorage.setItem(
        'dramawin_deleted_ids_v1',
        JSON.stringify(Array.from(deletedSet))
      );
    }

    const rawEpisodes = window.localStorage.getItem('dramawin_episodes');
    let customEpisodes: DramaEpisode[] = [];
    if (rawEpisodes) {
      try {
        const parsed = JSON.parse(rawEpisodes) as unknown;
        if (Array.isArray(parsed)) {
          customEpisodes = (parsed as DramaEpisode[]).filter(
            (ep) => !isLegacyBrokenEpisode(ep) && !deletedSet.has(ep.id) && !deletedSet.has(getEpisodeSeriesId(ep))
          );
        }
      } catch {
        customEpisodes = [];
      }
    }

    const upsertedEpisodes = upsertHardcodedCatalogIntoEpisodes(customEpisodes, {
      replaceAllInOfficialSeries: versionMismatch,
    });
    window.localStorage.setItem('dramawin_episodes', JSON.stringify(upsertedEpisodes));

    const existingSectionsRaw = window.localStorage.getItem('dramawin_sections_v1');
    let existingSections: string[] = [];
    if (existingSectionsRaw) {
      try {
        const parsedSec = JSON.parse(existingSectionsRaw) as unknown;
        if (Array.isArray(parsedSec)) {
          existingSections = parsedSec.filter((s): s is string => typeof s === 'string');
        }
      } catch {
        existingSections = [];
      }
    }

    const activeEpisodeSeries = new Set(
      upsertedEpisodes.map((ep) => ep.series?.trim()).filter((s): s is string => Boolean(s))
    );
    const activeEpisodeSeriesIds = new Set(
      upsertedEpisodes.map((ep) => getEpisodeSeriesId(ep))
    );

    const filteredExistingSections = existingSections.filter((s) => {
      const clean = s.trim();
      if (!clean || clean === 'Rang Ngao (แรงเงา) [ENG SUB]') return false;
      const sId = toSeriesId(clean);
      return activeEpisodeSeries.has(clean) || activeEpisodeSeriesIds.has(sId);
    });

    const hardcodedSectionTitles = hardcodedSeries.map((s) => s.title);
    const sectionBySeriesId = new Map<string, string>();
    for (const title of [...hardcodedSectionTitles, ...filteredExistingSections, ...Array.from(activeEpisodeSeries)]) {
      const clean = title.trim();
      if (!clean) continue;
      const sId = toSeriesId(clean);
      if (!sectionBySeriesId.has(sId)) {
        sectionBySeriesId.set(sId, clean);
      }
    }

    window.localStorage.setItem(
      'dramawin_sections_v1',
      JSON.stringify(Array.from(sectionBySeriesId.values()))
    );

    const savedSponsorUrl = window.localStorage.getItem('dramawin_sponsor_ad_url');
    if (!savedSponsorUrl || isLegacyOrBareSponsorUrl(savedSponsorUrl)) {
      window.localStorage.setItem('dramawin_sponsor_ad_url', DEFAULT_SPONSOR_URL);
    }

    window.localStorage.setItem(CATALOG_VERSION_STORAGE_KEY, String(CATALOG_VERSION));
    window.localStorage.setItem(LOCAL_STORAGE_MIGRATION_KEY, 'true');
  } catch {
    // Ignore storage quota errors in restricted webviews
  }
}

export const SAST_OFFSET_MS = 2 * 60 * 60 * 1000;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function getMondayStartTimestampSAST(now = new Date()): number {
  const sastMs = now.getTime() + SAST_OFFSET_MS;
  const sastDate = new Date(sastMs);
  const day = sastDate.getUTCDay(); // 0=Sun .. 6=Sat
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  sastDate.setUTCDate(sastDate.getUTCDate() - daysSinceMonday);
  sastDate.setUTCHours(0, 0, 0, 0);
  return sastDate.getTime() - SAST_OFFSET_MS;
}

export function getTodayDateKey(now = new Date()): string {
  const sast = new Date(now.getTime() + SAST_OFFSET_MS);
  const year = sast.getUTCFullYear();
  const month = String(sast.getUTCMonth() + 1).padStart(2, '0');
  const day = String(sast.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayWeekdayKey(now = new Date()): WeekDayKey {
  const sast = new Date(now.getTime() + SAST_OFFSET_MS);
  const dayIndex = sast.getUTCDay();
  const map: WeekDayKey[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[dayIndex];
}

export function getCurrentWeekKey(now = new Date()): string {
  const sast = new Date(now.getTime() + SAST_OFFSET_MS);
  const date = new Date(Date.UTC(sast.getUTCFullYear(), sast.getUTCMonth(), sast.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface CountdownParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

export function getSundayCountdown(now = new Date()): CountdownParts {
  const weekStartMs = getMondayStartTimestampSAST(now);
  const sundayCutoffMs = weekStartMs + WEEK_MS - 1000;
  const diffMs = Math.max(0, sundayCutoffMs - now.getTime());

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export function isLegacyOrBareSponsorUrl(raw?: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '#' || trimmed === '[MONETAG_LINK]') return true;
  if (trimmed === MONETAG_LINK) return false;
  if (!/^https?:\/\//i.test(trimmed)) return true;
  return /(directyp\.org|bancadeltempoidea\.org|effectivegatecpm\.com|highperformanceformat\.com|profitableratecpm\.com|otieu\.com|adsterra)/i.test(
    trimmed
  );
}

export function resolveSponsorLink(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || isLegacyOrBareSponsorUrl(trimmed)) return MONETAG_LINK;
  return trimmed;
}

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '#' || trimmed === '[MONETAG_LINK]' || trimmed === MONETAG_LINK) {
    return MONETAG_LINK;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return isLegacyOrBareSponsorUrl(trimmed) ? MONETAG_LINK : trimmed;
  }
  return `https://${trimmed}`;
}

export function sanitizeMediaUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === 'none') return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('idb://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isPlaceholderStockOrNonImageUrl(raw?: string): boolean {
  const clean = sanitizeMediaUrl(raw);
  if (!clean || clean === 'none' || clean === 'about:blank') return true;
  if (clean.startsWith('/src/assets/')) return true;
  if (/picsum\.photos|unsplash\.com|images\.unsplash\.com|source\.unsplash\.com/i.test(clean)) {
    return true;
  }
  if (/placeholder|example\.com/i.test(clean)) return true;
  if (
    clean.startsWith('data:image/') ||
    clean.startsWith('blob:') ||
    clean.startsWith('idb://') ||
    clean.startsWith('/')
  ) {
    return false;
  }
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (
      (host === 'ytimg.com' ||
        host === 'www.ytimg.com' ||
        host === 'i.ytimg.com' ||
        host === 'img.youtube.com' ||
        host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'youtu.be') &&
      !path.includes('/vi/') &&
      !/\.(jpe?g|png|webp|avif|gif)$/i.test(path)
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function sanitizePosterUrl(raw?: string): string {
  const clean = sanitizeMediaUrl(raw);
  if (!clean || isPlaceholderStockOrNonImageUrl(clean)) return '';
  return clean;
}

function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function unwrapRedirectUrl(rawUrl: string): string {
  let current = rawUrl.trim();
  for (let hop = 0; hop < 3; hop += 1) {
    try {
      const normalized =
        /^https?:\/\//i.test(current)
          ? current
          : current.startsWith('//')
            ? `https:${current}`
            : `https://${current}`;
      const parsed = new URL(normalized);
      const redirectParam =
        parsed.searchParams.get('q') ||
        parsed.searchParams.get('u') ||
        parsed.searchParams.get('url') ||
        parsed.searchParams.get('dest') ||
        parsed.searchParams.get('redirect') ||
        parsed.searchParams.get('next') ||
        parsed.searchParams.get('link');
      if (redirectParam) {
        const decoded = safeDecodeUriComponent(redirectParam).trim();
        if (decoded.startsWith('/')) {
          current = `https://www.youtube.com${decoded}`;
          continue;
        }
        if (/^(https?:)?\/\//i.test(decoded) || /youtu\.be|youtube/i.test(decoded)) {
          current = decoded;
          continue;
        }
      }
    } catch {
      break;
    }
    break;
  }
  return current;
}

function normalizeYouTubeInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  // Extract src="..." if someone pasted an <iframe> embed snippet
  const iframeSrcMatch = trimmed.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    return unwrapRedirectUrl(iframeSrcMatch[1].trim());
  }
  // Extract first http(s) URL if surrounded by stray text
  const urlMatch = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch?.[0]) {
    return unwrapRedirectUrl(urlMatch[0].trim());
  }
  return unwrapRedirectUrl(trimmed);
}

function extract11CharVideoIdRegexFallback(input: string): string | null {
  const candidates = [input, safeDecodeUriComponent(input)];
  const patterns = [
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/i,
    /(?:youtube(?:-nocookie)?\.com\/(?:shorts|live|embed|v|e|watch)\/)([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/i,
    /[?&](?:v|vi)=([a-zA-Z0-9_-]{11})(?:[&#]|$)/i,
  ];
  for (const candidate of candidates) {
    for (const regex of patterns) {
      const match = candidate.match(regex);
      if (match?.[1] && /^[a-zA-Z0-9_-]{11}$/.test(match[1])) {
        return match[1];
      }
    }
  }
  return null;
}

export interface YouTubeMediaInfo {
  videoId: string | null;
  playlistId: string | null;
  isYouTubeDomainWithoutMedia: boolean;
  embedUrl: string | null;
  previewEmbedUrl: string | null;
  watchUrl: string | null;
  thumbnailUrl: string | null;
}

function getResolvedAppOrigin(): string {
  return typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://watchdramawin.xyz';
}

function buildCleanYouTubeNoCookieUrl(
  target: { videoId?: string | null; playlistId?: string | null },
  options: { autoplay?: boolean; muted?: boolean; startSeconds?: number } = {}
): string | null {
  const originVal = encodeURIComponent(getResolvedAppOrigin());
  const autoplayVal = options.autoplay === false ? '0' : '1';
  const baseParams = `enablejsapi=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&loop=0&playsinline=1&origin=${originVal}&autoplay=${autoplayVal}`;
  const muteParam = typeof options.muted === 'boolean' ? `&mute=${options.muted ? '1' : '0'}` : '';
  const startParam =
    typeof options.startSeconds === 'number' && Number.isFinite(options.startSeconds) && options.startSeconds > 0
      ? `&start=${Math.floor(options.startSeconds)}`
      : '';

  if (target.videoId) {
    const encodedId = encodeURIComponent(target.videoId);
    return `https://www.youtube-nocookie.com/embed/${encodedId}?${baseParams}${muteParam}${startParam}`;
  }
  if (target.playlistId) {
    return `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(target.playlistId)}&${baseParams}${muteParam}${startParam}`;
  }
  return null;
}

export function extractYouTubeMedia(rawUrl: string): YouTubeMediaInfo {
  const empty: YouTubeMediaInfo = {
    videoId: null,
    playlistId: null,
    isYouTubeDomainWithoutMedia: false,
    embedUrl: null,
    previewEmbedUrl: null,
    watchUrl: null,
    thumbnailUrl: null,
  };
  const trimmed = normalizeYouTubeInput(rawUrl);
  if (!trimmed) return empty;

  // Allow pasting a raw YouTube Playlist ID directly (e.g. PL...)
  if (/^(PL|UU|LL|OL|RD|FL)[a-zA-Z0-9_-]{4,120}$/.test(trimmed)) {
    const embedUrl = buildCleanYouTubeNoCookieUrl({ playlistId: trimmed }, { autoplay: true });
    const previewEmbedUrl = buildCleanYouTubeNoCookieUrl({ playlistId: trimmed }, { autoplay: false });
    return {
      videoId: null,
      playlistId: trimmed,
      isYouTubeDomainWithoutMedia: false,
      embedUrl,
      previewEmbedUrl,
      watchUrl: `https://www.youtube.com/playlist?list=${encodeURIComponent(trimmed)}`,
      thumbnailUrl: null,
    };
  }

  // Allow pasting a bare 11-char YouTube Video ID directly
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    const embedUrl = buildCleanYouTubeNoCookieUrl({ videoId: trimmed }, { autoplay: true });
    const previewEmbedUrl = buildCleanYouTubeNoCookieUrl({ videoId: trimmed }, { autoplay: false });
    return {
      videoId: trimmed,
      playlistId: null,
      isYouTubeDomainWithoutMedia: false,
      embedUrl,
      previewEmbedUrl,
      watchUrl: `https://www.youtube.com/watch?v=${trimmed}`,
      thumbnailUrl: `https://img.youtube.com/vi/${trimmed}/maxresdefault.jpg`,
    };
  }

  // Try regex extraction first on the unwrapped input (catches any non-standard redirect formats too)
  let videoId: string | null = extract11CharVideoIdRegexFallback(trimmed);
  let playlistId: string | null = null;

  try {
    const normalized =
      /^https?:\/\//i.test(trimmed)
        ? trimmed
        : trimmed.startsWith('//')
          ? `https:${trimmed}`
          : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^(www|m|music)\./i, '').toLowerCase();

    const isYouTubeHost =
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtube-nocookie.com';

    if (!isYouTubeHost && !videoId) {
      return empty;
    }

    const rawList = url.searchParams.get('list');
    if (rawList && /^[a-zA-Z0-9_-]{2,120}$/.test(rawList)) {
      playlistId = rawList;
    }

    if (!videoId) {
      if (host === 'youtu.be') {
        const id = url.pathname.split('/').filter(Boolean)[0];
        if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
          videoId = id;
        }
      } else {
        const vParam = url.searchParams.get('v') || url.searchParams.get('vi');
        if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
          videoId = vParam;
        } else {
          const parts = url.pathname.split('/').filter(Boolean);
          if (
            parts.length >= 2 &&
            ['shorts', 'embed', 'live', 'v', 'e', 'watch'].includes(parts[0].toLowerCase()) &&
            parts[1].toLowerCase() !== 'videoseries' &&
            /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
          ) {
            videoId = parts[1];
          }
        }
      }
    }

    let embedUrl: string | null = null;
    let previewEmbedUrl: string | null = null;
    let watchUrl: string | null = null;

    if (videoId) {
      embedUrl = buildCleanYouTubeNoCookieUrl({ videoId }, { autoplay: true });
      previewEmbedUrl = buildCleanYouTubeNoCookieUrl({ videoId }, { autoplay: false });
      watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    } else if (playlistId) {
      embedUrl = buildCleanYouTubeNoCookieUrl({ playlistId }, { autoplay: true });
      previewEmbedUrl = buildCleanYouTubeNoCookieUrl({ playlistId }, { autoplay: false });
      watchUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    }

    const thumbnailUrl = videoId
      ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`
      : null;

    return {
      videoId,
      playlistId,
      isYouTubeDomainWithoutMedia: isYouTubeHost && !videoId && !playlistId,
      embedUrl,
      previewEmbedUrl,
      watchUrl,
      thumbnailUrl,
    };
  } catch {
    if (videoId) {
      return {
        videoId,
        playlistId: null,
        isYouTubeDomainWithoutMedia: false,
        embedUrl: buildCleanYouTubeNoCookieUrl({ videoId }, { autoplay: true }),
        previewEmbedUrl: buildCleanYouTubeNoCookieUrl({ videoId }, { autoplay: false }),
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnailUrl: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
      };
    }
    return empty;
  }
}

export function extractYouTubeId(rawUrl: string): string | null {
  return extractYouTubeMedia(rawUrl).videoId;
}

export function extractYouTubePlaylistId(rawUrl: string): string | null {
  return extractYouTubeMedia(rawUrl).playlistId;
}

export function isYouTubeDomainOnly(rawUrl: string): boolean {
  return extractYouTubeMedia(rawUrl).isYouTubeDomainWithoutMedia;
}

export function getYouTubeThumbnailUrl(rawUrl: string): string | null {
  return extractYouTubeMedia(rawUrl).thumbnailUrl;
}

export function getYouTubeFallbackThumbnailUrl(rawUrl?: string): string | null {
  const clean = (rawUrl || '').trim();
  if (!clean) return null;
  const imgMatch = clean.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
  const videoId = imgMatch?.[1] || extractYouTubeId(clean);
  return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : null;
}

export async function resolveYouTubeAutoPosterUrl(rawUrl: string): Promise<string | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const media = extractYouTubeMedia(trimmed);
  if (media.videoId) {
    return `https://img.youtube.com/vi/${media.videoId}/maxresdefault.jpg`;
  }
  const targetUrl = media.watchUrl || (media.playlistId ? `https://www.youtube.com/playlist?list=${encodeURIComponent(media.playlistId)}` : trimmed);
  if (!/youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(targetUrl) || isYouTubeDomainOnly(trimmed)) {
    return null;
  }

  try {
    const resp = await fetch(`/api/youtube-thumbnail?url=${encodeURIComponent(targetUrl)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { videoId?: string | null; posterUrl?: string | null; fallbackUrl?: string | null };
      if (data.videoId && /^[a-zA-Z0-9_-]{11}$/.test(data.videoId)) {
        return `https://img.youtube.com/vi/${data.videoId}/maxresdefault.jpg`;
      }
      const resolved = sanitizePosterUrl(data.posterUrl || data.fallbackUrl || '');
      if (resolved) return resolved;
    }
  } catch {
    // Fallback to noembed if backend route is unavailable (e.g. static preview)
  }

  try {
    const noembedResp = await fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(targetUrl)}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (noembedResp.ok) {
      const data = (await noembedResp.json()) as { thumbnail_url?: string };
      const thumb = (data.thumbnail_url || '').trim();
      const idMatch = thumb.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
      if (idMatch?.[1]) {
        return `https://img.youtube.com/vi/${idMatch[1]}/maxresdefault.jpg`;
      }
      const cleanThumb = sanitizePosterUrl(thumb);
      if (cleanThumb) return cleanThumb;
    }
  } catch {
    // Ignore network errors
  }

  return null;
}


export function getYouTubeEmbedUrl(
  rawUrl: string,
  startSeconds?: number,
  muted = false
): string | null {
  const media = extractYouTubeMedia(rawUrl);
  if (!media.videoId && !media.playlistId) return null;
  return buildCleanYouTubeNoCookieUrl(
    { videoId: media.videoId, playlistId: media.playlistId },
    {
      autoplay: true,
      muted,
      startSeconds,
    }
  );
}

export function getYouTubePreviewEmbedUrl(rawUrl: string): string | null {
  return extractYouTubeMedia(rawUrl).previewEmbedUrl;
}

export function getYouTubeWatchUrl(rawUrl: string): string | null {
  return extractYouTubeMedia(rawUrl).watchUrl;
}

export function isValidDailymotionId(id: string | null | undefined): boolean {
  if (!id) return false;
  return /^[xk][a-zA-Z0-9]{4,20}$/i.test(id.trim());
}

function cleanDailymotionCandidateId(candidate: string | null | undefined): string | null {
  if (!candidate) return null;
  const stripped = candidate.trim().split(/[_?#&/]/)[0].trim();
  return isValidDailymotionId(stripped) ? stripped : null;
}

/**
 * Extracts ONLY the clean alphanumeric Dailymotion video ID (e.g. "x8abcde")
 * from any raw ID or Dailymotion URL (dailymotion.com/video/id, dai.ly/id,
 * geo.dailymotion.com/player.html?video=id).
 */
export function getCleanDailymotionId(raw?: string | null): string | null {
  const unwrapped = normalizeYouTubeInput(raw || '');
  if (!unwrapped) return null;

  const bareClean = cleanDailymotionCandidateId(unwrapped);
  if (bareClean) return bareClean;

  const regexPatterns = [
    /(?:dai\.ly\/)([a-zA-Z0-9]+)(?:[?#&_/]|$)/i,
    /(?:dailymotion\.com\/(?:embed\/|swf\/|player\/)?video\/)([a-zA-Z0-9]+)(?:[_?#&/]|$)/i,
    /(?:geo\.dailymotion\.com\/player(?:\/[a-zA-Z0-9]+)?\.html[^#]*[?&]video=)([a-zA-Z0-9]+)(?:[_?#&/]|$)/i,
    /(?:dailymotion\.com\/[^?#]*[?&]video=)([a-zA-Z0-9]+)(?:[_?#&/]|$)/i,
  ];

  for (const regex of regexPatterns) {
    const match = unwrapped.match(regex);
    const cleanMatch = cleanDailymotionCandidateId(match?.[1]);
    if (cleanMatch) {
      return cleanMatch;
    }
  }

  try {
    const normalized =
      /^https?:\/\//i.test(unwrapped)
        ? unwrapped
        : unwrapped.startsWith('//')
          ? `https:${unwrapped}`
          : `https://${unwrapped}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.replace(/^(www|m|touch|geo)\./i, '').toLowerCase();

    if (host === 'dai.ly') {
      const firstSeg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      const cleanId = cleanDailymotionCandidateId(firstSeg);
      if (cleanId) return cleanId;
    }

    if (host === 'dailymotion.com' || host.endsWith('.dailymotion.com')) {
      const videoParam = cleanDailymotionCandidateId(parsed.searchParams.get('video'));
      if (videoParam) {
        return videoParam;
      }
      const hashMatch = parsed.hash.match(/video=([^&#]+)/i);
      const cleanHashId = cleanDailymotionCandidateId(hashMatch?.[1]);
      if (cleanHashId) {
        return cleanHashId;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      const videoIdx = parts.findIndex((p) => p.toLowerCase() === 'video');
      if (videoIdx !== -1 && parts[videoIdx + 1]) {
        const cleanId = cleanDailymotionCandidateId(parts[videoIdx + 1]);
        if (cleanId) {
          return cleanId;
        }
      }
    }
  } catch {
    // Regex fallback already attempted above
  }

  return null;
}

export function extractDailymotionVideoId(rawUrl: string): string | null {
  return getCleanDailymotionId(rawUrl);
}

export const DAILYMOTION_PLAYER_ID = 'x8lr5';

export function getDailymotionEmbedUrl(
  rawUrl: string,
  options?: { autoplay?: boolean; muted?: boolean; startSeconds?: number }
): string | null {
  const videoId = getCleanDailymotionId(rawUrl);
  if (!videoId) return null;
  const params = new URLSearchParams();
  params.set('video', videoId);
  params.set('ui-logo', '0');
  params.set('sharing-enable', '0');
  params.set('ui-start_screen_info', '0');
  params.set('ui-start-screen-info', '0');
  params.set('loop', '0');
  if (typeof options?.autoplay === 'boolean') {
    params.set('autoplay', options.autoplay ? '1' : '0');
  }
  if (typeof options?.muted === 'boolean') {
    params.set('mute', options.muted ? '1' : '0');
  }
  if (typeof options?.startSeconds === 'number' && Number.isFinite(options.startSeconds) && options.startSeconds >= 1) {
    params.set('start', String(Math.floor(options.startSeconds)));
  }
  return `https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html?${params.toString()}`;
}

export function extractVimeoVideoId(rawUrl: string): { id: string; hash?: string } | null {
  const unwrapped = normalizeYouTubeInput(rawUrl);
  if (!unwrapped) return null;

  try {
    const normalized =
      /^https?:\/\//i.test(unwrapped)
        ? unwrapped
        : unwrapped.startsWith('//')
          ? `https:${unwrapped}`
          : `https://${unwrapped}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') {
      return null;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    const queryHash = parsed.searchParams.get('h') || undefined;

    for (let i = 0; i < parts.length; i += 1) {
      if (/^\d{5,15}$/.test(parts[i])) {
        const nextSeg = parts[i + 1];
        const pathHash =
          nextSeg && /^[a-f0-9]{6,20}$/i.test(nextSeg) ? nextSeg : undefined;
        return {
          id: parts[i],
          hash: queryHash || pathHash,
        };
      }
    }
  } catch {
    const match = unwrapped.match(
      /(?:vimeo\.com\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/)?|player\.vimeo\.com\/video\/)(\d{5,15})(?:\/([a-f0-9]{6,20}))?/i
    );
    if (match?.[1]) {
      return { id: match[1], hash: match[2] };
    }
  }

  return null;
}

export function getVimeoEmbedUrl(
  rawUrl: string,
  options?: { autoplay?: boolean; muted?: boolean; startSeconds?: number }
): string | null {
  const vimeo = extractVimeoVideoId(rawUrl);
  if (!vimeo) return null;

  const params = new URLSearchParams();
  if (vimeo.hash) {
    params.set('h', vimeo.hash);
  }
  params.set('autoplay', options?.autoplay === false ? '0' : '1');
  params.set('muted', options?.muted ? '1' : '0');
  params.set('playsinline', '1');
  params.set('dnt', '1');
  params.set('title', '0');
  params.set('byline', '0');
  params.set('portrait', '0');
  params.set('api', '1');

  const timeFragment =
    typeof options?.startSeconds === 'number' &&
    Number.isFinite(options.startSeconds) &&
    options.startSeconds > 0
      ? `#t=${Math.floor(options.startSeconds)}s`
      : '';

  return `https://player.vimeo.com/video/${vimeo.id}?${params.toString()}${timeFragment}`;
}

export function extractInternetArchiveInfo(rawUrl: string): {
  identifier: string | null;
  embedUrl: string | null;
  directFileUrl: string | null;
} | null {
  const unwrapped = normalizeYouTubeInput(rawUrl);
  if (!unwrapped) return null;
  try {
    const normalized =
      /^https?:\/\//i.test(unwrapped)
        ? unwrapped
        : unwrapped.startsWith('//')
          ? `https:${unwrapped}`
          : `https://${unwrapped}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'archive.org' && !host.endsWith('.archive.org')) {
      return null;
    }

    const parts = parsed.pathname.split('/').filter(Boolean);
    const action = (parts[0] || '').toLowerCase();
    const identifier = parts[1] ? decodeURIComponent(parts[1]) : null;
    if (!identifier) return null;

    if (action === 'download' || action === 'serve') {
      const hasMediaExt = /\.(mp4|m3u8|webm|ogg|mov|m4v)(\?|#|$)/i.test(parsed.pathname);
      return {
        identifier,
        embedUrl: `https://archive.org/embed/${encodeURIComponent(identifier)}`,
        directFileUrl: hasMediaExt ? parsed.toString() : null,
      };
    }

    if (action === 'details' || action === 'embed') {
      if (parts.length >= 3 && /\.(mp4|m3u8|webm|ogg|mov|m4v)$/i.test(parts[parts.length - 1])) {
        const fileRest = parts.slice(1).join('/');
        return {
          identifier,
          embedUrl: `https://archive.org/embed/${encodeURIComponent(identifier)}`,
          directFileUrl: `https://archive.org/download/${fileRest}`,
        };
      }
      return {
        identifier,
        embedUrl: `https://archive.org/embed/${encodeURIComponent(identifier)}`,
        directFileUrl: null,
      };
    }
  } catch {
    // Ignore parse failure
  }
  return null;
}

export function getInternetArchiveEmbedUrl(
  rawUrl: string,
  options?: { autoplay?: boolean }
): string | null {
  const info = extractInternetArchiveInfo(rawUrl);
  if (!info || info.directFileUrl || !info.embedUrl) return null;
  return options?.autoplay === false ? info.embedUrl : `${info.embedUrl}?autoplay=1`;
}

export function getBunnyEmbedUrl(rawUrl: string): string | null {
  const unwrapped = normalizeYouTubeInput(rawUrl);
  if (!unwrapped) return null;
  try {
    const normalized = /^https?:\/\//i.test(unwrapped) ? unwrapped : `https://${unwrapped}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'iframe.mediadelivery.net' || host === 'video.bunnycdn.com') &&
      /^\/(embed|play)\//i.test(parsed.pathname)
    ) {
      const embedPath = parsed.pathname.replace(/^\/play\//i, '/embed/');
      return `https://iframe.mediadelivery.net${embedPath}${parsed.search}`;
    }
  } catch {
    // Not a valid URL
  }
  return null;
}

export function extractOdyseeInfo(rawUrl: string): {
  embedUrl: string | null;
  directFileUrl: string | null;
  canonicalKey: string;
} | null {
  const unwrapped = normalizeYouTubeInput(rawUrl);
  if (!unwrapped) return null;

  try {
    const normalized =
      /^https?:\/\//i.test(unwrapped)
        ? unwrapped
        : unwrapped.startsWith('//')
          ? `https:${unwrapped}`
          : `https://${unwrapped}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'odysee.com' && !host.endsWith('.odysee.com') && host !== 'lbry.tv') {
      return null;
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (!cleanPath || cleanPath === '/') {
      return null;
    }

    if (/^\/\$\/download\//i.test(cleanPath)) {
      return {
        embedUrl: null,
        directFileUrl: parsed.toString(),
        canonicalKey: `odysee:${cleanPath.toLowerCase()}`,
      };
    }

    if (/^\/\$\/embed\//i.test(cleanPath)) {
      const embedParams = new URLSearchParams(parsed.search);
      if (!embedParams.has('autoplay')) {
        embedParams.set('autoplay', 'true');
      }
      return {
        embedUrl: `https://odysee.com${cleanPath}?${embedParams.toString()}`,
        directFileUrl: null,
        canonicalKey: `odysee:${cleanPath.toLowerCase()}`,
      };
    }

    // Normal Odysee watch URL e.g. /@Channel:a/Video-Title:b or /Video-Title:b
    const encodedPath = cleanPath
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
      .join('/');
    if (!encodedPath) return null;

    const embedParams = new URLSearchParams();
    embedParams.set('autoplay', 'true');
    const tParam = parsed.searchParams.get('t');
    if (tParam) {
      embedParams.set('t', tParam);
    }

    return {
      embedUrl: `https://odysee.com/$/embed/${encodedPath}?${embedParams.toString()}`,
      directFileUrl: null,
      canonicalKey: `odysee:${cleanPath.toLowerCase()}`,
    };
  } catch {
    return null;
  }
}

export function isDirectVideoStreamUrl(rawUrl?: string): boolean {
  const clean = (rawUrl || '').trim();
  if (!clean) return false;
  if (clean.startsWith('idb://') || clean.startsWith('blob:') || clean.startsWith('data:video')) {
    return true;
  }
  if (/\.(mp4|m3u8|webm|ogg|mov|m4v)(\?|#|$)/i.test(clean)) {
    return true;
  }
  try {
    const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    // Bunny Stream / CDN direct stream pull zones (excluding iframe HTML embed player paths)
    if (
      (host.endsWith('.b-cdn.net') ||
        host.endsWith('.bunnycdn.com') ||
        host.endsWith('.bunny.net')) &&
      !/^\/(embed|play)\//i.test(parsed.pathname)
    ) {
      return true;
    }
  } catch {
    // Ignore parse errors
  }
  return false;
}

export type VideoSourceKind =
  | 'youtube'
  | 'dailymotion'
  | 'vimeo'
  | 'odysee'
  | 'direct'
  | 'iframe'
  | 'empty';

export interface ResolvedVideoSource {
  kind: VideoSourceKind;
  url: string;
  rawUrl: string;
  dailymotionId?: string;
}

export function describeVideoSourceLabel(rawInput?: string): string {
  const cleaned = sanitizeMediaUrl(rawInput);
  if (!cleaned) return 'No Video';
  if (cleaned.startsWith('idb://')) return 'Uploaded Video';
  if (extractYouTubePlaylistId(cleaned)) return 'YouTube Playlist';
  if (extractYouTubeId(cleaned)) return 'YouTube Video';
  if (extractDailymotionVideoId(cleaned)) return 'Dailymotion';
  if (extractVimeoVideoId(cleaned)) return 'Vimeo';
  const odysee = extractOdyseeInfo(cleaned);
  if (odysee) {
    return odysee.directFileUrl ? 'Odysee MP4' : 'Odysee';
  }
  const ia = extractInternetArchiveInfo(cleaned);
  if (ia) {
    return ia.directFileUrl ? 'Internet Archive MP4' : 'Internet Archive';
  }
  if (getBunnyEmbedUrl(cleaned)) return 'Bunny Stream';
  if (isDirectVideoStreamUrl(cleaned)) {
    return /\.m3u8(\?|#|$)/i.test(cleaned) ? 'HLS Stream (.m3u8)' : 'Direct MP4 / Stream';
  }
  return 'External Embed';
}

export function resolveVideoSource(
  rawInput?: string,
  options?: { startSeconds?: number; muted?: boolean; autoplay?: boolean }
): ResolvedVideoSource {
  const cleaned = sanitizeMediaUrl(rawInput);
  if (!cleaned) {
    return { kind: 'empty', url: '', rawUrl: '' };
  }

  // 1) YouTube (watch, shorts, live, youtu.be, playlists -> youtube-nocookie.com/embed/...)
  const ytEmbed =
    options?.autoplay === false
      ? getYouTubePreviewEmbedUrl(cleaned)
      : getYouTubeEmbedUrl(cleaned, options?.startSeconds, Boolean(options?.muted));
  if (ytEmbed) {
    return { kind: 'youtube', url: ytEmbed, rawUrl: cleaned };
  }

  if (isYouTubeDomainOnly(cleaned)) {
    return { kind: 'empty', url: '', rawUrl: cleaned };
  }

  // 2) Dailymotion (dailymotion.com/video/... or dai.ly/... or bare x... ID -> official Dailymotion Player Embed SDK)
  const dmId = extractDailymotionVideoId(cleaned);
  const dmEmbed = dmId ? getDailymotionEmbedUrl(cleaned, options) : null;
  if (dmId && dmEmbed) {
    return { kind: 'dailymotion', url: dmEmbed, rawUrl: cleaned, dailymotionId: dmId };
  }

  // 3) Vimeo (vimeo.com/... or player.vimeo.com/video/... -> https://player.vimeo.com/video/...)
  const vimeoEmbed = getVimeoEmbedUrl(cleaned, options);
  if (vimeoEmbed) {
    return { kind: 'vimeo', url: vimeoEmbed, rawUrl: cleaned };
  }

  // 4) Odysee (odysee.com/@channel/video -> https://odysee.com/$/embed/...)
  const odysee = extractOdyseeInfo(cleaned);
  if (odysee) {
    if (odysee.directFileUrl) {
      return { kind: 'direct', url: odysee.directFileUrl, rawUrl: cleaned };
    }
    if (odysee.embedUrl) {
      return { kind: 'odysee', url: odysee.embedUrl, rawUrl: cleaned };
    }
  }

  // 5) Internet Archive direct .mp4/.m3u8 file or embed page
  const iaInfo = extractInternetArchiveInfo(cleaned);
  if (iaInfo) {
    if (iaInfo.directFileUrl) {
      return { kind: 'direct', url: iaInfo.directFileUrl, rawUrl: cleaned };
    }
    const iaEmbed = getInternetArchiveEmbedUrl(cleaned, options);
    if (iaEmbed) {
      return { kind: 'iframe', url: iaEmbed, rawUrl: cleaned };
    }
  }

  // 6) Bunny Stream HTML embed page (iframe.mediadelivery.net/embed|play/... or video.bunnycdn.com/play/...)
  const bunnyEmbed = getBunnyEmbedUrl(cleaned);
  if (bunnyEmbed) {
    return { kind: 'iframe', url: bunnyEmbed, rawUrl: cleaned };
  }

  // 7) Direct .mp4 / .m3u8 / Bunny Stream CDN / local idb/blob video URL -> native HTML5 <video>
  if (isDirectVideoStreamUrl(cleaned)) {
    return { kind: 'direct', url: cleaned, rawUrl: cleaned };
  }

  // 8) Any other external embeddable URL
  return { kind: 'iframe', url: cleaned, rawUrl: cleaned };
}


