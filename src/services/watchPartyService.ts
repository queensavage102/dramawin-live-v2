import { signInAnonymously } from 'firebase/auth';

export type Unsubscribe = () => void;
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
import { auth } from '../firebase';
import {
  DramaEpisode,
  WatchPartyEmoji,
  WatchPartyMessage,
  WatchPartyParticipant,
  WatchPartyReaction,
  WatchPartyRoom,
} from '../types';
import { isEnglishCatalogTitle } from '../utils/modernCatalog';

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

export function getWatchPartyClientUid(): string {
  return auth.currentUser?.uid || getOrCreateDramawinUserId();
}

export function isWatchPartyRoomHost(room: Partial<WatchPartyRoom> | null | undefined): boolean {
  if (!room) return false;
  const userId = getOrCreateDramawinUserId();
  if (room.hostId && room.hostId.trim() === userId) {
    return true;
  }
  const clientUid = getWatchPartyClientUid();
  if (room.hostUid && room.hostUid.trim() === clientUid) {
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
  let clean = (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 64);
  if (!clean) return '';
  if (/^DW[A-Z0-9]{4,8}$/.test(clean)) {
    clean = `DW-${clean.slice(2)}`;
  } else if (/^DW_[A-Z0-9]{4,8}$/.test(clean)) {
    clean = `DW-${clean.slice(3)}`;
  } else if (/^[A-Z0-9]{4,8}$/.test(clean) && !clean.startsWith('DW-')) {
    clean = `DW-${clean}`;
  }
  return clean;
}

export function generateWatchPartyRoomId(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += PARTY_CODE_CHARS[Math.floor(Math.random() * PARTY_CODE_CHARS.length)];
  }
  return `DW-${suffix}`;
}

export async function ensureWatchPartyAuth(): Promise<{ uid: string }> {
  if (auth.currentUser?.uid) {
    return { uid: auth.currentUser.uid };
  }
  try {
    const authPromise = signInAnonymously(auth);
    const timeoutPromise = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), 1500);
    });
    const cred = await Promise.race([authPromise, timeoutPromise]);
    if (cred && 'user' in cred && cred.user?.uid) {
      return { uid: cred.user.uid };
    }
  } catch {
    // Fallback to persistent local DramaWin user ID when Firebase Auth is unavailable
  }
  return { uid: getOrCreateDramawinUserId() };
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
  return nextLocal;
}

export async function saveWatchPartySessionState(
  roomId: string,
  role: 'host' | 'guest'
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return;
  saveLocalActiveSession(cleanId, role);
}

export async function clearActiveWatchPartySessionState(): Promise<void> {
  clearLocalActiveSession();
}

