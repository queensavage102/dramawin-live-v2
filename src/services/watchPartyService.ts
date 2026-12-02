import { signInAnonymously, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { buildYouTubeNoCookieEmbedUrl } from '../../api/_dramaFeedCore';
import {
  DAILYMOTION_PLAYER_ID,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  extractYouTubeId,
  getCleanDailymotionId,
  isDirectVideoStreamUrl,
  isValidDailymotionId,
  sanitizeMediaUrl,
  sanitizePosterUrl,
  toSeriesId,
} from '../constants';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  DramaEpisode,
  WatchPartyEmoji,
  WatchPartyMessage,
  WatchPartyParticipant,
  WatchPartyReaction,
  WatchPartyRoom,
} from '../types';
import { isEnglishCatalogTitle, isYouTubeVideoMarkedInvalid } from '../utils/modernCatalog';

const PARTY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACTIVE_WATCH_PARTY_STORAGE_KEY = 'dramawin_active_watch_party_v2';
const DRAMAWIN_USER_ID_STORAGE_KEY = 'dramawin_user_id';

export function getOrCreateDramawinUserId(): string {
  const generated = `dw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  if (typeof window === 'undefined' || !window.localStorage) {
    return generated;
  }
  try {
    const existing = (window.localStorage.getItem(DRAMAWIN_USER_ID_STORAGE_KEY) || '').trim();
    if (/^[a-zA-Z0-9_\-]{6,128}$/.test(existing)) {
      return existing;
    }
    window.localStorage.setItem(DRAMAWIN_USER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return generated;
  }
}

export function isWatchPartyRoomHost(room: Partial<WatchPartyRoom> | null | undefined): boolean {
  if (!room) return false;
  const userId = getOrCreateDramawinUserId();
  if (room.hostId && room.hostId.trim() === userId) {
    return true;
  }
  if (auth.currentUser?.uid && room.hostUid && room.hostUid === auth.currentUser.uid) {
    return true;
  }
  return false;
}

export interface StoredWatchPartySession {
  roomId: string;
  role: 'host' | 'guest';
  savedAtMs: number;
}

export function normalizeRoomCode(raw: string): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 64);
}

export function generateWatchPartyRoomId(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += PARTY_CODE_CHARS[Math.floor(Math.random() * PARTY_CODE_CHARS.length)];
  }
  return `DW-${suffix}`;
}

export async function ensureWatchPartyAuth(): Promise<User> {
  if (auth.currentUser) {
    return auth.currentUser;
  }
  const cred = await signInAnonymously(auth);
  return cred.user;
}

function saveLocalActiveSession(roomId: string, role: 'host' | 'guest'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return;
  try {
    const payload: StoredWatchPartySession = {
      roomId: cleanId,
      role,
      savedAtMs: Date.now(),
    };
    window.localStorage.setItem(ACTIVE_WATCH_PARTY_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota restrictions
  }
}

function loadLocalActiveSession(): StoredWatchPartySession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_WATCH_PARTY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWatchPartySession>;
    const roomId = normalizeRoomCode(parsed.roomId || '');
    if (roomId.length < 4) return null;
    const savedAtMs = typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : 0;
    if (savedAtMs > 0 && Date.now() - savedAtMs > 24 * 60 * 60 * 1000) {
      window.localStorage.removeItem(ACTIVE_WATCH_PARTY_STORAGE_KEY);
      return null;
    }
    return {
      roomId,
      role: parsed.role === 'host' ? 'host' : 'guest',
      savedAtMs,
    };
  } catch {
    return null;
  }
}

function clearLocalActiveSession(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ACTIVE_WATCH_PARTY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const UNLOCKED_WATCH_PARTY_STORAGE_KEY = 'dramawin_unlocked_watch_party_rooms_v1';

export function loadLocalUnlockedWatchPartyRoomIds(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(UNLOCKED_WATCH_PARTY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((id) => normalizeRoomCode(typeof id === 'string' ? id : ''))
      .filter((id) => id.length >= 4)
      .slice(-20);
  } catch {
    return [];
  }
}

export async function markWatchPartyRoomUnlocked(roomId: string): Promise<string[]> {
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return loadLocalUnlockedWatchPartyRoomIds();
  const nextLocal = Array.from(new Set([...loadLocalUnlockedWatchPartyRoomIds(), cleanId])).slice(-20);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(UNLOCKED_WATCH_PARTY_STORAGE_KEY, JSON.stringify(nextLocal));
    } catch {
      // Ignore storage errors
    }
  }
  try {
    const user = await ensureWatchPartyAuth();
    const sessionRef = doc(db, 'watchPartySessions', user.uid);
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const existingUnlocked = Array.isArray(snap.data()?.unlockedRoomIds)
        ? (snap.data().unlockedRoomIds as unknown[]).filter((x): x is string => typeof x === 'string')
        : [];
      const merged = Array.from(new Set([...existingUnlocked, cleanId])).slice(-20);
      await updateDoc(sessionRef, {
        unlockedRoomIds: merged,
        updatedAt: serverTimestamp(),
      });
      return merged;
    }
    await setDoc(sessionRef, {
      uid: user.uid,
      activeRoomId: cleanId,
      activeRole: 'guest',
      unlockedRoomIds: [cleanId],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return [cleanId];
  } catch {
    return nextLocal;
  }
}

export async function saveWatchPartySessionState(
  roomId: string,
  role: 'host' | 'guest'
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return;
  saveLocalActiveSession(cleanId, role);

  try {
    const user = await ensureWatchPartyAuth();
    const sessionRef = doc(db, 'watchPartySessions', user.uid);
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const existingUnlocked = Array.isArray(snap.data()?.unlockedRoomIds)
        ? (snap.data().unlockedRoomIds as unknown[])
            .filter((x): x is string => typeof x === 'string')
            .slice(-20)
        : [];
      await updateDoc(sessionRef, {
        activeRoomId: cleanId,
        activeRole: role,
        unlockedRoomIds: existingUnlocked,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(sessionRef, {
        uid: user.uid,
        activeRoomId: cleanId,
        activeRole: role,
        unlockedRoomIds: loadLocalUnlockedWatchPartyRoomIds().slice(-20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // LocalStorage remains persisted for refresh / WhatsApp share resume
  }
}

export async function clearActiveWatchPartySessionState(): Promise<void> {
  clearLocalActiveSession();
  try {
    const user = auth.currentUser;
    if (!user) return;
    const sessionRef = doc(db, 'watchPartySessions', user.uid);
    const snap = await getDoc(sessionRef);
    if (!snap.exists()) return;
    await updateDoc(sessionRef, {
      activeRoomId: '',
      activeRole: 'guest',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient clear failure
  }
}

export async function loadRestorableWatchPartySession(): Promise<StoredWatchPartySession | null> {
  const local = loadLocalActiveSession();
  if (local) return local;

  try {
    const user = await ensureWatchPartyAuth();
    const snap = await getDoc(doc(db, 'watchPartySessions', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data() as { activeRoomId?: unknown; activeRole?: unknown };
    const roomId = normalizeRoomCode(typeof data.activeRoomId === 'string' ? data.activeRoomId : '');
    if (roomId.length < 4) return null;
    return {
      roomId,
      role: data.activeRole === 'host' ? 'host' : 'guest',
      savedAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

function sanitizeUsername(raw: string): string {
  const clean = (raw || '').trim().replace(/\s+/g, ' ').slice(0, 32);
  return clean.length >= 2 ? clean : 'Player';
}

export function computeWatchPartyLiveTime(
  room: Partial<WatchPartyRoom> | null | undefined,
  nowMs = Date.now()
): number {
  if (!room) return 0;
  const base =
    typeof room.basePosition === 'number' && Number.isFinite(room.basePosition)
      ? Math.max(0, room.basePosition)
      : typeof room.currentTime === 'number' && Number.isFinite(room.currentTime)
        ? Math.max(0, room.currentTime)
        : 0;
  if (!room.isPlaying) {
    return Math.min(86400, base);
  }
  const anchorMs =
    typeof room.startedAt === 'number' && Number.isFinite(room.startedAt) && room.startedAt > 0
      ? room.startedAt
      : typeof room.playbackUpdatedAtMs === 'number' && Number.isFinite(room.playbackUpdatedAtMs)
        ? room.playbackUpdatedAtMs
        : nowMs;
  const elapsedSec = Math.max(0, (nowMs - anchorMs) / 1000);
  return Math.min(86400, base + elapsedSec);
}

export function buildCleanDailymotionPlayerUrl(rawIdOrUrl?: string | null): string {
  const cleanId = getCleanDailymotionId(rawIdOrUrl);
  if (!cleanId) return '';
  return `https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html?video=${encodeURIComponent(cleanId)}&loop=0&ui-start_screen_info=0&ui-start-screen-info=0`;
}

function buildEpisodeFields(episode: DramaEpisode) {
  const rawVideoUrl = sanitizeMediaUrl((episode.videoUrl || episode.youtubeUrl || '').trim());
  const extractedYt = extractYouTubeId(rawVideoUrl);
  const extractedDm = extractedYt ? null : getCleanDailymotionId(rawVideoUrl);
  const isDirectStream = !extractedYt && !extractedDm && isDirectVideoStreamUrl(rawVideoUrl);

  const youtubeId = extractedYt ? extractedYt.slice(0, 32) : '';
  const dmId =
    !youtubeId && extractedDm && isValidDailymotionId(extractedDm)
      ? extractedDm.slice(0, 32)
      : '';
  if (!youtubeId && !dmId && !isDirectStream) {
    throw new Error('This episode does not have a valid playable video stream.');
  }
  const safeVideoUrl = (
    youtubeId
      ? buildYouTubeNoCookieEmbedUrl(youtubeId)
      : dmId
        ? buildCleanDailymotionPlayerUrl(dmId)
        : rawVideoUrl
  ).slice(0, 500);

  const coverImage = sanitizePosterUrl(
    episode.coverImage || episode.posterUrl || episode.thumbnailUrl || ''
  ).slice(0, 2000);
  const archiveIdentifier = (episode.archiveIdentifier || '').trim().slice(0, 128);
  const cleanTitle = (episode.title || 'Featured Episode').trim().slice(0, 120);
  const seriesId = (
    (episode.seriesId || '').trim() || toSeriesId(episode.series || episode.title)
  ).slice(0, 128);
  const episodeIndex =
    typeof episode.sortOrder === 'number' && Number.isFinite(episode.sortOrder) && episode.sortOrder > 0
      ? Math.min(500, Math.floor(episode.sortOrder - 1))
      : 0;

  return {
    episodeId: (episode.id || 'episode-1').trim().slice(0, 128),
    title: cleanTitle,
    episodeTitle: cleanTitle,
    seriesTitle: (episode.series || cleanTitle || 'DramaWin').trim().slice(0, 80),
    episodeLabel: (episode.episodeLabel || 'EP 01').trim().slice(0, 32),
    category: (episode.category || 'Drama').trim().slice(0, 32),
    seriesId,
    episodeIndex,
    youtubeVideoId: youtubeId,
    youtubeId,
    dmId,
    dailymotionId: dmId,
    videoUrl: safeVideoUrl,
    ...(coverImage ? { coverImage } : {}),
    ...(archiveIdentifier ? { archiveIdentifier } : {}),
  };
}

export function episodeFromWatchPartyRoom(room: WatchPartyRoom): DramaEpisode {
  const ytId = extractYouTubeId(room.youtubeVideoId || room.youtubeId || room.videoUrl || '');
  const dmId = !ytId
    ? getCleanDailymotionId(room.dailymotionId || room.dmId || room.videoUrl) || ''
    : '';
  const directUrl =
    !ytId && !dmId && isDirectVideoStreamUrl(room.videoUrl) ? sanitizeMediaUrl(room.videoUrl) : '';
  const playerUrl = ytId
    ? buildYouTubeNoCookieEmbedUrl(ytId)
    : dmId
      ? buildCleanDailymotionPlayerUrl(dmId)
      : directUrl;
  const rawRoomTitle = room.title || room.episodeTitle || '';
  const safeTitle = isEnglishCatalogTitle(rawRoomTitle)
    ? rawRoomTitle
    : isEnglishCatalogTitle(room.seriesTitle)
      ? room.seriesTitle
      : 'Featured HD Episode';

  const epIdx =
    typeof room.episodeIndex === 'number' && Number.isFinite(room.episodeIndex) && room.episodeIndex >= 0
      ? Math.floor(room.episodeIndex)
      : 0;
  const liveStart = Math.max(
    0,
    Math.floor(
      typeof room.basePosition === 'number' && Number.isFinite(room.basePosition)
        ? room.basePosition
        : typeof room.currentTime === 'number' && Number.isFinite(room.currentTime)
          ? room.currentTime
          : 0
    )
  );

  return {
    id: room.episodeId,
    title: safeTitle,
    series: isEnglishCatalogTitle(room.seriesTitle) ? room.seriesTitle : safeTitle,
    seriesId: room.seriesId || toSeriesId(room.seriesTitle || safeTitle),
    category: room.category,
    episodeLabel: room.episodeLabel,
    duration: 'Full · Watch Party',
    rewardCoins: 1000,
    coverImage: room.coverImage || '',
    posterUrl: room.coverImage || '',
    thumbnailUrl: room.coverImage || '',
    synopsis: `Live Watch Party hosted by ${room.hostName}`,
    sponsorUrl: '',
    videoUrl: playerUrl,
    youtubeUrl: playerUrl,
    startTime: liveStart,
    sortOrder: epIdx + 1,
    isPublic: true,
    ...(room.archiveIdentifier ? { archiveIdentifier: room.archiveIdentifier } : {}),
  };
}

export function isWatchPartyRoomOpen(room: Partial<WatchPartyRoom> | null | undefined): boolean {
  return Boolean(
    room &&
      (room.status === 'waiting' || room.status === 'playing' || room.status === 'active')
  );
}

export function isWatchPartyPrivate(room: WatchPartyRoom | null | undefined): boolean {
  return Boolean(room && (room.isPrivate === true || room.isPublic === false));
}

export function getWatchPartyCapacity(room: WatchPartyRoom | null | undefined): number {
  if (isWatchPartyPrivate(room)) return WATCH_PARTY_PRIVATE_CAPACITY;
  if (room?.maxCapacity === WATCH_PARTY_PRIVATE_CAPACITY) return WATCH_PARTY_PRIVATE_CAPACITY;
  return WATCH_PARTY_PUBLIC_CAPACITY;
}

export async function createWatchPartyRoom(params: {
  episode: DramaEpisode;
  hostName: string;
  isPublic?: boolean;
}): Promise<WatchPartyRoom> {
  const user = await ensureWatchPartyAuth();
  const hostId = getOrCreateDramawinUserId();
  const roomId = generateWatchPartyRoomId();
  const safeHostName = sanitizeUsername(params.hostName);
  const epFields = buildEpisodeFields(params.episode);
  const nowMs = Date.now();
  const roomPath = `watchParties/${roomId}`;
  const isPublic = params.isPublic !== false;
  const isPrivate = !isPublic;
  const maxCapacity = isPublic ? WATCH_PARTY_PUBLIC_CAPACITY : WATCH_PARTY_PRIVATE_CAPACITY;

  const roomDocData = {
    roomId,
    roomCode: roomId,
    hostUid: user.uid,
    hostId,
    hostName: safeHostName,
    ...epFields,
    isPlaying: false,
    currentTime: 0,
    basePosition: 0,
    startedAt: 0,
    playbackUpdatedAtMs: nowMs,
    status: 'waiting' as const,
    isPublic,
    isPrivate,
    maxCapacity,
    viewerCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'watchParties', roomId), roomDocData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }

  saveLocalActiveSession(roomId, 'host');
  await joinWatchPartyRoom(roomId, safeHostName, 'host');

  return {
    ...roomDocData,
    createdAt: undefined,
    updatedAt: undefined,
  };
}

export async function fetchWatchPartyRoom(rawRoomId: string): Promise<WatchPartyRoom | null> {
  const roomId = normalizeRoomCode(rawRoomId);
  if (roomId.length < 4) return null;
  await ensureWatchPartyAuth();
  const roomPath = `watchParties/${roomId}`;

  try {
    const snap = await getDoc(doc(db, 'watchParties', roomId));
    if (!snap.exists()) return null;
    const room = snap.data() as WatchPartyRoom;
    if (!isWatchPartyRoomOpen(room)) return null;
    return room;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }
}

export function subscribeWatchPartyRoom(
  roomId: string,
  onData: (room: WatchPartyRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = normalizeRoomCode(roomId);
  const roomPath = `watchParties/${cleanId}`;
  return onSnapshot(
    doc(db, 'watchParties', cleanId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as WatchPartyRoom);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, roomPath);
      }
    }
  );
}

export function subscribePublicWatchParties(
  onData: (rooms: WatchPartyRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const waitingRooms = new Map<string, WatchPartyRoom>();
  const playingRooms = new Map<string, WatchPartyRoom>();

  const emitMerged = () => {
    const merged = new Map<string, WatchPartyRoom>();
    waitingRooms.forEach((r, id) => merged.set(id, r));
    playingRooms.forEach((r, id) => merged.set(id, r));
    const list = Array.from(merged.values())
      .filter((r) => {
        const roomYtId = extractYouTubeId(r.youtubeVideoId || r.youtubeId || r.videoUrl || '');
        if (roomYtId && isYouTubeVideoMarkedInvalid(roomYtId)) return false;
        return (
          isWatchPartyRoomOpen(r) &&
          r.isPublic === true &&
          r.isPrivate !== true &&
          isEnglishCatalogTitle(r.title || r.episodeTitle)
        );
      })
      .sort((a, b) => (b.playbackUpdatedAtMs || 0) - (a.playbackUpdatedAtMs || 0));
    onData(list);
  };

  const qWaiting = query(
    collection(db, 'watchParties'),
    where('isPublic', '==', true),
    where('status', '==', 'waiting'),
    limit(20)
  );
  const qPlaying = query(
    collection(db, 'watchParties'),
    where('isPublic', '==', true),
    where('status', '==', 'playing'),
    limit(20)
  );

  const handleErr = (error: Error) => {
    if (onError) {
      onError(error);
    } else {
      handleFirestoreError(error, OperationType.LIST, 'watchParties');
    }
  };

  const unsubWaiting = onSnapshot(
    qWaiting,
    (snap) => {
      waitingRooms.clear();
      snap.docs.forEach((d) => {
        const r = d.data() as WatchPartyRoom;
        waitingRooms.set(r.roomId, r);
      });
      emitMerged();
    },
    handleErr
  );

  const unsubPlaying = onSnapshot(
    qPlaying,
    (snap) => {
      playingRooms.clear();
      snap.docs.forEach((d) => {
        const r = d.data() as WatchPartyRoom;
        playingRooms.set(r.roomId, r);
      });
      emitMerged();
    },
    handleErr
  );

  return () => {
    unsubWaiting();
    unsubPlaying();
  };
}

export async function isWatchPartyRoomFull(
  room: WatchPartyRoom
): Promise<{ full: boolean; viewerCount: number; capacity: number }> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(room.roomId);
  const capacity = getWatchPartyCapacity(room);
  const cutoff = Date.now() - 120_000;
  const isHostUser = isWatchPartyRoomHost(room);

  try {
    const q = query(
      collection(db, 'watchParties', cleanId, 'participants'),
      where('roomId', '==', cleanId),
      limit(40)
    );
    const snap = await getDocs(q);
    let alreadyInRoom = isHostUser;
    let activeCount = 0;

    snap.docs.forEach((d) => {
      const p = d.data() as WatchPartyParticipant;
      if (p.uid === user.uid) {
        alreadyInRoom = true;
      }
      if (p.role === 'host' || (p.lastSeenMs || 0) >= cutoff) {
        activeCount += 1;
      }
    });

    const viewerCount = Math.max(1, activeCount);
    return {
      full: !alreadyInRoom && activeCount >= capacity,
      viewerCount,
      capacity,
    };
  } catch {
    const fallbackCount = Math.max(1, room.viewerCount || 1);
    return {
      full: !isHostUser && fallbackCount >= capacity,
      viewerCount: fallbackCount,
      capacity,
    };
  }
}

export async function syncWatchPartyViewerCount(
  roomId: string,
  viewerCount: number
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  const safeCount = Math.max(
    1,
    Math.min(WATCH_PARTY_PUBLIC_CAPACITY, Math.round(Number.isFinite(viewerCount) ? viewerCount : 1))
  );
  try {
    await updateDoc(doc(db, 'watchParties', cleanId), {
      viewerCount: safeCount,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient viewer count sync errors
  }
}

export async function joinWatchPartyRoom(
  roomId: string,
  username: string,
  role: 'host' | 'guest'
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const safeName = sanitizeUsername(username);
  const participantPath = `watchParties/${cleanId}/participants/${user.uid}`;
  const partRef = doc(db, 'watchParties', cleanId, 'participants', user.uid);

  try {
    const existing = await getDoc(partRef);
    if (existing.exists()) {
      await updateDoc(partRef, {
        username: safeName,
        ...(role === 'host' ? { isReady: true } : {}),
        lastSeenMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } else {
      if (role !== 'host') {
        const roomSnap = await getDoc(doc(db, 'watchParties', cleanId));
        if (!roomSnap.exists()) {
          throw new Error(`Watch Lobby "${cleanId}" was not found.`);
        }
        const roomData = roomSnap.data() as WatchPartyRoom;
        if (!isWatchPartyRoomOpen(roomData)) {
          throw new Error(`Watch Lobby "${cleanId}" has ended.`);
        }
        const capacity = getWatchPartyCapacity(roomData);
        const cutoff = Date.now() - 120_000;
        const partSnap = await getDocs(
          query(
            collection(db, 'watchParties', cleanId, 'participants'),
            where('roomId', '==', cleanId),
            limit(40)
          )
        );
        const activeCount = partSnap.docs.filter((d) => {
          const p = d.data() as WatchPartyParticipant;
          return p.role === 'host' || (p.lastSeenMs || 0) >= cutoff;
        }).length;
        if (activeCount >= capacity) {
          throw new Error(
            `Room Full (${activeCount}/${capacity}). This Watch Lobby has reached maximum capacity.`
          );
        }
      }

      await setDoc(partRef, {
        roomId: cleanId,
        uid: user.uid,
        username: safeName,
        role,
        isReady: role === 'host',
        lastSeenMs: Date.now(),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && /Room Full|was not found|has ended/i.test(error.message)) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, participantPath);
  }
}

export async function heartbeatWatchPartyParticipant(
  roomId: string,
  username: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  const partRef = doc(db, 'watchParties', cleanId, 'participants', user.uid);
  try {
    await updateDoc(partRef, {
      username: sanitizeUsername(username),
      lastSeenMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient heartbeat errors if room ended
  }
}

export async function setWatchPartyParticipantReady(
  roomId: string,
  isReady: boolean
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const participantPath = `watchParties/${cleanId}/participants/${user.uid}`;
  const partRef = doc(db, 'watchParties', cleanId, 'participants', user.uid);
  try {
    await updateDoc(partRef, {
      isReady: Boolean(isReady),
      lastSeenMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, participantPath);
  }
}

export async function leaveWatchPartyRoom(roomId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  try {
    await deleteDoc(doc(db, 'watchParties', cleanId, 'participants', user.uid));
  } catch {
    // Ignore cleanup failures
  }
}

export function subscribeWatchPartyParticipants(
  roomId: string,
  onData: (participants: WatchPartyParticipant[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = normalizeRoomCode(roomId);
  const path = `watchParties/${cleanId}/participants`;
  const q = query(
    collection(db, 'watchParties', cleanId, 'participants'),
    where('roomId', '==', cleanId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const cutoff = Date.now() - 120_000;
      const list = snap.docs
        .map((d) => d.data() as WatchPartyParticipant)
        .filter((p) => p.role === 'host' || (p.lastSeenMs || 0) >= cutoff)
        .sort((a, b) => (a.role === 'host' ? -1 : b.role === 'host' ? 1 : b.lastSeenMs - a.lastSeenMs));
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function syncWatchPartyPlayback(
  roomId: string,
  playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }
): Promise<void> {
  const user = auth.currentUser || (await ensureWatchPartyAuth().catch(() => null));
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  const nowMs = Date.now();
  const safeTime = Math.max(
    0,
    Math.min(86400, Number.isFinite(playback.currentTime) ? playback.currentTime : 0)
  );
  const safeBase = Math.max(
    0,
    Math.min(
      86400,
      Number.isFinite(playback.basePosition) ? (playback.basePosition as number) : safeTime
    )
  );
  const safeStartedAt =
    typeof playback.startedAt === 'number' && Number.isFinite(playback.startedAt) && playback.startedAt > 0
      ? playback.startedAt
      : nowMs;
  try {
    await updateDoc(doc(db, 'watchParties', cleanId), {
      isPlaying: Boolean(playback.isPlaying),
      currentTime: Number(safeTime.toFixed(2)),
      basePosition: Number(safeBase.toFixed(2)),
      startedAt: safeStartedAt,
      playbackUpdatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient playback sync errors
  }
}

export async function startWatchPartyPlayback(
  roomId: string,
  youtubeVideoId?: string
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  const cleanYtId = youtubeVideoId ? extractYouTubeId(youtubeVideoId) || '' : '';
  const nowMs = Date.now();
  const path = `watchParties/${cleanId}`;
  try {
    await updateDoc(doc(db, 'watchParties', cleanId), {
      ...(cleanYtId ? { youtubeVideoId: cleanYtId, youtubeId: cleanYtId } : {}),
      status: 'playing',
      isPlaying: true,
      currentTime: 0,
      basePosition: 0,
      startedAt: nowMs,
      playbackUpdatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function switchWatchPartyEpisode(
  roomId: string,
  episode: DramaEpisode
): Promise<void> {
  await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const epFields = buildEpisodeFields(episode);
  const path = `watchParties/${cleanId}`;
  const nowMs = Date.now();
  const startSec =
    typeof episode.startTime === 'number' && Number.isFinite(episode.startTime)
      ? Math.max(0, Math.min(86400, Math.floor(episode.startTime)))
      : 0;

  try {
    await updateDoc(doc(db, 'watchParties', cleanId), {
      ...epFields,
      status: 'playing',
      isPlaying: true,
      currentTime: startSec,
      basePosition: startSec,
      startedAt: nowMs,
      playbackUpdatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endWatchPartyRoom(roomId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanId = normalizeRoomCode(roomId);
  try {
    await updateDoc(doc(db, 'watchParties', cleanId), {
      status: 'ended',
      isPlaying: false,
      playbackUpdatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if already ended
  }
}

export async function sendWatchPartyMessage(
  roomId: string,
  payload: {
    username: string;
    text: string;
    isSuper: boolean;
    emoji?: WatchPartyEmoji;
  }
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const cleanText = payload.text.trim().slice(0, 240);
  if (!cleanText) return;

  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `watchParties/${cleanId}/messages/${messageId}`;
  const isSuper = Boolean(payload.isSuper);

  try {
    await setDoc(doc(db, 'watchParties', cleanId, 'messages', messageId), {
      roomId: cleanId,
      uid: user.uid,
      username: sanitizeUsername(payload.username),
      text: cleanText,
      isSuper,
      superCost: isSuper ? 100 : 0,
      ...(payload.emoji ? { emoji: payload.emoji } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeWatchPartyMessages(
  roomId: string,
  onData: (messages: WatchPartyMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = normalizeRoomCode(roomId);
  const path = `watchParties/${cleanId}/messages`;
  const q = query(
    collection(db, 'watchParties', cleanId, 'messages'),
    where('roomId', '==', cleanId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WatchPartyMessage, 'id'>),
        }))
        .sort((a, b) => {
          const timeA = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
          const timeB = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
          if (timeA !== timeB) return timeA - timeB;
          return a.id.localeCompare(b.id);
        })
        .slice(-50);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function sendWatchPartyReaction(
  roomId: string,
  payload: {
    username: string;
    emoji: WatchPartyEmoji;
    isSuper: boolean;
    superCost?: number;
    vipLabel?: string;
  }
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const reactionId = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `watchParties/${cleanId}/reactions/${reactionId}`;
  const isSuper = Boolean(payload.isSuper);
  const superCost = isSuper ? (payload.superCost === 250 ? 250 : 100) : 0;
  const vipLabel = (payload.vipLabel || '').trim().slice(0, 32);

  try {
    await setDoc(doc(db, 'watchParties', cleanId, 'reactions', reactionId), {
      roomId: cleanId,
      uid: user.uid,
      username: sanitizeUsername(payload.username),
      emoji: payload.emoji,
      isSuper,
      superCost,
      ...(vipLabel ? { vipLabel } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeWatchPartyReactions(
  roomId: string,
  onData: (reactions: WatchPartyReaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanId = normalizeRoomCode(roomId);
  const path = `watchParties/${cleanId}/reactions`;
  const q = query(
    collection(db, 'watchParties', cleanId, 'reactions'),
    where('roomId', '==', cleanId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WatchPartyReaction, 'id'>),
        }))
        .sort((a, b) => {
          const timeA = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
          const timeB = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
          if (timeA !== timeB) return timeB - timeA;
          return b.id.localeCompare(a.id);
        })
        .slice(0, 20);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}
