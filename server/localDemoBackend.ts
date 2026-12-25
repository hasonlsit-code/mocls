import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { campfireMemberName, matchesMemberBirthDate, readMemberBirthDates } from './memberBirthDates';
import { isWalkPose } from '../src/config/world';
import { parseAvatarStyle } from '../src/config/avatarStyles';
import type { AvatarConfig, MemberSettings } from '../src/types';
import { readVoiceSignal } from '../src/types/voice';
import { readRallySync } from '../src/types/raceGame';
import { actOnCardRoom, createLocalCardRoomStore } from './campfireCardRoom';
import { GameError } from './campfireCardRules';
import { actOnSpyRoom, createLocalSpyRoomStore, SpyGameError } from './campfireSpyRoom';
import { actOnRide, createLocalRideStore, RideError } from './campfireRides';
import { actOnRace, createLocalRaceStore, RaceError } from './campfireRace';
import { DUPLICATE_SESSION_MESSAGE, SESSION_IDLE_MILLISECONDS } from '../src/config/sessionPolicy';
import { shootingAction, ShootingError, type RoundEntry, type ScoreEntry } from './shootingRound';
import { settingsPatch } from './memberSettings';
import { readSharedWorld, type SharedWorld } from '../src/config/environments';

interface ServerMemberRecord {
  id: string;
  full_name: string;
  seat_index: number;
  avatar_color: string;
  avatar_config: AvatarConfig;
  status: string;
  pin?: string;
  created_at: string;
}

interface ServerSessionRecord {
  id: string;
  member_id: string;
  token_hash: string;
  last_seen_at: string;
  expires_at: string;
}

interface ServerMessageRecord {
  id: string;
  member_id: string;
  content: string;
  message_type: 'text' | 'system';
  reply_to: string | null;
  created_at: string;
  deleted_at: string | null;
}

interface PersistedLocalStore {
  memberStatuses: Record<string, string>;
  shootingRecords: Record<string, ScoreEntry>;
  archeryRecords?: Record<string, ScoreEntry>;
  memberAvatars: Record<string, AvatarConfig>;
  sessions: ServerSessionRecord[];
  messages: ServerMessageRecord[];
  settings: Record<string, MemberSettings>;
  world?: SharedWorld;
}

const CREATED_AT_SEED = '2026-12-01T12:00:00.000Z';

