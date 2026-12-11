import { randomInt, randomUUID } from 'node:crypto';
import { SHOOTING_DURATION, scoreShooting, type ShootingStanding } from '../src/config/shooting.js';

export type ScoreEntry = Pick<ShootingStanding, 'score' | 'bestAt'>;
interface CompletedRound { id: string; score: number; improved: boolean }
export interface RoundEntry extends ScoreEntry { id: string | null; seed: number | null; startsAt: number | null; last?: CompletedRound }

interface ShootingStore {
  standings: () => Promise<ShootingStanding[]>;
  start: (id: string, seed: number, startsAt: number) => Promise<void>;
  personal: () => Promise<RoundEntry | null>;
  finish: (id: string, best: ScoreEntry, result: CompletedRound) => Promise<boolean>;
}

export class ShootingError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function rankPlayers(members: ShootingStanding[]) {
  return [...members].sort((a, b) => b.score - a.score || (a.bestAt ?? '').localeCompare(b.bestAt ?? '') || a.name.localeCompare(b.name, 'vi'));
}

export async function shootingAction(store: ShootingStore, input: unknown) {
  const body = input as { action?: string; id?: string; shots?: unknown } | null;
  if (body?.action === 'leaderboard') return { members: rankPlayers(await store.standings()) };
  const now = Date.now();
  if (body?.action === 'start') {
    const id = randomUUID();
    const seed = randomInt(0, 2 ** 32);
    const startsAt = now + 1400;
    await store.start(id, seed, startsAt);
    return { challenge: { id, seed, startsAt, serverNow: Date.now() } };
  }
  if (body?.action === 'finish' && typeof body.id === 'string' && /^[a-f\d-]{36}$/i.test(body.id)) {
    const round = await store.personal();
    if (round && round.last?.id === body.id) {
      return { score: round.last.score, record: round.score, improved: round.last.improved, members: rankPlayers(await store.standings()) };
    }
    if (!round || round.id !== body.id || round.seed === null || round.startsAt === null || now > round.startsAt + SHOOTING_DURATION + 90_000) {
      throw new ShootingError('Lượt bắn đã kết thúc hoặc hết thời gian gửi điểm.', 409);
    }
    const elapsed = now - round.startsAt;
    if (elapsed + 1200 < SHOOTING_DURATION) throw new ShootingError('Lượt bắn vẫn đang diễn ra.', 409);
    const score = scoreShooting(round.seed, body.shots, elapsed);
    if (score === null) throw new ShootingError('Lượt bắn không hợp lệ.');
    const improved = score > round.score;
    const best = { score: improved ? score : round.score, bestAt: improved ? new Date(now).toISOString() : round.bestAt };
    if (!await store.finish(body.id, best, { id: body.id, score, improved })) {
      const latest = await store.personal();
      if (latest?.last?.id !== body.id) throw new ShootingError('Lượt bắn đã thay đổi.', 409);
      return { score: latest.last.score, record: latest.score, improved: latest.last.improved, members: rankPlayers(await store.standings()) };
    }
    return { score, record: best.score, improved, members: rankPlayers(await store.standings()) };
  }
  throw new ShootingError('Thao tác không hợp lệ.');
}
