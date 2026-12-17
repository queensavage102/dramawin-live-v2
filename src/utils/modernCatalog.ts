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
  formatEpisodeDisplayTitle,
  sanitizeVideoTitle,
} from '../../api/_dramaFeedCore';

export { formatEpisodeDisplayTitle, sanitizeVideoTitle };
import {
  COIN_POT_BASE_REWARD,
  DEFAULT_SPONSOR_URL,
  getEffectiveEpisodeNumber,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  normalizeSeriesGroupingKey,
  normalizeSeriesTitle,
  resolveVideoSource,
  sanitizePosterUrl,
} from '../constants';
import { DramaEpisode, DramaSeries } from '../types';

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
  category?: string;
  studio?: string;
  episodesLabel: string;
  tagline: string;
  description: string;
  coverUrl: string;
  youtubeId: string;
  videoUrl: string;
  publishedAt?: string;
  seriesId?: string;
  creatorId?: string;
  creatorName?: string;
  creatorHandle?: string;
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

export function getOfficialFallbackShows(): ModernShowItem[] {
  return [];
}

export function getCachedOfficialDramaShows(): ModernShowItem[] | null {
  return null;
}

export function getLastDramaFeedError(): string | null {
  return null;
}

export function setLastDramaFeedError(_err: string | null): void {}

export async function fetchOfficialYouTubeDramaFeed(
  _signal?: AbortSignal
): Promise<ModernShowItem[]> {
  return [];
}

function normalizeModernGenre(rawCategory?: string): Exclude<ModernGenre, 'All'> {
  const clean = (rawCategory || '').trim().toLowerCase();
  if (clean === 'romance') return 'Romance';
  if (clean === 'horror') return 'Horror';
  if (clean === 'thriller') return 'Thriller';
  if (clean === 'anime') return 'Anime';
  return 'Drama';
}

