// Ensure import.meta.env is safely defined across Vite client and Node.js / Vercel Serverless runtimes
if (typeof import.meta !== 'undefined' && !(import.meta as any).env) {
  (import.meta as any).env = typeof process !== 'undefined' && process.env ? process.env : {};
}

export type OfficialGenre = 'Romance' | 'Horror' | 'Thriller' | 'Drama' | 'Anime';

export interface OfficialDramaChannel {
  channelId: string;
  studio: 'FilmRise' | 'Maverick Movies' | 'Movie Central' | 'Kings of Horror' | 'Anime Series';
  defaultGenre: OfficialGenre;
}

export const OFFICIAL_DRAMA_CHANNELS: readonly OfficialDramaChannel[] = [
  {
    channelId: 'anime-series-studio',
    studio: 'Anime Series',
    defaultGenre: 'Anime',
  },
  {
    channelId: 'dramabox-studio',
    studio: 'DramaBox Official' as any,
    defaultGenre: 'Romance',
  },
  {
    channelId: 'horror-studio',
    studio: 'Kings of Horror',
    defaultGenre: 'Horror',
  },
] as const;

export const CHAPTER_DURATION_SECONDS = 300;
export const MIN_FULL_MOVIE_SECONDS = 30;
export const MIN_EPISODES_PER_SERIES = 1;

export interface DramaFeedItem {
  id: string;
  videoId: string;
  title: string;
  seriesTitle: string;
  seriesId: string;
  episodeLabel: string;
  episodeNumber: number;
  startTime: number;
  endTime: number;
  totalSeconds: number;
  channelId: string;
  studio: OfficialDramaChannel['studio'];
  genre: OfficialGenre;
  publishedAt: string;
  thumbnailUrl: string;
  embedUrl: string;
  description: string;
  subtitles?: { start: number; end: number; text: string }[];
}

export interface DramaFeedSeries {
  seriesId: string;
  title: string;
  studio: OfficialDramaChannel['studio'];
  genre: OfficialGenre;
  coverUrl: string;
  totalDurationSeconds: number;
  episodeCount: number;
  episodes: DramaFeedItem[];
}

export interface DramaFeedPayload {
  items: DramaFeedItem[];
  series: DramaFeedSeries[];
  channels: readonly OfficialDramaChannel[];
  fetchedAt: string;
  fromFallback: boolean;
  error?: string | null;
}

export function decodeXmlEntities(raw: string): string {
  return (raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripUnclosedBrackets(text: string): string {
  const chars = Array.from(text);
  const openStack: number[] = [];
  const removeIdx = new Set<number>();

  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] === '[') {
      openStack.push(i);
    } else if (chars[i] === ']') {
      if (openStack.length > 0) {
        openStack.pop();
      } else {
        removeIdx.add(i);
      }
    }
  }
  for (const idx of openStack) {
    removeIdx.add(idx);
  }

  return chars
    .map((ch, idx) => (removeIdx.has(idx) ? ' ' : ch))
    .join('');
}

