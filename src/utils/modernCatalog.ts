import alphaVirginCover from '../assets/images/poster_alpha_virgin_1795442047670.jpg';
import americanTenantCover from '../assets/images/poster_american_tenant_1795442046536.jpg';
import crimsonEclipseCover from '../assets/images/poster_anime_crimson_eclipse_1795639197066.jpg';
import cyberValkyrieCover from '../assets/images/poster_anime_cyber_valkyrie_1795639197869.jpg';
import sakuraVowCover from '../assets/images/poster_anime_sakura_vow_1795639197824.jpg';
import shadowAcademyCover from '../assets/images/poster_anime_shadow_academy_1795639197998.jpg';
import chainedSatanCover from '../assets/images/poster_chained_satan_1795442046842.jpg';
import dragonEarCover from '../assets/images/poster_dragon_ear_1795442047366.jpg';
import forbiddenVampireCover from '../assets/images/poster_forbidden_vampire_1795442047332.jpg';
import fourHusbandsCover from '../assets/images/poster_four_husbands_1795442046615.jpg';
import midnightMirrorCover from '../assets/images/poster_horror_midnight_mirror_1795639196045.jpg';
import whisperingWardCover from '../assets/images/poster_horror_whispering_ward_1795639197079.jpg';
import taintedDesireCover from '../assets/images/poster_tainted_desire_1795442046704.jpg';
import wrongCrownCover from '../assets/images/poster_wrong_crown_1795442047677.jpg';
import goldenAlibiCover from '../assets/images/drama_golden_alibi_1794573506492.jpg';
import obsidianHeirCover from '../assets/images/drama_obsidian_heir_1794573505731.jpg';
import silentDynastyCover from '../assets/images/drama_silent_dynasty_1794573508735.jpg';
import velvetCrownCover from '../assets/images/drama_velvet_crown_1794573505264.jpg';
import {
  DramaFeedItem,
  DramaFeedPayload,
  DramaFeedSeries,
  R2_SOVEREIGN_BASE_URL,
  R2_SOVEREIGN_EP1_THUMB,
  R2_SOVEREIGN_SERIES_ID,
  buildYouTubeNoCookieEmbedUrl,
  createBlindfoldedSovereignSeries,
  fetchOfficialDramaFeed,
  formatEpisodeDisplayTitle,
  getFallbackDramaSeries,
  groupItemsIntoSeries,
  isMembersOnlyTitle,
  sanitizeVideoTitle,
} from '../../api/_dramaFeedCore';

export { formatEpisodeDisplayTitle, sanitizeVideoTitle };
import {
  COIN_POT_BASE_REWARD,
  DEFAULT_SPONSOR_URL,
  extractYouTubeId,
  isDirectVideoStreamUrl,
} from '../constants';
import { DramaEpisode } from '../types';

export const MODERN_GENRES = [
  'All',
  'Romance',
  'Horror',
  'Thriller',
  'Drama',
  'Anime',
] as const;

export type ModernGenre = (typeof MODERN_GENRES)[number];

export const PREVIEW_FREE_SECONDS = 300;
export const FULL_EPISODE_UNLOCK_COINS = 500;

export interface ModernShowItem {
  id: string;
  title: string;
  genre: Exclude<ModernGenre, 'All'>;
  studio?: string;
  episodesLabel: string;
  tagline: string;
  description: string;
  coverUrl: string;
  youtubeId: string;
  videoUrl: string;
  publishedAt?: string;
  seriesId?: string;
  totalDurationSeconds?: number;
  episodes?: DramaEpisode[];
}

export const SPLASH_MODERN_POSTERS: readonly string[] = [
  taintedDesireCover,
  americanTenantCover,
  midnightMirrorCover,
  crimsonEclipseCover,
  alphaVirginCover,
  whisperingWardCover,
  cyberValkyrieCover,
  fourHusbandsCover,
  wrongCrownCover,
  sakuraVowCover,
  forbiddenVampireCover,
  dragonEarCover,
  shadowAcademyCover,
  chainedSatanCover,
  velvetCrownCover,
  goldenAlibiCover,
  obsidianHeirCover,
  silentDynastyCover,
];

