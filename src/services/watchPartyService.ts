import { signInAnonymously } from 'firebase/auth';
import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { buildYouTubeNoCookieEmbedUrl } from '../../api/_dramaFeedCore';
import {
  CUSTOM_ROOM_PRIVATE_MAX_GUESTS,
  CUSTOM_ROOM_PUBLIC_MAX_GUESTS,
  DAILYMOTION_PLAYER_ID,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  extractYouTubeId,
  getCanonicalVideoKey,
  getCleanDailymotionId,
  getEffectiveEpisodeNumber,
  getEpisodeSeriesId,
  isDirectVideoStreamUrl,
  isValidDailymotionId,
  normalizeSeriesGroupingKey,
  resolveVideoSource,
  sanitizeCustomStreamUrl,
  sanitizeMediaUrl,
  sanitizePosterUrl,
  toSeriesId,
} from '../constants';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  CustomWatchPartyPaymentMethod,
  DramaEpisode,
  PromoCodeValidationResult,
  WatchPartyEmoji,
  WatchPartyMessage,
  WatchPartyParticipant,
  WatchPartyReaction,
  WatchPartyRoom,
} from '../types';
import { isEnglishCatalogTitle } from '../utils/modernCatalog';

export type Unsubscribe = () => void;

const WATCH_LOBBIES_COLLECTION = 'lobbies';
const PAID_CUSTOM_ROOMS_COLLECTION = 'paid_custom_rooms';
const PROMO_CODES_COLLECTION = 'promo_codes';
const PLAYER_PROFILES_COLLECTION = 'player_profiles';
const REDEEMED_TRIAL_CODES_STORAGE_KEY = 'dramawin_redeemed_trial_codes_v1';

function buildTrialAlreadyUsedMessage(cleanCode: string): string {
  const safeCode = (cleanCode || 'VIP').trim().toUpperCase();
  return `You have already used your 1-time free trial code (${safeCode}). Rent a room below to host again!`;
}

const PARTY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACTIVE_WATCH_PARTY_STORAGE_KEY = 'dramawin_active_watch_party_v2';
const WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY = 'dramawin_wp_playback_v1';
const DRAMAWIN_USER_ID_STORAGE_KEY = 'dramawin_user_id';
const UNLOCKED_WATCH_PARTY_STORAGE_KEY = 'dramawin_unlocked_watch_party_rooms_v1';
const PARTICIPANT_STALE_MS = 180_000;
const LOBBY_MAX_AGE_MS = 3 * 60 * 60 * 1000;

interface LocalTrialRedemptionRecord {
  usedCodes: string[];
}

function normalizeCodeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const normalized = raw
    .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    .map((c) => c.trim().toUpperCase());
  return Array.from(new Set(normalized));
}

function loadLocalTrialRedemptions(): LocalTrialRedemptionRecord {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { usedCodes: [] };
  }
  try {
    const raw = window.localStorage.getItem(REDEEMED_TRIAL_CODES_STORAGE_KEY);
    if (!raw) return { usedCodes: [] };
    const parsed = JSON.parse(raw) as { usedCodes?: unknown; codes?: unknown };
    const combined = Array.from(
      new Set([...normalizeCodeList(parsed.usedCodes), ...normalizeCodeList(parsed.codes)])
    );
    return { usedCodes: combined };
  } catch {
    return { usedCodes: [] };
  }
}

function saveLocalTrialRedemption(codeId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const cleanCode = (codeId || '').trim().toUpperCase();
  if (!cleanCode) return;
  try {
    const current = loadLocalTrialRedemptions();
    const mergedCodes = Array.from(new Set([...current.usedCodes, cleanCode]));
    window.localStorage.setItem(
      REDEEMED_TRIAL_CODES_STORAGE_KEY,
      JSON.stringify({
        usedCodes: mergedCodes,
      })
    );
  } catch {
    // Ignore storage quota restrictions
  }
}

function isProfileTrialRedeemed(
  profileData: Record<string, unknown> | undefined,
  cleanCode: string
): { redeemed: boolean; usedCodes: string[] } {
  if (!profileData) return { redeemed: false, usedCodes: [] };
  const merged = Array.from(
    new Set([
      ...normalizeCodeList(profileData.usedCodes),
      ...normalizeCodeList(profileData.redeemedPromoCodes),
    ])
  );
  return {
    redeemed: merged.includes(cleanCode),
    usedCodes: merged,
  };
}

async function hasUserRedeemedTrialCode(uid: string, cleanCode: string): Promise<boolean> {
  const normalized = (cleanCode || '').trim().toUpperCase();
  if (!normalized) return false;
  const localRecord = loadLocalTrialRedemptions();
  if (localRecord.usedCodes.includes(normalized)) {
    return true;
  }

  if (!uid) return false;
  try {
    const profileSnap = await getDoc(doc(db, PLAYER_PROFILES_COLLECTION, uid));
    if (profileSnap.exists()) {
      const check = isProfileTrialRedeemed(
        profileSnap.data() as Record<string, unknown>,
        normalized
      );
      if (check.redeemed) {
        for (const c of check.usedCodes) {
          saveLocalTrialRedemption(c);
        }
        return true;
      }
    }
  } catch {
    // Ignore transient profile read errors and rely on local backup
  }
  return false;
}

