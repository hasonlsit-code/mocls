export const SHOOTING_WIDTH = 960;
export const SHOOTING_HEIGHT = 540;
export const SHOOTING_DURATION = 48_000;
export const SHOOTING_INTERVAL = 170;
const MAX_SHOTS_PER_ROUND = Math.floor(SHOOTING_DURATION / SHOOTING_INTERVAL) + 1;
const PULSE_TRAVEL = 115;

export interface ShootingChallenge { id: string; seed: number; startsAt: number; serverNow: number }
export interface ShootingShot { x: number; y: number; at: number }
export interface ShootingStanding { id: string; name: string; score: number; bestAt: string | null }

const lanes = [
  { depth: 'Xa nhất', altitude: 131, radius: 8.5, speed: 1.6, span: 262, color: '#ff9ab2', outer: 48, middle: 76, center: 120 },
  { depth: 'Xa', altitude: 225, radius: 11.6, speed: 1.32, span: 281, color: '#ffd078', outer: 30, middle: 50, center: 78 },
  { depth: 'Trung bình', altitude: 314, radius: 14.6, speed: 1.17, span: 307, color: '#8cf4e1', outer: 20, middle: 32, center: 52 },
] as const;

function fraction(seed: number) {
  return ((Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0) % 100_003) / 100_003;
}

export function rangeState(seed: number, at: number) {
  const time = Math.max(0, at) / 1000;
  return lanes.map((lane, index) => {
    const unique = seed ^ Math.imul(index + 1, 28345);
    const phase = fraction(unique) * Math.PI * 2;
    const speed = lane.speed + fraction(unique ^ 92835) * 0.25;
    return {
      ...lane,
      x: SHOOTING_WIDTH / 2 + lane.span * Math.sin(time * speed + phase) + 53 * Math.sin(time * 3.2 - phase),
      y: lane.altitude + 25 * Math.sin(time * (2.1 + index * 0.19) + phase * 1.41) + 11 * Math.cos(time * 4.8 + phase),
      radius: lane.radius * (0.92 + 0.13 * Math.sin(time * 1.8 + phase)),
    };
  });
}

export function pulseImpact(seed: number, shot: ShootingShot) {
  const at = shot.at + PULSE_TRAVEL;
  for (const target of rangeState(seed, at)) {
    const ratio = Math.hypot(shot.x - target.x, shot.y - target.y) / target.radius;
    if (ratio <= 1) {
      const points = ratio <= 0.28 ? target.center : ratio <= 0.62 ? target.middle : target.outer;
      return { ...shot, launchedAt: shot.at, at, points, color: target.color };
    }
  }
  return { ...shot, launchedAt: shot.at, at, points: 0, color: '#b1d8dd' };
}

export type ShootingImpact = ReturnType<typeof pulseImpact>;

export function scoreShooting(seed: number, shots: unknown, elapsed: number) {
  if (!Array.isArray(shots) || shots.length > MAX_SHOTS_PER_ROUND) return null;
  let previous = -SHOOTING_INTERVAL;
  let points = 0;
  for (const shot of shots as ShootingShot[]) {
    if (!shot || ![shot.x, shot.y, shot.at].every(Number.isFinite) ||
      shot.x < 0 || shot.x > SHOOTING_WIDTH || shot.y < 0 || shot.y > SHOOTING_HEIGHT ||
      shot.at < 0 || shot.at > Math.min(SHOOTING_DURATION, elapsed + 1200) || shot.at - previous < SHOOTING_INTERVAL) return null;
    points += pulseImpact(seed, shot).points;
    previous = shot.at;
  }
  return points;
}
