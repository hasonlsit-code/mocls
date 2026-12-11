export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 7;
export const SUITS = ['ember', 'leaf', 'tide', 'sun'] as const;
export type Suit = typeof SUITS[number];

export type Card =
  | { id: string; suit: Suit; kind: 'number'; value: number }
  | { id: string; suit: Suit; kind: 'skip' | 'reverse' | 'draw_two' }
  | { id: string; suit: null; kind: 'wild' };

type Round = {
  hands: Record<string, Card[]>;
  deck: Card[];
  discard: Card[];
  suit: Suit;
  turn: number;
  direction: 1 | -1;
  lastMove: { kind: 'play' | 'draw'; playerId: string; count?: number; targetId?: string } | null;
  winnerId: string | null;
};

export interface Room {
  id: string;
  hostId: string;
  joined: string[];
  round: Round | null;
}

export type Action =
  | { action: 'view' | 'create' | 'join' | 'leave' | 'start' | 'draw' | 'close' }
  | { action: 'play'; cardId: string; suit: unknown };

export class GameError extends Error {
  constructor(message: string, public status = 409) {
    super(message);
  }
}

function shuffle(cards: Card[]): Card[] {
  const random = crypto.getRandomValues(new Uint32Array(cards.length));
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor((random[i] / 2 ** 32) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function makeDeck(): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) {
    for (let value = 0; value <= 9; value += 1) {
      cards.push({ id: `${suit}-${value}-a`, suit, kind: 'number', value });
      if (value > 0) cards.push({ id: `${suit}-${value}-b`, suit, kind: 'number', value });
    }
    for (const kind of ['skip', 'reverse', 'draw_two'] as const) {
      for (let copy = 0; copy < 2; copy += 1) {
        cards.push({ id: `${suit}-${kind}-${copy}`, suit, kind });
      }
    }
  }
  for (let copy = 0; copy < 4; copy += 1) {
    cards.push({ id: `wild-${copy}`, suit: null, kind: 'wild' });
  }
  return shuffle(cards);
}

function makeRound(members: string[]): Round {
  const deck = makeDeck();
  const firstIndex = deck.findIndex((card) => card.kind === 'number');
  const [first] = deck.splice(firstIndex, 1);
  const hands = Object.fromEntries(members.map((member) => [member, deck.splice(0, 7)]));
  return { hands, deck, discard: [first], suit: first.suit as Suit, turn: 0, direction: 1, winnerId: null, lastMove: null };
}

function topCard(round: Round): Card {
  return round.discard[round.discard.length - 1];
}

function canPlay(card: Card, round: Round): boolean {
  if (card.kind === 'wild' || card.suit === round.suit) return true;
  const top = topCard(round);
  if (card.kind === 'number') return top.kind === 'number' && card.value === top.value;
  return card.kind === top.kind;
}

function drawCards(round: Round, memberId: string, count: number): number {
  let drawn = 0;
  while (drawn < count) {
    if (!round.deck.length && round.discard.length > 1) {
      round.deck = shuffle(round.discard.splice(0, round.discard.length - 1));
    }
    const card = round.deck.pop();
    if (!card) break;
    round.hands[memberId].push(card);
    drawn += 1;
  }
  return drawn;
}

function advance(round: Round, length: number, steps = 1): number {
  return (round.turn + round.direction * steps + length) % length;
}