const NON_ENGLISH_SCRIPT_REGEX =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f]/;
const NON_ENGLISH_TAG_REGEX =
  /\b(raw|no\s*sub|unsubbed|vostfr|sub\s*espa[nñ]ol|espa[nñ]ol|castellano|indo\s*sub|sub\s*indo|leg\s*pt|dublado|vf|fran[cç]ais|deutsch|italiano|chinese|mandarin|cantonese|tagalog|hindi|urdu|tamil|telugu|viet|khmer|bahasa|pinoy|sub\s*chi|chi\s*sub|eng\s*sub\s*raw)\b/i;

export function isEnglishCatalogTitle(title?: string, genre?: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  if (NON_ENGLISH_TAG_REGEX.test(clean)) return false;
  if (genre && genre.toLowerCase() === 'anime' && /[a-zA-Z]{2,}/.test(clean)) {
    return true;
  }
  if (NON_ENGLISH_SCRIPT_REGEX.test(clean)) return false;
  return true;
}

const FEED_SESSION_STORAGE_KEY = 'drama_validated_v9';
const INVALID_YT_IDS_STORAGE_KEY = 'drama_invalid_yt_ids_v5';
const INVALID_YT_EVENT_NAME = 'dramawin:invalid-youtube-video';
const LEGACY_FEED_CACHE_KEYS = [
  'dramawin_official_yt_rss_v1',
  'dramawin_official_yt_rss_v2_chapters',
  'drama_catalog_v2',
  'drama_catalog_clean_v3',
  'drama_clean_v4',
  'drama_validated_v5',
  'drama_validated_v6',
  'drama_validated_v7',
  'drama_validated_v8',
] as const;
const FEED_CLIENT_TTL_MS = 15 * 60 * 1000;

let cachedOfficialShows: ModernShowItem[] | null = null;
let cachedAtMs = 0;
let inFlightFeedPromise: Promise<ModernShowItem[]> | null = null;
let cachedR2Show: ModernShowItem | null = null;
let inFlightR2Promise: Promise<ModernShowItem> | null = null;
let memoryInvalidYouTubeIds = new Set<string>();

function resolveCleanYouTubeId(rawIdOrUrl?: string | null): string | null {
  const clean = (rawIdOrUrl || '').trim();
  if (!clean) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  return extractYouTubeId(clean);
}

export function loadInvalidYouTubeIds(): Set<string> {
  const combined = new Set<string>(memoryInvalidYouTubeIds);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(INVALID_YT_IDS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(item.trim())) {
              combined.add(item.trim());
            }
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  memoryInvalidYouTubeIds = combined;
  return combined;
}

export function isYouTubeVideoMarkedInvalid(rawIdOrUrl?: string | null): boolean {
  const id = resolveCleanYouTubeId(rawIdOrUrl);
  if (!id) return false;
  return loadInvalidYouTubeIds().has(id);
}

export function markYouTubeVideoInvalid(rawIdOrUrl?: string | null): string | null {
  const id = resolveCleanYouTubeId(rawIdOrUrl);
  if (!id) return null;
  const set = loadInvalidYouTubeIds();
  const alreadyInvalid = set.has(id);
  set.add(id);
  memoryInvalidYouTubeIds = set;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        INVALID_YT_IDS_STORAGE_KEY,
        JSON.stringify(Array.from(set).slice(-300))
      );
    } catch {
      // Ignore storage errors
    }
  }

  if (cachedOfficialShows) {
    cachedOfficialShows = cachedOfficialShows.filter(
      (show) => show.youtubeId !== id && extractYouTubeId(show.videoUrl) !== id
    );
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(
          FEED_SESSION_STORAGE_KEY,
          JSON.stringify({ savedAt: cachedAtMs || Date.now(), shows: cachedOfficialShows })
        );
      } catch {
        // Ignore storage errors
      }
    }
  }

  if (!alreadyInvalid && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(INVALID_YT_EVENT_NAME, { detail: { videoId: id } }));
    } catch {
      // Ignore custom event errors
    }
  }

  return id;
}

