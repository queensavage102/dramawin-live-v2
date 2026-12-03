export const WATCH_PARTY_KV_NAMESPACE_ID = '3c44d79227784dfdb242f1105f388c20';
export const WATCH_PARTY_PUBLIC_CAPACITY = 25;
export const WATCH_PARTY_PRIVATE_CAPACITY = 8;

export interface WatchPartyParticipant {
  roomId: string;
  uid: string;
  username: string;
  role: 'host' | 'guest';
  isReady?: boolean;
  lastSeenMs: number;
}

export interface WatchPartyMessage {
  id: string;
  roomId: string;
  uid: string;
  username: string;
  text: string;
  isSuper: boolean;
  superCost: number;
  emoji?: string;
  createdAtMs: number;
}

export interface WatchPartyReaction {
  id: string;
  roomId: string;
  uid: string;
  username: string;
  emoji: string;
  isSuper: boolean;
  superCost: number;
  vipLabel?: string;
  createdAtMs: number;
}

export interface WatchPartyRoomState {
  roomId: string;
  roomCode: string;
  hostUid: string;
  hostId?: string;
  hostName: string;
  episodeId: string;
  seriesId?: string;
  title?: string;
  episodeTitle: string;
  seriesTitle: string;
  episodeLabel: string;
  category: string;
  episodeIndex?: number;
  youtubeVideoId?: string;
  youtubeId?: string;
  dmId?: string;
  dailymotionId?: string;
  videoUrl: string;
  coverImage?: string;
  archiveIdentifier?: string;
  isPlaying: boolean;
  currentTime: number;
  basePosition?: number;
  startedAt?: number;
  playbackUpdatedAtMs: number;
  status: 'waiting' | 'playing' | 'active' | 'ended';
  isPublic: boolean;
  isPrivate?: boolean;
  maxCapacity: number;
  viewerCount: number;
  participants: WatchPartyParticipant[];
  messages: WatchPartyMessage[];
  reactions: WatchPartyReaction[];
  createdAtMs: number;
  updatedAtMs: number;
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

const PARTY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += PARTY_CODE_CHARS[Math.floor(Math.random() * PARTY_CODE_CHARS.length)];
  }
  return `DW-${suffix}`;
}

// Global server memory store fallback (preserves state across invocations in Node / Express / Vercel container)
declare global {
  // eslint-disable-next-line no-var
  var __watchPartiesStore: Map<string, WatchPartyRoomState> | undefined;
  // eslint-disable-next-line no-var
  var __watchPartiesPublicIndex: Set<string> | undefined;
}

function getMemoryStore(): Map<string, WatchPartyRoomState> {
  if (!globalThis.__watchPartiesStore) {
    globalThis.__watchPartiesStore = new Map<string, WatchPartyRoomState>();
  }
  return globalThis.__watchPartiesStore;
}

function getPublicIndex(): Set<string> {
  if (!globalThis.__watchPartiesPublicIndex) {
    globalThis.__watchPartiesPublicIndex = new Set<string>();
  }
  return globalThis.__watchPartiesPublicIndex;
}

function getEnvVar(name: string, cfEnv?: unknown): string | undefined {
  if (cfEnv && typeof cfEnv === 'object' && name in cfEnv) {
    const val = (cfEnv as Record<string, unknown>)[name];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  try {
    if (typeof process !== 'undefined' && process.env && typeof process.env[name] === 'string') {
      const val = process.env[name]!.trim();
      return val || undefined;
    }
  } catch {
    // process may be unavailable in strict Workers isolates
  }
  return undefined;
}

function getRequestTimeoutSignal(ms: number): AbortSignal | undefined {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return AbortSignal.timeout(ms);
    }
  } catch {
    // Ignore unsupported AbortSignal.timeout
  }
  return undefined;
}

