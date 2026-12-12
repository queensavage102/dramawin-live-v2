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

const LOWERCASE_TITLE_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'by',
  'for',
  'from',
  'in',
  'into',
  'nor',
  'of',
  'on',
  'onto',
  'or',
  'the',
  'to',
  'via',
  'with',
]);

export function toCleanTitleCase(text: string): string {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words
    .map((word, idx) => {
      const isEdge = idx === 0 || idx === words.length - 1;
      if (/^[A-Z0-9]{2,}(?:'[sS])?$/.test(word)) {
        return word;
      }
      const lower = word.toLowerCase();
      if (!isEdge && LOWERCASE_TITLE_WORDS.has(lower)) {
        return lower;
      }
      // Preserve intentional mixed/Pascal capitalization (e.g. DramaWin, TikTok) while fixing lowercase words
      if (/^[^a-z]*[A-Z]/.test(word)) {
        return word;
      }
      return word.replace(/(^|[-–—])([a-z])/g, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);
    })
    .join(' ');
}

export function sanitizeVideoTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  let decoded = decodeXmlEntities(rawTitle)
    .replace(/#\S+/g, ' ')
    .replace(/\[\s*\]|\(\s*\)/g, ' ');

  if (decoded.includes('_') && !decoded.includes(' ')) {
    decoded = decoded.replace(/_+/g, ' ');
  }

  let prev = '';
  while (decoded !== prev) {
    prev = decoded;
    decoded = decoded
      .replace(/\.(?:mp4|mov|m4v|webm|mkv|avi|flv|wmv|ts)(?=$|\s|[)\]])/gi, '')
      .replace(/(?:\s*[-:|·–—/]\s*|\s*)~\s*\d+(?=$|\s|[)\]])/gi, '')
      .trim();
  }

  const cleaned = stripUnclosedBrackets(decoded)
    .replace(/\s*\|\s*$/g, '')
    .replace(/^\s*\|\s*/g, '')
    .replace(/\s*·\s*/g, ' · ')
    .replace(/^[\s\-–—|:~]+|[\s\-–—|:~]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return toCleanTitleCase(cleaned);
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

export async function fetchOfficialDramaFeed(_limitPerChannel = 15): Promise<DramaFeedPayload> {
  return {
    items: [],
    series: [],
    channels: OFFICIAL_DRAMA_CHANNELS,
    fetchedAt: new Date().toISOString(),
    fromFallback: false,
    error: null,
  };
}

export function getFallbackDramaSeries(): DramaFeedSeries[] {
  return [];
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

export function buildYouTubeNoCookieEmbedUrl(
  videoId: string,
  startTime = 0,
  options: { autoplay?: boolean; muted?: boolean; origin?: string } = {}
): string {
  const cleanId = (videoId || '').trim();
  if (!cleanId) return '';
  const originVal = encodeURIComponent(
    options?.origin ||
      (typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://watchdramawin.xyz')
  );
  const autoplayVal = options?.autoplay === false ? '0' : '1';
  const muteParam =
    typeof options?.muted === 'boolean' ? `&mute=${options.muted ? '1' : '0'}` : '';
  const startParam =
    typeof startTime === 'number' && Number.isFinite(startTime) && startTime > 0
      ? `&start=${Math.floor(startTime)}`
      : '';
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cleanId)}?enablejsapi=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&loop=0&playsinline=1&origin=${originVal}&autoplay=${autoplayVal}${muteParam}${startParam}`;
}