export function subscribeInvalidYouTubeVideos(
  callback: (videoId: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ videoId?: string }>;
    const videoId = customEvent.detail?.videoId;
    if (videoId) {
      callback(videoId);
    }
  };
  window.addEventListener(INVALID_YT_EVENT_NAME, handler);
  return () => window.removeEventListener(INVALID_YT_EVENT_NAME, handler);
}

function purgeLegacyDramaFeedCaches(): void {
  if (typeof window === 'undefined') return;
  for (const key of LEGACY_FEED_CACHE_KEYS) {
    try {
      window.sessionStorage?.removeItem(key);
    } catch {
      // Ignore
    }
    try {
      window.localStorage?.removeItem(key);
    } catch {
      // Ignore
    }
  }
}

function formatChapterStartClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function mapFeedEpisodeToDramaEpisode(
  ep: DramaFeedItem,
  series: DramaFeedSeries,
  indexInSeries: number
): DramaEpisode {
  const rawEmbedUrl = (ep.embedUrl || '').trim();
  const isDirectVideo = isDirectVideoStreamUrl(rawEmbedUrl);
  const cleanBaseEmbed = isDirectVideo
    ? rawEmbedUrl
    : buildYouTubeNoCookieEmbedUrl(ep.videoId, 0);
  const startTime = isDirectVideo
    ? 0
    : typeof ep.startTime === 'number' && Number.isFinite(ep.startTime) && ep.startTime > 0
      ? Math.floor(ep.startTime)
      : indexInSeries * PREVIEW_FREE_SECONDS;
  const totalDurationSeconds =
    typeof ep.totalSeconds === 'number' && Number.isFinite(ep.totalSeconds) && ep.totalSeconds > 0
      ? Math.floor(ep.totalSeconds)
      : typeof series.totalDurationSeconds === 'number' && series.totalDurationSeconds > 0
        ? Math.floor(series.totalDurationSeconds)
        : undefined;
  const endTime = isDirectVideo
    ? undefined
    : typeof ep.endTime === 'number' && Number.isFinite(ep.endTime) && ep.endTime > startTime
      ? Math.floor(ep.endTime)
      : totalDurationSeconds
        ? Math.min(totalDurationSeconds, startTime + PREVIEW_FREE_SECONDS)
        : startTime + PREVIEW_FREE_SECONDS;
  const sortOrder =
    typeof ep.episodeNumber === 'number' && Number.isFinite(ep.episodeNumber) && ep.episodeNumber > 0
      ? Math.floor(ep.episodeNumber)
      : indexInSeries + 1;
  const epLabel = sanitizeVideoTitle(ep.episodeLabel || '') || `Ep ${sortOrder}`;
  const cleanSeriesTitle = sanitizeVideoTitle(series.title || '') || 'Featured Drama';
  const cleanEpTitle = sanitizeVideoTitle(ep.title || '') || `${cleanSeriesTitle} · ${epLabel}`;
  const sliceMins =
    typeof endTime === 'number' && endTime > startTime
      ? Math.max(1, Math.ceil((endTime - startTime) / 60))
      : 0;
  const durationLabel = isDirectVideo
    ? 'Full Episode · HD'
    : `${formatChapterStartClock(startTime)} – ${formatChapterStartClock(endTime || startTime + PREVIEW_FREE_SECONDS)} · ${sliceMins}m`;

  return {
    id: ep.id,
    title: cleanEpTitle,
    series: cleanSeriesTitle,
    seriesId: series.seriesId,
    category: series.genre,
    episodeLabel: epLabel,
    duration: durationLabel,
    rewardCoins: COIN_POT_BASE_REWARD,
    coverImage: ep.thumbnailUrl || series.coverUrl,
    posterUrl: ep.thumbnailUrl || series.coverUrl,
    thumbnailUrl: ep.thumbnailUrl || series.coverUrl,
    synopsis: ep.description,
    sponsorUrl: DEFAULT_SPONSOR_URL,
    youtubeUrl: cleanBaseEmbed,
    videoUrl: cleanBaseEmbed,
    startTime,
    endTime,
    totalDurationSeconds,
    sortOrder,
    isPublic: true,
  };
}

