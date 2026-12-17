import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { User, signInAnonymously } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import {
  ADMIN_PASSCODE,
  deduplicateEpisodeList,
  extractYouTubeId,
  getCanonicalVideoKey,
  getEpisodeSeriesId,
  getYouTubeThumbnailUrl,
  inferEpisodeCategory,
  isLegacyBrokenEpisode,
  normalizeCreatorHandle,
  sanitizePosterUrl,
  syncLocalStorageCatalogMigration,
  toSeriesId,
} from '../constants';
import { auth, db } from '../firebase';
import {
  loadInvalidYouTubeIds,
  subscribeInvalidYouTubeVideos,
} from '../utils/modernCatalog';
import {
  addDramaEpisode,
  deleteDramaEpisode,
  deleteDramaSeriesFromFirestore,
  ensureAdminFirebaseSession,
  reorderDramaEpisodes,
  restoreDefaultEpisodes,
  subscribeApprovedCreators,
  subscribeEpisodes,
  subscribeSeries,
  unlockAdminAccess,
  updateDramaEpisode,
  upsertDramaSeries,
} from '../services/dramawinService';
import { CreatorProfile, DramaEpisode, DramaSeries } from '../types';
import {
  addLocalEpisode,
  deleteLocalEpisode,
  deleteLocalSection,
  isEpisodeDeleted,
  loadDeletedIds,
  loadLocalEpisodes,
  loadLocalSections,
  pruneDeletedIds,
  recordDeletedIds,
  removeDeletedSeriesMarker,
  renameLocalSection,
  reorderLocalSeries,
  saveLocalEpisodes,
  saveLocalSection,
  updateLocalEpisode,
} from '../utils/localState';

export interface CatalogEpisodeInput {
  title: string;
  series: string;
  seriesId?: string;
  category?: string;
  episodeLabel: string;
  duration: string;
  rewardCoins: number;
  posterUrl?: string;
  coverImage: string;
  thumbnailUrl?: string;
  synopsis: string;
  creatorHandle?: string;
  creatorId?: string;
  creatorName?: string;
  sponsorUrl: string;
  youtubeUrl?: string;
  videoUrl?: string;
  startTime?: number;
  isLobbyMovie?: boolean;
}

const KNOWN_CLOUD_EP_IDS_KEY = 'dramawin_known_cloud_ep_ids_v1';

