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
  R2_BASE_URL,
  R2_SOVEREIGN_EP1_THUMB,
  R2_SOVEREIGN_SERIES_ID,
  R2_RIVALS_BROTHER_SERIES_ID,
  R2_RIVALS_BROTHER_COVER,
  createBlindfoldedSovereignSeries,
  createRivalsBrotherSeries,
  createN2GhostSeries,
  R2_N2_GHOST_SERIES_ID,
  R2_N2_GHOST_COVER,
  fetchOfficialDramaFeed,
  formatEpisodeDisplayTitle,
  sanitizeVideoTitle,
} from '../../api/_dramaFeedCore';

export { formatEpisodeDisplayTitle, sanitizeVideoTitle };
import {
  COIN_POT_BASE_REWARD,
  DEFAULT_SPONSOR_URL,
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

let cachedSovereignShow: ModernShowItem | null = null;
let inFlightSovereignPromise: Promise<ModernShowItem> | null = null;

let cachedRivalsShow: ModernShowItem | null = null;
let inFlightRivalsPromise: Promise<ModernShowItem> | null = null;

let cachedOfficialShows: ModernShowItem[] | null = null;

export function markYouTubeVideoInvalid(_id?: string | null): string | null {
  return null;
}

export function isYouTubeVideoMarkedInvalid(_id?: string | null): boolean {
  return false;
}

export function subscribeInvalidYouTubeVideos(_callback: (videoId: string) => void): () => void {
  return () => {};
}

export function isEnglishCatalogTitle(_title?: string, _genre?: string): boolean {
  return true;
}

export function loadInvalidYouTubeIds(): Set<string> {
  return new Set();
}


function mapFeedEpisodeToDramaEpisode(
  ep: DramaFeedItem,
  series: DramaFeedSeries,
  indexInSeries: number
): DramaEpisode {
  const rawEmbedUrl = (ep.embedUrl || '').trim();
  const startTime = 0;
  const totalDurationSeconds =
    typeof ep.totalSeconds === 'number' && Number.isFinite(ep.totalSeconds) && ep.totalSeconds > 0
      ? Math.floor(ep.totalSeconds)
      : undefined;
  const endTime = totalDurationSeconds ? Math.min(totalDurationSeconds, startTime + 600) : 600;
  const sortOrder =
    typeof ep.episodeNumber === 'number' && Number.isFinite(ep.episodeNumber) && ep.episodeNumber > 0
      ? Math.floor(ep.episodeNumber)
      : indexInSeries + 1;
  const epLabel = sanitizeVideoTitle(ep.episodeLabel || '') || `Ep ${sortOrder}`;
  const cleanSeriesTitle = sanitizeVideoTitle(series.title || '') || 'Featured Drama';
  const cleanEpTitle = sanitizeVideoTitle(ep.title || '') || `${cleanSeriesTitle} · ${epLabel}`;

  return {
    id: ep.id,
    title: cleanEpTitle,
    series: cleanSeriesTitle,
    seriesId: series.seriesId,
    category: series.genre,
    episodeLabel: epLabel,
    duration: 'Full Episode · HD',
    rewardCoins: COIN_POT_BASE_REWARD,
    coverImage: ep.thumbnailUrl || series.coverUrl,
    posterUrl: ep.thumbnailUrl || series.coverUrl,
    thumbnailUrl: ep.thumbnailUrl || series.coverUrl,
    synopsis: ep.description,
    sponsorUrl: DEFAULT_SPONSOR_URL,
    youtubeUrl: rawEmbedUrl,
    videoUrl: rawEmbedUrl,
    startTime,
    endTime,
    totalDurationSeconds,
    sortOrder,
    isPublic: true,
    subtitles: ep.subtitles,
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

  return {
    id: series.seriesId,
    title: cleanSeriesTitle,
    genre: series.genre,
    studio: series.studio,
    episodesLabel: `${epCount} HD ${epCount === 1 ? 'Episode' : 'Episodes'}`,
    tagline: `${series.studio} · ${epCount} HD ${epCount === 1 ? 'Episode' : 'Episodes'}`,
    description: firstItem?.description || `${cleanSeriesTitle} — ${series.studio} full feature drama.`,
    coverUrl: series.coverUrl || firstItem?.thumbnailUrl || '',
    youtubeId: '',
    videoUrl: firstEp?.videoUrl || firstItem?.embedUrl || '',
    publishedAt: firstItem?.publishedAt,
    seriesId: series.seriesId,
    totalDurationSeconds: series.totalDurationSeconds,
    episodes: mappedEpisodes,
  };
}

export async function fetchAutoDiscoveredSovereignSeries(
  signal?: AbortSignal
): Promise<ModernShowItem> {
  if (cachedSovereignShow) return cachedSovereignShow;
  if (inFlightSovereignPromise) return inFlightSovereignPromise;

  inFlightSovereignPromise = (async () => {
    const discoveredExtras: DramaFeedItem[] = [];

    for (let epNum = 3; epNum <= 50; epNum += 1) {
      if (signal?.aborted) break;
      const epLabel = `EP ${String(epNum).padStart(2, '0')}`;
      const mp4Url = `${R2_BASE_URL}Sovereign-ep${epNum}.mp4`;

      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3500);
        const epRes = await fetch(mp4Url, {
          method: 'HEAD',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        }).finally(() => window.clearTimeout(timer));

        if (!epRes.ok) break;

        let thumbUrl = R2_SOVEREIGN_EP1_THUMB;
        const candidateThumb = `${R2_BASE_URL}Sovereign-ep${epNum}.jpg`;
        try {
          const tController = new AbortController();
          const tTimer = window.setTimeout(() => tController.abort(), 2500);
          const thumbRes = await fetch(candidateThumb, {
            method: 'HEAD',
            referrerPolicy: 'no-referrer',
            signal: tController.signal,
          }).finally(() => window.clearTimeout(tTimer));
          if (thumbRes.ok) thumbUrl = candidateThumb;
        } catch {
          // fallback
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

    const series = createBlindfoldedSovereignSeries(discoveredExtras);
    const mapped = mapFeedSeriesToModernShow(series);
    if (!signal?.aborted) cachedSovereignShow = mapped;
    return mapped;
  })().finally(() => {
    inFlightSovereignPromise = null;
  });

  return inFlightSovereignPromise;
}

export async function fetchAutoDiscoveredRivalsBrotherSeries(
  signal?: AbortSignal
): Promise<ModernShowItem> {
  if (cachedRivalsShow) return cachedRivalsShow;
  if (inFlightRivalsPromise) return inFlightRivalsPromise;

  inFlightRivalsPromise = (async () => {
    const discoveredExtras: DramaFeedItem[] = [];

    for (let epNum = 2; epNum <= 50; epNum += 1) {
      if (signal?.aborted) break;
      const epLabel = `EP ${String(epNum).padStart(2, '0')}`;
      const mp4Url = `${R2_BASE_URL}RivalsBrother-ep${epNum}.mp4`;

      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3500);
        const epRes = await fetch(mp4Url, {
          method: 'HEAD',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        }).finally(() => window.clearTimeout(timer));

        if (!epRes.ok) break;

        let thumbUrl = R2_RIVALS_BROTHER_COVER;
        const candidateThumb = `${R2_BASE_URL}RivalsBrother-ep${epNum}.jpg`;
        try {
          const tController = new AbortController();
          const tTimer = window.setTimeout(() => tController.abort(), 2500);
          const thumbRes = await fetch(candidateThumb, {
            method: 'HEAD',
            referrerPolicy: 'no-referrer',
            signal: tController.signal,
          }).finally(() => window.clearTimeout(tTimer));
          if (thumbRes.ok) thumbUrl = candidateThumb;
        } catch {
          // fallback
        }

        discoveredExtras.push({
          id: `r2-rivals-brother-ep-${epNum}`,
          videoId: `r2-rivals-brother-ep-${epNum}`,
          title: `Married to My Rival's Brother — Episode ${epNum}`,
          seriesTitle: "Married to My Rival's Brother",
          seriesId: R2_RIVALS_BROTHER_SERIES_ID,
          episodeLabel: epLabel,
          episodeNumber: epNum,
          startTime: 0,
          endTime: 0,
          totalSeconds: 0,
          channelId: R2_RIVALS_BROTHER_SERIES_ID,
          studio: 'DramaBox Official' as any,
          genre: 'Romance',
          publishedAt: new Date(2026, 0, epNum).toISOString(),
          thumbnailUrl: thumbUrl,
          embedUrl: mp4Url,
          description: `Married to My Rival's Brother — Episode ${epNum} streaming in HD on DramaWin.`,
        });
      } catch {
        break;
      }
    }

    const series = createRivalsBrotherSeries(discoveredExtras);
    const mapped = mapFeedSeriesToModernShow(series);
    if (!signal?.aborted) cachedRivalsShow = mapped;
    return mapped;
  })().finally(() => {
    inFlightRivalsPromise = null;
  });

  return inFlightRivalsPromise;
}

export function getSynchronousBlindfoldedSovereignShow(): ModernShowItem {
  return cachedSovereignShow || mapFeedSeriesToModernShow(createBlindfoldedSovereignSeries());
}

export function getSynchronousRivalsBrotherShow(): ModernShowItem {
  return cachedRivalsShow || mapFeedSeriesToModernShow(createRivalsBrotherSeries());
}

export function getSynchronousN2GhostShow(): ModernShowItem {
  return mapFeedSeriesToModernShow(createN2GhostSeries());
}

export function getOfficialFallbackShows(): ModernShowItem[] {
  const sovereign = getSynchronousBlindfoldedSovereignShow();
  const rivals = getSynchronousRivalsBrotherShow();
  const n2Ghost = getSynchronousN2GhostShow();
  return [rivals, n2Ghost, sovereign];
}

export function getCachedOfficialDramaShows(): ModernShowItem[] | null {
  const sovereign = getSynchronousBlindfoldedSovereignShow();
  const rivals = getSynchronousRivalsBrotherShow();
  const n2Ghost = getSynchronousN2GhostShow();
  const list = [rivals, n2Ghost, sovereign];
  cachedOfficialShows = list;
  return list;
}

export function getLastDramaFeedError(): string | null {
  return null;
}

export function setLastDramaFeedError(_err: string | null): void {}

export async function fetchOfficialYouTubeDramaFeed(
  signal?: AbortSignal
): Promise<ModernShowItem[]> {
  const [sovereign, rivals] = await Promise.all([
    fetchAutoDiscoveredSovereignSeries(signal).catch(() => getSynchronousBlindfoldedSovereignShow()),
    fetchAutoDiscoveredRivalsBrotherSeries(signal).catch(() => getSynchronousRivalsBrotherShow()),
  ]);
  const n2Ghost = getSynchronousN2GhostShow();

  const list = [rivals, n2Ghost, sovereign];
  cachedOfficialShows = list;
  return list;
}

export function getOfficialDramaShowsByGenre(
  genre: ModernGenre,
  loadedShows?: ModernShowItem[]
): ModernShowItem[] {
  const source =
    loadedShows && loadedShows.length > 0
      ? loadedShows
      : getCachedOfficialDramaShows() || getOfficialFallbackShows();

  if (genre === 'All') return source;
  return source.filter((item) => item.genre.toLowerCase() === genre.toLowerCase());
}

export function buildModernPlayerEpisode(item: ModernShowItem): DramaEpisode {
  if (item.episodes && item.episodes.length > 0) {
    return item.episodes[0];
  }
  return {
    id: item.id,
    title: `${item.title} · Ep 1`,
    series: item.title,
    seriesId: item.seriesId || item.id,
    category: item.genre,
    episodeLabel: 'Ep 1',
    duration: 'HD · Watch & Earn',
    rewardCoins: COIN_POT_BASE_REWARD,
    coverImage: item.coverUrl,
    posterUrl: item.coverUrl,
    thumbnailUrl: item.coverUrl,
    synopsis: item.description,
    sponsorUrl: DEFAULT_SPONSOR_URL,
    youtubeUrl: item.videoUrl,
    videoUrl: item.videoUrl,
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
