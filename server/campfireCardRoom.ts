import { applyAction, GameError, MAX_PLAYERS, MIN_PLAYERS, publicRoom, type Action, type Room } from './campfireCardRules.js';

const PRESENCE_MILLISECONDS = 24_000;
const EMPTY_LOBBY_MILLISECONDS = 75_000;
const ROOM_IDLE_MILLISECONDS = 4 * 60 * 60_000;

interface StoredRoom { room: Room | null; revision: number; updatedAt: number }

export interface CardRoomStore {
  read: () => Promise<StoredRoom>;
  write: (revision: number, room: Room | null) => Promise<number | null>;
  ready: (roomId: string, cutoff: number) => Promise<Set<string>>;
  present: (roomId: string, memberId: string) => Promise<void>;
}

function parseAction(input: unknown): Action {
  if (!input || typeof input !== 'object' || !('action' in input)) throw new GameError('Thiếu thao tác.', 400);
  switch (input.action) {
    case 'view': case 'create': case 'join': case 'leave': case 'start': case 'draw': case 'close':
      return { action: input.action };
    case 'play':
      if ('cardId' in input && typeof input.cardId === 'string' && input.cardId.length <= 40) {
        return { action: 'play', cardId: input.cardId, suit: 'suit' in input ? input.suit : null };
      }
  }
  throw new GameError('Thao tác không hợp lệ.', 400);
}

async function readyMembers(store: CardRoomStore, room: Room | null) {
  if (!room || room.round) return new Set<string>();
  const recent = await store.ready(room.id, Date.now() - PRESENCE_MILLISECONDS);
  return new Set(room.joined.filter((id) => recent.has(id)));
}

export async function actOnCardRoom(store: CardRoomStore, memberId: string, input: unknown) {
  const action = parseAction(input);
  const { revision: expected, roomId } = input as { revision?: unknown; roomId?: unknown };
  const data = await store.read();
  const age = Date.now() - data.updatedAt;
  let room = age > ROOM_IDLE_MILLISECONDS ? null : data.room;
  let ready = await readyMembers(store, room);
  let revision = data.revision;
  if (room && !room.round && age >= EMPTY_LOBBY_MILLISECONDS && ready.size === 0) room = null;

  if (action.action === 'view') {
    if (room && !room.round && room.joined.includes(memberId)) {
      await store.present(room.id, memberId);
      ready.add(memberId);
    }
  } else {
    if (expected !== revision || (action.action !== 'create' && roomId !== room?.id)) {
      throw new GameError('Bàn vừa cập nhật. Hãy thử lại.');
    }
    if (action.action === 'start' && room && !room.round && room.hostId === memberId) {
      await store.present(room.id, memberId);
      ready.add(memberId);
    }

    const next = applyAction(room, memberId, action, ready);
    if (next !== room) {
      const updated = await store.write(revision, next);
      if (updated === null) throw new GameError('Bàn vừa cập nhật. Hãy thử lại.');
      revision = updated;
    }
    room = next;
    if (room && !room.round && room.joined.includes(memberId)) await store.present(room.id, memberId);
    ready = await readyMembers(store, room);
  }

  return { revision, minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, requiredPlayers: MAX_PLAYERS, room: publicRoom(room, memberId, ready) };
}

export function createLocalCardRoomStore(): CardRoomStore {
  let data: StoredRoom = { room: null, revision: 0, updatedAt: Date.now() };
  const seen = new Map<string, number>();
  return {
    async read() { return data; },
    async write(revision, room) {
      if (data.revision !== revision) return null;
      if (room?.id !== data.room?.id) seen.clear();
      data = { room, revision: revision + 1, updatedAt: Date.now() };
      return data.revision;
    },
    async ready(roomId, cutoff) {
      if (data.room?.id !== roomId) return new Set();
      return new Set([...seen].filter(([, time]) => time > cutoff).map(([id]) => id));
    },
    async present(roomId, memberId) {
      if (data.room?.id === roomId) seen.set(memberId, Date.now());
    },
  };
}
