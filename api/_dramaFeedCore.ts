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

export interface OfficialDramaPlaylist {
  playlistId: string;
  genre: OfficialGenre;
  studio: OfficialDramaChannel['studio'];
  channelId: string;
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
    defaultGenre: 'Thriller',
  },
  {
    channelId: 'UC45ONEZZfMDZCnEhgYmVu-A',
    studio: 'Movie Central',
    defaultGenre: 'Thriller',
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

export const OFFICIAL_PLAYLISTS: readonly OfficialDramaPlaylist[] = [
  {
    playlistId: 'PL6o0uj37FvQ-6RdoVlH2l378Cveii8OhD',
    genre: 'Romance',
    studio: 'FilmRise',
    channelId: 'UC1intqtgqtaUg3jya9s4mEg',
  },
  {
    playlistId: 'PLFvfPyd-XdA2YoVk27zgJqmuz2GWMjnzq',
    genre: 'Horror',
    studio: 'Kings of Horror',
    channelId: 'UCMOB6uDg7e-h8OuCw8dK2_Q',
  },
  {
    playlistId: 'PLQRfwcTh2WHQZeTacynlV_pmkdE74zmyD',
    genre: 'Thriller',
    studio: 'Movie Central',
    channelId: 'UCGbshtvS9t-8CW11W7TooQg',
  },
  {
    playlistId: 'PLTkuaPDx88_jKS_DVHf8TAKcJWuHr7_wY',
    genre: 'Anime',
    studio: 'Anime Series',
    channelId: 'PLTkuaPDx88_jKS_DVHf8TAKcJWuHr7_wY',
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

export function isMembersOnlyTitle(rawTitle: string): boolean {
  const decoded = decodeXmlEntities(rawTitle || '').trim();
  if (!decoded) return false;
  return /\bmembers?[\s-]+only\b|members\s+only/i.test(decoded);
}

export function isDisallowedShortOrTrailerTitle(rawTitle: string, _description?: string): boolean {
  if (isMembersOnlyTitle(rawTitle)) return true;
  const trimmedTitle = decodeXmlEntities(rawTitle || '').trim();
  if (/^(private\s+video|deleted\s+video)$/i.test(trimmedTitle)) return true;
  const lower = trimmedTitle.toLowerCase();
  return /\b(teaser|trailer|promo|sneak\s*peek|behind\s+the\s+scenes|interview|live\s+stream|documentary|how\s+vertical|explained|review|reaction|news|16:9|widescreen|horizontal|landscape|talent|audition|got\s+talent)\b/i.test(
    lower
  );
}

export function inferOfficialGenre(
  title: string,
  defaultGenre: OfficialGenre
): OfficialGenre {
  const lower = title.toLowerCase();
  if (/\b(anime|complete\s+series|english\s+dub|sub\s+complete|isekai|shonen)\b/i.test(lower)) {
    return 'Anime';
  }
  if (
    /\b(vampire|ghost|horror|haunt|curse|demon|killer|murder|monster|nightmare|dark|wicked|damned|mansion|trancers|witch|zombie|blood|slasher)\b/i.test(
      lower
    )
  ) {
    return 'Horror';
  }
  if (/\b(thriller|suspense|mystery|crime|detective|conspiracy|heist|spy|stalker)\b/i.test(lower)) {
    return 'Thriller';
  }
  if (
    /\b(love|romance|bride|wedding|husband|wife|kiss|christmas|royal|best\s*friend|corgi|stuck\s*in\s*love|upside\s*down|crush|fianc[eé]|proposal)\b/i.test(
      lower
    )
  ) {
    return 'Romance';
  }
  if (
    /\b(billionaire|ceo|revenge|divorce|mafia|heir|secret|family|sister|hospital|lights|callar)\b/i.test(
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
  const episodeCount = totalSeconds >= 600 ? 4 : totalSeconds >= 180 ? 2 : 1;
  const partDuration = Math.max(1, Math.floor(totalSeconds / episodeCount));

  const cleanDesc = decodeXmlEntities(spec.description || '')
    .replace(/#\S+/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
  const publishedAt = (spec.publishedAt || '').trim() || new Date().toISOString();
  const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;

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




interface YouTubePlaylistItem {
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    channelId?: string;
    videoOwnerChannelId?: string;
    resourceId?: {
      kind?: string;
      videoId?: string;
    };
  };
  contentDetails?: {
    videoId?: string;
    videoPublishedAt?: string;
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
  if (isMembersOnlyTitle(video.snippet?.title || '')) return false;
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

export async function fetchYouTubePlaylistMovies(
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
  const orderedIds: string[] = [];
  const perPlaylistQueues: string[][] = [];

  let lastApiError: string | null = null;

  await Promise.all(
    OFFICIAL_PLAYLISTS.map(async (pl, plIdx) => {
      const queue: string[] = [];
      perPlaylistQueues[plIdx] = queue;
      let pageToken = '';

      for (let page = 0; page < 2; page += 1) {
        try {
          const playlistUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
          playlistUrl.searchParams.set('part', 'snippet,contentDetails');
          playlistUrl.searchParams.set('playlistId', pl.playlistId);
          playlistUrl.searchParams.set('maxResults', '50');
          if (pageToken) {
            playlistUrl.searchParams.set('pageToken', pageToken);
          }
          playlistUrl.searchParams.set('key', cleanKey);

          const resp = await fetch(playlistUrl.toString(), {
            signal: AbortSignal.timeout(7000),
          });
          if (!resp.ok) {
            const rawErr = await resp.text().catch(() => '');
            lastApiError = extractYouTubeApiErrorMessage(resp.status, rawErr);
            break;
          }
          const json = (await resp.json()) as {
            items?: YouTubePlaylistItem[];
            nextPageToken?: string;
          };

          for (const item of json.items || []) {
            const vid = (
              item.contentDetails?.videoId ||
              item.snippet?.resourceId?.videoId ||
              ''
            ).trim();
            const title = item.snippet?.title || '';
            if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) continue;
            if (isMembersOnlyTitle(title)) continue;
            if (isDisallowedShortOrTrailerTitle(title, item.snippet?.description)) continue;

            if (!candidateMeta.has(vid)) {
              candidateMeta.set(vid, {
                channel: {
                  channelId: item.snippet?.videoOwnerChannelId || pl.channelId,
                  studio: pl.studio,
                  defaultGenre: pl.genre,
                },
                defaultGenre: pl.genre,
              });
              queue.push(vid);
            }
          }

          if (!json.nextPageToken) break;
          pageToken = json.nextPageToken;
        } catch (err) {
          if (!lastApiError) {
            lastApiError = err instanceof Error ? err.message : String(err);
          }
          break;
        }
      }
    })
  );

  // Interleave playlist IDs round-robin across Romance, Horror, Thriller, and Anime
  const maxQueueLen = perPlaylistQueues.reduce((max, q) => Math.max(max, q?.length || 0), 0);
  for (let i = 0; i < maxQueueLen; i += 1) {
    for (const queue of perPlaylistQueues) {
      const vid = queue?.[i];
      if (vid) orderedIds.push(vid);
    }
  }

  if (orderedIds.length === 0) {
    return {
      series: [],
      error: lastApiError || 'YouTube playlistItems.list returned 0 eligible videos. Please verify API key and playlists.',
    };
  }

  const builtByVideoId = new Map<string, DramaFeedSeries>();

  for (let i = 0; i < orderedIds.length; i += 50) {
    const batchIds = orderedIds.slice(i, i + 50);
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

        const rawTitle = video.snippet?.title || '';
        if (isMembersOnlyTitle(rawTitle)) continue;

        const totalSeconds = parseIso8601DurationToSeconds(
          video.contentDetails?.duration || ''
        );
        if (totalSeconds < MIN_FULL_MOVIE_SECONDS) continue;

        const meta = candidateMeta.get(vid);
        const channel = meta?.channel || OFFICIAL_DRAMA_CHANNELS[0];
        const built = sliceMovieIntoFiveMinuteSeries({
          videoId: vid,
          rawTitle,
          totalSeconds,
          channel,
          publishedAt: video.snippet?.publishedAt,
          description: video.snippet?.description,
          genreOverride: meta?.defaultGenre,
        });
        if (built) {
          builtByVideoId.set(vid, built);
        }
      }
    } catch (err) {
      if (!lastApiError) {
        lastApiError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  const seriesList: DramaFeedSeries[] = [];
  const seenSeriesIds = new Set<string>();
  for (const vid of orderedIds) {
    const built = builtByVideoId.get(vid);
    if (!built || seenSeriesIds.has(built.seriesId)) continue;
    seenSeriesIds.add(built.seriesId);
    seriesList.push(built);
  }

  return {
    series: seriesList.slice(0, 80),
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

export const R2_SOVEREIGN_BASE_URL = 'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/';
export const R2_SOVEREIGN_SERIES_ID = 'series-blindfolded-sovereign';
export const R2_SOVEREIGN_EP1_THUMB =
  'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/VEGA_1796138522496.jpg';
export const R2_SOVEREIGN_EP2_THUMB =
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
      embedUrl: `${R2_SOVEREIGN_BASE_URL}Sovereign-ep1.mp4`,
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
      embedUrl: `${R2_SOVEREIGN_BASE_URL}Sovereign-ep2.mp4`,
      description: 'Blindfolded Sovereign — Episode 2 streaming in HD on DramaWin.',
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

export async function fetchOfficialDramaFeed(_limitPerChannel = 15): Promise<DramaFeedPayload> {
  // Read YOUTUBE_API_KEY from Vite client (import.meta.env.VITE_YOUTUBE_API_KEY) or Node/Vercel (process.env.YOUTUBE_API_KEY)
  const apiKey = getResolvedYouTubeApiKey();

  const sovereignSeries = createBlindfoldedSovereignSeries();
  const collectedSeries: DramaFeedSeries[] = [sovereignSeries];
  const seenVideoIds = new Set<string>(sovereignSeries.episodes.map((e) => e.videoId));
  const seenSeriesIds = new Set<string>([sovereignSeries.seriesId]);
  let apiError: string | null = null;

  if (apiKey) {
    const apiResult = await fetchYouTubePlaylistMovies(apiKey);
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

  if (collectedSeries.length <= 1) {
    const fallbacks = getFallbackDramaSeries();
    for (const s of fallbacks) {
      if (!seenSeriesIds.has(s.seriesId)) {
        seenSeriesIds.add(s.seriesId);
        collectedSeries.push(s);
      }
    }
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
    fromFallback: Boolean(apiError),
    error: null,
  };
}

export interface FallbackDramaItemSpec {
  videoId: string;
  title: string;
  studio: OfficialDramaChannel['studio'];
  genre: OfficialGenre;
  tagline: string;
  description: string;
  totalSeconds: number;
}

export const VERIFIED_FALLBACK_DRAMAS: readonly FallbackDramaItemSpec[] = [
  {
    videoId: '0aHWj9k23rE',
    title: 'Shadowed Love',
    studio: 'DramaBox Official' as any,
    genre: 'Romance',
    tagline: 'High Stakes · Hidden Plots · Forbidden Bonds',
    description: 'Shadowed Love Full Movie — A high-stakes vertical romance drama following hidden plots, dangerous rescues, and forbidden passion.',
    totalSeconds: 3600,
  },
  {
    videoId: 'JwD0qzcngAs',
    title: 'All My Love, All for You',
    studio: 'DramaBox Official' as any,
    genre: 'Drama',
    tagline: 'Unexpected Fate · Arranged Vows · True Devotion',
    description: 'All My Love, All for You Full Movie — A dramatic vertical story of arranged marriage, unexpected pregnancy, and unyielding devotion.',
    totalSeconds: 3600,
  },
  {
    videoId: '1fCA0f8BiAM',
    title: 'The Other Side of Love',
    studio: 'DramaBox Official' as any,
    genre: 'Romance',
    tagline: 'Wedding Day Betrayal · Explosive Secrets',
    description: 'The Other Side of Love Full Movie — A wedding day betrayal unravels explosive secrets and a second chance at true romance.',
    totalSeconds: 3600,
  },
  {
    videoId: 'zTWDOXUSVd4',
    title: 'In the Snare of Love',
    studio: 'DramaBox Official' as any,
    genre: 'Drama',
    tagline: 'Web of Lies · Vengeance · Hidden Passion',
    description: 'In the Snare of Love Full Movie — Emotional vertical drama following Cheryl and Sean as they untangle a web of corporate deceit and dark romance.',
    totalSeconds: 3600,
  },
  {
    videoId: 'd2o6w3iD3X8',
    title: 'Open Your Eyes, My Billionaire Husband',
    studio: 'FilmRise',
    genre: 'Drama',
    tagline: 'Hidden Identity · CEO Comeback · True Heiress',
    description: 'Open Your Eyes, My Billionaire Husband Full Movie — Undercover billionaire romance where secrets clash with true destiny.',
    totalSeconds: 3600,
  },
  {
    videoId: 'VDc_dYuap2I',
    title: 'A Billionaire Pretending to Be a Manny',
    studio: 'FilmRise',
    genre: 'Romance',
    tagline: 'Undercover Billionaire · Secret Devotion',
    description: 'A Billionaire Pretending to Be a Manny Full Movie — A wealthy CEO goes undercover as a nanny to win the heart of the woman he loves.',
    totalSeconds: 3600,
  },
  {
    videoId: 'fiZQwiisYOo',
    title: 'Grew Up with a Billionaire, Bound to Love Him',
    studio: 'DramaBox Official' as any,
    genre: 'Romance',
    tagline: 'Childhood Bond · Secret Billionaire · Unbreakable Love',
    description: 'Grew Up with a Billionaire, Bound to Love Him Full Movie — A childhood bond turns into an intense billionaire romance full of emotion.',
    totalSeconds: 3600,
  },
  {
    videoId: 'q63sxvcVDdo',
    title: 'She Rejects a Billion-Dollar Fortune',
    studio: 'DramaBox Official' as any,
    genre: 'Drama',
    tagline: 'Independent Heiress · Courageous Comeback · True Strength',
    description: 'She Rejects a Billion-Dollar Fortune Full Movie — She rejects an inheritance to fight for her mother and reclaim her dignity.',
    totalSeconds: 3600,
  },
] as const;

export function getFallbackDramaSeries(): DramaFeedSeries[] {
  const youtubeFallbacks = VERIFIED_FALLBACK_DRAMAS.map((spec) => {
    const channel: OfficialDramaChannel = {
      channelId: OFFICIAL_DRAMA_CHANNELS[1].channelId,
      studio: spec.studio,
      defaultGenre: spec.genre,
    };
    return sliceMovieIntoFiveMinuteSeries({
      videoId: spec.videoId,
      rawTitle: spec.title,
      totalSeconds: spec.totalSeconds,
      channel,
      publishedAt: '2025-01-01T00:00:00Z',
      description: spec.description,
      genreOverride: spec.genre,
    })!;
  }).filter(Boolean);

  return [createBlindfoldedSovereignSeries(), ...youtubeFallbacks];
}
