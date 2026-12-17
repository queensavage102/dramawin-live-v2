import { creatorMatchesContent, normalizeCreatorHandle } from '../constants';
import { CreatorProfile, DramaEpisode, DramaSeries } from '../types';
import { ModernShowItem } from './modernCatalog';

export interface CreatorPublishedContent {
  seriesList: ModernShowItem[];
  episodesList: DramaEpisode[];
  seriesCount: number;
  episodeCount: number;
}

export function getCreatorPublishedContent(
  creator: CreatorProfile,
  liveShows: ModernShowItem[],
  episodes: DramaEpisode[],
  cloudSeries: DramaSeries[] = []
): CreatorPublishedContent {
  const cloudById = new Map<string, DramaSeries>();
  cloudSeries.forEach((s) => {
    if (s.seriesId) cloudById.set(s.seriesId, s);
  });

  const matchedEpisodes = episodes.filter((ep) => {
    const cloudMatch = ep.seriesId ? cloudById.get(ep.seriesId) : undefined;
    return creatorMatchesContent(creator, {
      creatorId: ep.creatorId || cloudMatch?.creatorId,
      creatorHandle: ep.creatorHandle || cloudMatch?.creatorHandle,
    });
  });

  const matchedEpisodeIds = new Set(matchedEpisodes.map((ep) => ep.id));

  const matchedSeries = liveShows.filter((show) => {
    const cloudMatch = show.seriesId ? cloudById.get(show.seriesId) : undefined;
    if (
      creatorMatchesContent(creator, {
        creatorId: show.creatorId || cloudMatch?.creatorId,
        creatorHandle: show.creatorHandle || cloudMatch?.creatorHandle,
      })
    ) {
      return true;
    }
    return Boolean(show.episodes?.some((ep) => matchedEpisodeIds.has(ep.id)));
  });

  const seriesEpisodeIds = new Set<string>();
  matchedSeries.forEach((show) => {
    (show.episodes || []).forEach((ep) => seriesEpisodeIds.add(ep.id));
  });

  const combinedEpisodesMap = new Map<string, DramaEpisode>();
  matchedEpisodes.forEach((ep) => combinedEpisodesMap.set(ep.id, ep));
  matchedSeries.forEach((show) => {
    (show.episodes || []).forEach((ep) => {
      if (
        creatorMatchesContent(creator, {
          creatorId: ep.creatorId || show.creatorId,
          creatorHandle: ep.creatorHandle || show.creatorHandle,
        }) ||
        (!ep.creatorId && !ep.creatorHandle && creatorMatchesContent(creator, {
          creatorId: show.creatorId,
          creatorHandle: show.creatorHandle,
        }))
      ) {
        combinedEpisodesMap.set(ep.id, ep);
      }
    });
  });

  const sortedEpisodes = Array.from(combinedEpisodesMap.values()).sort((a, b) => {
    const seriesCmp = (a.series || '').localeCompare(b.series || '');
    if (seriesCmp !== 0) return seriesCmp;
    return (a.episodeNumber || a.sortOrder || 0) - (b.episodeNumber || b.sortOrder || 0);
  });

  return {
    seriesList: matchedSeries,
    episodesList: sortedEpisodes,
    seriesCount: matchedSeries.length,
    episodeCount: sortedEpisodes.length,
  };
}

export function findApprovedCreatorForContent(
  approvedCreators: CreatorProfile[],
  content: { creatorId?: string | null; creatorHandle?: string | null }
): CreatorProfile | null {
  if (!approvedCreators || approvedCreators.length === 0) return null;
  const targetId = (content.creatorId || '').trim().toLowerCase();
  if (targetId) {
    const byId = approvedCreators.find(
      (c) => c.approved && c.isPublic && c.creatorId.trim().toLowerCase() === targetId
    );
    if (byId) return byId;
  }
  const targetHandle = normalizeCreatorHandle(content.creatorHandle).toLowerCase();
  if (targetHandle) {
    const byHandle = approvedCreators.find(
      (c) =>
        c.approved &&
        c.isPublic &&
        normalizeCreatorHandle(c.handle).toLowerCase() === targetHandle
    );
    if (byHandle) return byHandle;
  }
  return null;
}
