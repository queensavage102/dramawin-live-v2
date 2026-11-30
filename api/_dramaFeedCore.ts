// Ensure import.meta.env is safely defined across Vite client and Node.js / Vercel Serverless runtimes
if (typeof import.meta !== 'undefined' && !(import.meta as any).env) {
  (import.meta as any).env = typeof process !== 'undefined' && process.env ? process.env : {};
}

export type OfficialGenre = 'Drama' | 'Romance' | 'Horror' | 'Anime';

export interface OfficialDramaChannel {
  channelId: string;
  studio: 'FilmRise' | 'Maverick Movies' | 'Movie Central' | 'Kings of Horror';
  defaultGenre: OfficialGenre;
}

export const OFFICIAL_DRAMA_CHANNELS: readonly OfficialDramaChannel[] = [
  {
    channelId: 'UC1intqtgqtaUg3jya9s4mEg',
    studio: 'FilmRise',
    defaultGenre: 'Romance',
  },
  {
    channelId: 'UC-DTobFvxA8P35P7RL_c_8Q',
    studio: 'DramaBox Official' as any,
    defaultGenre: 'Drama',
  },
  {
    channelId: 'UCGbshtvS9t-8CW11W7TooQg',
    studio: 'Movie Central',
    defaultGenre: 'Anime',
  },
  {
    channelId: 'UC45ONEZZfMDZCnEhgYmVu-A',
    studio: 'Movie Central',
    defaultGenre: 'Anime',
  },
  {
    channelId: 'UCMOB6uDg7e-h8OuCw8dK2_Q',
    studio: 'Kings of Horror',
    defaultGenre: 'Horror',
  },
  {
    channelId: 'UC7sDT8jZ76VLV1u__krUutA',
    studio: 'Kings of Horror',
    defaultGenre: 'Horror',
  },
  {
    channelId: 'UC2u3R3pjOiPZu4LtTlKkxdw',
    studio: 'Maverick Movies',
    defaultGenre: 'Drama',
  },
  {
    channelId: 'UC8IHAQMuiJdY6ALuhG7iU8Q',
    studio: 'FilmRise',
    defaultGenre: 'Drama',
  },
  {
    channelId: 'UCGBzBkV-MinlBvHBzZawfLQ',
    studio: 'Movie Central',
    defaultGenre: 'Romance',
  },
  {
    channelId: 'UCu0bxC7vG_HKWJ7ijO9QKwg',
    studio: 'Kings of Horror',
    defaultGenre: 'Horror',
  },
] as const;

export const CHAPTER_DURATION_SECONDS = 300;
export const MIN_FULL_MOVIE_SECONDS = 300;
export const MIN_EPISODES_PER_SERIES = 4;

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

export function parseIso8601DurationToSeconds(iso: string): number {
  const clean = (iso || '').trim().toUpperCase();
  const match = clean.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return 0;
  const days = Number.parseInt(match[1] || '0', 10) || 0;
  const hours = Number.parseInt(match[2] || '0', 10) || 0;
  const minutes = Number.parseInt(match[3] || '0', 10) || 0;
  const seconds = Number.parseInt(match[4] || '0', 10) || 0;
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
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

export function cleanRssDramaTitle(rawTitle: string): string {
  const decoded = decodeXmlEntities(rawTitle)
    .replace(/#\S+/g, ' ')
    .replace(
      /\s*\|\s*(FilmRise(?:\s+Movies)?|Maverick\s+Movies|Movie\s+Central|Kings\s+of\s+Horror|ReelShort|DramaBox|ShortMax|FlexTV[\s_]*English|Full\s+Movie(?:\s+in\s+English)?)\b.*$/i,
      ''
    )
    .replace(/^\s*(?:\[?\s*FULL(?:\s+MOVIE|\s+EPISODES?)?\s*\]?\s*[:|\-–]?\s*)/i, '')
    .replace(
      /\s*[\[(]\s*(?:FULL(?:\s+MOVIE|\s+EPISODES?|LENGTH|\s+VERSION)?|FREE\s+MOVIE|HD|4K|ENG\s*SUB|ENGLISH\s*SUB)(?:[^\])\r\n]{0,40})[\])]?/gi,
      ' '
    )
    .replace(/\bFREE\s+FULL\s+MOVIE\b/gi, ' ')
    .replace(/\bFULL\s+(?:DRAMA|HORROR|THRILLER|ROMANCE|ACTION|COMEDY)?\s*MOVIE\b/gi, ' ')
    .replace(/\s*[-–|:]\s*(?:Free\s+Movie|Full\s+Movie|Movie\s+Central|FilmRise|Maverick\s+Movies|Kings\s+of\s+Horror)\s*$/i, '');

  return sanitizeVideoTitle(decoded) || 'Featured Full Drama';
}

