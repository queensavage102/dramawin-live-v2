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

function readCloudflareConfig(cfEnv?: unknown): {
  accountId: string;
  apiToken: string;
  namespaceId: string;
} {
  const cfObj = cfEnv && typeof cfEnv === 'object' ? (cfEnv as Record<string, unknown>) : null;
  let envAccountId = '';
  let envApiToken = '';
  let envNamespaceId = '';

  try {
    if (typeof process !== 'undefined' && process.env) {
      envAccountId = typeof process.env.CLOUDFLARE_ACCOUNT_ID === 'string'
        ? process.env.CLOUDFLARE_ACCOUNT_ID.trim()
        : '';
      envApiToken = typeof process.env.CLOUDFLARE_API_TOKEN === 'string'
        ? process.env.CLOUDFLARE_API_TOKEN.trim()
        : '';
      envNamespaceId = typeof process.env.CLOUDFLARE_KV_NAMESPACE_ID === 'string'
        ? process.env.CLOUDFLARE_KV_NAMESPACE_ID.trim()
        : '';
    }
  } catch {
    // process may be unavailable in strict Workers isolates
  }

  const cfAccountId =
    cfObj && typeof cfObj.CLOUDFLARE_ACCOUNT_ID === 'string'
      ? cfObj.CLOUDFLARE_ACCOUNT_ID.trim()
      : '';
  const cfApiToken =
    cfObj && typeof cfObj.CLOUDFLARE_API_TOKEN === 'string'
      ? cfObj.CLOUDFLARE_API_TOKEN.trim()
      : '';
  const cfNamespaceId =
    cfObj && typeof cfObj.CLOUDFLARE_KV_NAMESPACE_ID === 'string'
      ? cfObj.CLOUDFLARE_KV_NAMESPACE_ID.trim()
      : '';

  return {
    accountId: cfAccountId || envAccountId,
    apiToken: cfApiToken || envApiToken,
    namespaceId: cfNamespaceId || envNamespaceId || WATCH_PARTY_KV_NAMESPACE_ID,
  };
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

function extractCloudflareErrorMessage(status: number, rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      errors?: Array<{ code?: number; message?: string }>;
      message?: string;
    };
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
      const msg = parsed.errors
        .map((e) => (e?.code ? `[${e.code}] ${e.message || ''}` : e?.message || ''))
        .filter(Boolean)
        .join('; ');
      if (msg) return `Cloudflare KV error (${status}): ${msg}`;
    }
    if (parsed.message) {
      return `Cloudflare KV error (${status}): ${parsed.message}`;
    }
  } catch {
    // Raw text fallback
  }
  const clean = (rawText || '').trim().slice(0, 240);
  return clean
    ? `Cloudflare KV error (${status}): ${clean}`
    : `Cloudflare KV request failed (HTTP ${status})`;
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

function getRoomKvKey(cleanCode: string): string {
  return `wp:${cleanCode}`;
}