function mapFeedSeriesToModernShow(series: DramaFeedSeries): ModernShowItem {
  const cleanSeriesTitle = sanitizeVideoTitle(series.title || '') || 'Featured Drama';
  const normalizedSeries: DramaFeedSeries = { ...series, title: cleanSeriesTitle };
  const mappedEpisodes = (series.episodes || []).map((ep, idx) =>
    mapFeedEpisodeToDramaEpisode(ep, normalizedSeries, idx)
  );
  const firstItem = series.episodes[0];
  const firstEp = mappedEpisodes[0];
  const epCount = mappedEpisodes.length;
  const isDirectSeries = Boolean(firstEp && isDirectVideoStreamUrl(firstEp.videoUrl));

  return {
    id: series.seriesId,
    title: cleanSeriesTitle,
    genre: series.genre,
    studio: series.studio,
    episodesLabel: isDirectSeries
      ? `${epCount} HD ${epCount === 1 ? 'Episode' : 'Episodes'}`
      : `${series.studio} · ${epCount} ${epCount === 1 ? 'Ep' : 'Eps'}`,
    tagline: isDirectSeries
      ? `${series.studio} · ${epCount} HD ${epCount === 1 ? 'Episode' : 'Episodes'}`
      : `${series.studio} · ${epCount} Eps (5m Chapters)`,
    description: firstItem?.description || `${cleanSeriesTitle} — ${series.studio} full feature drama.`,
    coverUrl: series.coverUrl || firstItem?.thumbnailUrl || '',
    youtubeId: isDirectSeries ? '' : firstItem?.videoId || '',
    videoUrl:
      firstEp?.videoUrl ||
      firstItem?.embedUrl ||
      buildYouTubeNoCookieEmbedUrl(firstItem?.videoId || '', 0),
    publishedAt: firstItem?.publishedAt,
    seriesId: series.seriesId,
    totalDurationSeconds: series.totalDurationSeconds,
    episodes: mappedEpisodes,
  };
}

function mapFeedPayloadToShows(payload: DramaFeedPayload): ModernShowItem[] {
  const invalidIds = loadInvalidYouTubeIds();
  const rawSeries =
    Array.isArray(payload?.series) && payload.series.length > 0
      ? payload.series
      : groupItemsIntoSeries(Array.isArray(payload?.items) ? payload.items : []);

  const seenSeries = new Set<string>();
  const shows: ModernShowItem[] = [];

  for (const series of rawSeries) {
    if (!series?.seriesId || seenSeries.has(series.seriesId)) continue;
    if (isMembersOnlyTitle(series.title)) continue;
    const validEpisodes = (series.episodes || []).filter(
      (ep) =>
        (ep?.videoId || isDirectVideoStreamUrl(ep?.embedUrl || '')) &&
        !invalidIds.has(ep.videoId) &&
        !isMembersOnlyTitle(ep.title)
    );
    if (validEpisodes.length < 1) continue;
    if (!isEnglishCatalogTitle(series.title, series.genre)) continue;
    seenSeries.add(series.seriesId);
    shows.push(mapFeedSeriesToModernShow({ ...series, episodes: validEpisodes }));
  }

  return shows;
}

function mergeR2ShowFirst(
  shows: ModernShowItem[],
  r2Show: ModernShowItem
): ModernShowItem[] {
  const filtered = shows.filter(
    (s) => s.id !== r2Show.id && s.seriesId !== R2_SOVEREIGN_SERIES_ID
  );
  return [r2Show, ...filtered];
}