export function buildLiveShowsFromCatalog(
  episodes: DramaEpisode[],
  cloudSeries: DramaSeries[] = [],
  sections: string[] = []
): ModernShowItem[] {
  const cloudById = new Map<string, DramaSeries>();
  const cloudByNormalizedKey = new Map<string, DramaSeries>();
  cloudSeries.forEach((s) => {
    if (s?.seriesId) {
      cloudById.set(s.seriesId, s);
    }
    const normKey = normalizeSeriesGroupingKey(s?.title, s?.seriesId);
    if (normKey && !cloudByNormalizedKey.has(normKey)) {
      cloudByNormalizedKey.set(normKey, s);
    }
  });

  const grouped = new Map<string, { title: string; rawSeriesIds: Set<string>; episodes: DramaEpisode[] }>();

  const upsertGroup = (rawTitle: string, explicitSeriesId?: string) => {
    const cleanTitle = normalizeSeriesTitle(rawTitle);
    const groupKey = normalizeSeriesGroupingKey(rawTitle, explicitSeriesId);
    const existing = grouped.get(groupKey);
    if (!existing) {
      const ids = new Set<string>();
      if (explicitSeriesId?.trim()) ids.add(explicitSeriesId.trim());
      grouped.set(groupKey, { title: cleanTitle, rawSeriesIds: ids, episodes: [] });
      return grouped.get(groupKey)!;
    }
    if (explicitSeriesId?.trim()) {
      existing.rawSeriesIds.add(explicitSeriesId.trim());
    }
    if (
      cleanTitle &&
      cleanTitle.toLowerCase() !== 'featured series' &&
      (existing.title.toLowerCase() === 'featured series' || cleanTitle.length < existing.title.length)
    ) {
      existing.title = cleanTitle;
    }
    return existing;
  };

  sections.forEach((sec) => {
    const clean = (sec || '').trim().replace(/\s+/g, ' ');
    if (!clean) return;
    upsertGroup(clean);
  });

  cloudSeries.forEach((s) => {
    const clean = (s.title || '').trim().replace(/\s+/g, ' ');
    if (!clean && !s.seriesId) return;
    upsertGroup(clean || 'Featured Series', s.seriesId);
  });

  episodes.forEach((ep) => {
    if (!ep?.id) return;
    const rawUrl = (ep.videoUrl || ep.youtubeUrl || '').trim();
    if (!rawUrl || resolveVideoSource(rawUrl).kind === 'empty') return;
    const rawSeries = (ep.series || '').trim().replace(/\s+/g, ' ') || 'Featured Series';
    const entry = upsertGroup(rawSeries, ep.seriesId);
    if (!entry.episodes.some((existing) => existing.id === ep.id)) {
      entry.episodes.push(ep);
    }
  });

  const shows: ModernShowItem[] = [];

  for (const [seriesId, { title, rawSeriesIds, episodes: eps }] of grouped.entries()) {
    if (eps.length === 0) continue;
    const sortedEps = [...eps].sort((a, b) => {
      const numA = getEffectiveEpisodeNumber(a);
      const numB = getEffectiveEpisodeNumber(b);
      if (numA !== numB) return numA - numB;
      return (a.sortOrder || 0) - (b.sortOrder || 0);
    });

    const lead = sortedEps[0];
    let cloudMeta: DramaSeries | undefined =
      cloudById.get(seriesId) || cloudByNormalizedKey.get(seriesId);
    if (!cloudMeta) {
      for (const rawId of rawSeriesIds) {
        const hit = cloudById.get(rawId);
        if (hit) {
          cloudMeta = hit;
          break;
        }
      }
    }
    const rawCategory =
      sortedEps.map((e) => e.category?.trim()).find(Boolean) ||
      cloudMeta?.category?.trim() ||
      '';
    const inferredCategory = inferEpisodeCategory(
      title,
      lead?.title,
      rawCategory
    );
    const genre = normalizeModernGenre(inferredCategory);

    const cloudPoster = sanitizePosterUrl(cloudMeta?.posterUrl || cloudMeta?.coverImage || '');
    const epPoster = sortedEps
      .map((e) => sanitizePosterUrl(e.posterUrl || e.thumbnailUrl || e.coverImage || ''))
      .find(Boolean);
    const leadVid = (lead?.videoUrl || lead?.youtubeUrl || '').trim();
    const ytThumb = leadVid ? sanitizePosterUrl(getYouTubeThumbnailUrl(leadVid) || '') : '';
    const coverUrl = cloudPoster || epPoster || ytThumb || '';
    const epCount = sortedEps.length;

    shows.push({
      id: seriesId,
      seriesId,
      creatorId:
        (cloudMeta?.creatorId || sortedEps.map((e) => e.creatorId?.trim()).find(Boolean) || '').trim() ||
        undefined,
      creatorName:
        (cloudMeta?.creatorName || sortedEps.map((e) => e.creatorName?.trim()).find(Boolean) || '').trim() ||
        undefined,
      creatorHandle:
        (cloudMeta?.creatorHandle || sortedEps.map((e) => e.creatorHandle?.trim()).find(Boolean) || '').trim() ||
        undefined,
      title,
      genre,
      category: inferredCategory || genre,
      studio: 'DramaWin Original',
      episodesLabel: `${epCount} HD ${epCount === 1 ? 'Episode' : 'Episodes'}`,
      tagline: `${inferredCategory || genre} · ${epCount} ${epCount === 1 ? 'Episode' : 'Episodes'}`,
      description: lead?.synopsis || cloudMeta?.synopsis || `${title} — DramaWin Original Series.`,
      coverUrl,
      youtubeId: '',
      videoUrl: leadVid,
      totalDurationSeconds: lead?.totalDurationSeconds,
      episodes: sortedEps,
    });
  }

  return shows;
}

export function getOfficialDramaShowsByGenre(
  genre: ModernGenre,
  loadedShows?: ModernShowItem[]
): ModernShowItem[] {
  const source = loadedShows && loadedShows.length > 0 ? loadedShows : [];
  const target = genre.trim().toLowerCase();
  if (!target || target === 'all') return source;
  return source.filter((item) => {
    if (item.genre?.trim().toLowerCase() === target) return true;
    if (item.category?.trim().toLowerCase() === target) return true;
    return Boolean(
      item.episodes?.some((ep) => (ep.category || '').trim().toLowerCase() === target)
    );
  });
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
    episodeNumber: 1,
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
