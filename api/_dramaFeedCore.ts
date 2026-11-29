export type OfficialGenre = 'Drama' | 'Romance' | 'Horror' | 'Anime';

export interface OfficialDramaChannel {
  channelId: string;
  studio: 'FilmRise' | 'Maverick Movies' | 'Movie Central' | 'Kings of Horror';
  defaultGenre: OfficialGenre;
}

export const OFFICIAL_DRAMA_CHANNELS: readonly OfficialDramaChannel[] = [
  {
    channelId: 'UC8IHAQMuiJdY6ALuhG7iU8Q',
    studio: 'FilmRise',
    defaultGenre: 'Drama',
  },
  {
    channelId: 'UC2u3R3pjOiPZu4LtTlKkxdw',
    studio: 'Maverick Movies',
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
export const MIN_FULL_MOVIE_SECONDS = 1200;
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

export function cleanRssDramaTitle(rawTitle: string): string {
  const decoded = decodeXmlEntities(rawTitle)
    .replace(/#\S+/g, ' ')
    .replace(
      /\s*\|\s*(FilmRise(?:\s+Movies)?|Maverick\s+Movies|Movie\s+Central|Kings\s+of\s+Horror|ReelShort|DramaBox|ShortMax|FlexTV[\s_]*English|Full\s+Movie(?:\s+in\s+English)?)\b.*$/i,
      ''
    )
    .replace(/^\s*(?:\[?\s*FULL(?:\s+MOVIE|\s+EPISODES?)?\s*\]?\s*[:|\-–]?\s*)/i, '')
    .replace(
      /\s*[\[(]\s*(?:FULL(?:\s+MOVIE|\s+EPISODES?|LENGTH)?|FREE\s+MOVIE|HD|4K|ENG\s*SUB|ENGLISH\s*SUB)\s*[\])]\s*/gi,
      ' '
    )
    .replace(/\bFREE\s+FULL\s+MOVIE\b/gi, ' ')
    .replace(/\bFULL\s+(?:DRAMA|HORROR|THRILLER|ROMANCE|ACTION|COMEDY)?\s*MOVIE\b/gi, ' ')
    .replace(/\s*[-–|:]\s*(?:Free\s+Movie|Full\s+Movie|Movie\s+Central|FilmRise|Maverick\s+Movies|Kings\s+of\s+Horror)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return decoded || 'Featured Full Drama';
}

export function deriveSeriesTitleFromTitle(cleanTitle: string): string {
  const stripped = cleanTitle
    .replace(/#\S+/g, ' ')
    .replace(/\s*[-–|:,]?\s*\b(?:EP(?:ISODE)?|PART|PT)\.?\s*#?\s*\d{1,3}\b.*$/i, '')
    .replace(/\s*[-–|:,]?\s*\bE\d{1,3}\b.*$/i, '')
    .replace(/\s*\(\s*\d{4}\s*\)\s*$/i, '')
    .replace(/\bFULL\s+(?:MOVIE|EPISODES?|VERSION)\b/gi, ' ')
    .replace(/^[\s\-–|:]+|[\s\-–|:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (stripped || cleanTitle).slice(0, 80);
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

export function isDisallowedShortOrTrailerTitle(rawTitle: string): boolean {
  const lower = decodeXmlEntities(rawTitle).toLowerCase();
  return /\b(short|shorts|teaser|trailer|promo|sneak\s*peek|clip|highlight|behind\s+the\s+scenes|interview|live\s+stream)\b/i.test(
    lower
  ) || /#shorts\b/i.test(lower);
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

export function buildYouTubeNoCookieEmbedUrl(videoId: string, startTime = 0): string {
  const startParam =
    typeof startTime === 'number' && Number.isFinite(startTime) && startTime >= 1
      ? `&start=${Math.floor(startTime)}`
      : '';
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    videoId
  )}?autoplay=1&playsinline=1&rel=0&modestbranding=1&controls=0&iv_load_policy=3&enablejsapi=1${startParam}`;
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
  if (isDisallowedShortOrTrailerTitle(spec.rawTitle)) return null;

  const cleanTitle = cleanRssDramaTitle(spec.rawTitle);
  const seriesTitle = deriveSeriesTitleFromTitle(cleanTitle);
  const seriesId = slugifySeriesId(seriesTitle, videoId);
  const genre = spec.genreOverride || inferOfficialGenre(seriesTitle, spec.channel.defaultGenre);
  const episodeCount = Math.ceil(totalSeconds / CHAPTER_DURATION_SECONDS);
  if (episodeCount < MIN_EPISODES_PER_SERIES) return null;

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
    const epLabel = `Ep ${epNum}`;
    const startTime = i * CHAPTER_DURATION_SECONDS;
    const endTime = Math.min(totalSeconds, (i + 1) * CHAPTER_DURATION_SECONDS);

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
        `Watch "${seriesTitle}" (${episodeCount} Episodes · 5m Chapters) from ${spec.channel.studio} in HD inside DramaWin.`,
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

// Live-verified embeddable full-length (>= 20m / 1200s) YouTube movies
export const VERIFIED_FULL_MOVIE_FALLBACK_SPECS: Array<{
  videoId: string;
  rawTitle: string;
  totalSeconds: number;
  channelIndex: number;
  genreOverride?: OfficialGenre;
  description?: string;
}> = [
  {
    videoId: 'qZbf1yDVX8I',
    rawTitle: "My Best Friend's Christmas",
    totalSeconds: 5435,
    channelIndex: 0,
    genreOverride: 'Romance',
    description:
      'When Ashley returns home for the holidays, she teams up with her childhood best friend to save the family bakery—only to find sparks flying.',
  },
  {
    videoId: '5wk_r_sOSis',
    rawTitle: 'A Very Corgi Christmas',
    totalSeconds: 5420,
    channelIndex: 0,
    genreOverride: 'Romance',
    description:
      'A single mom and a charming busybody cross paths over an adorable lost corgi just before Christmas Eve.',
  },
  {
    videoId: 'c45TWzwITKM',
    rawTitle: 'Christmas Lights',
    totalSeconds: 4227,
    channelIndex: 0,
    genreOverride: 'Drama',
    description:
      'Two estranged sisters reunite in their hometown and uncover long-buried family secrets while fighting to keep their estate.',
  },
  {
    videoId: 'difxuFbSbRA',
    rawTitle: 'Upside Down',
    totalSeconds: 6489,
    channelIndex: 0,
    genreOverride: 'Romance',
    description:
      'In an extraordinary universe of twin worlds with opposite gravity, two lovers defy every law to reunite across the divide.',
  },
  {
    videoId: 'fSWQRS3nty4',
    rawTitle: 'Morvern Callar',
    totalSeconds: 5862,
    channelIndex: 0,
    genreOverride: 'Drama',
    description:
      'After a sudden tragedy leaves her with an unpublished manuscript, a quiet young woman reinvents her life overnight.',
  },
  {
    videoId: 'H9Yjuul5GIU',
    rawTitle: 'Stuck In Love',
    totalSeconds: 5825,
    channelIndex: 0,
    genreOverride: 'Romance',
    description:
      'An acclaimed novelist and his two grown children navigate heartbreak, first love, and second chances over one unforgettable year.',
  },
  {
    videoId: 'IV1no2B0g5I',
    rawTitle: 'Trancers',
    totalSeconds: 4614,
    channelIndex: 0,
    genreOverride: 'Horror',
    description:
      'A relentless hunter travels back from the future to stop a sinister psychic cult before they rewrite history.',
  },
  {
    videoId: 'X41y8Sb78Ao',
    rawTitle: 'Murder At The Mansion',
    totalSeconds: 5333,
    channelIndex: 0,
    genreOverride: 'Horror',
    description:
      'An innocent dinner invitation turns deadly when guests are trapped inside a remote mansion with a killer among them.',
  },
  {
    videoId: 'bKuQO2Gp5Ls',
    rawTitle: '7th Secret',
    totalSeconds: 4553,
    channelIndex: 2,
    genreOverride: 'Drama',
    description:
      'A brilliant investigator untangles a deadly web of betrayal after an elite heiress vanishes without a trace.',
  },
  {
    videoId: 'y3CRl-htrN4',
    rawTitle: 'A Royal Christmas on Ice',
    totalSeconds: 4904,
    channelIndex: 2,
    genreOverride: 'Romance',
    description:
      'Seeking escape from royal obligations, a prince incognito falls for a former ice skating champion in a quiet winter town.',
  },
  {
    videoId: 'xFV4uAQ-6rQ',
    rawTitle: 'A Christmas Mystery',
    totalSeconds: 5355,
    channelIndex: 2,
    genreOverride: 'Drama',
    description:
      'When a priceless heirloom vanishes days before the gala, a determined daughter races to clear her father’s name.',
  },
  {
    videoId: 'ZvgrkASj00s',
    rawTitle: 'Requiem for the Damned',
    totalSeconds: 5126,
    channelIndex: 3,
    genreOverride: 'Horror',
    description:
      'A haunted musician discovers an ancient score that awakens dark forces inside a secluded estate.',
  },
  {
    videoId: 'JZEdQr49CCo',
    rawTitle: 'The Wicked Hour',
    totalSeconds: 2441,
    channelIndex: 3,
    genreOverride: 'Horror',
    description:
      'When the clock strikes midnight, three friends trapped inside an abandoned archive face terrifying truths.',
  },
];

export function getVerifiedFallbackDramaFeed(): DramaFeedPayload {
  const seriesList: DramaFeedSeries[] = [];
  const items: DramaFeedItem[] = [];

  for (const spec of VERIFIED_FULL_MOVIE_FALLBACK_SPECS) {
    const channel = OFFICIAL_DRAMA_CHANNELS[spec.channelIndex] || OFFICIAL_DRAMA_CHANNELS[0];
    const builtSeries = sliceMovieIntoFiveMinuteSeries({
      videoId: spec.videoId,
      rawTitle: spec.rawTitle,
      totalSeconds: spec.totalSeconds,
      channel,
      genreOverride: spec.genreOverride,
      description: spec.description,
    });
    if (builtSeries) {
      seriesList.push(builtSeries);
      items.push(...builtSeries.episodes);
    }
  }

  return {
    items,
    series: seriesList,
    channels: OFFICIAL_DRAMA_CHANNELS,
    fetchedAt: new Date().toISOString(),
    fromFallback: true,
  };
}

interface RawRssCandidate {
  videoId: string;
  rawTitle: string;
  publishedAt: string;
  description: string;
  channel: OfficialDramaChannel;
}

export function parseRawRssCandidates(
  xmlText: string,
  channel: OfficialDramaChannel
): RawRssCandidate[] {
  const entries: RawRssCandidate[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const videoIdMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const publishedMatch = block.match(/<published>([^<]+)<\/published>/i);
    const descMatch = block.match(/<media:description>([\s\S]*?)<\/media:description>/i);

    const videoId = videoIdMatch?.[1]?.trim() || '';
    const rawTitle = titleMatch?.[1]?.trim() || '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId) || !rawTitle) continue;
    if (isDisallowedShortOrTrailerTitle(rawTitle)) continue;

    entries.push({
      videoId,
      rawTitle,
      publishedAt: publishedMatch?.[1]?.trim() || new Date().toISOString(),
      description: descMatch?.[1] || '',
      channel,
    });
  }

  return entries;
}

async function probeWatchPageDurationAndEmbeddability(
  videoId: string
): Promise<{ totalSeconds: number; embeddable: boolean }> {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) {
      return { totalSeconds: 0, embeddable: false };
    }
    const html = await res.text();
    const blockedEmbed = /"playableInEmbed"\s*:\s*false/i.test(html);
    if (blockedEmbed) {
      return { totalSeconds: 0, embeddable: false };
    }

    let totalSeconds = 0;
    const lenMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
    if (lenMatch?.[1]) {
      totalSeconds = Number.parseInt(lenMatch[1], 10) || 0;
    } else {
      const approxMatch = html.match(/"approxDurationMs"\s*:\s*"(\d+)"/);
      if (approxMatch?.[1]) {
        totalSeconds = Math.floor((Number.parseInt(approxMatch[1], 10) || 0) / 1000);
      } else {
        const metaDur = html.match(/itemprop="duration"\s+content="(PT[^"]+)"/i);
        if (metaDur?.[1]) {
          totalSeconds = parseIso8601DurationToSeconds(metaDur[1]);
        }
      }
    }

    return {
      totalSeconds,
      embeddable: totalSeconds >= MIN_FULL_MOVIE_SECONDS,
    };
  } catch {
    return { totalSeconds: 0, embeddable: false };
  }
}

const YOUTUBE_API_SEARCH_QUERIES: Array<{
  query: string;
  studio: OfficialDramaChannel['studio'];
  channelId: string;
  defaultGenre: OfficialGenre;
}> = [
  {
    query: 'FilmRise full movie',
    studio: 'FilmRise',
    channelId: OFFICIAL_DRAMA_CHANNELS[0].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'Maverick Movies full',
    studio: 'Maverick Movies',
    channelId: OFFICIAL_DRAMA_CHANNELS[1].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'full drama movie',
    studio: 'Movie Central',
    channelId: OFFICIAL_DRAMA_CHANNELS[2].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'full thriller movie',
    studio: 'Movie Central',
    channelId: OFFICIAL_DRAMA_CHANNELS[2].channelId,
    defaultGenre: 'Drama',
  },
  {
    query: 'full horror movie',
    studio: 'Kings of Horror',
    channelId: OFFICIAL_DRAMA_CHANNELS[3].channelId,
    defaultGenre: 'Horror',
  },
  {
    query: 'ReelShort full movie',
    studio: 'Movie Central',
    channelId: OFFICIAL_DRAMA_CHANNELS[2].channelId,
    defaultGenre: 'Romance',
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
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
  };
}

async function fetchYouTubeDataApiFullMovies(
  apiKey: string
): Promise<DramaFeedSeries[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return [];

  const candidateMeta = new Map<
    string,
    { channel: OfficialDramaChannel; defaultGenre: OfficialGenre }
  >();

  await Promise.all(
    YOUTUBE_API_SEARCH_QUERIES.map(async (q) => {
      try {
        const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
        searchUrl.searchParams.set('part', 'snippet');
        searchUrl.searchParams.set('type', 'video');
        searchUrl.searchParams.set('videoDuration', 'long');
        searchUrl.searchParams.set('videoEmbeddable', 'true');
        searchUrl.searchParams.set('maxResults', '10');
        searchUrl.searchParams.set('q', q.query);
        searchUrl.searchParams.set('key', cleanKey);

        const resp = await fetch(searchUrl.toString(), {
          signal: AbortSignal.timeout(7000),
        });
        if (!resp.ok) return;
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
      } catch {
        // Ignore single query failure
      }
    })
  );

  const ids = Array.from(candidateMeta.keys());
  if (ids.length === 0) return [];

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
      if (!resp.ok) continue;
      const json = (await resp.json()) as { items?: YouTubeVideoDetailItem[] };

      for (const video of json.items || []) {
        const vid = video.id?.trim();
        if (!vid) continue;
        if (video.status?.embeddable === false) continue;
        if (video.status?.privacyStatus && video.status.privacyStatus !== 'public') continue;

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
    } catch {
      // Ignore single batch failure
    }
  }

  return seriesList;
}

export async function fetchOfficialDramaFeed(limitPerChannel = 15): Promise<DramaFeedPayload> {
  const apiKey =
    (typeof process !== 'undefined' && process.env?.YOUTUBE_API_KEY) || '';

  const collectedSeries: DramaFeedSeries[] = [];
  const seenVideoIds = new Set<string>();
  const seenSeriesIds = new Set<string>();

  if (apiKey.trim()) {
    const apiSeries = await fetchYouTubeDataApiFullMovies(apiKey);
    for (const s of apiSeries) {
      const vid = s.episodes[0]?.videoId;
      if (!vid || seenVideoIds.has(vid) || seenSeriesIds.has(s.seriesId)) continue;
      seenVideoIds.add(vid);
      seenSeriesIds.add(s.seriesId);
      collectedSeries.push(s);
    }
  }

  if (collectedSeries.length < 10) {
    const rssBuckets = await Promise.all(
      OFFICIAL_DRAMA_CHANNELS.map(async (channel) => {
        try {
          const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
            channel.channelId
          )}`;
          const response = await fetch(rssUrl, {
            signal: AbortSignal.timeout(6500),
            headers: {
              Accept: 'application/atom+xml, application/xml, text/xml',
              'User-Agent': 'DramaWinFeedSync/2.0',
            },
          });
          if (!response.ok) return [] as RawRssCandidate[];
          const xml = await response.text();
          return parseRawRssCandidates(xml, channel).slice(0, limitPerChannel);
        } catch {
          return [] as RawRssCandidate[];
        }
      })
    );

    const interleavedCandidates: RawRssCandidate[] = [];
    const seenCandidateIds = new Set<string>(seenVideoIds);
    const maxLen = Math.max(0, ...rssBuckets.map((b) => b.length));

    for (let i = 0; i < maxLen; i += 1) {
      for (const bucket of rssBuckets) {
        const candidate = bucket[i];
        if (candidate && !seenCandidateIds.has(candidate.videoId)) {
          seenCandidateIds.add(candidate.videoId);
          interleavedCandidates.push(candidate);
        }
      }
    }

    // Probe RSS candidates concurrently (capped at 20) to verify embeddable full movies >= 1200s
    const probedResults = await Promise.all(
      interleavedCandidates.slice(0, 20).map(async (candidate) => {
        const probe = await probeWatchPageDurationAndEmbeddability(candidate.videoId);
        if (!probe.embeddable || probe.totalSeconds < MIN_FULL_MOVIE_SECONDS) {
          return null;
        }
        return sliceMovieIntoFiveMinuteSeries({
          videoId: candidate.videoId,
          rawTitle: candidate.rawTitle,
          totalSeconds: probe.totalSeconds,
          channel: candidate.channel,
          publishedAt: candidate.publishedAt,
          description: candidate.description,
        });
      })
    );

    for (const s of probedResults) {
      if (!s) continue;
      const vid = s.episodes[0]?.videoId;
      if (!vid || seenVideoIds.has(vid) || seenSeriesIds.has(s.seriesId)) continue;
      seenVideoIds.add(vid);
      seenSeriesIds.add(s.seriesId);
      collectedSeries.push(s);
    }
  }

  // Merge live-verified embeddable full-length fallback movies (>= 1200s) so catalog always stays rich
  for (const spec of VERIFIED_FULL_MOVIE_FALLBACK_SPECS) {
    if (seenVideoIds.has(spec.videoId)) continue;
    const channel = OFFICIAL_DRAMA_CHANNELS[spec.channelIndex] || OFFICIAL_DRAMA_CHANNELS[0];
    const built = sliceMovieIntoFiveMinuteSeries({
      videoId: spec.videoId,
      rawTitle: spec.rawTitle,
      totalSeconds: spec.totalSeconds,
      channel,
      genreOverride: spec.genreOverride,
      description: spec.description,
    });
    if (built && !seenSeriesIds.has(built.seriesId)) {
      seenVideoIds.add(spec.videoId);
      seenSeriesIds.add(built.seriesId);
      collectedSeries.push(built);
    }
  }

  const allItems: DramaFeedItem[] = [];
  for (const series of collectedSeries) {
    allItems.push(...series.episodes);
  }

  if (collectedSeries.length === 0) {
    return getVerifiedFallbackDramaFeed();
  }

  return {
    items: allItems,
    series: collectedSeries,
    channels: OFFICIAL_DRAMA_CHANNELS,
    fetchedAt: new Date().toISOString(),
    fromFallback: false,
  };
}