export async function loadRestorableWatchPartySession(): Promise<StoredWatchPartySession | null> {
  return loadLocalActiveSession();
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

  const resolvedCover =
    sanitizePosterUrl(room.coverImage || '') ||
    (room.seriesId === 'series-blindfolded-sovereign'
      ? 'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/VEGA_1796138522496.jpg'
      : room.seriesId === 'series-rivals-brother'
        ? 'https://pub-60fced167479412e94ffeaff88da3c47.r2.dev/Screenshot_20261202-202601~2.jpg'
        : '');

  return {
    id: room.episodeId,
    title: safeTitle,
    series: isEnglishCatalogTitle(room.seriesTitle) ? room.seriesTitle : safeTitle,
    seriesId: room.seriesId || toSeriesId(room.seriesTitle || safeTitle),
    category: room.category,
    episodeLabel: room.episodeLabel,
    duration: 'Full · Watch Party',
    rewardCoins: 1000,
    coverImage: resolvedCover,
    posterUrl: resolvedCover,
    thumbnailUrl: resolvedCover,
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
      room.status !== 'ended' &&
      (room.status === 'waiting' || room.status === 'playing' || room.status === 'active' || !room.status)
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

interface RoomPoller {
  roomCbs: Set<(room: WatchPartyRoom | null) => void>;
  participantCbs: Set<(participants: WatchPartyParticipant[]) => void>;
  messageCbs: Set<(messages: WatchPartyMessage[]) => void>;
  reactionCbs: Set<(reactions: WatchPartyReaction[]) => void>;
  timer: number | null;
  initialDelayTimer?: number | null;
  isFetching: boolean;
  seededAtMs?: number;
  consecutive404s: number;
  lastRoom?: WatchPartyRoom | null;
  lastParticipants?: WatchPartyParticipant[];
  lastMessages?: WatchPartyMessage[];
  lastReactions?: WatchPartyReaction[];
}

const activeRoomPollers = new Map<string, RoomPoller>();
const seededRooms = new Map<string, { room: WatchPartyRoom; seededAtMs: number }>();

export function seedWatchPartyRoomCache(room: WatchPartyRoom | null | undefined): void {
  if (!room) return;
  const cleanCode = normalizeRoomCode(room.roomId || room.roomCode || '');
  if (cleanCode.length < 4) return;
  const nowMs = Date.now();
  const existing = seededRooms.get(cleanCode);
  const seededAtMs = existing && nowMs - existing.seededAtMs < 30_000 ? existing.seededAtMs : nowMs;
  seededRooms.set(cleanCode, { room, seededAtMs });

  const poller = activeRoomPollers.get(cleanCode);
  if (poller) {
    poller.lastRoom = room;
    poller.seededAtMs = seededAtMs;
    poller.consecutive404s = 0;
  }
}

async function executeRoomPoll(cleanCode: string, poller: RoomPoller) {
  if (poller.isFetching) return;
  poller.isFetching = true;
  try {
    const res = await fetch(`/api/watchparty?code=${encodeURIComponent(cleanCode)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      if (res.status === 410) {
        seededRooms.delete(cleanCode);
        poller.lastRoom = null;
        poller.roomCbs.forEach((cb) => cb(null));
        return;
      }
      if (res.status === 404) {
        poller.consecutive404s += 1;
        const seeded = seededRooms.get(cleanCode);
        const anchorMs = poller.seededAtMs || seeded?.seededAtMs || 0;
        const withinCreationGrace = anchorMs > 0 && Date.now() - anchorMs < 15_000;
        // Wait out Cloudflare KV 1-5s propagation delay before ever declaring an active lobby missing
        if (withinCreationGrace || (poller.lastRoom && poller.consecutive404s < 6)) {
          return;
        }
        seededRooms.delete(cleanCode);
        poller.lastRoom = null;
        poller.roomCbs.forEach((cb) => cb(null));
      }
      return;
    }
    const data = (await res.json()) as {
      ok: boolean;
      ended?: boolean;
      room?: WatchPartyRoom;
      participants?: WatchPartyParticipant[];
      messages?: WatchPartyMessage[];
      reactions?: WatchPartyReaction[];
    };
    if (data.ended || data.room?.status === 'ended') {
      seededRooms.delete(cleanCode);
      poller.lastRoom = null;
      poller.roomCbs.forEach((cb) => cb(null));
      return;
    }
    if (data.ok && data.room) {
      poller.consecutive404s = 0;
      poller.lastRoom = data.room;
      seededRooms.set(cleanCode, {
        room: data.room,
        seededAtMs: poller.seededAtMs || seededRooms.get(cleanCode)?.seededAtMs || Date.now(),
      });
      poller.roomCbs.forEach((cb) => cb(data.room!));
      if (Array.isArray(data.participants)) {
        poller.lastParticipants = data.participants;
        poller.participantCbs.forEach((cb) => cb(data.participants!));
      }
      if (Array.isArray(data.messages)) {
        poller.lastMessages = data.messages;
        poller.messageCbs.forEach((cb) => cb(data.messages!));
      }
      if (Array.isArray(data.reactions)) {
        poller.lastReactions = data.reactions;
        poller.reactionCbs.forEach((cb) => cb(data.reactions!));
      }
    } else {
      poller.lastRoom = null;
      poller.roomCbs.forEach((cb) => cb(null));
    }
  } catch {
    // Preserve local state during transient network hiccups
  } finally {
    poller.isFetching = false;
  }
}

function getOrCreatePoller(roomId: string): { cleanCode: string; poller: RoomPoller } {
  const cleanCode = normalizeRoomCode(roomId);
  let poller = activeRoomPollers.get(cleanCode);
  if (!poller) {
    const seeded = seededRooms.get(cleanCode);
    const isFreshSeed = Boolean(seeded && Date.now() - seeded.seededAtMs < 15_000);
    const createdPoller: RoomPoller = {
      roomCbs: new Set(),
      participantCbs: new Set(),
      messageCbs: new Set(),
      reactionCbs: new Set(),
      timer: null,
      initialDelayTimer: null,
      isFetching: false,
      seededAtMs: seeded?.seededAtMs,
      consecutive404s: 0,
      lastRoom: seeded?.room,
    };
    poller = createdPoller;
    activeRoomPollers.set(cleanCode, createdPoller);
    // Poll every 1.5s
    createdPoller.timer = window.setInterval(() => {
      void executeRoomPoll(cleanCode, createdPoller);
    }, 1500);
    if (isFreshSeed) {
      createdPoller.initialDelayTimer = window.setTimeout(() => {
        if (activeRoomPollers.get(cleanCode) === createdPoller) {
          void executeRoomPoll(cleanCode, createdPoller);
        }
      }, 1200);
    } else {
      void executeRoomPoll(cleanCode, createdPoller);
    }
  }
  return { cleanCode, poller };
}

function checkCleanupPoller(cleanCode: string) {
  const poller = activeRoomPollers.get(cleanCode);
  if (!poller) return;
  if (
    poller.roomCbs.size === 0 &&
    poller.participantCbs.size === 0 &&
    poller.messageCbs.size === 0 &&
    poller.reactionCbs.size === 0
  ) {
    if (poller.timer) {
      window.clearInterval(poller.timer);
    }
    if (poller.initialDelayTimer) {
      window.clearTimeout(poller.initialDelayTimer);
    }
    activeRoomPollers.delete(cleanCode);
  }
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
  const isPublic = params.isPublic === true;
  const isPrivate = !isPublic;
  const maxCapacity = isPublic ? WATCH_PARTY_PUBLIC_CAPACITY : WATCH_PARTY_PRIVATE_CAPACITY;

  const roomPayload: Partial<WatchPartyRoom> = {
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
    status: 'waiting',
    isPublic,
    isPrivate,
    maxCapacity,
    viewerCount: 1,
  };

  const res = await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'create',
      room: roomPayload,
      hostUid: user.uid,
      hostName: safeHostName,
      hostId,
    }),
  });

  if (!res.ok) {
    const rawText = await res.text().catch(() => '');
    let parsedError = '';
    if (rawText) {
      try {
        const errData = JSON.parse(rawText) as { error?: string };
        parsedError = typeof errData.error === 'string' ? errData.error : '';
      } catch {
        parsedError = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
      }
    }
    throw new Error(parsedError || `Failed to create Watch Party room (${res.status})`);
  }

  const data = (await res.json()) as { ok: boolean; room: WatchPartyRoom };
  const createdRoom = data.room || (roomPayload as WatchPartyRoom);

  seedWatchPartyRoomCache(createdRoom);
  saveLocalActiveSession(roomId, 'host');

  return createdRoom;
}

export async function fetchWatchPartyRoom(rawRoomId: string): Promise<WatchPartyRoom | null> {
  const roomId = normalizeRoomCode(rawRoomId);
  if (roomId.length < 4) return null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(`/api/watchparty?code=${encodeURIComponent(roomId)}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 410) {
        seededRooms.delete(roomId);
        return null;
      }
      if (res.status === 404) {
        if (attempt === 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 750));
          continue;
        }
        const seeded = seededRooms.get(roomId);
        if (seeded && Date.now() - seeded.seededAtMs < 15_000) {
          return seeded.room;
        }
        return null;
      }
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as { ok: boolean; ended?: boolean; room?: WatchPartyRoom };
      if (data.ended || !data.ok || !data.room || data.room.status === 'ended') {
        return null;
      }
      seedWatchPartyRoomCache(data.room);
      return data.room;
    } catch {
      if (attempt === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        continue;
      }
      return seededRooms.get(roomId)?.room || null;
    }
  }
  return null;
}