export async function fetchAutoDiscoveredR2Series(
  signal?: AbortSignal
): Promise<ModernShowItem> {
  if (cachedR2Show) {
    return cachedR2Show;
  }
  if (inFlightR2Promise) {
    return inFlightR2Promise;
  }

  inFlightR2Promise = (async () => {
    const discoveredExtras: DramaFeedItem[] = [];

    for (let epNum = 3; epNum <= 50; epNum += 1) {
      if (signal?.aborted) break;
      const epLabel = `EP ${String(epNum).padStart(2, '0')}`;
      const mp4Url = `${R2_SOVEREIGN_BASE_URL}Sovereign-ep${epNum}.mp4`;

      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3500);
        const onAbort = () => controller.abort();
        signal?.addEventListener('abort', onAbort, { once: true });

        let epRes: Response;
        try {
          epRes = await fetch(mp4Url, {
            method: 'HEAD',
            referrerPolicy: 'no-referrer',
            signal: controller.signal,
          });
        } finally {
          window.clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
        }

        if (!epRes.ok) {
          break;
        }

        let thumbUrl = R2_SOVEREIGN_EP1_THUMB;
        const candidateThumb = `${R2_SOVEREIGN_BASE_URL}Sovereign-ep${epNum}.jpg`;
        try {
          const tController = new AbortController();
          const tTimer = window.setTimeout(() => tController.abort(), 2500);
          try {
            const thumbRes = await fetch(candidateThumb, {
              method: 'HEAD',
              referrerPolicy: 'no-referrer',
              signal: tController.signal,
            });
            if (thumbRes.ok) {
              thumbUrl = candidateThumb;
            }
          } finally {
            window.clearTimeout(tTimer);
          }
        } catch {
          // Use default Ep 1 thumbnail fallback when per-episode jpg is absent
        }

        discoveredExtras.push({
          id: `r2-sovereign-ep-${epNum}`,
          videoId: `r2-sovereign-ep-${epNum}`,
          title: `Blindfolded Sovereign — Episode ${epNum}`,
          seriesTitle: 'Blindfolded Sovereign',
          seriesId: R2_SOVEREIGN_SERIES_ID,
          episodeLabel: epLabel,
          episodeNumber: epNum,
          startTime: 0,
          endTime: 0,
          totalSeconds: 0,
          channelId: R2_SOVEREIGN_SERIES_ID,
          studio: 'Anime Series',
          genre: 'Anime',
          publishedAt: new Date(2026, 0, epNum).toISOString(),
          thumbnailUrl: thumbUrl,
          embedUrl: mp4Url,
          description: `Blindfolded Sovereign — Episode ${epNum} streaming in HD on DramaWin.`,
        });
      } catch {
        break;
      }
    }

    const r2FeedSeries = createBlindfoldedSovereignSeries(discoveredExtras);
    const mapped = mapFeedSeriesToModernShow(r2FeedSeries);
    if (!signal?.aborted) {
      cachedR2Show = mapped;
    }
    return mapped;
  })().finally(() => {
    inFlightR2Promise = null;
  });

  return inFlightR2Promise;
}

export function getSynchronousBlindfoldedSovereignShow(): ModernShowItem {
  return cachedR2Show || mapFeedSeriesToModernShow(createBlindfoldedSovereignSeries());
}

export function getOfficialFallbackShows(): ModernShowItem[] {
  const baseFallbacks = getFallbackDramaSeries().map((series) =>
    mapFeedSeriesToModernShow(series)
  );
  if (cachedR2Show) {
    return mergeR2ShowFirst(baseFallbacks, cachedR2Show);
  }
  return baseFallbacks;
}

