import { randomInt, randomUUID } from 'node:crypto';
import type { SpyAction, SpyClue, SpyResults, SpySnapshot } from '../src/types/spyGame.js';
import { spyWordPairs } from './spyWords.js';

const minPlayers = 3;
const maxPlayers = 7;
const lobbyPresence = 30_000;
const lobbyHeartbeat = 10_000;
const clueTime = 75_000;
const voteTime = 65_000;
const resultLifetime = 45 * 60_000;

interface Lobby { id: string; phase: 'lobby'; players: { id: string; seenAt: number }[] }
interface Round {
  id: string;
  phase: 'clues' | 'vote' | 'result';
  players: string[];
  spyId: string;
  commonWord: string;
  spyWord: string;
  clues: SpyClue[];
  ballots: Record<string, string>;
  deadline: number;
}

export type SpyRoom = Lobby | Round;
interface StoredRoom { room: SpyRoom | null; revision: number }
export interface SpyRoomStore {
  read(): Promise<StoredRoom>;
  write(revision: number, room: SpyRoom | null): Promise<boolean>;
}

export class SpyGameError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

function parseAction(input: unknown): SpyAction & { roomId: unknown } {
  if (!input || typeof input !== 'object') throw new SpyGameError('Thiếu thao tác.', 400);
  const { action, roomId, turn, text, target } = input as Record<string, unknown>;
  switch (action) {
    case 'view': case 'join': case 'leave': case 'start': case 'replay':
      return { action, roomId };
    case 'clue':
      if (typeof turn === 'number' && Number.isInteger(turn) && typeof text === 'string' && text.length <= 240) {
        return { action, roomId, turn, text };
      }
      break;
    case 'vote':
      if (typeof target === 'string' && target.length <= 50) return { action, roomId, target };
      break;
  }
  throw new SpyGameError('Thao tác không hợp lệ.', 400);
}

function nextClue(round: Round, text: string | null, now: number): Round {
  const index = round.clues.length;
  const size = round.players.length;
  const clues: SpyClue[] = [...round.clues, { playerId: round.players[index % size], round: index < size ? 1 : 2, text }];
  return clues.length === size * 2
    ? { ...round, clues, phase: 'vote', deadline: now + voteTime }
    : { ...round, clues, deadline: now + clueTime };
}

function advance(room: SpyRoom | null, now: number): SpyRoom | null {
  if (!room) return null;
  if (room.phase === 'lobby') {
    const players = room.players.filter(({ seenAt }) => now - seenAt < lobbyPresence);
    return !players.length ? null : players.length === room.players.length ? room : { ...room, players };
  }
  while (room.phase === 'clues' && room.deadline <= now) room = nextClue(room, null, room.deadline);
  if (room.phase === 'vote' && room.deadline <= now) room = { ...room, phase: 'result', deadline: room.deadline + resultLifetime };
  return room.phase === 'result' && room.deadline <= now ? null : room;
}

function startRound(lobby: Lobby, now: number): Round {
  const players = lobby.players.map(({ id }) => id);
  for (let index = players.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [players[index], players[other]] = [players[other], players[index]];
  }
  const pair = spyWordPairs[randomInt(spyWordPairs.length)];
  const swap = randomInt(2);
  return {
    id: lobby.id, phase: 'clues', players, spyId: players[randomInt(players.length)],
    commonWord: pair[swap], spyWord: pair[1 - swap], clues: [], ballots: {}, deadline: now + clueTime,
  };
}

function newLobby(memberId: string, now: number): Lobby {
  return { id: randomUUID(), phase: 'lobby', players: [{ id: memberId, seenAt: now }] };
}

function hasPlayer(room: SpyRoom, memberId: string) {
  return room.phase === 'lobby' ? room.players.some(({ id }) => id === memberId) : room.players.includes(memberId);
}