// SERVER-ONLY AUTHORIZED ROSTER (Never imported by src/ or bundled into client JS)
const AUTHORIZED_MEMBERS_SEED: ServerMemberRecord[] = [
  {
    id: '11111111-1111-4111-8111-000000000001',
    full_name: 'Trần Xuân Phúc',
    seat_index: 1,
    avatar_color: '#879A82',
    avatar_config: {
      hairStyle: 'parted',
      hairColor: '#231F20',
      scarfColor: '#D8C3A5',
      accessory: 'scarf',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000002',
    full_name: 'Trần Việt Hoàng',
    seat_index: 2,
    avatar_color: '#8B5E3C',
    avatar_config: {
      hairStyle: 'fluffy',
      hairColor: '#2B211B',
      scarfColor: '#EDE2CB',
      accessory: 'hoodie',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000003',
    full_name: 'Chu Thái Sơn',
    seat_index: 3,
    avatar_color: '#4F6D8A',
    avatar_config: {
      hairStyle: 'textured',
      hairColor: '#1E2229',
      scarfColor: '#C9B79C',
      accessory: 'beanie',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000004',
    full_name: 'Nguyễn Khánh Lâm',
    seat_index: 4,
    avatar_color: '#7C3644',
    avatar_config: {
      hairStyle: 'wavy',
      hairColor: '#261C1A',
      scarfColor: '#E6D5B8',
      accessory: 'scarf',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000005',
    full_name: 'Hà Thái Sơn',
    seat_index: 5,
    avatar_color: '#E5D7BE',
    avatar_config: {
      hairStyle: 'short',
      hairColor: '#2A231F',
      scarfColor: '#79593F',
      accessory: 'collar',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000006',
    full_name: 'La Tiến Dân',
    seat_index: 6,
    avatar_color: '#3D434D',
    avatar_config: {
      hairStyle: 'neat',
      hairColor: '#1A1C20',
      scarfColor: '#F6A34B',
      accessory: 'hoodie',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
  {
    id: '11111111-1111-4111-8111-000000000007',
    full_name: 'Quách Gia Được',
    seat_index: 7,
    avatar_color: '#607048',
    avatar_config: {
      hairStyle: 'messy',
      hairColor: '#25201C',
      scarfColor: '#EDE2CB',
      accessory: 'beanie',
    },
    status: 'Đang chill',
    created_at: CREATED_AT_SEED,
  },
];

const VALID_REACTIONS = new Set(['wave', 'laugh', 'heart', 'salt', 'clown', 'sleepy', 'fire']);

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString();
      if (raw.length > 262_144) {
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function campfireLocalBackendPlugin(): Plugin {
  let birthDates: ReturnType<typeof readMemberBirthDates>;
  const dbPath = path.resolve(process.cwd(), '.local-campfire-store.json');
  const cardRoom = createLocalCardRoomStore();
  const spyRoom = createLocalSpyRoomStore();
  const rides = createLocalRideStore(() => race.clearRoom());
  const race = createLocalRaceStore(rides.ownsCar);
  const shootingRounds = new Map<string, RoundEntry>();

  const members: ServerMemberRecord[] = AUTHORIZED_MEMBERS_SEED.map((m) => ({
    ...m,
    full_name: m.full_name.normalize('NFC'),
  }));

  let store: PersistedLocalStore = {
    memberStatuses: {},
    shootingRecords: {},
    memberAvatars: {},
    sessions: [],
    messages: [],
    settings: {},
  };

  if (fs.existsSync(dbPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as Partial<PersistedLocalStore>;
      store = {
        memberStatuses: parsed.memberStatuses ?? {},
        shootingRecords: parsed.shootingRecords ?? {},
        archeryRecords: parsed.archeryRecords,
        memberAvatars: parsed.memberAvatars ?? {},
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        settings: parsed.settings ?? {},
        world: readSharedWorld(parsed.world) ?? undefined,
      };
      for (const m of members) {
        if (store.memberStatuses[m.id]) {
          m.status = store.memberStatuses[m.id];
        }
        if (parseAvatarStyle(store.memberAvatars[m.id]?.style)) {
          m.avatar_config = { ...m.avatar_config, ...store.memberAvatars[m.id] };
        }
      }
    } catch {
      // Keep clean default store if corrupted
    }
  }

  let saveTimer: NodeJS.Timeout | null = null;
  const persistStore = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const statuses: Record<string, string> = {};
        for (const m of members) statuses[m.id] = m.status;
        store.memberStatuses = statuses;
        fs.writeFileSync(dbPath, JSON.stringify(store, null, 2), 'utf8');
      } catch {
        // Ignore disk write issues in read-only environments
      }
    }, 120);
  };

  const getDefaultSettings = (memberId: string): MemberSettings => ({
    member_id: memberId,
    ambient_volume: 0.65,
    music_volume: 0.35,
    preferred_environment: 'starry_night',
    preferred_camera: 'default',
    updated_at: new Date().toISOString(),
  });

  // Rate limiting map
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const checkRate = (key: string, max: number, windowMs: number): boolean => {
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
  };

  // Real-time SSE connections & unique presence tracking (deduplicates multiple browser tabs)
  interface SseClient {
    id: string;
    memberId: string;
    tabId: string;
    res: ServerResponse;
    lastHeartbeat: number;
  }

  const sseClients = new Map<string, SseClient>();
  const onlineSinceByMember = new Map<string, string>();
  const disconnectTimers = new Map<string, NodeJS.Timeout>();

  const broadcastEvent = (event: string, data: unknown) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients.values()) {
      try {
        client.res.write(frame);
      } catch {
        sseClients.delete(client.id);
      }
    }
  };

  const getPresenceSnapshot = () => {
    const uniqueMemberIds = new Set<string>();
    for (const c of sseClients.values()) {
      uniqueMemberIds.add(c.memberId);
    }
    // Include members currently in disconnect grace period so brief page reloads don't flicker
    for (const memberId of disconnectTimers.keys()) {
      uniqueMemberIds.add(memberId);
    }

    return Array.from(uniqueMemberIds).map((memberId) => {
      const m = members.find((item) => item.id === memberId);
      return {
        memberId,
        status: m?.status ?? 'Đang chill',
        joinedAt: onlineSinceByMember.get(memberId) ?? new Date().toISOString(),
      };
    });
  };

  const emitSystemMessage = (memberId: string, content: string) => {
    const msg: ServerMessageRecord = {
      id: crypto.randomUUID(),
      member_id: memberId,
      content,
      message_type: 'system',
      reply_to: null,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    store.messages.push(msg);
    if (store.messages.length > 400) {
      store.messages = store.messages.slice(-400);
    }
    persistStore();
    broadcastEvent('message_new', msg);
  };

  const resolveSessionMember = (token: string | undefined): ServerMemberRecord | null => {
    if (!token || token.length < 24) return null;
    const hash = sha256Hex(token);
    const now = Date.now();
    const session = store.sessions.find(
      (s) => s.token_hash === hash && new Date(s.expires_at).getTime() > now
    );
    if (!session) return null;
    session.last_seen_at = new Date().toISOString();
    return members.find((m) => m.id === session.member_id) ?? null;
  };

  // Heartbeat keep-alive for SSE connections
  const heartbeatInterval = setInterval(() => {
    for (const client of sseClients.values()) {
      try {
        client.res.write(': keepalive\n\n');
      } catch {
        sseClients.delete(client.id);
      }
    }
  }, 15_000);
  heartbeatInterval.unref?.();

  const attachMiddleware = (middlewares: {
    use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void;
  }) => {
    middlewares.use(async (req, res, next) => {
      const rawUrl = req.url ?? '';
      if (!rawUrl.startsWith('/api/local-campfire/')) {
        next();
        return;
      }

      const url = new URL(rawUrl, 'http://localhost');
      const pathname = url.pathname;

      // Health check (does NOT expose any member names)
      if (req.method === 'GET' && pathname === '/api/local-campfire/health') {
        sendJson(res, 200, { ok: true, mode: 'local_demo' });
        return;
      }

      // AUTH ENDPOINT
      if (req.method === 'POST' && pathname === '/api/local-campfire/auth') {
        const body = await readJsonBody(req);
        const action = typeof body.action === 'string' ? body.action : 'login';
        const headerToken =
          (req.headers['x-campfire-session'] as string | undefined) ??
          (typeof body.sessionToken === 'string' ? body.sessionToken : undefined);

        if (action === 'logout') {
          if (headerToken) {
            const member = resolveSessionMember(headerToken);
            const hash = sha256Hex(headerToken);
            store.sessions = store.sessions.filter((s) => s.token_hash !== hash);
            persistStore();

            if (member) {
              // Close any active SSE streams for this member if no other sessions exist
              const pending = disconnectTimers.get(member.id);
              if (pending) {
                clearTimeout(pending);
                disconnectTimers.delete(member.id);
              }
              const stillConnected = Array.from(sseClients.values()).some(
                (c) => c.memberId === member.id
              );
              if (!stillConnected && onlineSinceByMember.has(member.id)) {
                onlineSinceByMember.delete(member.id);
                broadcastEvent('presence_sync', getPresenceSnapshot());
                emitSystemMessage(member.id, `${member.full_name} đã tạm rời đống lửa.`);
              }
            }
          }
          sendJson(res, 200, { ok: true });
          return;
        }

        if (action === 'verify' || action === 'heartbeat') {
          const member = resolveSessionMember(headerToken);
          if (!member) {
            sendJson(res, 401, { authenticated: false });
            return;
          }
          persistStore();
          if (action === 'heartbeat') {
            sendJson(res, 200, { ok: true });
            return;
          }
          const settings = store.settings[member.id] ?? getDefaultSettings(member.id);
          sendJson(res, 200, {
            authenticated: true,
            mode: 'local_demo',
            sessionToken: headerToken,
            member,
            seats: members,
            settings,
          });
          return;
        }

        // LOGIN
        const ip = req.socket.remoteAddress ?? 'local';
        if (!checkRate(`login:${ip}`, 15, 60_000)) {
          sendJson(res, 429, {
            error: 'Bạn thử lại hơi nhanh rồi. Đợi một chút rồi thử lại nhé.',
          });
          return;
        }

        if (!birthDates.size) {
          sendJson(res, 503, { error: 'Bản demo chưa được cấu hình ngày sinh.' });
          return;
        }

        const normalized = campfireMemberName(body.fullName);
        const matched = members.find((member) => campfireMemberName(member.full_name) === normalized);
        if (!matched || !matchesMemberBirthDate(birthDates, normalized, body.birthDate)) {
          sendJson(res, 403, { error: 'Bạn kiểm tra lại họ tên và ngày sinh nhé.' });
          return;
        }

        const now = Date.now();
        const alreadyActive = store.sessions.some((session) => session.member_id === matched.id &&
          Date.parse(session.expires_at) > now && Date.parse(session.last_seen_at) >= now - SESSION_IDLE_MILLISECONDS);
        if (alreadyActive) {
          sendJson(res, 409, { error: DUPLICATE_SESSION_MESSAGE });
          return;
        }

        const sessionToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = sha256Hex(sessionToken);
        const nowIso = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

        store.sessions = store.sessions.filter(
          (s) => s.member_id !== matched.id && Date.parse(s.expires_at) > now
        );
        store.sessions.push({
          id: crypto.randomUUID(),
          member_id: matched.id,
          token_hash: tokenHash,
          last_seen_at: nowIso,
          expires_at: expiresAt,
        });

        if (!store.settings[matched.id]) {
          store.settings[matched.id] = getDefaultSettings(matched.id);
        }
        persistStore();

        sendJson(res, 200, {
          authenticated: true,
          mode: 'local_demo',
          sessionToken,
          expiresAt,
          welcomeMessage: `Chào mừng ${matched.full_name} trở về bình nguyên!`,
          member: matched,
          seats: members,
          settings: store.settings[matched.id],
        });
        return;
      }

      // REALTIME SSE STREAM (Requires valid session token)
      if (req.method === 'GET' && pathname === '/api/local-campfire/events') {
        const token = url.searchParams.get('token') ?? undefined;
        const tabId = url.searchParams.get('tabId') ?? crypto.randomUUID();
        const member = resolveSessionMember(token);

        if (!member) {
          sendJson(res, 401, { error: 'Phiên đăng nhập không hợp lệ.' });
          return;
        }

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const clientId = crypto.randomUUID();
        const wasAlreadyOnline =
          onlineSinceByMember.has(member.id) ||
          disconnectTimers.has(member.id) ||
          Array.from(sseClients.values()).some((c) => c.memberId === member.id);

        const existingTimer = disconnectTimers.get(member.id);
        if (existingTimer) {
          clearTimeout(existingTimer);
          disconnectTimers.delete(member.id);
        }

        if (!onlineSinceByMember.has(member.id)) {
          onlineSinceByMember.set(member.id, new Date().toISOString());
        }

        sseClients.set(clientId, {
          id: clientId,
          memberId: member.id,
          tabId,
          res,
          lastHeartbeat: Date.now(),
        });

        // Broadcast updated presence immediately
        broadcastEvent('presence_sync', getPresenceSnapshot());

        if (!wasAlreadyOnline) {
          emitSystemMessage(member.id, `${member.full_name} vừa trở về bình nguyên.`);
        }

        req.on('close', () => {
          sseClients.delete(clientId);

          const hasOtherTabs = Array.from(sseClients.values()).some(
            (c) => c.memberId === member.id
          );
          if (!hasOtherTabs) {
            // Short 3.2s disconnect grace period so page refreshes don't trigger leave/join spam
            const graceTimer = setTimeout(() => {
              disconnectTimers.delete(member.id);
              const reconnected = Array.from(sseClients.values()).some(
                (c) => c.memberId === member.id
              );
              if (!reconnected && onlineSinceByMember.has(member.id)) {
                onlineSinceByMember.delete(member.id);
                broadcastEvent('presence_sync', getPresenceSnapshot());
                emitSystemMessage(member.id, `${member.full_name} đã tạm rời đống lửa.`);
              }
            }, 3200);
            disconnectTimers.set(member.id, graceTimer);
          }
        });
        return;
      }

      // ALL PROTECTED API ENDPOINTS BELOW REQUIRE VALIDATED SERVER SESSION
      const headerToken = req.headers['x-campfire-session'] as string | undefined;
      const authMember = resolveSessionMember(headerToken);
      if (!authMember) {
        sendJson(res, 401, { error: 'Bạn cần đăng nhập để trò chuyện bên đống lửa.' });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/voice') {
        const body = await readJsonBody(req);
        const signal = readVoiceSignal({ ...body, memberId: authMember.id });
        if (!signal) {
          sendJson(res, 400, { error: 'Tín hiệu thoại không hợp lệ.' });
          return;
        }
        broadcastEvent('voice_signal', signal);
        sendJson(res, 200, { ok: true });
        return;
      }

      // GET MESSAGES
      if (req.method === 'GET' && pathname === '/api/local-campfire/messages') {
        const before = url.searchParams.get('before');
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 40), 100);

        let list = store.messages;
        if (before) {
          const beforeMs = new Date(before).getTime();
          list = list.filter((m) => new Date(m.created_at).getTime() < beforeMs);
        }
        const slice = list.slice(-limit);
        const hasMore = list.length > slice.length;

        sendJson(res, 200, { messages: slice, hasMore });
        return;
      }

      const body = await readJsonBody(req);

      if (req.method === 'POST' && pathname === '/api/local-campfire/shooting') {
        const id = authMember.id;
        try {
          const result = await shootingAction({
            async standings() {
              return members.map((member) => ({ id: member.id, name: member.full_name, ...(store.shootingRecords[member.id] ?? { score: 0, bestAt: null }) }));
            },
            async start(challengeId, seed, startsAt) {
              shootingRounds.set(id, { id: challengeId, seed, startsAt, last: shootingRounds.get(id)?.last, ...(store.shootingRecords[id] ?? { score: 0, bestAt: null }) });
            },
            async personal() { return shootingRounds.get(id) ?? null; },
            async finish(challengeId, score, result) {
              if (shootingRounds.get(id)?.id !== challengeId) return false;
              shootingRounds.set(id, { id: null, seed: null, startsAt: null, last: result, ...score });
              store.shootingRecords[id] = score;
              persistStore();
              return true;
            },
          }, body);
          sendJson(res, 200, result);
        } catch (error) {
          if (!(error instanceof ShootingError)) throw error;
          sendJson(res, error.status, { error: error.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/cards') {
        try {
          sendJson(res, 200, await actOnCardRoom(cardRoom, authMember.id, body));
        } catch (error) {
          if (!(error instanceof GameError)) throw error;
          sendJson(res, error.status, { error: error.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/spy') {
        try {
          sendJson(res, 200, await actOnSpyRoom(spyRoom, authMember.id, body));
        } catch (error) {
          if (!(error instanceof SpyGameError)) throw error;
          sendJson(res, error.status, { error: error.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/race') {
        try {
          sendJson(res, 200, await actOnRace(race, authMember.id, body));
        } catch (error) {
          if (!(error instanceof RaceError)) throw error;
          sendJson(res, error.status, { error: error.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/rides') {
        try {
          sendJson(res, 200, await actOnRide(rides, authMember.id, body));
        } catch (error) {
          if (!(error instanceof RideError)) throw error;
          sendJson(res, error.status, { error: error.message });
        }
        return;
      }

      // POST MESSAGE (sender identity strictly derived from authMember.id)
      if (req.method === 'POST' && pathname === '/api/local-campfire/messages') {
        if (!checkRate(`msg:${authMember.id}`, 15, 10_000)) {
          sendJson(res, 429, { error: 'Bạn gửi tin nhắn hơi nhanh, nghỉ tay chút nhé.' });
          return;
        }

        const content = sanitizeText(body.content, 500);
        if (!content) {
          sendJson(res, 400, { error: 'Nội dung tin nhắn không được để trống.' });
          return;
        }

        const replyTo =
          typeof body.replyTo === 'string' &&
          store.messages.some((m) => m.id === body.replyTo)
            ? body.replyTo
            : null;

        const msg: ServerMessageRecord = {
          id: crypto.randomUUID(),
          member_id: authMember.id,
          content,
          message_type: 'text',
          reply_to: replyTo,
          created_at: new Date().toISOString(),
          deleted_at: null,
        };

        store.messages.push(msg);
        if (store.messages.length > 400) {
          store.messages = store.messages.slice(-400);
        }
        persistStore();

        broadcastEvent('message_new', msg);
        sendJson(res, 201, { message: msg });
        return;
      }

      // DELETE OWN MESSAGE
      if (req.method === 'DELETE' && pathname === '/api/local-campfire/messages') {
        const messageId = typeof body.messageId === 'string' ? body.messageId : '';
        const target = store.messages.find((m) => m.id === messageId);
        if (!target) {
          sendJson(res, 404, { error: 'Không tìm thấy tin nhắn.' });
          return;
        }
        if (target.member_id !== authMember.id) {
          sendJson(res, 403, { error: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình.' });
          return;
        }

        target.deleted_at = new Date().toISOString();
        persistStore();
        broadcastEvent('message_deleted', {
          id: target.id,
          member_id: target.member_id,
          deleted_at: target.deleted_at,
        });
        sendJson(res, 200, { deleted: target });
        return;
      }

      // TYPING INDICATOR
      if (req.method === 'POST' && pathname === '/api/local-campfire/typing') {
        const isTyping = Boolean(body.isTyping);
        broadcastEvent('typing_update', {
          memberId: authMember.id,
          isTyping,
          timestamp: Date.now(),
        });
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/local-campfire/walk') {
        if (body.pose !== null && !isWalkPose(body.pose)) {
          sendJson(res, 400, { error: 'Vị trí không hợp lệ.' });
          return;
        }
        broadcastEvent('walk_pose', { memberId: authMember.id, pose: body.pose });
        sendJson(res, 200, { ok: true });
        return;
      }

      // TACTICS BOARD: relay drawing messages to everyone else in the room.
      if (req.method === 'POST' && pathname === '/api/local-campfire/board') {
        const message = body.message;
        if (!message || typeof message !== 'object' || JSON.stringify(message).length > 200_000) {
          sendJson(res, 400, { error: 'Nét vẽ không hợp lệ.' });
          return;
        }
        broadcastEvent('board', { memberId: authMember.id, message });
        sendJson(res, 200, { ok: true });
        return;
      }

      // RALLY CO-OP TELEMETRY & CALLOUTS
      if (req.method === 'POST' && pathname === '/api/local-campfire/rally-sync') {
        const message = readRallySync(body.message);
        if (!message) {
          sendJson(res, 400, { error: 'Tín hiệu đua không hợp lệ.' });
          return;
        }
        broadcastEvent('rally_sync', { memberId: authMember.id, message });
        sendJson(res, 200, { ok: true });
        return;
      }

      // REACTIONS (with rate limit)
      if (req.method === 'POST' && pathname === '/api/local-campfire/reactions') {
        if (!checkRate(`react:${authMember.id}`, 6, 7_000)) {
          sendJson(res, 429, { error: 'Rắc cảm xúc từ từ thôi kẻo mặn quá!' });
          return;
        }
        const reactionType = typeof body.reactionType === 'string' ? body.reactionType : '';
        if (!VALID_REACTIONS.has(reactionType)) {
          sendJson(res, 400, { error: 'Biểu cảm không hợp lệ.' });
          return;
        }
        const reactionPayload = {
          id: crypto.randomUUID(),
          member_id: authMember.id,
          reaction_type: reactionType,
          created_at: new Date().toISOString(),
        };
        broadcastEvent('reaction_new', reactionPayload);
        sendJson(res, 201, { reaction: reactionPayload });
        return;
      }

      // MEMBER STATUS
      if (req.method === 'PATCH' && pathname === '/api/local-campfire/status') {
        if (!checkRate(`status:${authMember.id}`, 10, 10_000)) {
          sendJson(res, 429, { error: 'Đổi trạng thái hơi nhanh rồi.' });
          return;
        }
        const status = sanitizeText(body.status, 48) || 'Đang chill';
        authMember.status = status;
        persistStore();
        broadcastEvent('status_update', {
          memberId: authMember.id,
          status,
        });
        broadcastEvent('presence_sync', getPresenceSnapshot());
        sendJson(res, 200, { member: { id: authMember.id, status } });
        return;
      }

      // MEMBER SETTINGS
      if (req.method === 'GET' && pathname === '/api/local-campfire/avatar') {
        sendJson(res, 200, { members: members.map(({ id, avatar_config }) => ({ id, avatar_config })) });
        return;
      }

      if (req.method === 'PATCH' && pathname === '/api/local-campfire/avatar') {
        const style = parseAvatarStyle(body.style);
        if (!style) {
          sendJson(res, 400, { error: 'Phong cách nhân vật không hợp lệ.' });
          return;
        }
        authMember.avatar_config = {
          ...authMember.avatar_config,
          style,
          styleUpdatedAt: new Date().toISOString(),
        };
        store.memberAvatars[authMember.id] = authMember.avatar_config;
        persistStore();
        broadcastEvent('avatar_changed', { memberId: authMember.id });
        sendJson(res, 200, { member: { id: authMember.id, avatar_config: authMember.avatar_config } });
        return;
      }

      // SHARED SPACE: one time of day and weather for everyone.
      if (req.method === 'GET' && pathname === '/api/local-campfire/world') {
        sendJson(res, 200, { world: store.world ?? null });
        return;
      }

      if (req.method === 'PATCH' && pathname === '/api/local-campfire/world') {
        const world = readSharedWorld({ ...body, changedBy: authMember.id, updatedAt: new Date().toISOString() });
        if (!world) {
          sendJson(res, 400, { error: 'Không gian không hợp lệ.' });
          return;
        }
        store.world = world;
        persistStore();
        broadcastEvent('world', { memberId: authMember.id, world });
        sendJson(res, 200, { world });
        return;
      }

      if (req.method === 'PATCH' && pathname === '/api/local-campfire/settings') {
        const current = { ...(store.settings[authMember.id] ?? getDefaultSettings(authMember.id)), ...settingsPatch(body) };
        store.settings[authMember.id] = current;
        persistStore();
        sendJson(res, 200, { settings: current });
        return;
      }

      sendJson(res, 404, { error: 'Không tìm thấy endpoint.' });
    });
  };

  return {
    name: 'binh-nguyen-ban-muoi-local-backend',
    configResolved({ envDir, mode }) {
      birthDates = readMemberBirthDates(loadEnv(mode, envDir, 'CAMPFIRE_MEMBER_BIRTH_DATES').CAMPFIRE_MEMBER_BIRTH_DATES);
    },
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}