export function getCachedOfficialDramaShows(): ModernShowItem[] | null {
  purgeLegacyDramaFeedCaches();
  const invalidIds = loadInvalidYouTubeIds();
  const ensureR2First = (list: ModernShowItem[]): ModernShowItem[] => {
    const r2Show = getSynchronousBlindfoldedSovereignShow();
    return mergeR2ShowFirst(list, r2Show);
  };

  if (cachedOfficialShows && cachedOfficialShows.length > 0 && Date.now() - cachedAtMs < FEED_CLIENT_TTL_MS) {
    const valid = cachedOfficialShows.filter(
      (s) =>
        (s.episodes?.length || 0) >= 1 &&
        !isMembersOnlyTitle(s.title) &&
        !invalidIds.has(s.youtubeId) &&
        !invalidIds.has(extractYouTubeId(s.videoUrl) || '')
    );
    if (valid.length > 0) return ensureR2First(valid);
  }
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(FEED_SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { savedAt?: number; shows?: ModernShowItem[] };
        if (
          parsed &&
          typeof parsed.savedAt === 'number' &&
          Date.now() - parsed.savedAt < FEED_CLIENT_TTL_MS &&
          Array.isArray(parsed.shows) &&
          parsed.shows.length > 0
        ) {
          const validShows = parsed.shows
            .filter(
              (s) =>
                (s.episodes?.length || 0) >= 1 &&
                !isMembersOnlyTitle(s.title) &&
                !invalidIds.has(s.youtubeId) &&
                !invalidIds.has(extractYouTubeId(s.videoUrl) || '')
            )
            .map((s) => {
              const cleanShowTitle = sanitizeVideoTitle(s.title) || s.title;
              return {
                ...s,
                title: cleanShowTitle,
                episodes: s.episodes?.map((ep) => ({
                  ...ep,
                  title: sanitizeVideoTitle(ep.title) || ep.title,
                  series: sanitizeVideoTitle(ep.series) || cleanShowTitle,
                  episodeLabel: sanitizeVideoTitle(ep.episodeLabel) || ep.episodeLabel,
                })),
              };
            });
          if (validShows.length > 0) {
            const merged = ensureR2First(validShows);
            cachedOfficialShows = merged;
            cachedAtMs = parsed.savedAt;
            return merged;
          }
        }
      }
    } catch {
      // Ignore storage read issues
    }
  }
  return null;
}

let lastDramaFeedError: string | null = null;

export function getLastDramaFeedError(): string | null {
  return lastDramaFeedError;
}

export function setLastDramaFeedError(err: string | null): void {
  lastDramaFeedError = err;
}

export async function fetchOfficialYouTubeDramaFeed(
  signal?: AbortSignal
): Promise<ModernShowItem[]> {
  purgeLegacyDramaFeedCaches();
  const cached = getCachedOfficialDramaShows();
  if (cached && cached.length > 0 && cachedR2Show) {
    return mergeR2ShowFirst(cached, cachedR2Show);
  }

  if (inFlightFeedPromise) {
    return inFlightFeedPromise;
  }

  inFlightFeedPromise = (async () => {
    try {
      const r2Promise = fetchAutoDiscoveredR2Series(signal).catch(() =>
        mapFeedSeriesToModernShow(createBlindfoldedSovereignSeries())
      );

      if (cached && cached.length > 0) {
        const r2Show = await r2Promise;
        const mergedCached = mergeR2ShowFirst(cached, r2Show);
        cachedOfficialShows = mergedCached;
        return mergedCached;
      }

      let payload: DramaFeedPayload | null = null;

      try {
        const response = await fetch('/api/drama-feed?limit=15', {
          signal,
          headers: { Accept: 'application/json' },
        });
        if (response.ok) {
          payload = (await response.json()) as DramaFeedPayload;
          if (payload?.error) {
            lastDramaFeedError = payload.error;
          }
        } else {
          const errorText = await response.text().catch(() => '');
          lastDramaFeedError = `API Error HTTP ${response.status}: ${errorText || response.statusText}`;
        }
      } catch (fetchErr) {
        lastDramaFeedError = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
      }

      // If serverless endpoint returned 0 shows or failed, attempt direct client fetch (supports Vercel static & direct YouTube API)
      if (!payload || !payload.series || payload.series.length === 0) {
        try {
          const directPayload = await fetchOfficialDramaFeed(15);
          if (directPayload && directPayload.series && directPayload.series.length > 0) {
            payload = directPayload;
            lastDramaFeedError = null;
          } else if (directPayload?.error) {
            lastDramaFeedError = directPayload.error;
          }
        } catch (directErr) {
          if (!lastDramaFeedError) {
            lastDramaFeedError = directErr instanceof Error ? directErr.message : String(directErr);
          }
        }
      }

      if (payload?.error && (!payload.series || payload.series.length === 0)) {
        lastDramaFeedError = payload.error;
      }

      const [r2Show, mapped] = await Promise.all([
        r2Promise,
        Promise.resolve(payload ? mapFeedPayloadToShows(payload) : []),
      ]);

      const merged =
        mapped.length > 0
          ? mergeR2ShowFirst(mapped, r2Show)
          : mergeR2ShowFirst(getOfficialFallbackShows(), r2Show);

      if (mapped.length > 0) {
        lastDramaFeedError = null;
      }
      cachedOfficialShows = merged;
      cachedAtMs = Date.now();
      if (typeof window !== 'undefined' && window.sessionStorage) {
        try {
          window.sessionStorage.setItem(
            FEED_SESSION_STORAGE_KEY,
            JSON.stringify({ savedAt: cachedAtMs, shows: merged })
          );
        } catch {
          // Ignore sessionStorage quota issues
        }
      }
      return merged;
    } catch (error) {
      if (signal?.aborted) throw error;
      const errMsg = error instanceof Error ? error.message : String(error);
      lastDramaFeedError = errMsg;
      const fallback = getOfficialFallbackShows();
      return cachedR2Show ? mergeR2ShowFirst(fallback, cachedR2Show) : fallback;
    } finally {
      inFlightFeedPromise = null;
    }
  })();

  return inFlightFeedPromise;
}