export function subscribeWatchPartyRoom(
  roomId: string,
  onData: (room: WatchPartyRoom | null) => void,
  _onError?: (err: Error) => void
): Unsubscribe {
  const { cleanCode, poller } = getOrCreatePoller(roomId);
  poller.roomCbs.add(onData);
  if (poller.lastRoom !== undefined) {
    onData(poller.lastRoom);
  }

  return () => {
    poller.roomCbs.delete(onData);
    checkCleanupPoller(cleanCode);
  };
}

export function subscribePublicWatchParties(
  onData: (rooms: WatchPartyRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let active = true;

  const poll = async () => {
    if (!active) return;
    try {
      const res = await fetch('/api/watchparty?public=1', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { ok: boolean; rooms?: WatchPartyRoom[] };
      if (active && data.ok && Array.isArray(data.rooms)) {
        onData(data.rooms);
      }
    } catch (err) {
      if (active && onError) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  void poll();
  const timer = window.setInterval(poll, 2500);

  return () => {
    active = false;
    window.clearInterval(timer);
  };
}

export async function isWatchPartyRoomFull(
  room: WatchPartyRoom
): Promise<{ full: boolean; viewerCount: number; capacity: number }> {
  const cleanId = normalizeRoomCode(room.roomId);
  const capacity = getWatchPartyCapacity(room);
  const isHostUser = isWatchPartyRoomHost(room);

  try {
    const res = await fetch(`/api/watchparty?code=${encodeURIComponent(cleanId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.room) {
        const viewerCount = Math.max(1, data.room.viewerCount || (data.participants?.length || 1));
        return {
          full: !isHostUser && viewerCount >= capacity,
          viewerCount,
          capacity,
        };
      }
    }
  } catch {
    // Ignore transient check failure
  }

  const fallbackCount = Math.max(1, room.viewerCount || 1);
  return {
    full: !isHostUser && fallbackCount >= capacity,
    viewerCount: fallbackCount,
    capacity,
  };
}

export async function syncWatchPartyViewerCount(
  roomId: string,
  _viewerCount: number
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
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

  const retryDelays = [900, 1400];
  let res: Response | null = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    res = await fetch('/api/watchparty', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'join',
        code: cleanId,
        user: {
          uid: user.uid,
          username: safeName,
          role,
        },
      }),
    });

    if (res.status === 404 && attempt < retryDelays.length) {
      await new Promise((resolve) => window.setTimeout(resolve, retryDelays[attempt]));
      continue;
    }
    break;
  }

  if (res && !res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Unable to join Watch Party (${res.status})`);
  }

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export async function heartbeatWatchPartyParticipant(
  roomId: string,
  username: string
): Promise<void> {
  const uid = getWatchPartyClientUid();
  const cleanId = normalizeRoomCode(roomId);

  void fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'heartbeat',
      code: cleanId,
      uid,
      username: sanitizeUsername(username),
    }),
  }).catch(() => {});
}

export async function setWatchPartyParticipantReady(
  roomId: string,
  isReady: boolean
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);

  await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'ready',
      code: cleanId,
      uid: user.uid,
      isReady: Boolean(isReady),
    }),
  });

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export async function leaveWatchPartyRoom(roomId: string): Promise<void> {
  const uid = getWatchPartyClientUid();
  const cleanId = normalizeRoomCode(roomId);

  void fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'leave',
      code: cleanId,
      uid,
    }),
  }).catch(() => {});
}