export function deriveSeriesTitleFromTitle(cleanTitle: string): string {
  const stripped = cleanTitle
    .replace(/#\S+/g, ' ')
    .replace(/\s*[-–|:,]?\s*\b(?:EP(?:ISODE)?|PART|PT)\.?\s*#?\s*\d{1,3}\b.*$/i, '')
    .replace(/\s*[-–|:,]?\s*\bE\d{1,3}\b.*$/i, '')
    .replace(/\s*\(\s*\d{4}\s*\)\s*$/i, '')
    .replace(/\bFULL\s+(?:MOVIE|EPISODES?|VERSION)\b/gi, ' ');
  return (sanitizeVideoTitle(stripped) || sanitizeVideoTitle(cleanTitle) || cleanTitle).slice(0, 80);
}

export function slugifySeriesId(seriesTitle: string, videoId?: string): string {
  const slug = seriesTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  const suffix = videoId ? `-${videoId.toLowerCase().slice(0, 5)}` : '';
  return `series-${slug || 'movie'}${suffix}`;
}

export function isDisallowedShortOrTrailerTitle(rawTitle: string, description?: string): boolean {
  const lower = decodeXmlEntities(`${rawTitle} ${description || ''}`).toLowerCase();
  return /\b(teaser|trailer|promo|sneak\s*peek|behind\s+the\s+scenes|interview|live\s+stream|documentary|how\s+vertical|explained|review|reaction|news|16:9|widescreen|horizontal|landscape)\b/i.test(
    lower
  );
}

export function inferOfficialGenre(
  title: string,
  defaultGenre: OfficialGenre
): OfficialGenre {
  const lower = title.toLowerCase();
  if (
    /\b(vampire|ghost|horror|haunt|curse|demon|killer|murder|monster|nightmare|dark|wicked|damned|mansion|trancers|witch|zombie|blood|slasher)\b/i.test(
      lower
    )
  ) {
    return 'Horror';
  }
  if (/\b(anime|manga|isekai|chakra|ninja|magic\s*knight)\b/i.test(lower)) {
    return 'Anime';
  }
  if (
    /\b(love|romance|bride|wedding|husband|wife|kiss|christmas|royal|best\s*friend|corgi|stuck\s*in\s*love|upside\s*down|crush|fianc[eé]|proposal)\b/i.test(
      lower
    )
  ) {
    return 'Romance';
  }
  if (
    /\b(billionaire|ceo|revenge|divorce|mafia|heir|secret|mystery|family|sister|hospital|lights|callar|thriller)\b/i.test(
      lower
    )
  ) {
    return 'Drama';
  }
  return defaultGenre;
}

export interface YouTubeEmbedUrlOptions {
  muted?: boolean;
  autoplay?: boolean;
  origin?: string;
}

export function buildYouTubeNoCookieEmbedUrl(
  videoId: string,
  startTime = 0,
  options: YouTubeEmbedUrlOptions = {}
): string {
  const encodedId = encodeURIComponent(videoId);
  const autoplayVal = options.autoplay === false ? '0' : '1';
  const startParam =
    typeof startTime === 'number' && Number.isFinite(startTime) && startTime >= 1
      ? `&start=${Math.floor(startTime)}`
      : '';
  const originVal =
    options.origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://watchdramawin.xyz');
  const muteParam = typeof options.muted === 'boolean' ? `&mute=${options.muted ? '1' : '0'}` : '';

  return `https://www.youtube-nocookie.com/embed/${encodedId}?enablejsapi=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&loop=0&playsinline=1&origin=${encodeURIComponent(originVal)}&autoplay=${autoplayVal}${muteParam}${startParam}`;
}

export interface FullMovieSourceSpec {
  videoId: string;
  rawTitle: string;
  totalSeconds: number;
  channel: OfficialDramaChannel;
  publishedAt?: string;
  description?: string;
  genreOverride?: OfficialGenre;
}

export function sliceMovieIntoFiveMinuteSeries(
  spec: FullMovieSourceSpec
): DramaFeedSeries | null {
  const videoId = (spec.videoId || '').trim();
  const totalSeconds = Math.floor(spec.totalSeconds || 0);
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
  if (!Number.isFinite(totalSeconds) || totalSeconds < MIN_FULL_MOVIE_SECONDS) return null;
  if (isDisallowedShortOrTrailerTitle(spec.rawTitle, spec.description)) return null;

  const cleanTitle = cleanRssDramaTitle(spec.rawTitle);
  const seriesTitle = deriveSeriesTitleFromTitle(cleanTitle);
  const seriesId = slugifySeriesId(seriesTitle, videoId);
  const genre = spec.genreOverride || inferOfficialGenre(seriesTitle, spec.channel.defaultGenre);
  const episodeCount = 4;
  const partDuration = Math.floor(totalSeconds / episodeCount);

  const cleanDesc = decodeXmlEntities(spec.description || '')
    .replace(/#\S+/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
  const publishedAt = (spec.publishedAt || '').trim() || new Date().toISOString();
  const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const episodes: DramaFeedItem[] = [];
  for (let i = 0; i < episodeCount; i += 1) {
    const epNum = i + 1;
    const epLabel = `Part ${epNum}`;
    const startTime = i * partDuration;
    const endTime = i === episodeCount - 1 ? totalSeconds : (i + 1) * partDuration;

    episodes.push({
      id: epNum === 1 ? `yt-${videoId}` : `yt-${videoId}-ep-${epNum}`,
      videoId,
      title: `${seriesTitle} · ${epLabel}`,
      seriesTitle,
      seriesId,
      episodeLabel: epLabel,
      episodeNumber: epNum,
      startTime,
      endTime,
      totalSeconds,
      channelId: spec.channel.channelId,
      studio: spec.channel.studio,
      genre,
      publishedAt,
      thumbnailUrl,
      embedUrl: buildYouTubeNoCookieEmbedUrl(videoId, startTime),
      description:
        cleanDesc ||
        `Watch "${seriesTitle}" (${episodeCount} Parts) from ${spec.channel.studio} in HD inside DramaWin.`,
    });
  }

  return {
    seriesId,
    title: seriesTitle,
    studio: spec.channel.studio,
    genre,
    coverUrl: thumbnailUrl,
    totalDurationSeconds: totalSeconds,
    episodeCount,
    episodes,
  };
}

export function groupItemsIntoSeries(items: DramaFeedItem[]): DramaFeedSeries[] {
  const grouped = new Map<string, DramaFeedSeries>();

  for (const item of items) {
    if (!item || (item.totalSeconds || 0) < MIN_FULL_MOVIE_SECONDS) continue;
    const existing = grouped.get(item.seriesId);
    if (existing) {
      if (!existing.episodes.some((ep) => ep.id === item.id)) {
        existing.episodes.push(item);
        existing.episodeCount = existing.episodes.length;
      }
    } else {
      grouped.set(item.seriesId, {
        seriesId: item.seriesId,
        title: item.seriesTitle,
        studio: item.studio,
        genre: item.genre,
        coverUrl: item.thumbnailUrl,
        totalDurationSeconds: item.totalSeconds,
        episodeCount: 1,
        episodes: [item],
      });
    }
  }

  return Array.from(grouped.values())
    .map((series) => ({
      ...series,
      episodes: [...series.episodes].sort((a, b) => a.episodeNumber - b.episodeNumber),
      episodeCount: series.episodes.length,
    }))
    .filter((series) => series.episodes.length >= MIN_EPISODES_PER_SERIES);
}




const YOUTUBE_API_SEARCH_QUERIES: Array<{
  query: string;
  studio: OfficialDramaChannel['studio'];
  channelId: string;
  defaultGenre: OfficialGenre;
}> = [
  {
    query: 'vertical short drama full episode -documentary -explained -review -trailer -breakdown',
    studio: 'DramaBox Official' as any,
    channelId: OFFICIAL_DRAMA_CHANNELS[1].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'vertical short drama full episode romance -documentary -explained -review -trailer -breakdown',
    studio: 'DramaBox Official' as any,
    channelId: OFFICIAL_DRAMA_CHANNELS[1].channelId,
    defaultGenre: 'Romance',
  },
  {
    query: 'ReelShort vertical drama full episode #shorts -documentary -explained -review -trailer -breakdown',
    studio: 'FilmRise',
    channelId: OFFICIAL_DRAMA_CHANNELS[0].channelId,
    defaultGenre: 'Romance',
  },
  {
    query: 'DramaBox vertical short drama full -documentary -explained -review -trailer -breakdown',
    studio: 'DramaBox Official' as any,
    channelId: OFFICIAL_DRAMA_CHANNELS[1].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'vertical horror short drama full #shorts -documentary -explained -review -trailer -breakdown',
    studio: 'Kings of Horror',
    channelId: OFFICIAL_DRAMA_CHANNELS[3].channelId,
    defaultGenre: 'Horror',
  },
  {
    query: 'vertical anime short drama full episode -documentary -explained -review -trailer -breakdown',
    studio: 'Movie Central',
    channelId: OFFICIAL_DRAMA_CHANNELS[2].channelId,
    defaultGenre: 'Anime',
  },
];

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
  };
}

interface YouTubeVideoDetailItem {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    channelTitle?: string;
    channelId?: string;
  };
  contentDetails?: {
    duration?: string;
    regionRestriction?: {
      allowed?: string[];
      blocked?: string[];
    };
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
  };
}