async function fetchKvRest(
  method: 'GET' | 'PUT' | 'DELETE',
  subPath: string,
  body?: string,
  cfEnv?: unknown
): Promise<{ ok: boolean; status: number; text: string }> {
  const { accountId, apiToken, namespaceId } = readCloudflareConfig(cfEnv);

  if (!accountId || !apiToken || !namespaceId) {
    return { ok: false, status: 0, text: 'No Cloudflare KV REST credentials configured' };
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/storage/kv/namespaces/${encodeURIComponent(namespaceId)}${subPath}`;

  try {
    const signal = getRequestTimeoutSignal(5000);
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        ...(body ? { 'Content-Type': 'text/plain; charset=utf-8' } : {}),
      },
      body: body || undefined,
      ...(signal ? { signal } : {}),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 502, text: err instanceof Error ? err.message : String(err) };
  }
}

function hasKvRestCredentials(cfEnv?: unknown): boolean {
  const { accountId, apiToken, namespaceId } = readCloudflareConfig(cfEnv);
  return Boolean(accountId && apiToken && namespaceId);
}

export async function readRoomWithEndedState(
  code: string,
  cfEnv?: unknown
): Promise<{ room: WatchPartyRoomState | null; ended: boolean }> {
  const clean = normalizeRoomCode(code);
  if (!clean) return { room: null, ended: false };

  const memory = getMemoryStore();
  const cached = memory.get(clean);
  const kvKey = getRoomKvKey(clean);

  // 1. Try native Cloudflare KV binding first if present
  const binding = getCloudflareEnvBinding(cfEnv);
  if (binding) {
    try {
      const data = (await binding.get(kvKey, 'json')) as WatchPartyRoomState | null;
      if (data && typeof data === 'object' && data.roomId) {
        const chosen =
          cached && (cached.status === 'ended' || (cached.updatedAtMs || 0) > (data.updatedAtMs || 0))
            ? cached
            : data;
        memory.set(clean, chosen);
        if (chosen.isPublic && chosen.status !== 'ended') {
          getPublicIndex().add(clean);
        } else {
          getPublicIndex().delete(clean);
        }
        return chosen.status === 'ended'
          ? { room: null, ended: true }
          : { room: chosen, ended: false };
      }
    } catch {
      // Fall through to REST / memory
    }
  }

  // 2. Try Cloudflare KV REST API if credentials are configured in env
  if (hasKvRestCredentials(cfEnv)) {
    const rest = await fetchKvRest(
      'GET',
      `/values/${encodeURIComponent(kvKey)}`,
      undefined,
      cfEnv
    );
    if (rest.ok && rest.text) {
      try {
        const parsed = JSON.parse(rest.text) as WatchPartyRoomState;
        if (parsed && typeof parsed === 'object' && parsed.roomId) {
          const chosen =
            cached && (cached.status === 'ended' || (cached.updatedAtMs || 0) > (parsed.updatedAtMs || 0))
              ? cached
              : parsed;
          memory.set(clean, chosen);
          if (chosen.isPublic && chosen.status !== 'ended') {
            getPublicIndex().add(clean);
          } else {
            getPublicIndex().delete(clean);
          }
          return chosen.status === 'ended'
            ? { room: null, ended: true }
            : { room: chosen, ended: false };
        }
      } catch {
        // Failed to parse JSON from KV
      }
    }
  }

  // 3. Fallback to server-side memory store (instant out-of-the-box support)
  if (!cached) {
    return { room: null, ended: false };
  }
  if (cached.status === 'ended') {
    return { room: null, ended: true };
  }
  return { room: cached, ended: false };
}

export async function readRoom(code: string, cfEnv?: unknown): Promise<WatchPartyRoomState | null> {
  const { room } = await readRoomWithEndedState(code, cfEnv);
  return room;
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
  const kvKey = getRoomKvKey(clean);

  // 1. Write to native Cloudflare KV binding if present
  const binding = getCloudflareEnvBinding(cfEnv);
  if (binding) {
    await binding.put(kvKey, jsonString, { expirationTtl: 86400 });
    if (room.isPublic || room.status === 'ended') {
      try {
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
        console.warn('Native Cloudflare KV public index update failed:', err);
      }
    }
  }

  // 2. Write via Cloudflare KV REST API if credentials present (await & surface exact Cloudflare API error)
  if (hasKvRestCredentials(cfEnv)) {
    const putRes = await fetchKvRest(
      'PUT',
      `/values/${encodeURIComponent(kvKey)}?expiration_ttl=86400`,
      jsonString,
      cfEnv
    );
    if (!putRes.ok) {
      throw new Error(extractCloudflareErrorMessage(putRes.status, putRes.text));
    }

    if (room.isPublic || room.status === 'ended') {
      try {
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
          console.warn(
            'Cloudflare KV REST public index write failed:',
            extractCloudflareErrorMessage(idxRes.status, idxRes.text)
          );
        }
      } catch (err) {
        console.warn('Cloudflare KV REST public index update error:', err);
      }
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