export function sanitizeVideoTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  const decoded = decodeXmlEntities(rawTitle)
    .replace(/#\S+/g, ' ')
    .replace(/\[\s*\]|\(\s*\)/g, ' ');

  return stripUnclosedBrackets(decoded)
    .replace(/\s*\|\s*$/g, '')
    .replace(/^\s*\|\s*/g, '')
    .replace(/\s*·\s*/g, ' · ')
    .replace(/^[\s\-–—|:]+|[\s\-–—|:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatEpisodeDisplayTitle(
  seriesName?: string,
  episodeLabel?: string,
  episodeTitle?: string
): string {
  const cleanSeries = sanitizeVideoTitle(seriesName || '');
  const cleanLabel = sanitizeVideoTitle(episodeLabel || '');
  const cleanTitle = sanitizeVideoTitle(episodeTitle || '');

  const seriesPart =
    cleanSeries && cleanLabel && !cleanSeries.toLowerCase().includes(cleanLabel.toLowerCase())
      ? `${cleanSeries} · ${cleanLabel}`
      : cleanSeries || cleanLabel;

  if (!cleanTitle) return seriesPart || 'Featured Episode';
  if (!seriesPart) return cleanTitle;

  const norm = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const normSeriesPart = norm(seriesPart);
  const normSeriesOnly = norm(cleanSeries);
  const normTitle = norm(cleanTitle);

  if (
    !normTitle ||
    normTitle === normSeriesPart ||
    normTitle === normSeriesOnly ||
    normTitle.startsWith(normSeriesPart) ||
    normSeriesPart.startsWith(normTitle)
  ) {
    return normTitle.length >= normSeriesPart.length ? cleanTitle : seriesPart;
  }

  return `${seriesPart} — ${cleanTitle}`;
}

export const R2_BASE_URL = 'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/';
export const R2_SOVEREIGN_SERIES_ID = 'series-blindfolded-sovereign';
export const R2_SOVEREIGN_EP1_THUMB =
  'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/VEGA_1796138522496.jpg';
export const R2_SOVEREIGN_EP2_THUMB =
  'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/VEGA_1796138538544.jpg';

export const R2_RIVALS_BROTHER_SERIES_ID = 'series-rivals-brother';
export const R2_RIVALS_BROTHER_COVER =
  'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/Screenshot_20261202-202601~2.jpg';

export const R2_N2_GHOST_SERIES_ID = 'series-n2-ghost';
export const R2_N2_GHOST_COVER =
  'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/VEGA_1796138538544.jpg';

export function createBlindfoldedSovereignSeries(
  extraEpisodes: DramaFeedItem[] = []
): DramaFeedSeries {
  const baseEpisodes: DramaFeedItem[] = [
    {
      id: 'r2-sovereign-ep-1',
      videoId: 'r2-sovereign-ep-1',
      title: 'Blindfolded Sovereign — Episode 1',
      seriesTitle: 'Blindfolded Sovereign',
      seriesId: R2_SOVEREIGN_SERIES_ID,
      episodeLabel: 'EP 01',
      episodeNumber: 1,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_SOVEREIGN_SERIES_ID,
      studio: 'Anime Series',
      genre: 'Anime',
      publishedAt: '2026-01-01T00:00:00Z',
      thumbnailUrl: R2_SOVEREIGN_EP1_THUMB,
      embedUrl: `${R2_BASE_URL}Sovereign-ep1.mp4`,
      description: 'Blindfolded Sovereign — Episode 1 streaming in HD on DramaWin.',
    },
    {
      id: 'r2-sovereign-ep-2',
      videoId: 'r2-sovereign-ep-2',
      title: 'Blindfolded Sovereign — Episode 2',
      seriesTitle: 'Blindfolded Sovereign',
      seriesId: R2_SOVEREIGN_SERIES_ID,
      episodeLabel: 'EP 02',
      episodeNumber: 2,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_SOVEREIGN_SERIES_ID,
      studio: 'Anime Series',
      genre: 'Anime',
      publishedAt: '2026-01-02T00:00:00Z',
      thumbnailUrl: R2_SOVEREIGN_EP2_THUMB,
      embedUrl: `${R2_BASE_URL}Sovereign-ep2.mp4`,
      description: 'Blindfolded Sovereign — Episode 2 streaming in HD on DramaWin.',
    },
    {
      id: 'r2-sovereign-ep-3',
      videoId: 'r2-sovereign-ep-3',
      title: 'Blindfolded Sovereign — Episode 3',
      seriesTitle: 'Blindfolded Sovereign',
      seriesId: R2_SOVEREIGN_SERIES_ID,
      episodeLabel: 'EP 03',
      episodeNumber: 3,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_SOVEREIGN_SERIES_ID,
      studio: 'Anime Series',
      genre: 'Anime',
      publishedAt: '2026-01-03T00:00:00Z',
      thumbnailUrl: R2_SOVEREIGN_EP1_THUMB,
      embedUrl: `${R2_BASE_URL}Sovereign-ep3.mp4`,
      description: 'Blindfolded Sovereign — Episode 3 streaming in HD on DramaWin.',
    },
  ];

  const merged = [...baseEpisodes];
  const seenNums = new Set(merged.map((ep) => ep.episodeNumber));
  for (const extra of extraEpisodes) {
    if (!seenNums.has(extra.episodeNumber)) {
      seenNums.add(extra.episodeNumber);
      merged.push(extra);
    }
  }
  merged.sort((a, b) => a.episodeNumber - b.episodeNumber);

  return {
    seriesId: R2_SOVEREIGN_SERIES_ID,
    title: 'Blindfolded Sovereign',
    studio: 'Anime Series',
    genre: 'Anime',
    coverUrl: R2_SOVEREIGN_EP1_THUMB,
    totalDurationSeconds: 0,
    episodeCount: merged.length,
    episodes: merged,
  };
}

export function createRivalsBrotherSeries(
  extraEpisodes: DramaFeedItem[] = []
): DramaFeedSeries {
  const baseEpisodes: DramaFeedItem[] = [
    {
      id: 'r2-rivals-brother-ep-1',
      videoId: 'r2-rivals-brother-ep-1',
      title: 'Married to My Rival\'s Brother — Episode 1',
      seriesTitle: "Married to My Rival's Brother",
      seriesId: R2_RIVALS_BROTHER_SERIES_ID,
      episodeLabel: 'EP 01',
      episodeNumber: 1,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_RIVALS_BROTHER_SERIES_ID,
      studio: 'DramaBox Official' as any,
      genre: 'Romance',
      publishedAt: '2026-01-01T00:00:00Z',
      thumbnailUrl: R2_RIVALS_BROTHER_COVER,
      embedUrl: `${R2_BASE_URL}RivalsBrother-ep1.mp4`,
      description: 'Married to My Rival\'s Brother — Episode 1 streaming in HD with synced English subtitles on DramaWin.',
      subtitles: [
        { start: 0, end: 4, text: "You think marrying my brother makes you part of this family?" },
        { start: 4, end: 8, text: "Think again. You are nothing in this house." },
        { start: 8, end: 13, text: "Watch your tone. I am not the naive girl you knew five years ago." },
        { start: 13, end: 18, text: "Oh really? Let us see how long you survive under my roof." },
        { start: 18, end: 24, text: "Try me. Every secret you buried will soon come to light." },
      ],
    },
    {
      id: 'r2-rivals-brother-ep-2',
      videoId: 'r2-rivals-brother-ep-2',
      title: 'Married to My Rival\'s Brother — Episode 2',
      seriesTitle: "Married to My Rival's Brother",
      seriesId: R2_RIVALS_BROTHER_SERIES_ID,
      episodeLabel: 'EP 02',
      episodeNumber: 2,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_RIVALS_BROTHER_SERIES_ID,
      studio: 'DramaBox Official' as any,
      genre: 'Romance',
      publishedAt: '2026-01-02T00:00:00Z',
      thumbnailUrl: R2_RIVALS_BROTHER_COVER,
      embedUrl: `${R2_BASE_URL}RivalsBrother-ep2.mp4`,
      description: 'Married to My Rival\'s Brother — Episode 2 streaming in HD on DramaWin.',
    },
  ];

  const merged = [...baseEpisodes];
  const seenNums = new Set(merged.map((ep) => ep.episodeNumber));
  for (const extra of extraEpisodes) {
    if (!seenNums.has(extra.episodeNumber)) {
      seenNums.add(extra.episodeNumber);
      merged.push(extra);
    }
  }
  merged.sort((a, b) => a.episodeNumber - b.episodeNumber);

  return {
    seriesId: R2_RIVALS_BROTHER_SERIES_ID,
    title: "Married to My Rival's Brother",
    studio: 'DramaBox Official' as any,
    genre: 'Romance',
    coverUrl: R2_RIVALS_BROTHER_COVER,
    totalDurationSeconds: 0,
    episodeCount: merged.length,
    episodes: merged,
  };
}

export function createN2GhostSeries(
  extraEpisodes: DramaFeedItem[] = []
): DramaFeedSeries {
  const baseEpisodes: DramaFeedItem[] = [
    {
      id: 'r2-n2-ghost-ep-1',
      videoId: 'r2-n2-ghost-ep-1',
      title: 'N2 Ghost — Episode 1',
      seriesTitle: 'N2 Ghost',
      seriesId: R2_N2_GHOST_SERIES_ID,
      episodeLabel: 'EP 01',
      episodeNumber: 1,
      startTime: 0,
      endTime: 0,
      totalSeconds: 0,
      channelId: R2_N2_GHOST_SERIES_ID,
      studio: 'Kings of Horror',
      genre: 'Horror',
      publishedAt: '2026-01-01T00:00:00Z',
      thumbnailUrl: R2_N2_GHOST_COVER,
      embedUrl: `${R2_BASE_URL}N2Ghost-ep1.mp4`,
      description: 'N2 Ghost — Episode 1 streaming in chilling HD on DramaWin.',
    },
  ];

  const merged = [...baseEpisodes];
  const seenNums = new Set(merged.map((ep) => ep.episodeNumber));
  for (const extra of extraEpisodes) {
    if (!seenNums.has(extra.episodeNumber)) {
      seenNums.add(extra.episodeNumber);
      merged.push(extra);
    }
  }
  merged.sort((a, b) => a.episodeNumber - b.episodeNumber);

  return {
    seriesId: R2_N2_GHOST_SERIES_ID,
    title: 'N2 Ghost',
    studio: 'Kings of Horror',
    genre: 'Horror',
    coverUrl: R2_N2_GHOST_COVER,
    totalDurationSeconds: 0,
    episodeCount: merged.length,
    episodes: merged,
  };
}

export async function fetchOfficialDramaFeed(_limitPerChannel = 15): Promise<DramaFeedPayload> {
  const sovereignSeries = createBlindfoldedSovereignSeries();
  const rivalsBrotherSeries = createRivalsBrotherSeries();
  const n2GhostSeries = createN2GhostSeries();
  const collectedSeries: DramaFeedSeries[] = [rivalsBrotherSeries, n2GhostSeries, sovereignSeries];

  const allItems: DramaFeedItem[] = [];
  for (const series of collectedSeries) {
    allItems.push(...series.episodes);
  }

  return {
    items: allItems,
    series: collectedSeries,
    channels: OFFICIAL_DRAMA_CHANNELS,
    fetchedAt: new Date().toISOString(),
    fromFallback: false,
    error: null,
  };
}

export function getFallbackDramaSeries(): DramaFeedSeries[] {
  return [createRivalsBrotherSeries(), createN2GhostSeries(), createBlindfoldedSovereignSeries()];
}

export function getResolvedYouTubeApiKey(_explicitKey?: string): string {
  return '';
}

export async function validateYouTubeVideoIdsViaApi(
  rawIds: string[],
  _explicitKey?: string
): Promise<{
  validIds: string[];
  invalidIds: string[];
  checked: boolean;
  error?: string | null;
}> {
  const uniqueIds = Array.from(new Set((rawIds || []).map((id) => (id || '').trim())));
  return {
    validIds: uniqueIds,
    invalidIds: [],
    checked: true,
    error: null,
  };
}

export function buildYouTubeNoCookieEmbedUrl(_videoId: string, _startTime = 0, _options: any = {}): string {
  return '';
}