function hasAnyRegionRestriction(
  contentDetails?: YouTubeVideoDetailItem['contentDetails']
): boolean {
  return Boolean(contentDetails?.regionRestriction);
}

export function isYouTubeVideoItemEmbeddableAndUnrestricted(
  video: YouTubeVideoDetailItem | null | undefined
): boolean {
  if (!video?.id) return false;
  if (video.status?.embeddable !== true) return false;
  if (hasAnyRegionRestriction(video.contentDetails)) return false;
  if (video.status?.privacyStatus && video.status.privacyStatus !== 'public') return false;
  return true;
}

export function extractYouTubeApiErrorMessage(status: number, rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody);
    if (parsed?.error?.message) {
      const code = parsed.error.code || status;
      const statusText = parsed.error.status ? ` [${parsed.error.status}]` : '';
      return `YouTube API Error (${code}${statusText}): ${parsed.error.message}`;
    }
  } catch {
    // Non-JSON response
  }
  const cleanSnippet = rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
  return `YouTube API Error (HTTP ${status}): ${cleanSnippet || 'Request failed'}`;
}

export async function fetchYouTubeDataApiFullMovies(
  apiKey: string
): Promise<{ series: DramaFeedSeries[]; error?: string | null }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      series: [],
      error: 'Missing YOUTUBE_API_KEY or VITE_YOUTUBE_API_KEY in environment variables.',
    };
  }

  const candidateMeta = new Map<
    string,
    { channel: OfficialDramaChannel; defaultGenre: OfficialGenre }
  >();

  let lastApiError: string | null = null;

  await Promise.all(
    YOUTUBE_API_SEARCH_QUERIES.map(async (q) => {
      try {
        const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        searchUrl.searchParams.set('part', 'snippet');
        searchUrl.searchParams.set('type', 'video');
        searchUrl.searchParams.set('videoDuration', 'any');
        searchUrl.searchParams.set('videoEmbeddable', 'true');
        searchUrl.searchParams.set('videoSyndicated', 'true');
        searchUrl.searchParams.set('maxResults', '10');
        searchUrl.searchParams.set('q', q.query);
        searchUrl.searchParams.set('key', cleanKey);

        const resp = await fetch(searchUrl.toString(), {
          signal: AbortSignal.timeout(7000),
        });
        if (!resp.ok) {
          const rawErr = await resp.text().catch(() => '');
          lastApiError = extractYouTubeApiErrorMessage(resp.status, rawErr);
          return;
        }
        const json = (await resp.json()) as { items?: YouTubeSearchItem[] };
        for (const item of json.items || []) {
          const vid = item.id?.videoId?.trim();
          const title = item.snippet?.title || '';
          if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) continue;
          if (isDisallowedShortOrTrailerTitle(title)) continue;
          if (!candidateMeta.has(vid)) {
            candidateMeta.set(vid, {
              channel: {
                channelId: q.channelId,
                studio: q.studio,
                defaultGenre: q.defaultGenre,
              },
              defaultGenre: q.defaultGenre,
            });
          }
        }
      } catch (err) {
        if (!lastApiError) {
          lastApiError = err instanceof Error ? err.message : String(err);
        }
      }
    })
  );

  const ids = Array.from(candidateMeta.keys());
  if (ids.length === 0) {
    return {
      series: [],
      error: lastApiError || 'YouTube API search returned 0 items. Please verify API key permissions and search quota.',
    };
  }

  const seriesList: DramaFeedSeries[] = [];
  const seenSeriesIds = new Set<string>();

  for (let i = 0; i < ids.length; i += 50) {
    const batchIds = ids.slice(i, i + 50);
    try {
      const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      videosUrl.searchParams.set('part', 'contentDetails,snippet,status');
      videosUrl.searchParams.set('id', batchIds.join(','));
      videosUrl.searchParams.set('key', cleanKey);

      const resp = await fetch(videosUrl.toString(), {
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        const rawErr = await resp.text().catch(() => '');
        lastApiError = extractYouTubeApiErrorMessage(resp.status, rawErr);
        continue;
      }
      const json = (await resp.json()) as { items?: YouTubeVideoDetailItem[] };

      for (const video of json.items || []) {
        const vid = video.id?.trim();
        if (!vid) continue;
        if (!isYouTubeVideoItemEmbeddableAndUnrestricted(video)) continue;

        const totalSeconds = parseIso8601DurationToSeconds(
          video.contentDetails?.duration || ''
        );
        if (totalSeconds < MIN_FULL_MOVIE_SECONDS) continue;

        const meta = candidateMeta.get(vid);
        const channel = meta?.channel || OFFICIAL_DRAMA_CHANNELS[0];
        const rawTitle = video.snippet?.title || '';
        const built = sliceMovieIntoFiveMinuteSeries({
          videoId: vid,
          rawTitle,
          totalSeconds,
          channel,
          publishedAt: video.snippet?.publishedAt,
          description: video.snippet?.description,
        });
        if (built && !seenSeriesIds.has(built.seriesId)) {
          seenSeriesIds.add(built.seriesId);
          seriesList.push(built);
        }
      }
    } catch (err) {
      if (!lastApiError) {
        lastApiError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  return {
    series: seriesList.slice(0, 15),
    error: seriesList.length === 0 ? lastApiError : null,
  };
}

export function getResolvedYouTubeApiKey(explicitKey?: string): string {
  return (
    explicitKey ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_YOUTUBE_API_KEY) ||
    (typeof process !== 'undefined' &&
      (process.env?.YOUTUBE_API_KEY || process.env?.VITE_YOUTUBE_API_KEY)) ||
    ''
  ).trim();
}

export async function validateYouTubeVideoIdsViaApi(
  rawIds: string[],
  explicitKey?: string
): Promise<{
  validIds: string[];
  invalidIds: string[];
  checked: boolean;
  error?: string | null;
}> {
  const uniqueIds = Array.from(
    new Set(
      (rawIds || [])
        .map((id) => (id || '').trim())
        .filter((id) => /^[a-zA-Z0-9_-]{11}$/.test(id))
    )
  );
  if (uniqueIds.length === 0) {
    return { validIds: [], invalidIds: [], checked: true, error: null };
  }

  const apiKey = getResolvedYouTubeApiKey(explicitKey);
  if (!apiKey) {
    return {
      validIds: [],
      invalidIds: [],
      checked: false,
      error: 'Missing YOUTUBE_API_KEY or VITE_YOUTUBE_API_KEY.',
    };
  }

  const validIds: string[] = [];
  const invalidIds: string[] = [];
  let anyBatchSucceeded = false;
  let lastError: string | null = null;

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const batchIds = uniqueIds.slice(i, i + 50);
    try {
      const videosUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      videosUrl.searchParams.set('part', 'status,contentDetails');
      videosUrl.searchParams.set('id', batchIds.join(','));
      videosUrl.searchParams.set('key', apiKey);

      const resp = await fetch(videosUrl.toString(), {
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        const rawErr = await resp.text().catch(() => '');
        lastError = extractYouTubeApiErrorMessage(resp.status, rawErr);
        continue;
      }

      anyBatchSucceeded = true;
      const json = (await resp.json()) as { items?: YouTubeVideoDetailItem[] };
      const byId = new Map<string, YouTubeVideoDetailItem>();
      for (const item of json.items || []) {
        if (item.id) byId.set(item.id.trim(), item);
      }

      for (const id of batchIds) {
        const video = byId.get(id);
        if (video && isYouTubeVideoItemEmbeddableAndUnrestricted(video)) {
          validIds.push(id);
        } else {
          invalidIds.push(id);
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    validIds,
    invalidIds,
    checked: anyBatchSucceeded,
    error: anyBatchSucceeded ? null : lastError,
  };
}

export async function fetchOfficialDramaFeed(_limitPerChannel = 15): Promise<DramaFeedPayload> {
  // Read YOUTUBE_API_KEY from Vite client (import.meta.env.VITE_YOUTUBE_API_KEY) or Node/Vercel (process.env.YOUTUBE_API_KEY)
  const apiKey = getResolvedYouTubeApiKey();

  const collectedSeries: DramaFeedSeries[] = [];
  const seenVideoIds = new Set<string>();
  const seenSeriesIds = new Set<string>();
  let apiError: string | null = null;

  if (apiKey) {
    const apiResult = await fetchYouTubeDataApiFullMovies(apiKey);
    apiError = apiResult.error || null;
    for (const s of apiResult.series) {
      const vid = s.episodes[0]?.videoId;
      if (!vid || seenVideoIds.has(vid) || seenSeriesIds.has(s.seriesId)) continue;
      seenVideoIds.add(vid);
      seenSeriesIds.add(s.seriesId);
      collectedSeries.push(s);
    }
  } else {
    apiError = 'Missing YOUTUBE_API_KEY or VITE_YOUTUBE_API_KEY in environment variables.';
  }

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
    error: collectedSeries.length === 0 ? apiError : null,
  };
}
