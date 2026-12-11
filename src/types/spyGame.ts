export type SpyAction =
  | { action: 'view' | 'join' | 'leave' | 'start' | 'replay' }
  | { action: 'clue'; turn: number; text: string }
  | { action: 'vote'; target: string };

export interface SpyClue {
  playerId: string;
  round: 1 | 2;
  text: string | null;
}

export interface SpyResults {
  spyId: string;
  commonWord: string;
  spyWord: string;
  accusedIds: string[];
  caught: boolean;
}

export interface SpySnapshot {
  revision: number;
  serverNow: number;
  minPlayers: number;
  maxPlayers: number;
  room: {
    id: string;
    phase: 'lobby' | 'clues' | 'vote' | 'result';
    players: string[];
    round: 1 | 2;
    turn: number;
    turnId: string | null;
    deadline: number | null;
    word: string | null;
    clues: SpyClue[];
    votes: Record<string, number>;
    votesCast: number;
    myVote: string | null;
    results: SpyResults | null;
  } | null;
}