export function getOfficialDramaShowsByGenre(
  genre: ModernGenre,
  loadedShows?: ModernShowItem[]
): ModernShowItem[] {
  const source =
    loadedShows && loadedShows.length > 0
      ? loadedShows
      : getCachedOfficialDramaShows() || getOfficialFallbackShows();

  const filtered =
    genre === 'All'
      ? source
      : source.filter((item) => item.genre.toLowerCase() === genre.toLowerCase());

  if (filtered.length > 0) {
    return filtered.filter((item) => isEnglishCatalogTitle(item.title, item.genre));
  }

  return genre === 'All' ? source : [];
}

export function buildModernPlayerEpisode(item: ModernShowItem): DramaEpisode {
  if (item.episodes && item.episodes.length > 0) {
    return item.episodes[0];
  }
  const ytId = item.youtubeId || extractYouTubeId(item.videoUrl) || '';
  const embedUrl = ytId ? buildYouTubeNoCookieEmbedUrl(ytId) : item.videoUrl;

  return {
    id: item.id.startsWith('yt-') ? item.id : `yt-${ytId || item.id}`,
    title: `${item.title} · Ep 1`,
    series: item.title || item.studio || 'DramaWin',
    seriesId: item.seriesId || item.id,
    category: item.genre,
    episodeLabel: 'Ep 1',
    duration: '3m · Watch & Earn',
    rewardCoins: COIN_POT_BASE_REWARD,
    coverImage: item.coverUrl,
    posterUrl: item.coverUrl,
    thumbnailUrl: item.coverUrl,
    synopsis: item.description,
    sponsorUrl: DEFAULT_SPONSOR_URL,
    youtubeUrl: embedUrl,
    videoUrl: embedUrl,
    startTime: 0,
    sortOrder: 1,
    isPublic: true,
  };
}

export function getAllOfficialDramaEpisodes(
  loadedShows?: ModernShowItem[]
): DramaEpisode[] {
  const shows = getOfficialDramaShowsByGenre('All', loadedShows);
  const all: DramaEpisode[] = [];
  for (const show of shows) {
    if (show.episodes && show.episodes.length > 0) {
      all.push(...show.episodes);
    } else {
      all.push(buildModernPlayerEpisode(show));
    }
  }
  return all;
}
