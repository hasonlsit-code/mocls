export type CardSuit = 'ember' | 'leaf' | 'tide' | 'sun';
export type CardKind = 'number' | 'skip' | 'reverse' | 'draw_two' | 'wild';

export interface GameCard {
  id: string;
  suit: CardSuit | null;
  kind: CardKind;
  value?: number;
}

export interface CardRoom {
  id: string;
  hostId: string;
  phase: 'lobby' | 'playing' | 'finished';
  players: { id: string; ready: boolean; cardCount: number }[];
  turnId: string | null;
  direction: 1 | -1;
  activeSuit: CardSuit | null;
  topCard: GameCard | null;
  deckCount: number;
  hand: GameCard[];
  playable: string[];
  winnerId: string | null;
  lastMove: { kind: 'play' | 'draw'; playerId: string; targetId?: string; count?: number } | null;
}

export interface CardRoomSnapshot {
  revision: number;
  requiredPlayers: number;
  minPlayers?: number;
  maxPlayers?: number;
  room: CardRoom | null;
}

export type CardGameAction =
  | { action: 'view' | 'create' | 'join' | 'leave' | 'start' | 'draw' | 'close' }
  | { action: 'play'; cardId: string; suit?: CardSuit };