export function applyAction(previous: Room | null, memberId: string, action: Action, ready: Set<string>): Room | null {
  if (action.action === 'create') {
    if (previous && !previous.round?.winnerId) throw new GameError('Đã có một phòng đang mở.');
    return { id: crypto.randomUUID(), hostId: memberId, joined: [memberId], round: null };
  }
  if (!previous) throw new GameError('Phòng này đã đóng. Bạn có thể tạo phòng mới.');
  const room = structuredClone(previous);
  const joined = room.joined.includes(memberId);

  switch (action.action) {
    case 'join':
      if (joined) return previous;
      if (room.round || room.joined.length >= MAX_PLAYERS) throw new GameError('Phòng đã đủ người hoặc đã bắt đầu.');
      room.joined.push(memberId);
      return room;
    case 'leave':
      if (!joined) return previous;
      if (room.round) throw new GameError('Bạn có thể quay lại ván đang chơi từ đống lửa.');
      room.joined = room.joined.filter((id) => id !== memberId);
      if (!room.joined.length) return null;
      if (room.hostId === memberId) room.hostId = room.joined[0];
      return room;
    case 'close':
      if (room.hostId !== memberId) throw new GameError('Chỉ trưởng phòng có thể đóng phòng.', 403);
      return null;
    case 'start': {
      if (room.hostId !== memberId) throw new GameError('Chỉ trưởng phòng có thể bắt đầu.', 403);
      if (room.round) throw new GameError('Ván bài đã bắt đầu.');
      const players = room.joined.filter((id) => ready.has(id));
      if (!ready.has(memberId) || players.length < MIN_PLAYERS) {
        throw new GameError('Cần trưởng phòng và ít nhất một người nữa đang ở trong phòng.');
      }
      room.joined = players;
      room.round = makeRound(players);
      room.round.turn = players.indexOf(room.hostId);
      return room;
    }
    case 'view':
      return room;
  }

  const round = room.round;
  if (!round || round.winnerId || room.joined[round.turn] !== memberId) {
    throw new GameError('Chưa đến lượt của bạn.');
  }
  if (action.action === 'draw') {
    const count = drawCards(round, memberId, 1);
    round.lastMove = { kind: 'draw', playerId: memberId, count };
    round.turn = advance(round, room.joined.length);
    return room;
  }
  if (action.action !== 'play') throw new GameError('Thao tác không hợp lệ.', 400);

  const hand = round.hands[memberId];
  const cardIndex = hand.findIndex((card) => card.id === action.cardId);
  const card = hand[cardIndex];
  if (!card || !canPlay(card, round)) throw new GameError('Lá này chưa thể đánh.');
  const suit = card.suit ?? SUITS.find((candidate) => candidate === action.suit);
  if (!suit) throw new GameError('Hãy chọn màu tiếp theo.', 400);
  hand.splice(cardIndex, 1);
  round.discard.push(card);
  round.suit = suit;
  round.lastMove = { kind: 'play', playerId: memberId };
  if (card.kind === 'reverse') round.direction = round.direction === 1 ? -1 : 1;
  if (card.kind === 'draw_two') {
    const next = room.joined[advance(round, room.joined.length)];
    round.lastMove.targetId = next;
    round.lastMove.count = drawCards(round, next, 2);
  }
  if (!hand.length) round.winnerId = memberId;
  else round.turn = advance(round, room.joined.length, card.kind === 'skip' || card.kind === 'draw_two' ? 2 : 1);
  return room;
}

export function publicRoom(room: Room | null, memberId: string, ready: Set<string>) {
  if (!room) return null;
  const round = room.round;
  const myHand = round?.hands[memberId] ?? [];
  const turnId = round && !round.winnerId ? room.joined[round.turn] : null;
  return {
    id: room.id,
    hostId: room.hostId,
    phase: !round ? 'lobby' : round.winnerId ? 'finished' : 'playing',
    players: room.joined.map((id) => ({
      id,
      ready: Boolean(round) || ready.has(id),
      cardCount: round?.hands[id].length ?? 0,
    })),
    turnId,
    direction: round?.direction ?? 1,
    activeSuit: round?.suit ?? null,
    topCard: round ? topCard(round) : null,
    deckCount: round?.deck.length ?? 0,
    hand: myHand,
    playable: round && turnId === memberId ? myHand.filter((card) => canPlay(card, round)).map((card) => card.id) : [],
    winnerId: round?.winnerId ?? null,
    lastMove: round?.lastMove ?? null,
  };
}