async function recordRedeemedTrialCode(uid: string, cleanCode: string): Promise<void> {
  const normalized = (cleanCode || '').trim().toUpperCase();
  if (!normalized) return;
  saveLocalTrialRedemption(normalized);
  if (!uid) return;
  const profilePath = `${PLAYER_PROFILES_COLLECTION}/${uid}`;
  try {
    await setDoc(
      doc(db, PLAYER_PROFILES_COLLECTION, uid),
      {
        uid,
        usedCodes: arrayUnion(normalized),
        lastRedeemedPromoCode: normalized,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    logSnapshotFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

const roomCollectionCache = new Map<string, string>();

export function isPaidCustomRoomData(
  raw: Partial<WatchPartyRoom> | Record<string, unknown> | null | undefined
): boolean {
  if (!raw) return false;
  return (
    raw.roomType === 'paid_custom' ||
    raw.roomType === 'private' ||
    raw.roomType === 'public' ||
    raw.isPaid === true ||
    raw.hostSponsored === true
  );
}

function getCollectionForRoom(room: Partial<WatchPartyRoom> | Record<string, unknown> | null | undefined): string {
  return isPaidCustomRoomData(room) ? PAID_CUSTOM_ROOMS_COLLECTION : WATCH_LOBBIES_COLLECTION;
}

function resolveWatchPartyCollectionSync(roomId: string): string {
  const cleanId = normalizeRoomCode(roomId);
  return roomCollectionCache.get(cleanId) || WATCH_LOBBIES_COLLECTION;
}

async function resolveWatchPartyCollection(roomId: string): Promise<string> {
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return WATCH_LOBBIES_COLLECTION;
  const cached = roomCollectionCache.get(cleanId);
  if (cached) return cached;

  const candidateCols = [
    PAID_CUSTOM_ROOMS_COLLECTION,
    WATCH_LOBBIES_COLLECTION,
    'watch_lobbies',
    'rooms',
  ];

  for (const colName of candidateCols) {
    try {
      const snap = await getDoc(doc(db, colName, cleanId));
      if (snap.exists()) {
        roomCollectionCache.set(cleanId, colName);
        return colName;
      }
    } catch {
      // Continue checking next candidate collection
    }
  }

  return WATCH_LOBBIES_COLLECTION;
}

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
  const authUid = auth.currentUser?.uid?.trim();
  const localUserId = getOrCreateDramawinUserId();
  const clientUid = getWatchPartyClientUid();
  const roomHostId = room.hostId?.trim();
  const roomHostUid = room.hostUid?.trim();

  if (authUid && (roomHostId === authUid || roomHostUid === authUid)) {
    return true;
  }
  if (roomHostId && (roomHostId === localUserId || roomHostId === clientUid)) {
    return true;
  }
  if (roomHostUid && (roomHostUid === localUserId || roomHostUid === clientUid)) {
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

async function waitForAuthReady(timeoutMs = 2500): Promise<void> {
  if (auth.currentUser?.uid) return;
  try {
    await Promise.race([
      auth.authStateReady(),
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Ignore authStateReady errors and attempt anonymous sign-in below
  }
}

export async function ensureWatchPartyAuth(): Promise<{ uid: string }> {
  await waitForAuthReady();
  if (auth.currentUser?.uid) {
    return { uid: auth.currentUser.uid };
  }
  try {
    const cred = await Promise.race([
      signInAnonymously(auth),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000)),
    ]);
    if (cred && 'user' in cred && cred.user?.uid) {
      return { uid: cred.user.uid };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/operation-not-allowed|admin-restricted-operation/i.test(msg)) {
      throw new Error('Please sign in with Google to host or join live Watch Party lobbies.');
    }
    throw new Error('Unable to authenticate your Watch Party session. Please try again.');
  }

  if (auth.currentUser?.uid) {
    return { uid: auth.currentUser.uid };
  }
  throw new Error('Please sign in with Google to host or join live Watch Party lobbies.');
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

export function clearWatchPartyRoomUnlocked(roomId?: string): string[] {
  const cleanId = roomId ? normalizeRoomCode(roomId) : '';
  const current = loadLocalUnlockedWatchPartyRoomIds();
  const nextLocal = cleanId ? current.filter((id) => id !== cleanId) : [];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (nextLocal.length === 0) {
        window.localStorage.removeItem(UNLOCKED_WATCH_PARTY_STORAGE_KEY);
      } else {
        window.localStorage.setItem(UNLOCKED_WATCH_PARTY_STORAGE_KEY, JSON.stringify(nextLocal));
      }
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

export interface WatchPartyPlaybackSnapshot {
  roomId: string;
  episodeId: string;
  currentTime: number;
  isPlaying: boolean;
  savedAtMs: number;
}

export function saveLocalWatchPartyPlaybackSnapshot(
  roomId: string,
  episodeId: string,
  currentTime: number,
  isPlaying: boolean
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4 || !episodeId) return;
  const safeTime = Math.max(0, Math.min(86400, Number.isFinite(currentTime) ? currentTime : 0));
  try {
    const payload: WatchPartyPlaybackSnapshot = {
      roomId: cleanId,
      episodeId: String(episodeId).slice(0, 128),
      currentTime: safeTime,
      isPlaying: Boolean(isPlaying),
      savedAtMs: Date.now(),
    };
    window.localStorage.setItem(WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalWatchPartyPlaybackSnapshot(
  roomId: string,
  episodeId?: string | null
): WatchPartyPlaybackSnapshot | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4) return null;
  try {
    const raw = window.localStorage.getItem(WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WatchPartyPlaybackSnapshot>;
    if (normalizeRoomCode(parsed.roomId || '') !== cleanId) return null;
    if (episodeId && parsed.episodeId && parsed.episodeId !== episodeId) return null;
    const savedAtMs = typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : 0;
    if (savedAtMs > 0 && Date.now() - savedAtMs > LOBBY_MAX_AGE_MS) {
      window.localStorage.removeItem(WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY);
      return null;
    }
    const currentTime =
      typeof parsed.currentTime === 'number' && Number.isFinite(parsed.currentTime)
        ? Math.max(0, Math.min(86400, parsed.currentTime))
        : 0;
    return {
      roomId: cleanId,
      episodeId: String(parsed.episodeId || ''),
      currentTime,
      isPlaying: Boolean(parsed.isPlaying),
      savedAtMs,
    };
  } catch {
    return null;
  }
}

export function clearLocalWatchPartyPlaybackSnapshot(roomId?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (roomId) {
      const cleanId = normalizeRoomCode(roomId);
      const raw = window.localStorage.getItem(WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WatchPartyPlaybackSnapshot>;
        if (normalizeRoomCode(parsed.roomId || '') !== cleanId) return;
      }
    }
    window.localStorage.removeItem(WATCH_PARTY_PLAYBACK_SNAPSHOT_KEY);
  } catch {
    // Ignore storage errors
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
  if (!room || room.status === 'waiting') return 0;
  if (isPaidCustomRoomData(room)) {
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
      typeof room.playbackUpdatedAtMs === 'number' && Number.isFinite(room.playbackUpdatedAtMs) && room.playbackUpdatedAtMs > 0
        ? room.playbackUpdatedAtMs
        : typeof room.startedAt === 'number' && Number.isFinite(room.startedAt) && room.startedAt > 0
          ? room.startedAt
          : nowMs;
    const elapsedSec = Math.max(0, (nowMs - anchorMs) / 1000);
    return Math.min(86400, base + elapsedSec);
  }
  if (room.startedAt && typeof room.startedAt === 'number' && Number.isFinite(room.startedAt) && room.startedAt > 0) {
    if (!room.isPlaying) {
      const pausedPos =
        typeof room.basePosition === 'number' && Number.isFinite(room.basePosition)
          ? Math.max(0, room.basePosition)
          : typeof room.currentTime === 'number' && Number.isFinite(room.currentTime)
            ? Math.max(0, room.currentTime)
            : 0;
      return Math.min(86400, pausedPos);
    }
    const elapsedFromStart = Math.max(0, (nowMs - room.startedAt) / 1000);
    return Math.min(86400, elapsedFromStart);
  }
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
    typeof room.playbackUpdatedAtMs === 'number' && Number.isFinite(room.playbackUpdatedAtMs)
      ? room.playbackUpdatedAtMs
      : nowMs;
  const elapsedSec = Math.max(0, (nowMs - anchorMs) / 1000);
  return Math.min(86400, base + elapsedSec);
}

export function parseDurationLabelToSeconds(rawDuration?: string | null): number {
  const clean = (rawDuration || '').trim().toLowerCase();
  if (!clean) return 0;

  // Match HH:MM:SS or MM:SS (e.g. "03:45", "1:05:30")
  const colonMatch = clean.match(/\b(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\b/);
  if (colonMatch) {
    const p1 = parseInt(colonMatch[1], 10);
    const p2 = parseInt(colonMatch[2], 10);
    const p3 = colonMatch[3] ? parseInt(colonMatch[3], 10) : null;
    if (p3 !== null) {
      return Math.max(0, p1 * 3600 + p2 * 60 + p3);
    }
    return Math.max(0, p1 * 60 + p2);
  }

  // Match "1h 45m 20s", "45m", "120s", "5 min"
  let total = 0;
  let matched = false;
  const hrMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/);
  if (hrMatch) {
    total += Math.round(parseFloat(hrMatch[1]) * 3600);
    matched = true;
  }
  const minMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\b/);
  if (minMatch) {
    total += Math.round(parseFloat(minMatch[1]) * 60);
    matched = true;
  }
  const secMatch = clean.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/);
  if (secMatch) {
    total += Math.round(parseFloat(secMatch[1]));
    matched = true;
  }
  return matched && Number.isFinite(total) && total > 0 ? total : 0;
}

export function parseEpisodeDurationSeconds(
  ep: Partial<DramaEpisode> | null | undefined,
  recordedDurations?: Record<string, number> | null,
  fallbackSec = 180
): number {
  if (!ep) return fallbackSec;
  if (ep.id && recordedDurations && typeof recordedDurations[ep.id] === 'number' && Number.isFinite(recordedDurations[ep.id]) && recordedDurations[ep.id] > 0) {
    return Math.max(10, Math.round(recordedDurations[ep.id]));
  }
  if (typeof ep.totalDurationSeconds === 'number' && Number.isFinite(ep.totalDurationSeconds) && ep.totalDurationSeconds > 0) {
    return Math.max(10, Math.round(ep.totalDurationSeconds));
  }
  const fromLabel = parseDurationLabelToSeconds(ep.duration);
  if (fromLabel > 0) {
    return Math.max(10, fromLabel);
  }
  if (
    typeof ep.endTime === 'number' &&
    Number.isFinite(ep.endTime) &&
    typeof ep.startTime === 'number' &&
    Number.isFinite(ep.startTime) &&
    ep.endTime > ep.startTime
  ) {
    return Math.max(10, Math.round(ep.endTime - ep.startTime));
  }
  return ep.isLobbyMovie ? 5400 : fallbackSec;
}

export function getWatchPartySeriesQueue(
  episodes: DramaEpisode[],
  room: Partial<WatchPartyRoom> | null | undefined,
  currentEpisode?: DramaEpisode | null
): DramaEpisode[] {
  if (isPaidCustomRoomData(room) && currentEpisode) {
    return [currentEpisode];
  }
  const list = episodes || [];
  const activeSeriesId = room?.seriesId || (currentEpisode ? getEpisodeSeriesId(currentEpisode) : '');
  const activeGroupKey = normalizeSeriesGroupingKey(
    room?.seriesTitle || currentEpisode?.series,
    activeSeriesId
  );

  const sameSeries = list
    .filter(
      (e) =>
        normalizeSeriesGroupingKey(e.series, e.seriesId) === activeGroupKey ||
        (activeSeriesId && getEpisodeSeriesId(e) === activeSeriesId)
    )
    .sort((a, b) => {
      const diff = getEffectiveEpisodeNumber(a) - getEffectiveEpisodeNumber(b);
      return diff !== 0 ? diff : (a.sortOrder || 0) - (b.sortOrder || 0);
    });

  const uniqueQueue: DramaEpisode[] = [];
  const seenKeys = new Set<string>();
  for (const candidate of sameSeries) {
    const cKey = getCanonicalVideoKey(candidate.videoUrl || candidate.youtubeUrl) || candidate.id;
    if (seenKeys.has(cKey)) continue;
    seenKeys.add(cKey);
    uniqueQueue.push(candidate);
  }

  if (uniqueQueue.length === 0 && currentEpisode) {
    return [currentEpisode];
  }
  return uniqueQueue;
}

export interface WatchPartyTimelineResolution {
  elapsedSeconds: number;
  totalDurationSeconds: number;
  isEnded: boolean;
  episodeIndex: number;
  episode: DramaEpisode | null;
  seekSeconds: number;
}

export function resolveWatchPartyTimelinePosition(params: {
  queue: DramaEpisode[];
  startedAtMillis: number;
  nowMs?: number;
  recordedDurations?: Record<string, number> | null;
  fallbackDurationSec?: number;
}): WatchPartyTimelineResolution {
  const {
    queue,
    startedAtMillis,
    nowMs = Date.now(),
    recordedDurations = null,
    fallbackDurationSec = 180,
  } = params;

  const elapsedSeconds =
    startedAtMillis > 0 ? Math.max(0, (nowMs - startedAtMillis) / 1000) : 0;

  if (!queue || queue.length === 0) {
    return {
      elapsedSeconds,
      totalDurationSeconds: 0,
      isEnded: false,
      episodeIndex: 0,
      episode: null,
      seekSeconds: elapsedSeconds,
    };
  }

  const durations = queue.map((ep) =>
    parseEpisodeDurationSeconds(ep, recordedDurations, fallbackDurationSec)
  );
  const totalDurationSeconds = durations.reduce((sum, d) => sum + d, 0);

  if (totalDurationSeconds > 0 && elapsedSeconds >= totalDurationSeconds) {
    const lastIdx = queue.length - 1;
    return {
      elapsedSeconds,
      totalDurationSeconds,
      isEnded: true,
      episodeIndex: lastIdx,
      episode: queue[lastIdx],
      seekSeconds: durations[lastIdx],
    };
  }

  let cursor = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const epDur = durations[i];
    if (elapsedSeconds < cursor + epDur) {
      return {
        elapsedSeconds,
        totalDurationSeconds,
        isEnded: false,
        episodeIndex: i,
        episode: queue[i],
        seekSeconds: Math.max(0, elapsedSeconds - cursor),
      };
    }
    cursor += epDur;
  }

  const lastIdx = queue.length - 1;
  return {
    elapsedSeconds,
    totalDurationSeconds,
    isEnded: true,
    episodeIndex: lastIdx,
    episode: queue[lastIdx],
    seekSeconds: durations[lastIdx],
  };
}

export function buildCleanDailymotionPlayerUrl(rawIdOrUrl?: string | null): string {
  const cleanId = getCleanDailymotionId(rawIdOrUrl);
  if (!cleanId) return '';
  return `https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html?video=${encodeURIComponent(cleanId)}&loop=0&ui-start_screen_info=0&ui-start-screen-info=0`;
}

function deriveEpisodeNumber(episode: DramaEpisode): number {
  if (
    typeof episode.episodeNumber === 'number' &&
    Number.isFinite(episode.episodeNumber) &&
    episode.episodeNumber >= 1
  ) {
    return Math.min(10000, Math.floor(episode.episodeNumber));
  }
  if (
    typeof episode.sortOrder === 'number' &&
    Number.isFinite(episode.sortOrder) &&
    episode.sortOrder >= 1
  ) {
    return Math.min(10000, Math.floor(episode.sortOrder));
  }
  const labelMatch = (episode.episodeLabel || episode.title || '').match(/\d+/);
  if (labelMatch?.[0]) {
    const parsed = parseInt(labelMatch[0], 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      return Math.min(10000, parsed);
    }
  }
  return 1;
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
  ).slice(0, 2000);

  const coverImage = sanitizePosterUrl(
    episode.coverImage || episode.posterUrl || episode.thumbnailUrl || ''
  ).slice(0, 2000);
  const archiveIdentifier = (episode.archiveIdentifier || '').trim().slice(0, 128);
  const cleanTitle = (episode.title || 'Featured Episode').trim().slice(0, 120) || 'Featured Episode';
  const seriesId =
    ((episode.seriesId || '').trim() || toSeriesId(episode.series || episode.title) || 'featured-series').slice(
      0,
      128
    );
  const episodeNumber = deriveEpisodeNumber(episode);
  const episodeIndex = Math.max(0, Math.min(10000, episodeNumber - 1));

  return {
    episodeId: ((episode.id || 'episode-1').trim() || 'episode-1').slice(0, 128),
    title: cleanTitle,
    episodeTitle: cleanTitle,
    seriesTitle: ((episode.series || cleanTitle || 'DramaWin').trim() || 'DramaWin').slice(0, 80),
    episodeLabel: ((episode.episodeLabel || `EP ${String(episodeNumber).padStart(2, '0')}`).trim() || 'EP 01').slice(
      0,
      32
    ),
    category: ((episode.category || 'Drama').trim() || 'Drama').slice(0, 32),
    seriesId,
    episodeNumber,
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
  const isPaidRoom = isPaidCustomRoomData(room);
  const candidateStreamUrl = sanitizeMediaUrl(
    isPaidRoom && room.customVideoUrl
      ? room.customVideoUrl
      : room.customVideoUrl || room.videoUrl || ''
  );
  const resolvedSource = resolveVideoSource(candidateStreamUrl);
  const ytId = extractYouTubeId(room.youtubeVideoId || room.youtubeId || candidateStreamUrl || '');
  const dmId = !ytId
    ? getCleanDailymotionId(room.dailymotionId || room.dmId || candidateStreamUrl) || ''
    : '';
  const playerUrl = ytId
    ? buildYouTubeNoCookieEmbedUrl(ytId)
    : dmId
      ? buildCleanDailymotionPlayerUrl(dmId)
      : resolvedSource.kind !== 'empty'
        ? resolvedSource.url
        : candidateStreamUrl;
  const rawRoomTitle = room.title || room.episodeTitle || '';
  const safeTitle =
    isPaidRoom && rawRoomTitle.trim()
      ? rawRoomTitle.trim()
      : isEnglishCatalogTitle(rawRoomTitle)
        ? rawRoomTitle
        : isEnglishCatalogTitle(room.seriesTitle)
          ? room.seriesTitle
          : 'Featured HD Episode';

  const epNum =
    typeof room.episodeNumber === 'number' && Number.isFinite(room.episodeNumber) && room.episodeNumber >= 1
      ? Math.floor(room.episodeNumber)
      : typeof room.episodeIndex === 'number' && Number.isFinite(room.episodeIndex) && room.episodeIndex >= 0
        ? Math.floor(room.episodeIndex) + 1
        : 1;
  const epIdx =
    typeof room.episodeIndex === 'number' && Number.isFinite(room.episodeIndex) && room.episodeIndex >= 0
      ? Math.floor(room.episodeIndex)
      : Math.max(0, epNum - 1);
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

  const resolvedCover = sanitizePosterUrl(room.coverImage || '');

  return {
    id: room.episodeId || `${room.seriesId || 'series'}-ep-${epNum}`,
    title: safeTitle,
    series:
      isPaidRoom && (room.seriesTitle || safeTitle).trim()
        ? (room.seriesTitle || safeTitle).trim()
        : isEnglishCatalogTitle(room.seriesTitle)
          ? room.seriesTitle
          : safeTitle,
    seriesId: room.seriesId || toSeriesId(room.seriesTitle || safeTitle),
    category: room.category || 'Drama',
    episodeLabel: room.episodeLabel || `EP ${String(epNum).padStart(2, '0')}`,
    episodeNumber: epNum,
    duration: isPaidRoom ? 'VIP · Watch Party' : 'Full · Watch Party',
    rewardCoins: 1000,
    coverImage: resolvedCover,
    posterUrl: resolvedCover,
    thumbnailUrl: resolvedCover,
    synopsis: `Live Watch Party hosted by ${room.hostName || 'Host'}`,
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
  if (!room || room.status === 'ended') return false;
  const hasOpenStatus =
    room.status === 'waiting' ||
    room.status === 'playing' ||
    room.status === 'active' ||
    !room.status;
  if (!hasOpenStatus) return false;
  const createdMs = getTimestampMillis(room.createdAt, 0);
  const updatedMs = getTimestampMillis(room.updatedAt, room.playbackUpdatedAtMs || 0);
  const anchorMs = createdMs || updatedMs;
  if (anchorMs > 0 && Date.now() - anchorMs > LOBBY_MAX_AGE_MS) {
    return false;
  }
  return true;
}

export function isWatchPartyRoomActiveOrEnded(
  room: Partial<WatchPartyRoom> | null | undefined
): boolean {
  if (!room) return false;
  return room.status === 'ended' || isWatchPartyRoomOpen(room);
}

export function isWatchPartyPrivate(room: WatchPartyRoom | null | undefined): boolean {
  return Boolean(room && (room.isPrivate === true || room.isPublic === false));
}

export function getWatchPartyCapacity(room: WatchPartyRoom | null | undefined): number {
  if (typeof room?.maxGuests === 'number' && Number.isFinite(room.maxGuests) && room.maxGuests > 0) {
    return room.maxGuests;
  }
  if (isPaidCustomRoomData(room)) {
    return isWatchPartyPrivate(room)
      ? CUSTOM_ROOM_PRIVATE_MAX_GUESTS
      : CUSTOM_ROOM_PUBLIC_MAX_GUESTS;
  }
  if (isWatchPartyPrivate(room)) return WATCH_PARTY_PRIVATE_CAPACITY;
  if (room?.maxCapacity === WATCH_PARTY_PRIVATE_CAPACITY) return WATCH_PARTY_PRIVATE_CAPACITY;
  return WATCH_PARTY_PUBLIC_CAPACITY;
}

const seededRooms = new Map<string, { room: WatchPartyRoom; seededAtMs: number }>();

export function seedWatchPartyRoomCache(room: WatchPartyRoom | null | undefined): void {
  if (!room) return;
  const cleanCode = normalizeRoomCode(room.code || room.roomId || room.roomCode || '');
  if (cleanCode.length < 4) return;
  roomCollectionCache.set(cleanCode, getCollectionForRoom(room));
  const nowMs = Date.now();
  const existing = seededRooms.get(cleanCode);
  const seededAtMs = existing && nowMs - existing.seededAtMs < 30_000 ? existing.seededAtMs : nowMs;
  seededRooms.set(cleanCode, { room, seededAtMs });
}

function getTimestampMillis(value: unknown, fallbackMs = 0): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return fallbackMs;
}

function normalizeWatchLobbyDoc(docId: string, raw: Record<string, unknown>): WatchPartyRoom {
  const code = normalizeRoomCode(String(raw.code || raw.roomId || raw.roomCode || docId)) || docId;
  const hostId = String(raw.hostId || raw.hostUid || '');
  const hostUid = String(raw.hostUid || raw.hostId || '');
  const episodeNumber =
    typeof raw.episodeNumber === 'number' && Number.isFinite(raw.episodeNumber) && raw.episodeNumber >= 1
      ? Math.floor(raw.episodeNumber)
      : typeof raw.episodeIndex === 'number' && Number.isFinite(raw.episodeIndex) && raw.episodeIndex >= 0
        ? Math.floor(raw.episodeIndex) + 1
        : 1;
  const episodeIndex =
    typeof raw.episodeIndex === 'number' && Number.isFinite(raw.episodeIndex) && raw.episodeIndex >= 0
      ? Math.floor(raw.episodeIndex)
      : Math.max(0, episodeNumber - 1);
  const isPublic = raw.isPublic !== false;
  const isPrivate = raw.isPrivate === true || !isPublic;
  const rawStatus = String(raw.status || 'waiting');
  const status: WatchPartyRoom['status'] =
    rawStatus === 'ended' || rawStatus === 'playing' || rawStatus === 'active' || rawStatus === 'waiting'
      ? rawStatus
      : raw.isPlaying
        ? 'playing'
        : 'waiting';

  const currentTime =
    typeof raw.currentTime === 'number' && Number.isFinite(raw.currentTime)
      ? Math.max(0, raw.currentTime)
      : 0;
  const basePosition =
    typeof raw.basePosition === 'number' && Number.isFinite(raw.basePosition)
      ? Math.max(0, raw.basePosition)
      : currentTime;
  const playbackUpdatedAtMs =
    typeof raw.playbackUpdatedAtMs === 'number' && Number.isFinite(raw.playbackUpdatedAtMs)
      ? raw.playbackUpdatedAtMs
      : getTimestampMillis(raw.updatedAt, Date.now());
  const parsedStartedAt = getTimestampMillis(raw.startedAt, 0);
  const startedAt =
    parsedStartedAt > 0
      ? parsedStartedAt
      : status === 'playing' || status === 'active'
        ? playbackUpdatedAtMs || Date.now()
        : 0;

  const episodeDurations: Record<string, number> = {};
  if (raw.episodeDurations && typeof raw.episodeDurations === 'object' && !Array.isArray(raw.episodeDurations)) {
    for (const [k, v] of Object.entries(raw.episodeDurations as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        episodeDurations[k] = Math.round(v);
      }
    }
  }

  const maxGuests =
    typeof raw.maxGuests === 'number' && Number.isFinite(raw.maxGuests) && raw.maxGuests > 0
      ? Math.floor(raw.maxGuests)
      : undefined;
  const guestCount =
    typeof raw.guestCount === 'number' && Number.isFinite(raw.guestCount) && raw.guestCount >= 0
      ? Math.floor(raw.guestCount)
      : undefined;
  const isPaid =
    raw.isPaid === true ||
    raw.hostSponsored === true ||
    raw.roomType === 'paid_custom' ||
    raw.roomType === 'private' ||
    raw.roomType === 'public';
  const hostSponsored = raw.hostSponsored === true || isPaid;
  const roomType: WatchPartyRoom['roomType'] =
    raw.roomType === 'private' || raw.roomType === 'public' || raw.roomType === 'paid_custom'
      ? raw.roomType
      : isPaid
        ? isPublic
          ? 'public'
          : 'private'
        : 'free_library';

  roomCollectionCache.set(
    code,
    isPaid ? PAID_CUSTOM_ROOMS_COLLECTION : WATCH_LOBBIES_COLLECTION
  );

  return {
    roomId: code,
    code,
    roomCode: code,
    roomType,
    ...(isPaid ? { isPaid: true } : {}),
    ...(hostSponsored ? { hostSponsored: true } : {}),
    ...(typeof raw.customVideoUrl === 'string' ? { customVideoUrl: raw.customVideoUrl } : {}),
    ...(maxGuests !== undefined ? { maxGuests } : {}),
    ...(guestCount !== undefined ? { guestCount } : {}),
    ...(typeof raw.promoCodeUsed === 'string' ? { promoCodeUsed: raw.promoCodeUsed } : {}),
    ...(typeof raw.vipCode === 'string' ? { vipCode: raw.vipCode } : {}),
    ...(typeof raw.paymentMethod === 'string'
      ? { paymentMethod: raw.paymentMethod as CustomWatchPartyPaymentMethod }
      : {}),
    ...(typeof raw.paymentReference === 'string' ? { paymentReference: raw.paymentReference } : {}),
    ...(typeof raw.priceUsd === 'number' ? { priceUsd: raw.priceUsd } : {}),
    ...(typeof raw.coinsSpent === 'number' ? { coinsSpent: raw.coinsSpent } : {}),
    hostUid,
    hostId,
    hostName: sanitizeUsername(String(raw.hostName || 'Host')),
    episodeId: String(raw.episodeId || `${raw.seriesId || 'series'}-ep-${episodeNumber}`),
    seriesId: String(raw.seriesId || 'featured-series'),
    episodeNumber,
    episodeIndex,
    title: String(raw.title || raw.episodeTitle || 'Featured Episode'),
    episodeTitle: String(raw.episodeTitle || raw.title || 'Featured Episode'),
    seriesTitle: String(raw.seriesTitle || raw.title || 'DramaWin'),
    episodeLabel: String(raw.episodeLabel || `EP ${String(episodeNumber).padStart(2, '0')}`),
    category: String(raw.category || 'Drama'),
    youtubeVideoId: typeof raw.youtubeVideoId === 'string' ? raw.youtubeVideoId : undefined,
    youtubeId: typeof raw.youtubeId === 'string' ? raw.youtubeId : undefined,
    dmId: typeof raw.dmId === 'string' ? raw.dmId : undefined,
    dailymotionId: typeof raw.dailymotionId === 'string' ? raw.dailymotionId : undefined,
    videoUrl: String(raw.videoUrl || ''),
    coverImage: typeof raw.coverImage === 'string' ? raw.coverImage : undefined,
    archiveIdentifier: typeof raw.archiveIdentifier === 'string' ? raw.archiveIdentifier : undefined,
    isPlaying: Boolean(raw.isPlaying),
    currentTime,
    basePosition,
    startedAt,
    playbackUpdatedAtMs,
    status,
    isPublic,
    isPrivate,
    maxCapacity:
      maxGuests ??
      (typeof raw.maxCapacity === 'number' && Number.isFinite(raw.maxCapacity)
        ? raw.maxCapacity
        : isPrivate
          ? WATCH_PARTY_PRIVATE_CAPACITY
          : WATCH_PARTY_PUBLIC_CAPACITY),
    viewerCount:
      typeof raw.viewerCount === 'number' && Number.isFinite(raw.viewerCount) && raw.viewerCount >= 1
        ? Math.floor(raw.viewerCount)
        : 1,
    ...(Object.keys(episodeDurations).length > 0 ? { episodeDurations } : {}),
    createdAt: raw.createdAt as Timestamp | undefined,
    updatedAt: raw.updatedAt as Timestamp | undefined,
  };
}

function logSnapshotFirestoreError(error: unknown, operationType: OperationType, path: string): Error {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

export async function createWatchPartyRoom(params: {
  episode: DramaEpisode;
  hostName: string;
  isPublic?: boolean;
  episodeDurations?: Record<string, number>;
}): Promise<WatchPartyRoom> {
  const user = await ensureWatchPartyAuth();
  let roomId = normalizeRoomCode(generateWatchPartyRoomId()).trim().toUpperCase();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const candidateSnap = await getDoc(doc(db, WATCH_LOBBIES_COLLECTION, roomId));
    if (!candidateSnap.exists()) break;
    roomId = normalizeRoomCode(generateWatchPartyRoomId()).trim().toUpperCase();
  }
  const safeHostName = sanitizeUsername(params.hostName);
  const epFields = buildEpisodeFields(params.episode);
  const nowMs = Date.now();
  const isPublic = params.isPublic === true;
  const isPrivate = !isPublic;
  const maxCapacity = isPublic ? WATCH_PARTY_PUBLIC_CAPACITY : WATCH_PARTY_PRIVATE_CAPACITY;

  const lobbyDocData = {
    code: roomId,
    roomId,
    roomCode: roomId,
    isPublic,
    isPrivate,
    ...epFields,
    hostId: user.uid,
    hostUid: user.uid,
    hostName: safeHostName,
    isPlaying: false,
    currentTime: 0,
    basePosition: 0,
    startedAt: 0,
    playbackUpdatedAtMs: nowMs,
    status: 'waiting' as const,
    maxCapacity,
    viewerCount: 1,
    ...(params.episodeDurations && Object.keys(params.episodeDurations).length > 0
      ? { episodeDurations: params.episodeDurations }
      : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const lobbyPath = `${WATCH_LOBBIES_COLLECTION}/${roomId}`;
  try {
    await setDoc(doc(db, WATCH_LOBBIES_COLLECTION, roomId), lobbyDocData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, lobbyPath);
  }

  const participantPath = `${WATCH_LOBBIES_COLLECTION}/${roomId}/participants/${user.uid}`;
  try {
    await setDoc(doc(db, WATCH_LOBBIES_COLLECTION, roomId, 'participants', user.uid), {
      roomId,
      uid: user.uid,
      username: safeHostName,
      role: 'host',
      isReady: true,
      lastSeenMs: nowMs,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, participantPath);
  }

  const createdRoom = normalizeWatchLobbyDoc(roomId, {
    ...lobbyDocData,
    createdAt: Timestamp.fromMillis(nowMs),
    updatedAt: Timestamp.fromMillis(nowMs),
  });

  seedWatchPartyRoomCache(createdRoom);
  saveLocalActiveSession(roomId, 'host');

  return createdRoom;
}

export async function validatePromoCodeInFirestore(
  rawCode: string
): Promise<PromoCodeValidationResult> {
  const cleanCode = (rawCode || '').trim().toUpperCase().slice(0, 128);
  if (!cleanCode) {
    return {
      valid: false,
      code: '',
      usesLeft: 0,
      reason: 'Enter a Creator / VIP Pass code first.',
    };
  }

  const user = await ensureWatchPartyAuth();
  if (cleanCode === 'GIDEON_123') {
    try {
      const snap = await getDoc(doc(db, PROMO_CODES_COLLECTION, cleanCode));
      if (snap.exists()) {
        const data = snap.data() as Record<string, unknown>;
        const usesLeft =
          typeof data.usesLeft === 'number' && Number.isFinite(data.usesLeft)
            ? Math.max(1, Math.floor(data.usesLeft as number))
            : 9999;
        const label =
          typeof data.label === 'string' && data.label.trim()
            ? data.label
            : 'Master Admin VIP Bypass';
        return {
          valid: true,
          code: cleanCode,
          usesLeft,
          label,
          unlimited: true,
        };
      }
    } catch {
      // Read-only promo_codes check fallback: GIDEON_123 always validates without writing to promo_codes or admins
    }
    return {
      valid: true,
      code: cleanCode,
      usesLeft: 9999,
      label: 'Master Admin VIP Bypass',
      unlimited: true,
    };
  }

  if (!/^[A-Z0-9_\-]{1,128}$/.test(cleanCode)) {
    return {
      valid: false,
      code: cleanCode,
      usesLeft: 0,
      reason: `Code "${cleanCode}" is not a valid VIP code format.`,
    };
  }

  const codePath = `${PROMO_CODES_COLLECTION}/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, PROMO_CODES_COLLECTION, cleanCode));
    if (!snap.exists()) {
      return {
        valid: false,
        code: cleanCode,
        usesLeft: 0,
        reason: `Code "${cleanCode}" was not found.`,
      };
    }
    const data = snap.data() as Record<string, unknown>;
    const active = data.active === true;
    const isUnlimited = data.unlimited === true;
    const hasUsesField = typeof data.usesLeft === 'number' && Number.isFinite(data.usesLeft);
    const usesLeft = hasUsesField ? Math.max(0, Math.floor(data.usesLeft as number)) : 999;
    const label = typeof data.label === 'string' ? data.label : undefined;

    if (!active) {
      return {
        valid: false,
        code: cleanCode,
        usesLeft,
        label,
        reason: `Code "${cleanCode}" is currently inactive.`,
      };
    }
    if (!isUnlimited && hasUsesField && usesLeft <= 0) {
      return {
        valid: false,
        code: cleanCode,
        usesLeft: 0,
        label,
        reason: `Code "${cleanCode}" has no uses remaining.`,
      };
    }

    if (!isUnlimited) {
      const alreadyRedeemed = await hasUserRedeemedTrialCode(user.uid, cleanCode);
      if (alreadyRedeemed) {
        return {
          valid: false,
          code: cleanCode,
          usesLeft,
          label,
          unlimited: false,
          reason: buildTrialAlreadyUsedMessage(cleanCode),
        };
      }
    }

    return {
      valid: true,
      code: cleanCode,
      usesLeft,
      label,
      unlimited: isUnlimited,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, codePath);
  }
}

export interface AdminPromoCodeRecord {
  code: string;
  active: boolean;
  usesLeft: number;
  totalUses: number;
  note: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function normalizeVipWatchPromoCode(rawCode: string): string {
  return (rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, 128);
}

export function generateRandomVipWatchCode(): string {
  let suffix = '';
  for (let i = 0; i < 3; i += 1) {
    suffix += PARTY_CODE_CHARS[Math.floor(Math.random() * PARTY_CODE_CHARS.length)];
  }
  return `DW-VIP-${suffix}`;
}

export function subscribePromoCodesInFirestore(
  onData: (codes: AdminPromoCodeRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, PROMO_CODES_COLLECTION), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: AdminPromoCodeRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const usesLeft =
            typeof data.usesLeft === 'number' && Number.isFinite(data.usesLeft)
              ? Math.max(0, Math.floor(data.usesLeft))
              : 0;
          const totalUses =
            typeof data.totalUses === 'number' && Number.isFinite(data.totalUses) && data.totalUses >= 1
              ? Math.floor(data.totalUses)
              : Math.max(1, usesLeft);
          const note =
            typeof data.note === 'string' && data.note.trim()
              ? data.note.trim()
              : typeof data.label === 'string'
                ? data.label.trim()
                : '';
          const createdAtMs = getTimestampMillis(data.createdAt, 0);
          const updatedAtMs = getTimestampMillis(data.updatedAt, createdAtMs);
          return {
            code: normalizeVipWatchPromoCode(String(data.code || d.id)) || d.id,
            active: data.active === true,
            usesLeft,
            totalUses,
            note,
            createdAtMs,
            updatedAtMs,
          };
        })
        .sort((a, b) => {
          const timeDiff = (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs);
          return timeDiff !== 0 ? timeDiff : a.code.localeCompare(b.code);
        });
      onData(list);
    },
    (err) => {
      const wrapped = logSnapshotFirestoreError(err, OperationType.LIST, PROMO_CODES_COLLECTION);
      onError?.(wrapped);
    }
  );
}

export async function createVipWatchPromoCodeInFirestore(params: {
  code: string;
  maxUses: number;
  note?: string;
}): Promise<AdminPromoCodeRecord> {
  await ensureWatchPartyAuth();
  const cleanCode = normalizeVipWatchPromoCode(params.code);
  if (cleanCode.length < 3) {
    throw new Error('VIP code must be at least 3 characters (letters, numbers, or dashes).');
  }
  const safeMaxUses = Math.max(1, Math.min(100000, Math.floor(Number(params.maxUses) || 1)));
  const cleanNote = (params.note || '').trim().slice(0, 120);
  const codeRef = doc(db, PROMO_CODES_COLLECTION, cleanCode);
  const codePath = `${PROMO_CODES_COLLECTION}/${cleanCode}`;
  const nowMs = Date.now();

  try {
    await setDoc(codeRef, {
      code: cleanCode,
      active: true,
      usesLeft: safeMaxUses,
      totalUses: safeMaxUses,
      ...(cleanNote ? { note: cleanNote, label: cleanNote } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, codePath);
  }

  return {
    code: cleanCode,
    active: true,
    usesLeft: safeMaxUses,
    totalUses: safeMaxUses,
    note: cleanNote,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export async function toggleVipWatchPromoCodeActiveInFirestore(
  rawCode: string,
  nextActive: boolean
): Promise<void> {
  await ensureWatchPartyAuth();
  const cleanCode = normalizeVipWatchPromoCode(rawCode);
  if (!cleanCode) return;
  const codePath = `${PROMO_CODES_COLLECTION}/${cleanCode}`;
  try {
    await updateDoc(doc(db, PROMO_CODES_COLLECTION, cleanCode), {
      active: Boolean(nextActive),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, codePath);
  }
}

export async function deleteVipWatchPromoCodeInFirestore(rawCode: string): Promise<void> {
  await ensureWatchPartyAuth();
  const cleanCode = normalizeVipWatchPromoCode(rawCode);
  if (!cleanCode) return;
  const codePath = `${PROMO_CODES_COLLECTION}/${cleanCode}`;
  try {
    await deleteDoc(doc(db, PROMO_CODES_COLLECTION, cleanCode));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, codePath);
  }
}

export async function createPaidCustomWatchPartyRoom(params: {
  title: string;
  customVideoUrl: string;
  hostName: string;
  isPublic: boolean;
  paymentMethod: CustomWatchPartyPaymentMethod;
  promoCode?: string;
  paymentReference?: string;
  priceUsd?: number;
  coinsSpent?: number;
}): Promise<WatchPartyRoom> {
  const user = await ensureWatchPartyAuth();
  const safeTitle = (params.title || '').trim().slice(0, 120);
  if (!safeTitle) {
    throw new Error('Please enter a Custom Room Title.');
  }
  const cleanStreamUrl = sanitizeCustomStreamUrl(params.customVideoUrl);
  if (!cleanStreamUrl) {
    throw new Error(
      'Please enter a valid Video Stream URL (YouTube, Vimeo, Cloudflare Stream, or direct .mp4).'
    );
  }

  const resolvedSource = resolveVideoSource(cleanStreamUrl);
  if (resolvedSource.kind === 'empty') {
    throw new Error(
      'That Video Stream URL could not be loaded. Use YouTube, Vimeo, Cloudflare Stream, or a direct .mp4 link.'
    );
  }

  const extractedYt = extractYouTubeId(cleanStreamUrl);
  const extractedDm = extractedYt ? null : getCleanDailymotionId(cleanStreamUrl);
  const youtubeId = extractedYt ? extractedYt.slice(0, 32) : '';
  const dmId =
    !youtubeId && extractedDm && isValidDailymotionId(extractedDm)
      ? extractedDm.slice(0, 32)
      : '';
  const safeVideoUrl = (
    youtubeId
      ? buildYouTubeNoCookieEmbedUrl(youtubeId)
      : dmId
        ? buildCleanDailymotionPlayerUrl(dmId)
        : cleanStreamUrl
  ).slice(0, 2000);

  let roomId = normalizeRoomCode(generateWatchPartyRoomId()).trim().toUpperCase();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const paidSnap = await getDoc(doc(db, PAID_CUSTOM_ROOMS_COLLECTION, roomId));
      if (!paidSnap.exists()) break;
    } catch {
      break;
    }
    roomId = normalizeRoomCode(generateWatchPartyRoomId()).trim().toUpperCase();
  }

  const safeHostName = sanitizeUsername(params.hostName);
  const nowMs = Date.now();
  const isPublic = params.isPublic === true;
  const isPrivate = !isPublic;
  const maxGuests = isPublic ? CUSTOM_ROOM_PUBLIC_MAX_GUESTS : CUSTOM_ROOM_PRIVATE_MAX_GUESTS;
  const cleanPromoCode = (params.promoCode || '').trim().toUpperCase().slice(0, 128);

  const roomDocData: Record<string, unknown> = {
    code: roomId,
    roomId,
    roomCode: roomId,
    roomType: isPublic ? 'public' : 'private',
    isPaid: true,
    hostSponsored: true,
    customVideoUrl: cleanStreamUrl,
    maxGuests,
    guestCount: 0,
    isPublic,
    isPrivate,
    episodeId: `custom-${roomId.toLowerCase()}`,
    seriesId: `custom-${roomId.toLowerCase()}`,
    episodeNumber: 1,
    episodeIndex: 0,
    title: safeTitle,
    episodeTitle: safeTitle,
    seriesTitle: safeTitle.slice(0, 80),
    episodeLabel: isPublic ? 'VIP PUBLIC' : 'VIP PRIVATE',
    category: isPublic ? 'VIP Public' : 'VIP Host',
    youtubeVideoId: youtubeId,
    youtubeId,
    dmId,
    dailymotionId: dmId,
    videoUrl: safeVideoUrl,
    hostId: user.uid,
    hostUid: user.uid,
    hostName: safeHostName,
    paymentMethod: params.paymentMethod,
    ...(cleanPromoCode ? { promoCodeUsed: cleanPromoCode, vipCode: cleanPromoCode } : {}),
    ...(params.paymentReference
      ? { paymentReference: params.paymentReference.trim().slice(0, 160) }
      : {}),
    ...(typeof params.priceUsd === 'number' && Number.isFinite(params.priceUsd)
      ? { priceUsd: Math.max(0, Math.min(100, Number(params.priceUsd.toFixed(2)))) }
      : {}),
    isPlaying: false,
    currentTime: 0,
    basePosition: 0,
    startedAt: 0,
    playbackUpdatedAtMs: nowMs,
    status: 'waiting' as const,
    maxCapacity: maxGuests,
    viewerCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const roomRef = doc(db, PAID_CUSTOM_ROOMS_COLLECTION, roomId);
  const roomPath = `${PAID_CUSTOM_ROOMS_COLLECTION}/${roomId}`;

  let isUnlimitedPromo = cleanPromoCode === 'GIDEON_123';

  if (params.paymentMethod === 'promo') {
    if (!cleanPromoCode) {
      throw new Error('Please apply a valid VIP Pass code first.');
    }
    if (cleanPromoCode === 'GIDEON_123') {
      try {
        await setDoc(roomRef, roomDocData);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, roomPath);
      }
    } else {
      if (!/^[A-Z0-9_\-]{1,128}$/.test(cleanPromoCode)) {
        throw new Error(`VIP Pass "${cleanPromoCode}" has an invalid format.`);
      }
      const promoRef = doc(db, PROMO_CODES_COLLECTION, cleanPromoCode);
      const profileRef = doc(db, PLAYER_PROFILES_COLLECTION, user.uid);
      const localRecord = loadLocalTrialRedemptions();
      try {
        await runTransaction(db, async (tx) => {
          const promoSnap = await tx.get(promoRef);
          if (!promoSnap.exists()) {
            throw new Error(`VIP Pass "${cleanPromoCode}" was not found.`);
          }
          const promoData = promoSnap.data() as Record<string, unknown>;
          const active = promoData.active === true;
          const isUnlimited = promoData.unlimited === true;
          isUnlimitedPromo = isUnlimited;
          const hasUsesField =
            typeof promoData.usesLeft === 'number' && Number.isFinite(promoData.usesLeft);
          const usesLeft = hasUsesField ? Math.floor(promoData.usesLeft as number) : 999;
          if (!active || (!isUnlimited && hasUsesField && usesLeft <= 0)) {
            throw new Error(`VIP Pass "${cleanPromoCode}" is inactive or has no uses remaining.`);
          }

          if (!isUnlimited) {
            const profileSnap = await tx.get(profileRef);
            const profileCheck = profileSnap.exists()
              ? isProfileTrialRedeemed(profileSnap.data() as Record<string, unknown>, cleanPromoCode)
              : { redeemed: false, usedCodes: [] };
            if (localRecord.usedCodes.includes(cleanPromoCode) || profileCheck.redeemed) {
              for (const c of profileCheck.usedCodes) {
                saveLocalTrialRedemption(c);
              }
              throw new Error(buildTrialAlreadyUsedMessage(cleanPromoCode));
            }
          }

          if (!isUnlimited && hasUsesField) {
            tx.update(promoRef, {
              usesLeft: usesLeft - 1,
              updatedAt: serverTimestamp(),
            });
          }
          tx.set(roomRef, roomDocData);
        });
      } catch (err) {
        const trialBlockedMessage = buildTrialAlreadyUsedMessage(cleanPromoCode);
        if (
          err instanceof Error &&
          (/VIP Pass/i.test(err.message) ||
            err.message === trialBlockedMessage ||
            /already used your 1-time free trial code/i.test(err.message))
        ) {
          throw err;
        }
        handleFirestoreError(err, OperationType.WRITE, `${PROMO_CODES_COLLECTION}/${cleanPromoCode}`);
      }
    }
  } else {
    try {
      await setDoc(roomRef, roomDocData);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, roomPath);
    }
  }

  roomCollectionCache.set(roomId, PAID_CUSTOM_ROOMS_COLLECTION);

  const participantPath = `${PAID_CUSTOM_ROOMS_COLLECTION}/${roomId}/participants/${user.uid}`;
  try {
    await setDoc(doc(db, PAID_CUSTOM_ROOMS_COLLECTION, roomId, 'participants', user.uid), {
      roomId,
      uid: user.uid,
      username: safeHostName,
      role: 'host',
      isReady: true,
      lastSeenMs: nowMs,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, participantPath);
  }

  if (params.paymentMethod === 'promo' && !isUnlimitedPromo && cleanPromoCode) {
    await recordRedeemedTrialCode(user.uid, cleanPromoCode);
  }

  const createdRoom = normalizeWatchLobbyDoc(roomId, {
    ...roomDocData,
    createdAt: Timestamp.fromMillis(nowMs),
    updatedAt: Timestamp.fromMillis(nowMs),
  });

  seedWatchPartyRoomCache(createdRoom);
  saveLocalActiveSession(roomId, 'host');

  return createdRoom;
}

export async function fetchWatchPartyRoom(rawRoomId: string): Promise<WatchPartyRoom | null> {
  const roomId = normalizeRoomCode((rawRoomId || '').trim().toUpperCase());
  if (roomId.length < 4) return null;

  await waitForAuthReady();
  if (!auth.currentUser?.uid) {
    await ensureWatchPartyAuth().catch(() => null);
  }

  const preferredCol = roomCollectionCache.get(roomId);
  const colsToTry = Array.from(
    new Set([
      preferredCol,
      PAID_CUSTOM_ROOMS_COLLECTION,
      WATCH_LOBBIES_COLLECTION,
      'watch_lobbies',
      'rooms',
    ].filter(Boolean) as string[])
  );

  for (const colName of colsToTry) {
    try {
      const snap = await getDoc(doc(db, colName, roomId));
      if (snap.exists()) {
        const room = normalizeWatchLobbyDoc(snap.id, snap.data() as Record<string, unknown>);
        roomCollectionCache.set(roomId, colName);
        if (!isWatchPartyRoomOpen(room)) {
          seededRooms.delete(roomId);
          return null;
        }
        seedWatchPartyRoomCache(room);
        return room;
      }
    } catch {
      // Continue checking next candidate collection
    }
  }

  const seeded = seededRooms.get(roomId);
  if (seeded && Date.now() - seeded.seededAtMs < 15_000) {
    return seeded.room;
  }
  return null;
}

export function subscribeWatchPartyRoom(
  roomId: string,
  onData: (room: WatchPartyRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanCode = normalizeRoomCode(roomId);
  if (cleanCode.length < 4) {
    onData(null);
    return () => {};
  }

  const seeded = seededRooms.get(cleanCode);
  if (seeded) {
    onData(seeded.room);
  }

  const cachedCol = roomCollectionCache.get(cleanCode);
  if (cachedCol) {
    const docPath = `${cachedCol}/${cleanCode}`;
    return onSnapshot(
      doc(db, cachedCol, cleanCode),
      (snap) => {
        if (!snap.exists()) {
          const recentSeed = seededRooms.get(cleanCode);
          if (recentSeed && Date.now() - recentSeed.seededAtMs < 8_000) {
            onData(recentSeed.room);
            return;
          }
          seededRooms.delete(cleanCode);
          onData(null);
          return;
        }
        const room = normalizeWatchLobbyDoc(snap.id, snap.data() as Record<string, unknown>);
        if (room.status === 'ended') {
          seededRooms.delete(cleanCode);
          onData(room);
          return;
        }
        if (!isWatchPartyRoomOpen(room)) {
          seededRooms.delete(cleanCode);
          onData(null);
          return;
        }
        seedWatchPartyRoomCache(room);
        onData(room);
      },
      (err) => {
        const wrapped = logSnapshotFirestoreError(err, OperationType.GET, docPath);
        onError?.(wrapped);
      }
    );
  }

  let paidRoom: WatchPartyRoom | null | undefined;
  let lobbyRoom: WatchPartyRoom | null | undefined;

  const emitBest = () => {
    const chosen = paidRoom ?? lobbyRoom;
    if (chosen) {
      if (chosen.status === 'ended') {
        seededRooms.delete(cleanCode);
        onData(chosen);
        return;
      }
      if (!isWatchPartyRoomOpen(chosen)) {
        seededRooms.delete(cleanCode);
        onData(null);
        return;
      }
      seedWatchPartyRoomCache(chosen);
      onData(chosen);
      return;
    }
    if (paidRoom === null && lobbyRoom === null) {
      const recentSeed = seededRooms.get(cleanCode);
      if (recentSeed && Date.now() - recentSeed.seededAtMs < 8_000) {
        onData(recentSeed.room);
        return;
      }
      seededRooms.delete(cleanCode);
      onData(null);
    }
  };

  const unsubPaid = onSnapshot(
    doc(db, PAID_CUSTOM_ROOMS_COLLECTION, cleanCode),
    (snap) => {
      if (snap.exists()) {
        roomCollectionCache.set(cleanCode, PAID_CUSTOM_ROOMS_COLLECTION);
        paidRoom = normalizeWatchLobbyDoc(snap.id, snap.data() as Record<string, unknown>);
      } else {
        paidRoom = null;
      }
      emitBest();
    },
    (err) => {
      paidRoom = null;
      const wrapped = logSnapshotFirestoreError(
        err,
        OperationType.GET,
        `${PAID_CUSTOM_ROOMS_COLLECTION}/${cleanCode}`
      );
      if (lobbyRoom === null) onError?.(wrapped);
    }
  );

  const unsubLobby = onSnapshot(
    doc(db, WATCH_LOBBIES_COLLECTION, cleanCode),
    (snap) => {
      if (snap.exists()) {
        roomCollectionCache.set(cleanCode, WATCH_LOBBIES_COLLECTION);
        lobbyRoom = normalizeWatchLobbyDoc(snap.id, snap.data() as Record<string, unknown>);
      } else {
        lobbyRoom = null;
      }
      emitBest();
    },
    (err) => {
      lobbyRoom = null;
      const wrapped = logSnapshotFirestoreError(
        err,
        OperationType.GET,
        `${WATCH_LOBBIES_COLLECTION}/${cleanCode}`
      );
      if (paidRoom === null) onError?.(wrapped);
    }
  );

  return () => {
    unsubPaid();
    unsubLobby();
  };
}

export function subscribePublicWatchParties(
  onData: (rooms: WatchPartyRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let freeRooms: WatchPartyRoom[] = [];
  let paidRooms: WatchPartyRoom[] = [];

  const filterValidRooms = (docs: Array<{ id: string; data: () => unknown }>): WatchPartyRoom[] => {
    const nowMs = Date.now();
    return docs
      .map((d) => normalizeWatchLobbyDoc(d.id, d.data() as Record<string, unknown>))
      .filter((room) => {
        if (!room.isPublic || !isWatchPartyRoomOpen(room)) return false;
        const createdMs = getTimestampMillis(room.createdAt, 0);
        const updatedMs = getTimestampMillis(room.updatedAt, room.playbackUpdatedAtMs || nowMs);
        const anchorMs = createdMs || updatedMs;
        return nowMs - anchorMs <= LOBBY_MAX_AGE_MS;
      });
  };

  const emitMerged = () => {
    const merged = new Map<string, WatchPartyRoom>();
    for (const room of freeRooms) {
      merged.set(room.roomId, room);
    }
    for (const room of paidRooms) {
      merged.set(room.roomId, room);
    }
    const sorted = Array.from(merged.values()).sort((a, b) => {
      const aPaid = isPaidCustomRoomData(a) ? 1 : 0;
      const bPaid = isPaidCustomRoomData(b) ? 1 : 0;
      if (aPaid !== bPaid) return bPaid - aPaid;
      const aTime = getTimestampMillis(a.updatedAt, a.playbackUpdatedAtMs || 0);
      const bTime = getTimestampMillis(b.updatedAt, b.playbackUpdatedAtMs || 0);
      return bTime - aTime;
    });
    onData(sorted);
  };

  const qFree = query(
    collection(db, WATCH_LOBBIES_COLLECTION),
    where('isPublic', '==', true),
    limit(50)
  );
  const qPaid = query(
    collection(db, PAID_CUSTOM_ROOMS_COLLECTION),
    where('isPublic', '==', true),
    limit(50)
  );

  const unsubFree = onSnapshot(
    qFree,
    (snap) => {
      freeRooms = filterValidRooms(snap.docs);
      emitMerged();
    },
    (err) => {
      const wrapped = logSnapshotFirestoreError(err, OperationType.LIST, WATCH_LOBBIES_COLLECTION);
      onError?.(wrapped);
    }
  );

  const unsubPaid = onSnapshot(
    qPaid,
    (snap) => {
      paidRooms = filterValidRooms(snap.docs);
      emitMerged();
    },
    (err) => {
      logSnapshotFirestoreError(err, OperationType.LIST, PAID_CUSTOM_ROOMS_COLLECTION);
    }
  );

  return () => {
    unsubFree();
    unsubPaid();
  };
}

export async function isWatchPartyRoomFull(
  room: WatchPartyRoom
): Promise<{ full: boolean; viewerCount: number; capacity: number }> {
  const cleanId = normalizeRoomCode(room.code || room.roomId);
  const capacity = getWatchPartyCapacity(room);
  const isHostUser = isWatchPartyRoomHost(room);
  const colName = getCollectionForRoom(room);
  roomCollectionCache.set(cleanId, colName);

  try {
    const partsQuery = query(
      collection(db, colName, cleanId, 'participants'),
      where('roomId', '==', cleanId)
    );
    const snap = await getDocs(partsQuery);
    const nowMs = Date.now();
    const activeCount = snap.docs.filter((d) => {
      const data = d.data() as Partial<WatchPartyParticipant>;
      if (data.role === 'host') return true;
      return typeof data.lastSeenMs === 'number' && nowMs - data.lastSeenMs <= PARTICIPANT_STALE_MS;
    }).length;
    const viewerCount = Math.max(1, activeCount || room.viewerCount || 1);
    return {
      full: !isHostUser && viewerCount >= capacity,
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
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4 || !auth.currentUser?.uid) return;
  const colName = await resolveWatchPartyCollection(cleanId);
  const seeded = seededRooms.get(cleanId)?.room;
  const maxCap =
    colName === PAID_CUSTOM_ROOMS_COLLECTION
      ? seeded?.maxGuests || CUSTOM_ROOM_PUBLIC_MAX_GUESTS
      : WATCH_PARTY_PUBLIC_CAPACITY;
  const clamped = Math.max(1, Math.min(maxCap, Math.floor(viewerCount)));
  const docPath = `${colName}/${cleanId}`;
  const payload: Record<string, unknown> = {
    viewerCount: clamped,
    updatedAt: serverTimestamp(),
  };
  if (colName === PAID_CUSTOM_ROOMS_COLLECTION) {
    payload.guestCount = Math.max(0, clamped - 1);
  }
  try {
    await updateDoc(doc(db, colName, cleanId), payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/not-found|no document to update/i.test(msg)) {
      logSnapshotFirestoreError(err, OperationType.UPDATE, docPath);
    }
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
  const colName = await resolveWatchPartyCollection(cleanId);
  const roomRef = doc(db, colName, cleanId);
  const roomPath = `${colName}/${cleanId}`;

  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, roomPath);
  }

  if (!roomSnap.exists()) {
    throw new Error(`Lobby "${cleanId}" was not found or has already ended.`);
  }
  const room = normalizeWatchLobbyDoc(roomSnap.id, roomSnap.data() as Record<string, unknown>);
  if (!isWatchPartyRoomOpen(room)) {
    throw new Error(`Lobby "${cleanId}" has already ended.`);
  }

  const isActualHost =
    role === 'host' && (room.hostId === user.uid || room.hostUid === user.uid);
  const resolvedRole: 'host' | 'guest' = isActualHost ? 'host' : 'guest';

  const nowMs = Date.now();
  const partRef = doc(db, colName, cleanId, 'participants', user.uid);
  const partPath = `${colName}/${cleanId}/participants/${user.uid}`;

  try {
    const existingPart = await getDoc(partRef);
    if (existingPart.exists()) {
      const prev = existingPart.data() as Partial<WatchPartyParticipant>;
      await updateDoc(partRef, {
        username: safeName,
        lastSeenMs: nowMs,
        isReady: resolvedRole === 'host' ? true : Boolean(prev.isReady),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(partRef, {
        roomId: cleanId,
        uid: user.uid,
        username: safeName,
        role: resolvedRole,
        isReady: resolvedRole === 'host',
        lastSeenMs: nowMs,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, partPath);
  }
}

export async function heartbeatWatchPartyParticipant(
  roomId: string,
  username: string
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  const uid = auth.currentUser?.uid;
  if (cleanId.length < 4 || !uid) return;
  const colName = await resolveWatchPartyCollection(cleanId);
  const partPath = `${colName}/${cleanId}/participants/${uid}`;
  try {
    await updateDoc(doc(db, colName, cleanId, 'participants', uid), {
      username: sanitizeUsername(username),
      lastSeenMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/not-found|no document to update/i.test(msg)) {
      logSnapshotFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }
}

export async function setWatchPartyParticipantReady(
  roomId: string,
  isReady: boolean
): Promise<void> {
  const user = await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const colName = await resolveWatchPartyCollection(cleanId);
  const partRef = doc(db, colName, cleanId, 'participants', user.uid);
  const partPath = `${colName}/${cleanId}/participants/${user.uid}`;

  try {
    const snap = await getDoc(partRef);
    if (!snap.exists()) {
      await setDoc(partRef, {
        roomId: cleanId,
        uid: user.uid,
        username: 'Player',
        role: 'guest',
        isReady: Boolean(isReady),
        lastSeenMs: Date.now(),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(partRef, {
        isReady: Boolean(isReady),
        lastSeenMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, partPath);
  }
}

export async function leaveWatchPartyRoom(roomId: string): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  const uid = auth.currentUser?.uid;
  if (cleanId.length < 4 || !uid) return;
  const colName = await resolveWatchPartyCollection(cleanId);
  const partPath = `${colName}/${cleanId}/participants/${uid}`;
  try {
    await deleteDoc(doc(db, colName, cleanId, 'participants', uid));
  } catch (err) {
    logSnapshotFirestoreError(err, OperationType.DELETE, partPath);
  }
}

export function subscribeWatchPartyParticipants(
  roomId: string,
  onData: (participants: WatchPartyParticipant[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanCode = normalizeRoomCode(roomId);
  if (cleanCode.length < 4) {
    onData([]);
    return () => {};
  }

  let active = true;
  let innerUnsub: Unsubscribe | null = null;

  const startWithCollection = (colName: string) => {
    if (!active) return;
    const path = `${colName}/${cleanCode}/participants`;
    const q = query(
      collection(db, colName, cleanCode, 'participants'),
      where('roomId', '==', cleanCode)
    );
    innerUnsub = onSnapshot(
      q,
      (snap) => {
        const nowMs = Date.now();
        const parts = snap.docs
          .map((d) => d.data() as WatchPartyParticipant)
          .filter(
            (p) =>
              p.role === 'host' ||
              (typeof p.lastSeenMs === 'number' && nowMs - p.lastSeenMs <= PARTICIPANT_STALE_MS)
          )
          .sort((a, b) => {
            if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
            return (a.lastSeenMs || 0) - (b.lastSeenMs || 0);
          });
        onData(parts);
      },
      (err) => {
        const wrapped = logSnapshotFirestoreError(err, OperationType.LIST, path);
        onError?.(wrapped);
      }
    );
  };

  if (roomCollectionCache.has(cleanCode)) {
    startWithCollection(resolveWatchPartyCollectionSync(cleanCode));
  } else {
    void resolveWatchPartyCollection(cleanCode).then(startWithCollection);
  }

  return () => {
    active = false;
    innerUnsub?.();
  };
}

export async function syncWatchPartyPlayback(
  roomId: string,
  playback: { isPlaying: boolean; currentTime: number; basePosition?: number; startedAt?: number }
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  if (cleanId.length < 4 || !auth.currentUser?.uid) return;
  const colName = await resolveWatchPartyCollection(cleanId);
  const nowMs = Date.now();
  const safeCurrentTime = Math.max(0, Math.min(86400, Number(playback.currentTime) || 0));
  const safeBasePosition = Math.max(
    0,
    Math.min(
      86400,
      typeof playback.basePosition === 'number' && Number.isFinite(playback.basePosition)
        ? playback.basePosition
        : safeCurrentTime
    )
  );

  const docPath = `${colName}/${cleanId}`;
  const seeded = seededRooms.get(cleanId);
  if (seeded?.room) {
    saveLocalWatchPartyPlaybackSnapshot(
      cleanId,
      seeded.room.episodeId,
      safeCurrentTime,
      Boolean(playback.isPlaying)
    );
  }
  try {
    await updateDoc(doc(db, colName, cleanId), {
      isPlaying: Boolean(playback.isPlaying),
      currentTime: safeCurrentTime,
      basePosition: safeBasePosition,
      playbackUpdatedAtMs: nowMs,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/not-found|no document to update/i.test(msg)) {
      logSnapshotFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }
}

export async function updateWatchPartyEpisodeDuration(
  roomId: string,
  episodeId: string,
  durationSeconds: number
): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  const cleanEpId = (episodeId || '').trim().slice(0, 128);
  if (cleanId.length < 4 || !cleanEpId || !auth.currentUser?.uid) return;
  const colName = await resolveWatchPartyCollection(cleanId);
  const safeDuration = Math.max(10, Math.min(86400, Math.round(durationSeconds)));
  const docPath = `${colName}/${cleanId}`;
  try {
    await updateDoc(doc(db, colName, cleanId), {
      [`episodeDurations.${cleanEpId}`]: safeDuration,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/not-found|no document to update/i.test(msg)) {
      logSnapshotFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }
}

export async function startWatchPartyPlayback(
  roomId: string,
  youtubeVideoId?: string
): Promise<void> {
  await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const colName = await resolveWatchPartyCollection(cleanId);
  const nowMs = Date.now();
  const docPath = `${colName}/${cleanId}`;

  const updatePayload: Record<string, unknown> = {
    status: 'playing',
    isPlaying: true,
    currentTime: 0,
    basePosition: 0,
    startedAt: serverTimestamp(),
    playbackUpdatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  };

  if (youtubeVideoId && /^[a-zA-Z0-9_\-]{6,32}$/.test(youtubeVideoId.trim())) {
    const cleanYt = youtubeVideoId.trim().slice(0, 32);
    updatePayload.youtubeVideoId = cleanYt;
    updatePayload.youtubeId = cleanYt;
    updatePayload.videoUrl = buildYouTubeNoCookieEmbedUrl(cleanYt);
  }

  try {
    await updateDoc(doc(db, colName, cleanId), updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function switchWatchPartyEpisode(
  roomId: string,
  episode: DramaEpisode
): Promise<void> {
  await ensureWatchPartyAuth();
  const cleanId = normalizeRoomCode(roomId);
  const colName = await resolveWatchPartyCollection(cleanId);
  const epFields = buildEpisodeFields(episode);
  const nowMs = Date.now();
  const docPath = `${colName}/${cleanId}`;

  try {
    await updateDoc(doc(db, colName, cleanId), {
      ...epFields,
      isPlaying: true,
      currentTime: 0,
      basePosition: 0,
      playbackUpdatedAtMs: nowMs,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function endWatchPartyRoom(roomId: string, finalTime?: number): Promise<void> {
  const cleanId = normalizeRoomCode(roomId);
  const colName = await resolveWatchPartyCollection(cleanId);
  seededRooms.delete(cleanId);
  clearLocalWatchPartyPlaybackSnapshot(cleanId);
  if (cleanId.length < 4 || !auth.currentUser?.uid) return;
  const docPath = `${colName}/${cleanId}`;
  const hasFinalTime = typeof finalTime === 'number' && Number.isFinite(finalTime) && finalTime >= 0;
  const clampedFinalTime = hasFinalTime ? Math.max(0, Math.min(86400, finalTime)) : undefined;
  try {
    await updateDoc(doc(db, colName, cleanId), {
      status: 'ended',
      isPlaying: false,
      isPublic: false,
      isPrivate: true,
      ...(clampedFinalTime !== undefined
        ? { currentTime: clampedFinalTime, basePosition: clampedFinalTime }
        : {}),
      playbackUpdatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/not-found|no document to update/i.test(msg)) {
      logSnapshotFirestoreError(err, OperationType.UPDATE, docPath);
    }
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
  const cleanText = (payload.text || '').trim().slice(0, 240);
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }

  const colName = await resolveWatchPartyCollection(cleanId);
  const msgCol = collection(db, colName, cleanId, 'messages');
  const msgRef = doc(msgCol);
  const msgPath = `${colName}/${cleanId}/messages/${msgRef.id}`;

  try {
    await setDoc(msgRef, {
      roomId: cleanId,
      uid: user.uid,
      username: sanitizeUsername(payload.username),
      text: cleanText,
      isSuper: Boolean(payload.isSuper),
      superCost: payload.isSuper ? 100 : 0,
      ...(payload.emoji ? { emoji: String(payload.emoji).slice(0, 16) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, msgPath);
  }
}

export function subscribeWatchPartyMessages(
  roomId: string,
  onData: (messages: WatchPartyMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanCode = normalizeRoomCode(roomId);
  if (cleanCode.length < 4) {
    onData([]);
    return () => {};
  }

  let active = true;
  let innerUnsub: Unsubscribe | null = null;

  const startWithCollection = (colName: string) => {
    if (!active) return;
    const path = `${colName}/${cleanCode}/messages`;
    const q = query(
      collection(db, colName, cleanCode, 'messages'),
      where('roomId', '==', cleanCode),
      limit(60)
    );
    innerUnsub = onSnapshot(
      q,
      (snap) => {
        const messages = snap.docs
          .map((d) => {
            const data = d.data() as Omit<WatchPartyMessage, 'id'>;
            return {
              id: d.id,
              ...data,
            };
          })
          .sort((a, b) => getTimestampMillis(a.createdAt, Date.now()) - getTimestampMillis(b.createdAt, Date.now()));
        onData(messages.slice(-40));
      },
      (err) => {
        const wrapped = logSnapshotFirestoreError(err, OperationType.LIST, path);
        onError?.(wrapped);
      }
    );
  };

  const bootSubscription = async () => {
    if (!auth.currentUser?.uid) {
      await ensureWatchPartyAuth().catch(() => null);
    }
    if (!active) return;
    const colName = roomCollectionCache.has(cleanCode)
      ? resolveWatchPartyCollectionSync(cleanCode)
      : await resolveWatchPartyCollection(cleanCode);
    startWithCollection(colName);
  };

  void bootSubscription();

  return () => {
    active = false;
    innerUnsub?.();
  };
}

const VALID_REACTION_EMOJIS: WatchPartyEmoji[] = ['❤️', '🔥', '😂', '😱', '👏', '👑'];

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
  const emoji: WatchPartyEmoji = VALID_REACTION_EMOJIS.includes(payload.emoji)
    ? payload.emoji
    : '🔥';
  const isSuper = Boolean(payload.isSuper);
  const superCost = isSuper ? (payload.superCost === 250 ? 250 : 100) : 0;

  const colName = await resolveWatchPartyCollection(cleanId);
  const reactionCol = collection(db, colName, cleanId, 'reactions');
  const reactionRef = doc(reactionCol);
  const reactionPath = `${colName}/${cleanId}/reactions/${reactionRef.id}`;

  try {
    await setDoc(reactionRef, {
      roomId: cleanId,
      uid: user.uid,
      username: sanitizeUsername(payload.username),
      emoji,
      isSuper,
      superCost,
      ...(payload.vipLabel ? { vipLabel: payload.vipLabel.trim().slice(0, 32) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, reactionPath);
  }
}

export function subscribeWatchPartyReactions(
  roomId: string,
  onData: (reactions: WatchPartyReaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanCode = normalizeRoomCode(roomId);
  if (cleanCode.length < 4) {
    onData([]);
    return () => {};
  }

  let active = true;
  let innerUnsub: Unsubscribe | null = null;

  const startWithCollection = (colName: string) => {
    if (!active) return;
    const path = `${colName}/${cleanCode}/reactions`;
    const q = query(
      collection(db, colName, cleanCode, 'reactions'),
      where('roomId', '==', cleanCode),
      limit(60)
    );
    innerUnsub = onSnapshot(
      q,
      (snap) => {
        const reactions = snap.docs
          .map((d) => {
            const data = d.data() as Omit<WatchPartyReaction, 'id'>;
            return {
              id: d.id,
              ...data,
            };
          })
          .sort((a, b) => getTimestampMillis(a.createdAt, Date.now()) - getTimestampMillis(b.createdAt, Date.now()));
        onData(reactions.slice(-40));
      },
      (err) => {
        const wrapped = logSnapshotFirestoreError(err, OperationType.LIST, path);
        onError?.(wrapped);
      }
    );
  };

  const bootSubscription = async () => {
    if (!auth.currentUser?.uid) {
      await ensureWatchPartyAuth().catch(() => null);
    }
    if (!active) return;
    const colName = roomCollectionCache.has(cleanCode)
      ? resolveWatchPartyCollectionSync(cleanCode)
      : await resolveWatchPartyCollection(cleanCode);
    startWithCollection(colName);
  };

  void bootSubscription();

  return () => {
    active = false;
    innerUnsub?.();
  };
}