function clueKey(text: string) {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

function apply(room: SpyRoom | null, memberId: string, input: SpyAction & { roomId: unknown }, now: number): SpyRoom | null {
  if (input.action === 'view') {
    if (room?.phase !== 'lobby') return room;
    const player = room.players.find(({ id }) => id === memberId);
    if (!player || now - player.seenAt < lobbyHeartbeat) return room;
    return { ...room, players: room.players.map((seat) => seat === player ? { id: memberId, seenAt: now } : seat) };
  }
  if (input.action === 'join') {
    if (!room) return newLobby(memberId, now);
    if (room.phase !== 'lobby') throw new SpyGameError('Ván đang diễn ra. Bạn có thể theo dõi và tham gia ván sau.');
    if (hasPlayer(room, memberId)) return room;
    if (room.players.length >= maxPlayers) throw new SpyGameError('Bàn đã đủ người.');
    return { ...room, players: [...room.players, { id: memberId, seenAt: now }] };
  }
  if (!room || input.roomId !== room.id) throw new SpyGameError('Bàn đã chuyển sang ván khác.');
  if (room.phase === 'result' && input.action === 'replay') return newLobby(memberId, now);
  if (!hasPlayer(room, memberId)) throw new SpyGameError('Hãy tham gia bàn để chơi.', 403);

  if (room.phase === 'lobby') {
    if (input.action === 'leave') {
      const players = room.players.filter(({ id }) => id !== memberId);
      return players.length ? { ...room, players } : null;
    }
    if (input.action === 'start') {
      if (room.players.length < minPlayers) throw new SpyGameError('Cần ít nhất 3 người để bắt đầu.');
      return startRound(room, now);
    }
  }
  if (room.phase === 'clues' && input.action === 'clue') {
    const turn = room.clues.length;
    if (input.turn !== turn || room.players[turn % room.players.length] !== memberId) throw new SpyGameError('Lượt mô tả đã chuyển.');
    const text = input.text.normalize('NFC').replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim();
    if (!clueKey(text) || text.length > 90) throw new SpyGameError('Nhập một gợi ý từ 1 đến 90 ký tự.', 400);
    const word = memberId === room.spyId ? room.spyWord : room.commonWord;
    if (` ${clueKey(text)} `.includes(` ${clueKey(word)} `)) throw new SpyGameError('Gợi ý có chứa từ khóa của bạn. Hãy mô tả gián tiếp.', 400);
    return nextClue(room, text, now);
  }
  if (room.phase === 'vote' && input.action === 'vote') {
    if (!room.players.includes(input.target) || input.target === memberId) throw new SpyGameError('Hãy chọn một người chơi khác.', 400);
    if (room.ballots[memberId]) throw new SpyGameError('Bạn đã chốt phiếu.');
    const ballots = { ...room.ballots, [memberId]: input.target };
    return Object.keys(ballots).length === room.players.length
      ? { ...room, ballots, phase: 'result', deadline: now + resultLifetime }
      : { ...room, ballots };
  }
  throw new SpyGameError('Giai đoạn của ván đã thay đổi. Hãy thử lại.');
}

function snapshot(data: StoredRoom, memberId: string, now: number): SpySnapshot {
  const base = { revision: data.revision, serverNow: now, minPlayers, maxPlayers };
  const room = data.room;
  if (!room) return { ...base, room: null };
  if (room.phase === 'lobby') return {
    ...base, room: {
      id: room.id, phase: room.phase, players: room.players.map(({ id }) => id), round: 1, turn: 0,
      turnId: null, deadline: null, word: null, clues: [], votes: {}, votesCast: 0, myVote: null, results: null,
    },
  };

  const { id, phase, players, clues, deadline } = room;
  const votes = Object.fromEntries(players.map((playerId) => [playerId, 0]));
  const cast = Object.values(room.ballots);
  for (const target of cast) votes[target] += 1;
  let results: SpyResults | null = null;
  if (phase === 'result') {
    const highest = Math.max(0, ...Object.values(votes));
    const accusedIds = highest ? players.filter((playerId) => votes[playerId] === highest) : [];
    results = {
      spyId: room.spyId, commonWord: room.commonWord, spyWord: room.spyWord,
      accusedIds, caught: accusedIds.length === 1 && accusedIds[0] === room.spyId,
    };
  }
  return { ...base, room: {
    id, phase, players, clues, votes, votesCast: cast.length, results, deadline: phase === 'result' ? null : deadline,
    word: players.includes(memberId) ? (room.spyId === memberId ? room.spyWord : room.commonWord) : null,
    round: clues.length < players.length ? 1 : 2, turn: clues.length,
    turnId: phase === 'clues' ? players[clues.length % players.length] : null,
    myVote: room.ballots[memberId] ?? null,
  } };
}

export async function actOnSpyRoom(store: SpyRoomStore, memberId: string, input: unknown): Promise<SpySnapshot> {
  const action = parseAction(input);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const data = await store.read();
    const now = Date.now();
    const advanced = advance(data.room, now);
    let room: SpyRoom | null;
    try {
      room = apply(advanced, memberId, action, now);
    } catch (error) {
      if (advanced !== data.room && !await store.write(data.revision, advanced)) continue;
      throw error;
    }
    if (room === data.room) return snapshot(data, memberId, now);
    if (await store.write(data.revision, room)) return snapshot({ room, revision: data.revision + 1 }, memberId, now);
  }
  throw new SpyGameError('Bàn vừa cập nhật. Hãy thử lại.');
}

export function createLocalSpyRoomStore(): SpyRoomStore {
  let data: StoredRoom = { room: null, revision: 0 };
  return {
    async read() { return data; },
    async write(revision, room) {
      if (revision !== data.revision) return false;
      data = { room, revision: revision + 1 };
      return true;
    },
  };
}