export function subscribeWatchPartyParticipants(
  roomId: string,
  onData: (participants: WatchPartyParticipant[]) => void,
  _onError?: (err: Error) => void
): Unsubscribe {
  const { cleanCode, poller } = getOrCreatePoller(roomId);
  poller.participantCbs.add(onData);
  if (poller.lastParticipants) {
    onData(poller.lastParticipants);
  }

  return () => {
    poller.participantCbs.delete(onData);
    checkCleanupPoller(cleanCode);
  };
}

export async function syncWatchPartyPlayback(
  roomId: string,
  playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }
): Promise<void> {
  const uid = getWatchPartyClientUid();
  const cleanId = normalizeRoomCode(roomId);

  void fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'sync',
      code: cleanId,
      uid,
      playback,
    }),
  }).catch(() => {});
}

export async function startWatchPartyPlayback(
  roomId: string,
  youtubeVideoId?: string
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);

  const res = await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'start',
      code: cleanId,
      uid: user.uid,
      youtubeVideoId,
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to start Watch Party playback');
  }

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export async function switchWatchPartyEpisode(
  roomId: string,
  episode: DramaEpisode
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const epFields = buildEpisodeFields(episode);

  const res = await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'switchepisode',
      code: cleanId,
      uid: user.uid,
      episode: {
        ...episode,
        ...epFields,
      },
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to switch episode');
  }

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export async function endWatchPartyRoom(roomId: string): Promise<void> {
  const uid = getWatchPartyClientUid();
  const cleanId = normalizeRoomCode(roomId);
  seededRooms.delete(cleanId);

  void fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'end',
      code: cleanId,
      uid,
    }),
  }).catch(() => {});

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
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

  const res = await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'chat',
      code: cleanId,
      message: {
        uid: user.uid,
        username: payload.username,
        text: payload.text,
        isSuper: payload.isSuper,
        emoji: payload.emoji,
      },
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to send message');
  }

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export function subscribeWatchPartyMessages(
  roomId: string,
  onData: (messages: WatchPartyMessage[]) => void,
  _onError?: (err: Error) => void
): Unsubscribe {
  const { cleanCode, poller } = getOrCreatePoller(roomId);
  poller.messageCbs.add(onData);
  if (poller.lastMessages) {
    onData(poller.lastMessages);
  }

  return () => {
    poller.messageCbs.delete(onData);
    checkCleanupPoller(cleanCode);
  };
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

  const res = await fetch('/api/watchparty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'reaction',
      code: cleanId,
      reaction: {
        uid: user.uid,
        username: payload.username,
        emoji: payload.emoji,
        isSuper: payload.isSuper,
        superCost: payload.superCost,
        vipLabel: payload.vipLabel,
      },
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to send reaction');
  }

  const poller = activeRoomPollers.get(cleanId);
  if (poller) {
    void executeRoomPoll(cleanId, poller);
  }
}

export function subscribeWatchPartyReactions(
  roomId: string,
  onData: (reactions: WatchPartyReaction[]) => void,
  _onError?: (err: Error) => void
): Unsubscribe {
  const { cleanCode, poller } = getOrCreatePoller(roomId);
  poller.reactionCbs.add(onData);
  if (poller.lastReactions) {
    onData(poller.lastReactions);
  }

  return () => {
    poller.reactionCbs.delete(onData);
    checkCleanupPoller(cleanCode);
  };
}