function safeJsonParseArray(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

interface CloudflareKVBinding {
  get: (key: string, type?: 'text' | 'json') => Promise<unknown>;
  put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
  delete: (key: string) => Promise<void>;
  list: (options?: { prefix?: string }) => Promise<{ keys: Array<{ name: string }> }>;
}

function getCloudflareEnvBinding(cfEnv?: unknown): CloudflareKVBinding | null {
  if (cfEnv && typeof cfEnv === 'object' && 'WATCH_PARTIES' in cfEnv) {
    const binding = (cfEnv as { WATCH_PARTIES: unknown }).WATCH_PARTIES;
    if (binding && typeof (binding as CloudflareKVBinding).get === 'function') {
      return binding as CloudflareKVBinding;
    }
  }
  return null;
}

async function fetchKvRest(
  method: 'GET' | 'PUT' | 'DELETE',
  subPath: string,
  body?: string,
  cfEnv?: unknown
): Promise<{ ok: boolean; status: number; text: string }> {
  const accountId = getEnvVar('CLOUDFLARE_ACCOUNT_ID', cfEnv);
  const apiToken = getEnvVar('CLOUDFLARE_API_TOKEN', cfEnv);
  const namespaceId =
    getEnvVar('CLOUDFLARE_KV_NAMESPACE_ID', cfEnv) || WATCH_PARTY_KV_NAMESPACE_ID;

  if (!accountId || !apiToken) {
    return { ok: false, status: 0, text: 'No Cloudflare credentials configured' };
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/storage/kv/namespaces/${namespaceId}${subPath}`;

  try {
    const signal = getRequestTimeoutSignal(4000);
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        ...(body ? { 'Content-Type': 'text/plain' } : {}),
      },
      body: body || undefined,
      ...(signal ? { signal } : {}),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 500, text: err instanceof Error ? err.message : String(err) };
  }
}

function hasKvRestCredentials(cfEnv?: unknown): boolean {
  return Boolean(
    getEnvVar('CLOUDFLARE_ACCOUNT_ID', cfEnv) && getEnvVar('CLOUDFLARE_API_TOKEN', cfEnv)
  );
}

export async function readRoom(code: string, cfEnv?: unknown): Promise<WatchPartyRoomState | null> {
  const clean = normalizeRoomCode(code);
  if (!clean) return null;

  const memory = getMemoryStore();

  // 1. Try native Cloudflare KV binding first if present
  const binding = getCloudflareEnvBinding(cfEnv);
  if (binding) {
    try {
      const data = (await binding.get(`wp:${clean}`, 'json')) as WatchPartyRoomState | null;
      if (data && typeof data === 'object' && data.roomId) {
        memory.set(clean, data);
        if (data.isPublic && data.status !== 'ended') {
          getPublicIndex().add(clean);
        } else {
          getPublicIndex().delete(clean);
        }
        return data.status === 'ended' ? null : data;
      }
    } catch {
      // Fall through to REST / memory
    }
  }

  // 2. Try Cloudflare KV REST API if credentials are configured in env
  if (hasKvRestCredentials(cfEnv)) {
    const rest = await fetchKvRest(
      'GET',
      `/values/${encodeURIComponent(`wp:${clean}`)}`,
      undefined,
      cfEnv
    );
    if (rest.ok && rest.text) {
      try {
        const parsed = JSON.parse(rest.text) as WatchPartyRoomState;
        if (parsed && typeof parsed === 'object' && parsed.roomId) {
          memory.set(clean, parsed);
          if (parsed.isPublic && parsed.status !== 'ended') {
            getPublicIndex().add(clean);
          } else {
            getPublicIndex().delete(clean);
          }
          return parsed.status === 'ended' ? null : parsed;
        }
      } catch {
        // Failed to parse JSON from KV
      }
    }
  }

  // 3. Fallback to server-side memory store (instant out-of-the-box support)
  const cached = memory.get(clean);
  if (!cached || cached.status === 'ended') {
    return null;
  }
  return cached;
}

export async function writeRoom(room: WatchPartyRoomState, cfEnv?: unknown): Promise<void> {
  const clean = normalizeRoomCode(room.roomId || room.roomCode);
  if (!clean) return;

  room.roomId = clean;
  room.roomCode = clean;
  room.updatedAtMs = Date.now();

  const memory = getMemoryStore();
  memory.set(clean, room);

  const pubIndex = getPublicIndex();
  if (room.isPublic && room.status !== 'ended') {
    pubIndex.add(clean);
  } else {
    pubIndex.delete(clean);
  }

  const jsonString = JSON.stringify(room);

  // Write to native Cloudflare KV if present
  const binding = getCloudflareEnvBinding(cfEnv);
  if (binding) {
    try {
      await binding.put(`wp:${clean}`, jsonString, { expirationTtl: 86400 });
      const rawExisting = (await binding.get('wp_public_index', 'json').catch(() => null)) as string[] | null;
      const mergedIndex = new Set<string>(Array.isArray(rawExisting) ? rawExisting : []);
      Array.from(pubIndex).forEach((c) => mergedIndex.add(c));
      if (room.isPublic && room.status !== 'ended') {
        mergedIndex.add(clean);
      } else {
        mergedIndex.delete(clean);
      }
      await binding.put('wp_public_index', JSON.stringify(Array.from(mergedIndex)), {
        expirationTtl: 86400,
      });
    } catch (err) {
      console.warn('Native Cloudflare KV write failed:', err);
    }
  }

  // Write via Cloudflare KV REST API if credentials present (await so serverless runtimes flush before returning)
  if (hasKvRestCredentials(cfEnv)) {
    try {
      const putRes = await fetchKvRest(
        'PUT',
        `/values/${encodeURIComponent(`wp:${clean}`)}?expiration_ttl=86400`,
        jsonString,
        cfEnv
      );
      if (!putRes.ok) {
        console.warn('Cloudflare KV REST room write failed:', putRes.status, putRes.text);
      }
      const restIdx = await fetchKvRest('GET', '/values/wp_public_index', undefined, cfEnv);
      const existingArr = restIdx.ok ? safeJsonParseArray(restIdx.text) : [];
      const mergedIndex = new Set<string>(existingArr);
      Array.from(pubIndex).forEach((c) => mergedIndex.add(c));
      if (room.isPublic && room.status !== 'ended') {
        mergedIndex.add(clean);
      } else {
        mergedIndex.delete(clean);
      }
      const idxRes = await fetchKvRest(
        'PUT',
        '/values/wp_public_index?expiration_ttl=86400',
        JSON.stringify(Array.from(mergedIndex)),
        cfEnv
      );
      if (!idxRes.ok) {
        console.warn('Cloudflare KV REST public index write failed:', idxRes.status, idxRes.text);
      }
    } catch (err) {
      console.warn('Cloudflare KV REST write error (using memory fallback):', err);
    }
  }
}

export async function listPublicRooms(cfEnv?: unknown): Promise<WatchPartyRoomState[]> {
  const memory = getMemoryStore();
  const pubIndex = getPublicIndex();
  const rooms: WatchPartyRoomState[] = [];

  // Check native Cloudflare KV for public index
  const binding = getCloudflareEnvBinding(cfEnv);
  if (binding) {
    try {
      const rawIndex = (await binding.get('wp_public_index', 'json')) as string[] | null;
      if (Array.isArray(rawIndex)) {
        for (const code of rawIndex) {
          pubIndex.add(code);
        }
      }
    } catch {
      // Ignore
    }
  }

  // Check Cloudflare KV REST API for public index if configured
  if (hasKvRestCredentials(cfEnv)) {
    try {
      const restIdx = await fetchKvRest('GET', '/values/wp_public_index', undefined, cfEnv);
      if (restIdx.ok && restIdx.text) {
        const rawIndex = safeJsonParseArray(restIdx.text);
        for (const code of rawIndex) {
          pubIndex.add(code);
        }
      }
    } catch {
      // Ignore
    }
  }

  // Retrieve each public room
  for (const code of Array.from(pubIndex)) {
    const room = await readRoom(code, cfEnv);
    if (room && room.isPublic && room.status !== 'ended') {
      rooms.push(room);
    } else {
      pubIndex.delete(code);
    }
  }

  // Also include any memory rooms that are public
  memory.forEach((r, code) => {
    if (r.isPublic && r.status !== 'ended' && !rooms.some((x) => x.roomId === code)) {
      rooms.push(r);
    }
  });

  return rooms.sort((a, b) => (b.playbackUpdatedAtMs || 0) - (a.playbackUpdatedAtMs || 0));
}

export function pruneStaleParticipants(room: WatchPartyRoomState): WatchPartyParticipant[] {
  const cutoff = Date.now() - 120_000;
  const list = (room.participants || []).filter((p) => p.role === 'host' || p.lastSeenMs >= cutoff);
  room.participants = list;
  room.viewerCount = Math.max(1, list.length);
  return list;
}