function readKnownCloudIds(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set();
  try {
    const raw = window.localStorage.getItem(KNOWN_CLOUD_EP_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeKnownCloudIds(ids: Iterable<string>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(KNOWN_CLOUD_EP_IDS_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

function getEpisodeTimestampMs(ep: DramaEpisode): number {
  if (typeof ep.updatedAtMs === 'number' && Number.isFinite(ep.updatedAtMs)) {
    return ep.updatedAtMs;
  }
  if (ep.updatedAt && typeof ep.updatedAt.toMillis === 'function') {
    return ep.updatedAt.toMillis();
  }
  return 0;
}

export function mergeCatalogEpisodes(
  cloudItems: DramaEpisode[],
  localItems: DramaEpisode[],
  deletedSet: Set<string>
): DramaEpisode[] {
  const byId = new Map<string, DramaEpisode>();

  for (const ep of cloudItems) {
    if (!ep?.id || isLegacyBrokenEpisode(ep) || isEpisodeDeleted(ep, deletedSet)) continue;
    byId.set(ep.id, ep);
  }

  for (const localEp of localItems) {
    if (!localEp?.id || isLegacyBrokenEpisode(localEp) || isEpisodeDeleted(localEp, deletedSet)) {
      continue;
    }
    const existingCloud = byId.get(localEp.id);
    if (!existingCloud) {
      byId.set(localEp.id, localEp);
      continue;
    }
    const localMs = getEpisodeTimestampMs(localEp);
    const cloudMs = getEpisodeTimestampMs(existingCloud);
    if (localMs > cloudMs) {
      byId.set(localEp.id, {
        ...existingCloud,
        ...localEp,
      });
    }
  }

  return Array.from(byId.values());
}

function formatCatalogFirestoreError(source: 'series' | 'episodes', err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(rawMessage) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && typeof parsed.error === 'string') {
      const pathPart = parsed.path ? ` (${parsed.operationType || 'list'} ${parsed.path})` : '';
      return `${source} query failed${pathPart}: ${parsed.error}`;
    }
  } catch {
    // Not JSON
  }
  return `${source} query failed: ${rawMessage}`;
}

interface CatalogContextValue {
  episodes: DramaEpisode[];
  sections: string[];
  cloudSeries: DramaSeries[];
  approvedCreators: CreatorProfile[];
  deletedIds: string[];
  catalogError: string | null;
  cloudCatalogLoaded: boolean;
  createSection: (name: string) => Promise<void>;
  renameSection: (oldName: string, newName: string) => Promise<void>;
  deleteSection: (name: string, removeEpisodes?: boolean) => Promise<void>;
  updateSeriesPoster: (
    seriesName: string,
    posterUrl: string,
    category?: string,
    synopsis?: string,
    creatorHandle?: string,
    creatorId?: string,
    creatorName?: string
  ) => Promise<void>;
  addEpisode: (input: CatalogEpisodeInput & { sortOrder: number }) => Promise<void>;
  updateEpisode: (episodeId: string, input: CatalogEpisodeInput) => Promise<void>;
  deleteEpisode: (episodeId: string) => Promise<void>;
  reorderSeries: (orderedSeriesNames: string[]) => Promise<void>;
  restoreCatalogDefaults: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

export const CatalogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [localEpisodes, setLocalEpisodes] = useState<DramaEpisode[]>(() => {
    syncLocalStorageCatalogMigration();
    return loadLocalEpisodes();
  });
  const [localSections, setLocalSections] = useState<string[]>(() =>
    loadLocalSections(loadLocalEpisodes())
  );
  const [cloudEpisodes, setCloudEpisodes] = useState<DramaEpisode[]>([]);
  const [cloudSeries, setCloudSeries] = useState<DramaSeries[]>([]);
  const [approvedCreators, setApprovedCreators] = useState<CreatorProfile[]>([]);
  const [cloudEpisodesLoaded, setCloudEpisodesLoaded] = useState(false);
  const [cloudSeriesLoaded, setCloudSeriesLoaded] = useState(false);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [episodesError, setEpisodesError] = useState<string | null>(null);
  const [deletedIds, setDeletedIds] = useState<string[]>(() => loadDeletedIds());
  const [sessionCreatedSeriesIds, setSessionCreatedSeriesIds] = useState<Set<string>>(
    () => new Set()
  );
  const inFlightDeleteIdsRef = useRef<Set<string>>(new Set());

  // Subscribe to Firestore live snapshots & merge cleanly without overwriting local Admin changes
  useEffect(() => {
    const unsubSeries = subscribeSeries(
      (seriesList, meta) => {
        setSeriesError(null);
        if (meta?.fromCache && meta.empty && loadLocalEpisodes().length > 0) {
          return;
        }

        const activeDeletedSet = inFlightDeleteIdsRef.current;
        if (seriesList.length > 0) {
          const liveSeriesIds: string[] = [];
          seriesList.forEach((s) => {
            if (s.id && !activeDeletedSet.has(s.id)) liveSeriesIds.push(s.id);
            if (s.seriesId && !activeDeletedSet.has(s.seriesId)) liveSeriesIds.push(s.seriesId);
          });
          const pruned = pruneDeletedIds(liveSeriesIds);
          if (pruned.changed) {
            setDeletedIds(pruned.deletedIds);
          }
        }

        const cleanSeries = seriesList.filter(
          (s) =>
            !activeDeletedSet.has(s.seriesId) &&
            !activeDeletedSet.has(s.id) &&
            !/gojo|jjk-gojo|satoru|candy\s*man/i.test(`${s.seriesId} ${s.title}`)
        );
        setCloudSeriesLoaded(true);
        setCloudSeries(cleanSeries);
      },
      (err) => {
        const formatted = formatCatalogFirestoreError('series', err);
        console.error('Firestore series subscription error:', formatted, err);
        setSeriesError(formatted);
      }
    );

    const unsubEpisodes = subscribeEpisodes(
      (items, meta) => {
        setEpisodesError(null);
        if (meta?.fromCache && meta.empty && loadLocalEpisodes().length > 0) {
          return;
        }

        const activeDeletedSet = inFlightDeleteIdsRef.current;
        if (items.length > 0) {
          const liveIds: string[] = [];
          items.forEach((ep) => {
            if (ep.id && !activeDeletedSet.has(ep.id)) liveIds.push(ep.id);
            const sId = getEpisodeSeriesId(ep);
            if (sId && !activeDeletedSet.has(sId)) liveIds.push(sId);
          });
          const pruned = pruneDeletedIds(liveIds);
          if (pruned.changed) {
            setDeletedIds(pruned.deletedIds);
          }
        }

        const cleanCloud = deduplicateEpisodeList(
          items.filter(
            (ep) =>
              !isLegacyBrokenEpisode(ep) &&
              !activeDeletedSet.has(ep.id) &&
              !activeDeletedSet.has(getEpisodeSeriesId(ep))
          )
        );
        writeKnownCloudIds(cleanCloud.map((ep) => ep.id).filter(Boolean));
        setCloudEpisodesLoaded(true);
        setCloudEpisodes(cleanCloud);

        // Firestore is single source of truth: update local storage cache directly
        if (!meta?.fromCache || items.length > 0) {
          const saved = saveLocalEpisodes(cleanCloud);
          setLocalEpisodes(saved);
          setLocalSections(loadLocalSections(saved));
        }
      },
      (err) => {
        const formatted = formatCatalogFirestoreError('episodes', err);
        console.error('Firestore episodes subscription error:', formatted, err);
        setEpisodesError(formatted);
      }
    );

    const unsubCreators = subscribeApprovedCreators(
      (list) => {
        setApprovedCreators(list);
      },
      (err) => {
        console.warn('Firestore approved creators subscription warning:', err.message);
      }
    );

    return () => {
      unsubSeries();
      unsubEpisodes();
      unsubCreators();
    };
  }, []);

  // Cross-tab localStorage sync (if /admin is edited in another tab, user tabs update immediately)
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === 'dramawin_episodes' ||
        event.key === 'dramawin_sections_v1' ||
        event.key === 'dramawin_deleted_ids_v1'
      ) {
        const refreshedEps = loadLocalEpisodes();
        setLocalEpisodes(refreshedEps);
        setLocalSections(loadLocalSections(refreshedEps));
        setDeletedIds(loadDeletedIds());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Subscribe to runtime invalid YouTube video reports so broken streams are purged everywhere immediately
  useEffect(() => {
    const purgeVideoIdFromCatalog = (badYtId: string) => {
      if (!badYtId) return;
      const matchingIds: string[] = [];
      const currentLocal = loadLocalEpisodes();
      const filteredLocal = currentLocal.filter((ep) => {
        const ytId = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
        if (ytId === badYtId) {
          if (ep.id) matchingIds.push(ep.id);
          return false;
        }
        return true;
      });
      if (matchingIds.length > 0) {
        setDeletedIds(recordDeletedIds(matchingIds));
        const saved = saveLocalEpisodes(filteredLocal);
        setLocalEpisodes(saved);
        setLocalSections(loadLocalSections(saved));
      }
      setCloudEpisodes((prev) =>
        prev.filter((ep) => extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '') !== badYtId)
      );
    };

    const existingInvalid = loadInvalidYouTubeIds();
    existingInvalid.forEach((id) => purgeVideoIdFromCatalog(id));

    return subscribeInvalidYouTubeVideos((badYtId) => {
      purgeVideoIdFromCatalog(badYtId);
    });
  }, []);

  const deletedIdSet = useMemo(() => new Set(deletedIds), [deletedIds]);

  const episodes: DramaEpisode[] = useMemo(() => {
    const invalidYtSet = loadInvalidYouTubeIds();
    const seriesCreatorMap = new Map<
      string,
      { creatorHandle?: string; creatorId?: string; creatorName?: string }
    >();
    cloudSeries.forEach((s) => {
      if (!s.seriesId) return;
      const h = normalizeCreatorHandle(s.creatorHandle);
      const cid = (s.creatorId || '').trim();
      const cname = (s.creatorName || '').trim();
      if (h || cid || cname) {
        seriesCreatorMap.set(s.seriesId, {
          creatorHandle: h || undefined,
          creatorId: cid || undefined,
          creatorName: cname || undefined,
        });
      }
    });

    const filterValidYt = (list: DramaEpisode[]) =>
      list.filter((ep) => {
        const ytId = extractYouTubeId(ep.videoUrl || ep.youtubeUrl || '');
        return !ytId || !invalidYtSet.has(ytId);
      });

    const rawList = cloudEpisodesLoaded
      ? filterValidYt(
          cloudEpisodes.filter(
            (ep) => !isLegacyBrokenEpisode(ep) && !isEpisodeDeleted(ep, deletedIdSet)
          )
        )
      : filterValidYt(
          localEpisodes.filter(
            (ep) => !isLegacyBrokenEpisode(ep) && !isEpisodeDeleted(ep, deletedIdSet)
          )
        );

    const epCreatorFallback = new Map<
      string,
      { creatorHandle?: string; creatorId?: string; creatorName?: string }
    >();
    rawList.forEach((ep) => {
      const sId = getEpisodeSeriesId(ep);
      if (!sId) return;
      const h = normalizeCreatorHandle(ep.creatorHandle);
      const cid = (ep.creatorId || '').trim();
      const cname = (ep.creatorName || '').trim();
      if ((h || cid || cname) && !epCreatorFallback.has(sId)) {
        epCreatorFallback.set(sId, {
          creatorHandle: h || undefined,
          creatorId: cid || undefined,
          creatorName: cname || undefined,
        });
      }
    });

    return rawList.map((ep) => {
      const sId = getEpisodeSeriesId(ep);
      const seriesMeta = seriesCreatorMap.get(sId);
      const fallbackMeta = epCreatorFallback.get(sId);
      const resolvedHandle =
        normalizeCreatorHandle(ep.creatorHandle) ||
        seriesMeta?.creatorHandle ||
        fallbackMeta?.creatorHandle ||
        '';
      const resolvedCreatorId =
        (ep.creatorId || '').trim() ||
        seriesMeta?.creatorId ||
        fallbackMeta?.creatorId ||
        '';
      const resolvedCreatorName =
        (ep.creatorName || '').trim() ||
        seriesMeta?.creatorName ||
        fallbackMeta?.creatorName ||
        '';

      if (
        (resolvedHandle && ep.creatorHandle !== resolvedHandle) ||
        (resolvedCreatorId && ep.creatorId !== resolvedCreatorId) ||
        (resolvedCreatorName && ep.creatorName !== resolvedCreatorName)
      ) {
        return {
          ...ep,
          ...(resolvedHandle ? { creatorHandle: resolvedHandle } : {}),
          ...(resolvedCreatorId ? { creatorId: resolvedCreatorId } : {}),
          ...(resolvedCreatorName ? { creatorName: resolvedCreatorName } : {}),
        };
      }
      return ep;
    });
  }, [cloudEpisodesLoaded, cloudEpisodes, cloudSeries, localEpisodes, deletedIdSet]);

  const sections: string[] = useMemo(() => {
    const activeEpisodeSeriesIds = new Set(episodes.map((ep) => getEpisodeSeriesId(ep)));
    const map = new Map<string, string>();
    const register = (raw: string, requireActiveOrSession = true) => {
      const clean = raw.trim().replace(/\s+/g, ' ');
      if (!clean || /gojo|jjk-gojo|satoru|candy\s*man/i.test(clean)) return;
      const sId = toSeriesId(clean);
      if (deletedIdSet.has(sId)) return;
      if (
        requireActiveOrSession &&
        !activeEpisodeSeriesIds.has(sId) &&
        !sessionCreatedSeriesIds.has(sId)
      ) {
        return;
      }
      if (!map.has(sId)) map.set(sId, clean);
    };

    if (cloudSeriesLoaded) {
      cloudSeries.forEach((s) => register(s.title, false));
    } else {
      localSections.forEach((s) => register(s, true));
    }
    episodes.forEach((ep) => register(ep.series, false));
    return Array.from(map.values());
  }, [
    cloudSeriesLoaded,
    cloudSeries,
    episodes,
    localSections,
    deletedIdSet,
    sessionCreatedSeriesIds,
  ]);

  const ensureFirebaseAdminGrant = useCallback(async (): Promise<User | null> => {
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
    const activeUser = auth.currentUser;
    if (!activeUser) return null;
    const isPrimaryAdmin =
      activeUser.emailVerified && activeUser.email === 'gerinaicker04@gmail.com';
    if (isPrimaryAdmin) {
      try {
        await unlockAdminAccess(activeUser.uid, ADMIN_PASSCODE);
      } catch {
        // Primary admin email does not require admins/{uid} doc if email matches rule
      }
    } else {
      await ensureAdminFirebaseSession(ADMIN_PASSCODE);
    }
    return auth.currentUser;
  }, []);

  const createSection = useCallback(
    async (name: string) => {
      const cleanName = name.trim().slice(0, 60);
      if (!cleanName) return;
      const seriesId = toSeriesId(cleanName);

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to save series to Firestore.'
        );
      }

      await upsertDramaSeries({
        title: cleanName,
        seriesId,
        category: inferEpisodeCategory(cleanName),
        sortOrder: cloudSeries.length + 1,
      });

      setSessionCreatedSeriesIds((prev) => {
        const next = new Set(prev);
        next.add(seriesId);
        return next;
      });
      setDeletedIds(removeDeletedSeriesMarker(cleanName));
      setLocalSections(saveLocalSection(cleanName));
      setCloudSeries((prev) => {
        if (prev.some((s) => s.seriesId === seriesId)) return prev;
        return [
          ...prev,
          {
            id: seriesId,
            seriesId,
            title: cleanName,
            category: inferEpisodeCategory(cleanName),
            posterUrl: '',
            coverImage: 'none',
            synopsis: `${cleanName} drama series.`,
            episodeIds: [],
            sortOrder: prev.length + 1,
            isPublic: true,
          },
        ];
      });
    },
    [cloudSeries.length, ensureFirebaseAdminGrant]
  );

  const renameSection = useCallback(
    async (oldName: string, newName: string) => {
      const cleanNew = newName.trim().slice(0, 60);
      if (!cleanNew || cleanNew === oldName) return;
      const oldSeriesId = toSeriesId(oldName);
      const targetSeriesId = toSeriesId(cleanNew);

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page.'
        );
      }

      const matching = (cloudEpisodes.length > 0 ? cloudEpisodes : episodes).filter(
        (ep) => ep.series === oldName || getEpisodeSeriesId(ep) === oldSeriesId
      );
      for (const ep of matching) {
        await updateDramaEpisode(ep.id, {
          title: ep.title,
          series: cleanNew,
          seriesId: targetSeriesId,
          category: inferEpisodeCategory(cleanNew, ep.title, ep.category),
          episodeLabel: ep.episodeLabel,
          episodeNumber: ep.episodeNumber,
          duration: ep.duration,
          rewardCoins: ep.rewardCoins,
          posterUrl: ep.posterUrl || ep.thumbnailUrl || ep.coverImage || '',
          coverImage: ep.coverImage,
          thumbnailUrl: ep.thumbnailUrl,
          synopsis: ep.synopsis,
          creatorHandle: ep.creatorHandle,
          creatorId: ep.creatorId,
          creatorName: ep.creatorName,
          sponsorUrl: ep.sponsorUrl,
          youtubeUrl: ep.youtubeUrl,
          videoUrl: ep.videoUrl,
          startTime: ep.startTime,
          sortOrder: ep.sortOrder,
        });
      }
      if (matching.length === 0) {
        const prevSeries = cloudSeries.find(
          (s) => s.seriesId === oldSeriesId || s.title === oldName
        );
        await upsertDramaSeries({
          title: cleanNew,
          seriesId: targetSeriesId,
          category: prevSeries?.category || inferEpisodeCategory(cleanNew),
          posterUrl: prevSeries?.posterUrl || prevSeries?.coverImage || '',
          coverImage: prevSeries?.coverImage || 'none',
          synopsis: prevSeries?.synopsis || `${cleanNew} drama series.`,
          creatorHandle: prevSeries?.creatorHandle,
          creatorId: prevSeries?.creatorId,
          creatorName: prevSeries?.creatorName,
          sortOrder: prevSeries?.sortOrder ?? 1,
        });
      }
      await deleteDramaSeriesFromFirestore(oldSeriesId, []);

      setDeletedIds(removeDeletedSeriesMarker(cleanNew));
      const result = renameLocalSection(oldName, cleanNew);
      setLocalEpisodes(result.episodes);
      setLocalSections(result.sections);

      const now = Date.now();
      setCloudEpisodes((prev) =>
        prev.map((ep) =>
          ep.series === oldName || getEpisodeSeriesId(ep) === oldSeriesId
            ? {
                ...ep,
                series: cleanNew,
                seriesId: targetSeriesId,
                category: inferEpisodeCategory(cleanNew, ep.title, ep.category),
                updatedAtMs: now,
              }
            : ep
        )
      );
      setCloudSeries((prev) =>
        prev.map((s) =>
          s.seriesId === oldSeriesId || s.title === oldName
            ? { ...s, id: targetSeriesId, seriesId: targetSeriesId, title: cleanNew }
            : s
        )
      );
    },
    [cloudEpisodes, cloudSeries, ensureFirebaseAdminGrant, episodes]
  );

  const updateSeriesPoster = useCallback(
    async (
      seriesName: string,
      rawPosterUrl: string,
      category?: string,
      synopsis?: string,
      creatorHandle?: string,
      creatorId?: string,
      creatorName?: string
    ) => {
      const cleanName = seriesName.trim().slice(0, 60);
      if (!cleanName) return;
      const resolvedSeriesId = toSeriesId(cleanName);
      const cleanPoster = sanitizePosterUrl(rawPosterUrl);
      const resolvedCategory = inferEpisodeCategory(cleanName, undefined, category);
      const resolvedSynopsis = (synopsis?.trim() || `${cleanName} drama series.`).slice(0, 240);
      const hasCreatorHandle = creatorHandle !== undefined;
      const cleanCreatorHandle = normalizeCreatorHandle(creatorHandle);
      const hasCreatorId = creatorId !== undefined;
      const cleanCreatorId = (creatorId || '').trim().slice(0, 80);
      const hasCreatorName = creatorName !== undefined;
      const cleanCreatorName = (creatorName || '').trim().slice(0, 80);

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page.'
        );
      }

      await upsertDramaSeries({
        title: cleanName,
        seriesId: resolvedSeriesId,
        category: resolvedCategory,
        posterUrl: cleanPoster,
        coverImage: cleanPoster || 'none',
        synopsis: resolvedSynopsis,
        creatorHandle: hasCreatorHandle ? cleanCreatorHandle : undefined,
        creatorId: hasCreatorId ? cleanCreatorId : undefined,
        creatorName: hasCreatorName ? cleanCreatorName : undefined,
        forcePosterUpdate: true,
      });

      setDeletedIds(removeDeletedSeriesMarker(cleanName));
      setLocalSections(saveLocalSection(cleanName));

      setCloudSeries((prev) => {
        const exists = prev.some(
          (s) => s.seriesId === resolvedSeriesId || s.title === cleanName
        );
        if (!exists) {
          return [
            ...prev,
            {
              id: resolvedSeriesId,
              seriesId: resolvedSeriesId,
              title: cleanName,
              category: resolvedCategory,
              posterUrl: cleanPoster,
              coverImage: cleanPoster || 'none',
              synopsis: resolvedSynopsis,
              creatorHandle: cleanCreatorHandle,
              ...(cleanCreatorId ? { creatorId: cleanCreatorId } : {}),
              ...(cleanCreatorName ? { creatorName: cleanCreatorName } : {}),
              episodeIds: [],
              sortOrder: prev.length + 1,
              isPublic: true,
            },
          ];
        }
        return prev.map((s) =>
          s.seriesId === resolvedSeriesId || s.title === cleanName
            ? {
                ...s,
                category: resolvedCategory,
                posterUrl: cleanPoster,
                coverImage: cleanPoster || 'none',
                synopsis: resolvedSynopsis,
                ...(hasCreatorHandle ? { creatorHandle: cleanCreatorHandle } : {}),
                ...(hasCreatorId ? { creatorId: cleanCreatorId } : {}),
                ...(hasCreatorName ? { creatorName: cleanCreatorName } : {}),
              }
            : s
        );
      });
    },
    [ensureFirebaseAdminGrant]
  );

  const deleteSection = useCallback(
    async (name: string, removeEpisodes = true) => {
      const targetSeriesId = toSeriesId(name);
      const matching = episodes.filter(
        (ep) => ep.series === name || getEpisodeSeriesId(ep) === targetSeriesId
      );

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to delete from Firestore.'
        );
      }

      // Persist delete to Firestore (deleteDoc) and await completion
      const pendingDeleteKeys = [
        targetSeriesId,
        name,
        ...(removeEpisodes ? matching.map((m) => m.id) : []),
      ];
      pendingDeleteKeys.forEach((id) => inFlightDeleteIdsRef.current.add(id));
      try {
        await deleteDramaSeriesFromFirestore(
          targetSeriesId,
          removeEpisodes ? matching.map((m) => m.id) : []
        );
      } finally {
        pendingDeleteKeys.forEach((id) => inFlightDeleteIdsRef.current.delete(id));
      }

      // Once Firestore delete succeeds, update local tracking and cache
      setSessionCreatedSeriesIds((prev) => {
        if (!prev.has(targetSeriesId)) return prev;
        const next = new Set(prev);
        next.delete(targetSeriesId);
        return next;
      });
      const result = deleteLocalSection(name, removeEpisodes);
      const nextDeleted = recordDeletedIds([
        targetSeriesId,
        ...result.deletedIds,
        ...(removeEpisodes ? matching.map((m) => m.id) : []),
      ]);
      setDeletedIds(nextDeleted);
      setLocalEpisodes(result.episodes);
      setLocalSections(result.sections);

      setCloudSeries((prev) =>
        prev.filter((s) => s.seriesId !== targetSeriesId && s.title !== name)
      );

      if (removeEpisodes) {
        const removedIds = new Set(matching.map((m) => m.id));
        setCloudEpisodes((prev) =>
          prev.filter(
            (ep) =>
              !removedIds.has(ep.id) &&
              ep.series !== name &&
              getEpisodeSeriesId(ep) !== targetSeriesId
          )
        );
      }
    },
    [ensureFirebaseAdminGrant, episodes]
  );

  const addEpisode = useCallback(
    async (input: CatalogEpisodeInput & { sortOrder: number }) => {
      const episodeId = `ep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const resolvedSeriesId = toSeriesId(input.series);
      const resolvedCategory = inferEpisodeCategory(input.series, input.title, input.category);
      const incomingVideoKey = getCanonicalVideoKey(input.videoUrl || input.youtubeUrl);

      if (incomingVideoKey) {
        const duplicateEp = episodes.find(
          (ep) =>
            getEpisodeSeriesId(ep) === resolvedSeriesId &&
            getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl) === incomingVideoKey
        );
        if (duplicateEp) {
          throw new Error(
            `Duplicate blocked: "${duplicateEp.episodeLabel}" ("${duplicateEp.title}") already uses this video URL in "${input.series}".`
          );
        }
      }

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to save episodes to Firestore.'
        );
      }

      const cleanCreatorHandle = normalizeCreatorHandle(input.creatorHandle);
      const cleanCreatorId = (input.creatorId || '').trim().slice(0, 80);
      const cleanCreatorName = (input.creatorName || '').trim().slice(0, 80);
      const normalizedInput: CatalogEpisodeInput & { sortOrder: number; id: string } = {
        ...input,
        id: episodeId,
        seriesId: resolvedSeriesId,
        category: resolvedCategory,
        creatorHandle: cleanCreatorHandle,
        creatorId: cleanCreatorId,
        creatorName: cleanCreatorName,
      };

      // Persist to Firestore and await completion
      await addDramaEpisode(normalizedInput);
      const createdPoster = sanitizePosterUrl(
        normalizedInput.posterUrl || normalizedInput.thumbnailUrl || normalizedInput.coverImage || ''
      );
      await upsertDramaSeries({
        title: input.series,
        seriesId: resolvedSeriesId,
        category: resolvedCategory,
        posterUrl: createdPoster,
        coverImage: createdPoster || 'none',
        synopsis: input.synopsis,
        creatorHandle: input.creatorHandle !== undefined ? cleanCreatorHandle : undefined,
        creatorId: input.creatorId !== undefined ? cleanCreatorId : undefined,
        creatorName: input.creatorName !== undefined ? cleanCreatorName : undefined,
        forcePosterUpdate: !!createdPoster,
      });

      setDeletedIds(removeDeletedSeriesMarker(resolvedSeriesId));
      const nextList = addLocalEpisode(normalizedInput);
      const createdEp = nextList.find((ep) => ep.id === episodeId);
      setLocalEpisodes(nextList);
      setLocalSections(loadLocalSections(nextList));

      if (createdEp) {
        setCloudEpisodes((prev) => deduplicateEpisodeList([...prev, createdEp]));
        setCloudSeries((prev) => {
          const exists = prev.some((s) => s.seriesId === resolvedSeriesId);
          if (!exists) {
            return [
              ...prev,
              {
                id: resolvedSeriesId,
                seriesId: resolvedSeriesId,
                title: createdEp.series,
                category: resolvedCategory,
                posterUrl: createdPoster,
                coverImage: createdPoster || 'none',
                synopsis: createdEp.synopsis,
                creatorHandle: cleanCreatorHandle,
                ...(cleanCreatorId ? { creatorId: cleanCreatorId } : {}),
                ...(cleanCreatorName ? { creatorName: cleanCreatorName } : {}),
                episodeIds: [episodeId],
                sortOrder: input.sortOrder,
                isPublic: true,
              },
            ];
          }
          return prev.map((s) =>
            s.seriesId === resolvedSeriesId
              ? {
                  ...s,
                  posterUrl: createdPoster || s.posterUrl || '',
                  coverImage: createdPoster || s.coverImage || 'none',
                  ...(input.creatorHandle !== undefined ? { creatorHandle: cleanCreatorHandle } : {}),
                  ...(input.creatorId !== undefined ? { creatorId: cleanCreatorId } : {}),
                  ...(input.creatorName !== undefined ? { creatorName: cleanCreatorName } : {}),
                  episodeIds: Array.from(new Set([...(s.episodeIds || []), episodeId])),
                }
              : s
          );
        });
      }
    },
    [ensureFirebaseAdminGrant, episodes]
  );

  const updateEpisode = useCallback(
    async (episodeId: string, input: CatalogEpisodeInput) => {
      const resolvedSeriesId = toSeriesId(input.series);
      const resolvedCategory = inferEpisodeCategory(input.series, input.title, input.category);
      const incomingVideoKey = getCanonicalVideoKey(input.videoUrl || input.youtubeUrl);

      if (incomingVideoKey) {
        const duplicateEp = episodes.find(
          (ep) =>
            ep.id !== episodeId &&
            getEpisodeSeriesId(ep) === resolvedSeriesId &&
            getCanonicalVideoKey(ep.videoUrl || ep.youtubeUrl) === incomingVideoKey
        );
        if (duplicateEp) {
          throw new Error(
            `Duplicate blocked: "${duplicateEp.episodeLabel}" ("${duplicateEp.title}") already uses this video URL in "${input.series}".`
          );
        }
      }

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to update episodes in Firestore.'
        );
      }

      const matchedSortOrder =
        episodes.find((ep) => ep.id === episodeId)?.sortOrder ?? 1;

      const cleanCreatorHandle = normalizeCreatorHandle(input.creatorHandle);
      const cleanCreatorId = (input.creatorId || '').trim().slice(0, 80);
      const cleanCreatorName = (input.creatorName || '').trim().slice(0, 80);
      const normalizedInput: CatalogEpisodeInput = {
        ...input,
        seriesId: resolvedSeriesId,
        category: resolvedCategory,
        creatorHandle: input.creatorHandle !== undefined ? cleanCreatorHandle : undefined,
        creatorId: input.creatorId !== undefined ? cleanCreatorId : undefined,
        creatorName: input.creatorName !== undefined ? cleanCreatorName : undefined,
      };

      // Persist to Firestore and await completion
      await updateDramaEpisode(episodeId, {
        ...normalizedInput,
        sortOrder: matchedSortOrder,
      });

      setDeletedIds(removeDeletedSeriesMarker(resolvedSeriesId));
      const nextList = updateLocalEpisode(episodeId, normalizedInput);
      const updatedEp = nextList.find((ep) => ep.id === episodeId);
      setLocalEpisodes(nextList);
      setLocalSections(loadLocalSections(nextList));

      if (updatedEp) {
        setCloudEpisodes((prev) => {
          const found = prev.some((ep) => ep.id === episodeId);
          return found
            ? prev.map((ep) => (ep.id === episodeId ? updatedEp : ep))
            : deduplicateEpisodeList([...prev, updatedEp]);
        });
        const updatedPoster = sanitizePosterUrl(
          updatedEp.posterUrl || updatedEp.thumbnailUrl || updatedEp.coverImage || ''
        );
        if (updatedPoster || input.creatorHandle !== undefined || input.creatorId !== undefined) {
          setCloudSeries((prev) =>
            prev.map((s) =>
              s.seriesId === resolvedSeriesId
                ? {
                    ...s,
                    category: resolvedCategory,
                    ...(updatedPoster
                      ? { posterUrl: updatedPoster, coverImage: updatedPoster }
                      : {}),
                    ...(input.creatorHandle !== undefined
                      ? { creatorHandle: cleanCreatorHandle }
                      : {}),
                    ...(input.creatorId !== undefined
                      ? { creatorId: cleanCreatorId }
                      : {}),
                    ...(input.creatorName !== undefined
                      ? { creatorName: cleanCreatorName }
                      : {}),
                    synopsis: updatedEp.synopsis || s.synopsis,
                  }
                : s
            )
          );
        }
      }
    },
    [ensureFirebaseAdminGrant, episodes]
  );

  const deleteEpisode = useCallback(
    async (episodeId: string) => {
      const targetEp = episodes.find((ep) => ep.id === episodeId);
      const seriesIdHint = targetEp ? getEpisodeSeriesId(targetEp) : undefined;

      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to delete from Firestore.'
        );
      }

      // Persist delete to Firestore (deleteDoc) and await completion
      inFlightDeleteIdsRef.current.add(episodeId);
      try {
        await deleteDramaEpisode(episodeId, seriesIdHint);
      } finally {
        inFlightDeleteIdsRef.current.delete(episodeId);
      }

      setDeletedIds(recordDeletedIds([episodeId]));
      const nextList = deleteLocalEpisode(episodeId);
      setLocalEpisodes(nextList);
      setLocalSections(loadLocalSections(nextList));
      setCloudEpisodes((prev) => prev.filter((ep) => ep.id !== episodeId));
      if (seriesIdHint) {
        setCloudSeries((prev) =>
          prev.map((s) =>
            s.seriesId === seriesIdHint
              ? { ...s, episodeIds: (s.episodeIds || []).filter((id) => id !== episodeId) }
              : s
          )
        );
      }
    },
    [ensureFirebaseAdminGrant, episodes]
  );

  const reorderSeries = useCallback(
    async (orderedSeriesNames: string[]) => {
      const activeUser = await ensureFirebaseAdminGrant();
      if (!activeUser) {
        throw new Error(
          'Firestore write blocked: Admin Google account (gerinaicker04@gmail.com) is not connected. Sign in at the top of the Admin page to reorder series.'
        );
      }

      const orderMap = new Map<string, number>();
      orderedSeriesNames.forEach((name, idx) => orderMap.set(name.trim(), idx));

      if (cloudEpisodes.length > 0) {
        const sortedCloud = [...cloudEpisodes]
          .sort((a, b) => {
            const idxA = orderMap.get(a.series?.trim() || '') ?? 9999;
            const idxB = orderMap.get(b.series?.trim() || '') ?? 9999;
            if (idxA !== idxB) return idxA - idxB;
            return (a.sortOrder || 0) - (b.sortOrder || 0);
          })
          .map((ep, idx) => ({ id: ep.id, sortOrder: idx + 1 }));
        await reorderDramaEpisodes(sortedCloud);
      }

      const result = reorderLocalSeries(orderedSeriesNames);
      setLocalSections(result.sections);
      setLocalEpisodes(result.episodes);
      setCloudEpisodes((prev) =>
        [...prev]
          .sort((a, b) => {
            const idxA = orderMap.get(a.series?.trim() || '') ?? 9999;
            const idxB = orderMap.get(b.series?.trim() || '') ?? 9999;
            if (idxA !== idxB) return idxA - idxB;
            return (a.sortOrder || 0) - (b.sortOrder || 0);
          })
          .map((ep, idx) => ({ ...ep, sortOrder: idx + 1 }))
      );
    },
    [cloudEpisodes, ensureFirebaseAdminGrant]
  );

  const restoreCatalogDefaults = useCallback(async () => {
    const activeUser = await ensureFirebaseAdminGrant();
    if (activeUser) {
      await restoreDefaultEpisodes();
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem('dramawin_deleted_ids_v1');
        window.localStorage.removeItem(KNOWN_CLOUD_EP_IDS_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    setDeletedIds([]);
    setSessionCreatedSeriesIds(new Set());

    const [epSnap, seriesSnap] = await Promise.all([
      getDocs(collection(db, 'episodes')),
      getDocs(collection(db, 'series')),
    ]);

    const freshSeries: DramaSeries[] = seriesSnap.docs
      .map((d) => {
        const data = d.data() as Omit<DramaSeries, 'id'>;
        const posterUrl = sanitizePosterUrl(data.posterUrl || data.coverImage || '');
        return {
          id: d.id,
          ...data,
          seriesId: data.seriesId || d.id,
          posterUrl,
          coverImage: posterUrl || 'none',
        };
      })
      .filter((s) => s.isPublic !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    const freshEpisodes: DramaEpisode[] = deduplicateEpisodeList(
      epSnap.docs
        .map((d) => {
          const data = d.data() as Omit<DramaEpisode, 'id'>;
          const mediaLink = (data.videoUrl || data.youtubeUrl || '').trim();
          const posterUrl =
            sanitizePosterUrl(data.posterUrl || data.thumbnailUrl || data.coverImage || '') ||
            (mediaLink ? getYouTubeThumbnailUrl(mediaLink) || '' : '');
          return {
            id: d.id,
            ...data,
            seriesId: getEpisodeSeriesId(data),
            category: inferEpisodeCategory(data.series, data.title, data.category),
            posterUrl,
            coverImage: posterUrl,
            thumbnailUrl: posterUrl,
            youtubeUrl: mediaLink,
            videoUrl: mediaLink,
          };
        })
        .filter((ep) => ep.isPublic !== false && !isLegacyBrokenEpisode(ep))
    );

    const saved = saveLocalEpisodes(freshEpisodes);
    setLocalEpisodes(saved);
    setLocalSections(loadLocalSections(saved));
    setSeriesError(null);
    setEpisodesError(null);
    setCloudSeriesLoaded(true);
    setCloudSeries(freshSeries);
    setCloudEpisodesLoaded(true);
    setCloudEpisodes(freshEpisodes);
    writeKnownCloudIds(freshEpisodes.map((ep) => ep.id));
  }, [ensureFirebaseAdminGrant]);

  const catalogError = useMemo(() => {
    const msgs = [seriesError, episodesError].filter(Boolean);
    return msgs.length > 0 ? msgs.join(' | ') : null;
  }, [seriesError, episodesError]);

  const cloudCatalogLoaded = cloudSeriesLoaded && cloudEpisodesLoaded;

  const value = useMemo<CatalogContextValue>(
    () => ({
      episodes,
      sections,
      cloudSeries,
      approvedCreators,
      deletedIds,
      catalogError,
      cloudCatalogLoaded,
      createSection,
      renameSection,
      deleteSection,
      updateSeriesPoster,
      addEpisode,
      updateEpisode,
      deleteEpisode,
      reorderSeries,
      restoreCatalogDefaults,
    }),
    [
      episodes,
      sections,
      cloudSeries,
      approvedCreators,
      deletedIds,
      catalogError,
      cloudCatalogLoaded,
      createSection,
      renameSection,
      deleteSection,
      updateSeriesPoster,
      addEpisode,
      updateEpisode,
      deleteEpisode,
      reorderSeries,
      restoreCatalogDefaults,
    ]
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
};

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error('useCatalog must be used inside a CatalogProvider.');
  }
  return ctx;
}
