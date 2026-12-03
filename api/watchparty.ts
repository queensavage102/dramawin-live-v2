import {
  generateRoomCode,
  listPublicRooms,
  normalizeRoomCode,
  pruneStaleParticipants,
  readRoomWithEndedState,
  WATCH_PARTY_PRIVATE_CAPACITY,
  WATCH_PARTY_PUBLIC_CAPACITY,
  WatchPartyMessage,
  WatchPartyParticipant,
  WatchPartyReaction,
  WatchPartyRoomState,
  writeRoom,
} from './_watchPartyCore.js';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  url?: string;
}

interface ServerlessRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
}

async function parseRequestBody(req: ServerlessReq): Promise<Record<string, any>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, any>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  if (typeof (req as any)?.[Symbol.asyncIterator] === 'function') {
    try {
      const chunks: string[] = [];
      for await (const chunk of req as unknown as AsyncIterable<unknown>) {
        chunks.push(typeof chunk === 'string' ? chunk : String(chunk ?? ''));
      }
      const raw = chunks.join('').trim();
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

export async function handleWatchPartyRequest(
  req: ServerlessReq,
  res: ServerlessRes,
  cfEnv?: unknown
) {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const method = (req.method || 'GET').toUpperCase();

    if (method === 'GET') {
      const rawCode = Array.isArray(req.query?.code) ? req.query?.code[0] : req.query?.code;
      const isPublicQuery = Boolean(req.query?.public || req.query?.list);

      if (isPublicQuery) {
        const publicRooms = await listPublicRooms(cfEnv);
        res.status(200).json({ ok: true, rooms: publicRooms });
        return;
      }

      if (!rawCode) {
        res.status(400).json({ ok: false, error: 'Room code required (e.g. ?code=DW-XXXXXX)' });
        return;
      }

      const cleanCode = normalizeRoomCode(rawCode);
      const { room, ended } = await readRoomWithEndedState(cleanCode, cfEnv);

      if (ended) {
        res.status(410).json({ ok: false, ended: true, error: `Room "${cleanCode}" has ended` });
        return;
      }
      if (!room) {
        res.status(404).json({ ok: false, ended: false, error: `Room "${cleanCode}" not found or has ended` });
        return;
      }

      pruneStaleParticipants(room);

      res.status(200).json({
        ok: true,
        room,
        participants: room.participants || [],
        messages: room.messages || [],
        reactions: room.reactions || [],
      });
      return;
    }

    if (method === 'POST') {
      const body = await parseRequestBody(req);
      const action = String(body.action || '').trim().toLowerCase();
      const rawCode = body.code ? String(body.code) : '';
      const cleanCode = normalizeRoomCode(rawCode);

      if (action === 'create') {
        const payload = (body.room && typeof body.room === 'object'
          ? body.room
          : {}) as Partial<WatchPartyRoomState>;
        const roomCode =
          cleanCode ||
          normalizeRoomCode(payload.roomId || payload.roomCode || generateRoomCode()) ||
          generateRoomCode();
        const isPublic = payload.isPublic === true;
        const isPrivate = !isPublic;
        const maxCapacity = isPublic ? WATCH_PARTY_PUBLIC_CAPACITY : WATCH_PARTY_PRIVATE_CAPACITY;
        const nowMs = Date.now();

        const hostUid = String(payload.hostUid || body.hostUid || 'host_user').trim() || 'host_user';
        const hostName =
          String(payload.hostName || body.hostName || 'Host').trim().slice(0, 32) || 'Host';

        const hostParticipant: WatchPartyParticipant = {
          roomId: roomCode,
          uid: hostUid,
          username: hostName,
          role: 'host',
          isReady: true,
          lastSeenMs: nowMs,
        };

        const newRoom: WatchPartyRoomState = {
          roomId: roomCode,
          roomCode,
          hostUid,
          hostId: String(payload.hostId || body.hostId || hostUid),
          hostName,
          episodeId: String(payload.episodeId || 'episode-1'),
          seriesId: payload.seriesId,
          title: payload.title,
          episodeTitle: String(payload.episodeTitle || payload.title || 'Featured Episode'),
          seriesTitle: String(payload.seriesTitle || 'DramaWin'),
          episodeLabel: String(payload.episodeLabel || 'EP 01'),
          category: String(payload.category || 'Drama'),
          episodeIndex: typeof payload.episodeIndex === 'number' ? payload.episodeIndex : 0,
          youtubeVideoId: payload.youtubeVideoId,
          youtubeId: payload.youtubeId,
          dmId: payload.dmId,
          dailymotionId: payload.dailymotionId,
          videoUrl: String(payload.videoUrl || ''),
          coverImage: payload.coverImage,
          archiveIdentifier: payload.archiveIdentifier,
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
          participants: [hostParticipant],
          messages: [],
          reactions: [],
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
        };

        if (!newRoom.videoUrl) {
          res.status(400).json({ ok: false, error: 'Selected episode does not have a playable video stream URL.' });
          return;
        }

        await writeRoom(newRoom, cfEnv);
        res.status(200).json({ ok: true, room: newRoom });
        return;
      }

      if (!cleanCode) {
        res.status(400).json({ ok: false, error: 'Missing room code' });
        return;
      }

      const { room, ended } = await readRoomWithEndedState(cleanCode, cfEnv);
      if (ended) {
        res.status(410).json({ ok: false, ended: true, error: `Room "${cleanCode}" has ended` });
        return;
      }
      if (!room) {
        res.status(404).json({ ok: false, ended: false, error: `Room "${cleanCode}" not found or has ended` });
        return;
      }

      const nowMs = Date.now();

      if (action === 'join') {
        const user = (body.user || {}) as { uid?: string; username?: string; role?: 'host' | 'guest' };
        const uid = String(user.uid || body.uid || '').trim();
        const username = String(user.username || body.username || 'Viewer').trim().slice(0, 32);
        const role = user.role === 'host' || body.role === 'host' ? 'host' : 'guest';

        if (!uid) {
          res.status(400).json({ ok: false, error: 'User UID required to join' });
          return;
        }

        pruneStaleParticipants(room);

        const existingIdx = room.participants.findIndex((p) => p.uid === uid);
        if (existingIdx >= 0) {
          room.participants[existingIdx].username = username;
          room.participants[existingIdx].lastSeenMs = nowMs;
          if (role === 'host') {
            room.participants[existingIdx].isReady = true;
          }
        } else {
          const capacity = room.maxCapacity || (room.isPublic ? WATCH_PARTY_PUBLIC_CAPACITY : WATCH_PARTY_PRIVATE_CAPACITY);
          if (role !== 'host' && room.participants.length >= capacity) {
            res.status(403).json({
              ok: false,
              error: `Room Full (${room.participants.length}/${capacity}). Maximum capacity reached.`,
            });
            return;
          }

          room.participants.push({
            roomId: cleanCode,
            uid,
            username,
            role,
            isReady: role === 'host',
            lastSeenMs: nowMs,
          });
        }

        room.viewerCount = Math.max(1, room.participants.length);
        room.updatedAtMs = nowMs;
        await writeRoom(room, cfEnv);

        res.status(200).json({ ok: true, room, participants: room.participants });
        return;
      }

      if (action === 'ready') {
        const uid = String(body.uid || '').trim();
        const isReady = body.isReady !== false;

        const p = room.participants.find((x) => x.uid === uid);
        if (p) {
          p.isReady = isReady;
          p.lastSeenMs = nowMs;
          room.updatedAtMs = nowMs;
          await writeRoom(room, cfEnv);
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'start') {
        room.status = 'playing';
        room.isPlaying = true;
        room.currentTime = 0;
        room.basePosition = 0;
        room.startedAt = nowMs;
        room.playbackUpdatedAtMs = nowMs;
        room.updatedAtMs = nowMs;

        if (body.youtubeVideoId) {
          room.youtubeVideoId = String(body.youtubeVideoId);
          room.youtubeId = String(body.youtubeVideoId);
        }

        await writeRoom(room, cfEnv);
        res.status(200).json({ ok: true, room });
        return;
      }

      if (action === 'sync') {
        const playback = (body.playback || {}) as {
          isPlaying?: boolean;
          currentTime?: number;
          basePosition?: number;
          startedAt?: number;
        };

        if (typeof playback.isPlaying === 'boolean') {
          room.isPlaying = playback.isPlaying;
        }
        if (typeof playback.currentTime === 'number') {
          room.currentTime = Math.max(0, Math.min(86400, playback.currentTime));
        }
        if (typeof playback.basePosition === 'number') {
          room.basePosition = Math.max(0, Math.min(86400, playback.basePosition));
        }
        if (typeof playback.startedAt === 'number' && playback.startedAt > 0) {
          room.startedAt = playback.startedAt;
        }

        room.playbackUpdatedAtMs = nowMs;
        room.updatedAtMs = nowMs;

        await writeRoom(room, cfEnv);
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'chat') {
        const msg = (body.message || {}) as {
          uid?: string;
          username?: string;
          text?: string;
          isSuper?: boolean;
          emoji?: string;
        };
        const text = String(msg.text || '').trim().slice(0, 240);
        if (!text) {
          res.status(400).json({ ok: false, error: 'Empty message text' });
          return;
        }

        const newMsg: WatchPartyMessage = {
          id: `msg_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
          roomId: cleanCode,
          uid: String(msg.uid || body.uid || 'anon'),
          username: String(msg.username || body.username || 'Viewer').trim().slice(0, 32),
          text,
          isSuper: Boolean(msg.isSuper),
          superCost: msg.isSuper ? 100 : 0,
          emoji: msg.emoji ? String(msg.emoji).slice(0, 16) : undefined,
          createdAtMs: nowMs,
        };

        room.messages = [...(room.messages || []).slice(-39), newMsg];
        room.updatedAtMs = nowMs;
        await writeRoom(room, cfEnv);

        res.status(200).json({ ok: true, message: newMsg });
        return;
      }

      if (action === 'reaction') {
        const rx = (body.reaction || {}) as {
          uid?: string;
          username?: string;
          emoji?: string;
          isSuper?: boolean;
          superCost?: number;
          vipLabel?: string;
        };

        const newRx: WatchPartyReaction = {
          id: `rx_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
          roomId: cleanCode,
          uid: String(rx.uid || body.uid || 'anon'),
          username: String(rx.username || body.username || 'Viewer').trim().slice(0, 32),
          emoji: String(rx.emoji || '❤️').slice(0, 16),
          isSuper: Boolean(rx.isSuper),
          superCost: typeof rx.superCost === 'number' ? rx.superCost : rx.isSuper ? 100 : 0,
          vipLabel: rx.vipLabel ? String(rx.vipLabel).slice(0, 32) : undefined,
          createdAtMs: nowMs,
        };

        room.reactions = [newRx, ...(room.reactions || []).slice(0, 19)];
        room.updatedAtMs = nowMs;
        await writeRoom(room, cfEnv);

        res.status(200).json({ ok: true, reaction: newRx });
        return;
      }

      if (action === 'heartbeat') {
        const uid = String(body.uid || '').trim();
        const username = body.username ? String(body.username).trim().slice(0, 32) : undefined;
        const p = room.participants.find((x) => x.uid === uid);
        if (p) {
          p.lastSeenMs = nowMs;
          if (username) p.username = username;
          room.updatedAtMs = nowMs;
          await writeRoom(room, cfEnv);
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'leave') {
        const uid = String(body.uid || '').trim();
        room.participants = room.participants.filter((p) => p.uid !== uid);
        room.viewerCount = Math.max(1, room.participants.length);
        room.updatedAtMs = nowMs;
        await writeRoom(room, cfEnv);
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'end') {
        room.status = 'ended';
        room.isPlaying = false;
        room.playbackUpdatedAtMs = nowMs;
        room.updatedAtMs = nowMs;
        await writeRoom(room, cfEnv);
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'switchepisode') {
        const ep = body.episode || {};
        if (ep.episodeId || ep.id) room.episodeId = String(ep.episodeId || ep.id);
        if (ep.title) {
          room.title = String(ep.title);
          room.episodeTitle = String(ep.episodeTitle || ep.title);
        }
        if (ep.seriesTitle || ep.series) room.seriesTitle = String(ep.seriesTitle || ep.series);
        if (ep.seriesId) room.seriesId = String(ep.seriesId);
        if (typeof ep.episodeIndex === 'number') room.episodeIndex = ep.episodeIndex;
        if (ep.episodeLabel) room.episodeLabel = String(ep.episodeLabel);
        if (ep.category) room.category = String(ep.category);
        if (ep.videoUrl) room.videoUrl = String(ep.videoUrl);
        if (typeof ep.youtubeVideoId === 'string') room.youtubeVideoId = ep.youtubeVideoId;
        if (typeof ep.youtubeId === 'string') room.youtubeId = ep.youtubeId;
        if (typeof ep.dmId === 'string') room.dmId = ep.dmId;
        if (typeof ep.dailymotionId === 'string') room.dailymotionId = ep.dailymotionId;
        if (ep.coverImage) room.coverImage = String(ep.coverImage);
        if (ep.archiveIdentifier) room.archiveIdentifier = String(ep.archiveIdentifier);

        room.currentTime = 0;
        room.basePosition = 0;
        room.startedAt = nowMs;
        room.playbackUpdatedAtMs = nowMs;
        room.status = 'playing';
        room.isPlaying = true;
        room.updatedAtMs = nowMs;

        await writeRoom(room, cfEnv);
        res.status(200).json({ ok: true, room });
        return;
      }

      res.status(400).json({ ok: false, error: `Unknown action: "${action}"` });
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Internal Watch Party server error',
    });
  }
}

export default async function handler(req: ServerlessReq | Request, res?: ServerlessRes) {
  if (!res && typeof Request !== 'undefined' && req instanceof Request) {
    const url = new URL(req.url);
    const query: Record<string, string> = {};
    url.searchParams.forEach((val, key) => {
      query[key] = val;
    });
    let body: unknown = undefined;
    if (req.method === 'POST') {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    }
    let statusCode = 200;
    const headers = new Headers();
    let payload = '{}';
    const adapterRes: ServerlessRes = {
      setHeader: (name, value) => {
        headers.set(name, value);
      },
      status: (code) => {
        statusCode = code;
        return adapterRes;
      },
      json: (data) => {
        payload = JSON.stringify(data);
        headers.set('Content-Type', 'application/json');
      },
    };
    await handleWatchPartyRequest({ method: req.method, query, body }, adapterRes);
    return new Response(payload, { status: statusCode, headers });
  }

  return handleWatchPartyRequest(req as ServerlessReq, res!);
}
