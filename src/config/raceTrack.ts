import { roadDistance } from './mapRides.js';

export const RACE_NAME = 'Đèo Rừng Mù';
export const RACE_COURSE_VERSION = 'deo-rung-mu-v2';
export const RACE_GATE = { x: 31.2, z: 5.9, range: 4.2 } as const;
export const RACE_ACCESS_ROAD = [[9.8, 17.94], [8.94, 15.36], [8.3, 12.4], [9.8, 8.1], [14.1, 5.9], [RACE_GATE.x - 3.72, RACE_GATE.z]] as const;
export const RACE_ORIGIN = { x: 960, z: 780 } as const;
export const RACE_SCALE = 2.55;
export const RACE_LAPS = 2;
export const RACE_MAX_TEAMS = 3;
/** Kept as alias for any existing UI imports. */
export const RACE_CAPACITY = RACE_MAX_TEAMS;
export const RACE_START = 24;
/** High-speed rally speeds in m/s (~202 km/h normal, ~281 km/h nitro boost). */
export const RACE_SPEED = { forward: 56, reverse: 9, boosted: 78 } as const;
export const RACE_SHOULDER = 1.45;
export const RACE_CAR = { halfWidth: 0.9, halfLength: 2.15 } as const;
export const RACE_COUNTDOWN = 5000;
export const RACE_LIMIT = 8 * 60_000;

/**
 * Signed lateral axis in Three.js right-handed space where car forward = (sin(yaw), cos(yaw)) = (tx, tz).
 * side = (x - p.x) * p.tz - (z - p.z) * p.tx
 */
export const ROAD_LEFT = 1 as const;
export const ROAD_RIGHT = -1 as const;

type Control = readonly [x: number, z: number, y: number, half: number];

// Brand-new 38-point wild forest-mountain rally trail: narrow muddy tracks, blind crests,
// rapid hairpins, misty valleys, river ravines, and 11 sheer cliff drop-offs.
const route: readonly Control[] = [
  [-120, 128, 12.0, 9.0],
  [-58, 128, 12.0, 8.8],
  [14, 124, 18.0, 7.6],
  [84, 130, 26.0, 6.8],
  [142, 118, 36.0, 6.2],
  [182, 84, 30.0, 5.8],
  [192, 42, 40.0, 5.7],
  [158, 14, 49.0, 5.8],
  [114, 28, 42.0, 5.7],
  [86, 2, 48.0, 5.6],
  [126, -18, 56.0, 5.9],
  [176, -24, 62.0, 5.7],
  [200, -64, 54.0, 5.8],
  [176, -108, 60.0, 5.9],
  [124, -124, 67.0, 5.6],
  [74, -108, 56.0, 5.8],
  [42, -138, 48.0, 6.0],
  [-4, -142, 54.0, 5.9],
  [-44, -110, 42.0, 5.7],
  [-32, -68, 36.0, 5.6],
  [-66, -48, 35.0, 5.6],
  [-108, -76, 44.0, 5.8],
  [-136, -118, 52.0, 5.9],
  [-186, -126, 45.0, 5.7],
  [-212, -88, 36.0, 5.8],
  [-186, -48, 43.0, 5.6],
  [-138, -28, 34.0, 5.7],
  [-112, 4, 24.0, 5.6],
  [-150, 24, 30.0, 5.8],
  [-196, 14, 22.0, 5.9],
  [-216, 48, 13.0, 5.8],
  [-194, 86, 6.5, 6.1],
  [-162, 74, 16.0, 5.9],
  [-132, 48, 22.0, 5.8],
  [-94, 64, 13.0, 6.0],
  [-86, 98, 9.5, 6.8],
  [-132, 102, 11.0, 7.6],
  [-164, 118, 12.0, 8.6],
];

const subdivisions = 12;
export const clampRace = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const raceAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function smooth(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

export interface RacePoint {
  x: number;
  z: number;
  y: number;
  half: number;
  tx: number;
  tz: number;
  yaw: number;
  distance: number;
}

const raw = route.flatMap((b, i) => {
  const a = route[(i + route.length - 1) % route.length];
  const c = route[(i + 1) % route.length];
  const d = route[(i + 2) % route.length];
  return Array.from({ length: subdivisions }, (_, step) => {
    const t = step / subdivisions;
    return {
      x: RACE_ORIGIN.x + smooth(a[0], b[0], c[0], d[0], t) * RACE_SCALE,
      z: RACE_ORIGIN.z + smooth(a[1], b[1], c[1], d[1], t) * RACE_SCALE,
      y: smooth(a[2], b[2], c[2], d[2], t),
      half: smooth(a[3], b[3], c[3], d[3], t),
    };
  });
});

let totalLen = 0;
export const RACE_POINTS: readonly RacePoint[] = raw.map((point, index) => {
  const previous = raw[(index + raw.length - 1) % raw.length];
  const next = raw[(index + 1) % raw.length];
  if (index > 0) totalLen += Math.hypot(point.x - previous.x, point.z - previous.z);
  const tangent = Math.hypot(next.x - previous.x, next.z - previous.z);
  const tx = (next.x - previous.x) / tangent;
  const tz = (next.z - previous.z) / tangent;
  return { ...point, distance: totalLen, tx, tz, yaw: Math.atan2(tx, tz) };
});

export const RACE_LENGTH = totalLen + Math.hypot(raw[0].x - raw.at(-1)!.x, raw[0].z - raw.at(-1)!.z);
export const RACE_TOTAL = RACE_LENGTH * RACE_LAPS;
export const RACE_BRIDGE = { from: RACE_LENGTH * 0.495, to: RACE_LENGTH * 0.538 } as const;
export const RACE_SECTORS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] as const;

export interface RaceCliff {
  from: number;
  to: number;
  side: 1 | -1;
  depth: number;
  name: string;
}

export interface RaceMudZone {
  id: number;
  at: number; // fraction 0..1 of RACE_LENGTH
  length: number; // meters
  side: number; // lateral offset in meters (0 = center, + = left, - = right)
  width: number; // meters
  intensity: number; // 0.4..1.0
}

export interface RacePaceNote {
  distance: number;
  turn: 'left' | 'right' | 's_left' | 's_right' | 'straight';
  severity: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  cliffSide?: 1 | -1;
  blindCrest?: boolean;
  hasMud?: boolean;
  mudSide?: -1 | 0 | 1;
  hasBoulder?: 1 | -1;
  hasBoost?: boolean;
  bridge?: boolean;
}

export function raceWrap(distance: number) {
  return ((distance % RACE_LENGTH) + RACE_LENGTH) % RACE_LENGTH;
}

export function raceDelta(from: number, to: number) {
  return raceWrap(to - from + RACE_LENGTH / 2) - RACE_LENGTH / 2;
}

function interpolate(a: RacePoint, b: RacePoint, ratio: number, distance: number): RacePoint {
  const tx = a.tx + (b.tx - a.tx) * ratio;
  const tz = a.tz + (b.tz - a.tz) * ratio;
  const tangent = Math.hypot(tx, tz);
  return {
    x: a.x + (b.x - a.x) * ratio,
    z: a.z + (b.z - a.z) * ratio,
    y: a.y + (b.y - a.y) * ratio,
    half: a.half + (b.half - a.half) * ratio,
    tx: tx / tangent,
    tz: tz / tangent,
    yaw: Math.atan2(tx, tz),
    distance,
  };
}

export function raceAt(distance: number, side = 0): RacePoint {
  const wrapped = raceWrap(distance);
  let left = 0;
  let right = RACE_POINTS.length;
  while (left + 1 < right) {
    const middle = (left + right) >> 1;
    if (RACE_POINTS[middle].distance <= wrapped) left = middle;
    else right = middle;
  }
  const a = RACE_POINTS[left];
  const b = RACE_POINTS[right] ?? RACE_POINTS[0];
  const point = interpolate(a, b, (wrapped - a.distance) / ((right === RACE_POINTS.length ? RACE_LENGTH : b.distance) - a.distance), wrapped);
  return { ...point, x: point.x + point.tz * side, z: point.z - point.tx * side };
}

export function projectRace(x: number, z: number) {
  let best = Infinity;
  let index = 0;
  let ratio = 0;
  for (let i = 0; i < RACE_POINTS.length; i += 1) {
    const a = RACE_POINTS[i];
    const b = RACE_POINTS[(i + 1) % RACE_POINTS.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = clampRace(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
    if (d < best) { best = d; index = i; ratio = t; }
  }
  const a = RACE_POINTS[index];
  const b = RACE_POINTS[(index + 1) % RACE_POINTS.length];
  const distance = raceWrap(a.distance + ((index === RACE_POINTS.length - 1 ? RACE_LENGTH : b.distance) - a.distance) * ratio);
  const point = interpolate(a, b, ratio, distance);
  return { ...point, side: (x - point.x) * point.tz - (z - point.z) * point.tx, gap: Math.sqrt(best) };
}

// 11 open mountain chasm cliff drop-offs (NO solid guardrail — real falling danger!).
const cliffDefs: ReadonlyArray<readonly [fromFrac: number, toFrac: number, side: 1 | -1, depth: number, name: string]> = [
  [0.105, 0.165, ROAD_RIGHT, 44, 'Vực Cổng Rừng'],
  [0.188, 0.236, ROAD_LEFT, 48, 'Vực Dốc Mù'],
  [0.278, 0.340, ROAD_RIGHT, 52, 'Vực Sống Núi'],
  [0.372, 0.422, ROAD_RIGHT, 56, 'Vực Đỉnh Sương'],
  [0.498, 0.535, ROAD_LEFT, 50, 'Vực Cầu Gỗ Trái'],
  [0.498, 0.535, ROAD_RIGHT, 50, 'Vực Cầu Gỗ Phải'],
  [0.578, 0.630, ROAD_RIGHT, 48, 'Vực Tây Bắc'],
  [0.652, 0.704, ROAD_LEFT, 44, 'Vực Rừng Thông'],
  [0.742, 0.790, ROAD_RIGHT, 42, 'Vực Khe Đá'],
  [0.818, 0.865, ROAD_LEFT, 38, 'Vực Suối Đen'],
  [0.888, 0.928, ROAD_RIGHT, 34, 'Vực Đèo Hạ'],
];

export const RACE_CLIFFS: readonly RaceCliff[] = cliffDefs.map(([from, to, side, depth, name]) => ({
  from: RACE_LENGTH * from,
  to: RACE_LENGTH * to,
  side,
  depth,
  name,
}));

export function raceCliffAt(distance: number, sideSign: number): RaceCliff | null {
  if (sideSign === 0) return null;
  const wrapped = raceWrap(distance);
  const want = sideSign > 0 ? ROAD_LEFT : ROAD_RIGHT;
  for (const cliff of RACE_CLIFFS) {
    if (cliff.side === want && wrapped >= cliff.from && wrapped <= cliff.to) return cliff;
  }
  return null;
}

// 18 thick forest mud bogs distributed across lanes & full crossings!
export const RACE_MUD_ZONES: readonly RaceMudZone[] = [
  { id: 0, at: 0.042, length: 42, side: 2.2, width: 6.4, intensity: 0.74 },
  { id: 1, at: 0.092, length: 46, side: -2.0, width: 6.6, intensity: 0.84 },
  { id: 2, at: 0.145, length: 48, side: 0, width: 12.6, intensity: 0.95 },
  { id: 3, at: 0.205, length: 42, side: 2.0, width: 6.6, intensity: 0.86 },
  { id: 4, at: 0.258, length: 50, side: 0, width: 12.4, intensity: 0.96 },
  { id: 5, at: 0.308, length: 44, side: -2.0, width: 6.4, intensity: 0.88 },
  { id: 6, at: 0.358, length: 48, side: 1.9, width: 6.8, intensity: 0.84 },
  { id: 7, at: 0.415, length: 52, side: 0, width: 12.2, intensity: 0.94 },
  { id: 8, at: 0.468, length: 40, side: -1.8, width: 6.6, intensity: 0.82 },
  { id: 9, at: 0.556, length: 46, side: 0, width: 12.0, intensity: 0.92 },
  { id: 10, at: 0.608, length: 44, side: -2.1, width: 6.6, intensity: 0.88 },
  { id: 11, at: 0.662, length: 52, side: 0, width: 12.4, intensity: 0.98 },
  { id: 12, at: 0.715, length: 42, side: 2.0, width: 6.4, intensity: 0.86 },
  { id: 13, at: 0.768, length: 48, side: 0, width: 12.2, intensity: 0.95 },
  { id: 14, at: 0.818, length: 46, side: -1.9, width: 6.5, intensity: 0.9 },
  { id: 15, at: 0.858, length: 54, side: 0, width: 13.0, intensity: 0.98 },
  { id: 16, at: 0.912, length: 42, side: 2.1, width: 6.6, intensity: 0.84 },
  { id: 17, at: 0.958, length: 40, side: 0, width: 12.4, intensity: 0.88 },
];

export function raceMudAt(distance: number, side: number): RaceMudZone | null {
  for (const mud of RACE_MUD_ZONES) {
    if (Math.abs(raceDelta(distance, mud.at * RACE_LENGTH)) <= mud.length / 2 && Math.abs(side - mud.side) <= mud.width / 2) {
      return mud;
    }
  }
  return null;
}

export const RACE_PADS = [
  { at: 0.028, side: -2.2 },
  { at: 0.122, side: 2.0 },
  { at: 0.242, side: -1.8 },
  { at: 0.348, side: 2.1 },
  { at: 0.452, side: -1.9 },
  { at: 0.592, side: 2.0 },
  { at: 0.735, side: -2.0 },
  { at: 0.896, side: 2.1 },
] as const;
export const RACE_PAD_LENGTH = 16;
export const RACE_PAD_WIDTH = 4.6;

export const RACE_BOULDERS = [
  [0.075, ROAD_LEFT, 1.15],
  [0.172, ROAD_RIGHT, 1.24],
  [0.268, ROAD_LEFT, 1.18],
  [0.392, ROAD_RIGHT, 1.22],
  [0.482, ROAD_LEFT, 1.16],
  [0.570, ROAD_RIGHT, 1.25],
  [0.642, ROAD_LEFT, 1.2],
  [0.726, ROAD_RIGHT, 1.18],
  [0.802, ROAD_LEFT, 1.24],
  [0.938, ROAD_RIGHT, 1.15],
].map(([fraction, side, radius]) => {
  const road = raceAt(fraction * RACE_LENGTH);
  return { ...raceAt(road.distance, side * (road.half + 0.18)), side: side as 1 | -1, radius };
});

// Auto-generate crisp WRC-style pace notes including BLIND CREST warnings!
export const RACE_NOTES: readonly RacePaceNote[] = (() => {
  const notes: RacePaceNote[] = [];
  const step = 104;
  for (let d = 52; d < RACE_LENGTH - 32; d += step) {
    const p0 = raceAt(d);
    const p1 = raceAt(d + 52);
    const p2 = raceAt(d + 104);
    const bend1 = raceAngle(p1.yaw - p0.yaw);
    const bend2 = raceAngle(p2.yaw - p1.yaw);
    const peak = Math.abs(bend1) >= Math.abs(bend2) ? bend1 : bend2;
    const absBend = Math.abs(peak);
    const isS = Math.sign(bend1) !== 0 && Math.sign(bend2) !== 0 && Math.sign(bend1) !== Math.sign(bend2) && Math.min(Math.abs(bend1), Math.abs(bend2)) > 0.22;
    // Detect rollercoaster blind crests inside or just ahead of this note window
    const pBack = raceAt(d - 32);
    const pPeak = raceAt(d + 40);
    const pDrop = raceAt(d + 112);
    const blindCrest = pPeak.y - pBack.y > 3.2 && pDrop.y - pPeak.y < -2.4;

    let severity: RacePaceNote['severity'] = 6;
    if (absBend > 0.92) severity = 1;
    else if (absBend > 0.68) severity = 2;
    else if (absBend > 0.46) severity = 3;
    else if (absBend > 0.28) severity = 4;
    else if (absBend > 0.14) severity = 5;

    const turn: RacePaceNote['turn'] = absBend < 0.12
      ? 'straight'
      : isS
        ? (bend1 > 0 ? 's_left' : 's_right')
        : (peak > 0 ? 'left' : 'right');

    const leftCliff = raceCliffAt(d + 36, ROAD_LEFT) || raceCliffAt(d + 68, ROAD_LEFT);
    const rightCliff = raceCliffAt(d + 36, ROAD_RIGHT) || raceCliffAt(d + 68, ROAD_RIGHT);
    const cliffSide = leftCliff ? ROAD_LEFT : rightCliff ? ROAD_RIGHT : undefined;
    const mud = RACE_MUD_ZONES.find((z) => {
      const dd = raceDelta(d, z.at * RACE_LENGTH);
      return dd >= -24 && dd <= step + 20;
    });
    const boulder = RACE_BOULDERS.find((b) => {
      const dd = raceDelta(d, b.distance);
      return dd >= -10 && dd <= step;
    });
    const pad = RACE_PADS.find((p) => {
      const dd = raceDelta(d, p.at * RACE_LENGTH);
      return dd >= -10 && dd <= step;
    });
    const bridge = d + 60 >= RACE_BRIDGE.from && d <= RACE_BRIDGE.to;

    const label = bridge
      ? 'Cầu Gỗ Khe Sâu'
      : turn === 'straight'
        ? (blindCrest ? 'Dốc mù lao thẳng!' : 'Thẳng xuyên rừng')
        : turn === 's_left'
          ? `Chữ S Trái→Phải (${severity})`
          : turn === 's_right'
            ? `Chữ S Phải→Trái (${severity})`
            : severity === 1
              ? (turn === 'left' ? 'Tay áo Trái!' : 'Tay áo Phải!')
              : severity === 2
                ? (turn === 'left' ? 'Trái gắt!' : 'Phải gắt!')
                : `${turn === 'left' ? 'Trái' : 'Phải'} ${severity}`;

    notes.push({
      distance: d,
      turn,
      severity,
      title: label,
      cliffSide,
      blindCrest,
      hasMud: Boolean(mud),
      mudSide: mud ? (Math.abs(mud.side) < 0.9 ? 0 : mud.side > 0 ? ROAD_LEFT : ROAD_RIGHT) : undefined,
      hasBoulder: boulder?.side,
      hasBoost: Boolean(pad),
      bridge,
    });
  }
  return notes;
})();

export function inRaceBounds(x: number, z: number) {
  return Math.abs(x - RACE_ORIGIN.x) <= 255 * RACE_SCALE && Math.abs(z - RACE_ORIGIN.z) <= 200 * RACE_SCALE;
}

export function inRaceRoad(x: number, z: number) {
  if (!inRaceBounds(x, z)) return false;
  const point = projectRace(x, z);
  return point.gap <= point.half + RACE_SHOULDER + 2.2 && !RACE_BOULDERS.some((rock) => Math.hypot(x - rock.x, z - rock.z) < rock.radius * 0.85);
}

const chassis = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const;

export function raceBoulderHit(x: number, z: number, yaw: number) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (const rock of RACE_BOULDERS) {
    const dx = rock.x - x;
    const dz = rock.z - z;
    if (Math.abs(dx) > 4.6 || Math.abs(dz) > 4.6) continue;
    const side = Math.max(0, Math.abs(dx * cos - dz * sin) - RACE_CAR.halfWidth);
    const front = Math.max(0, Math.abs(dx * sin + dz * cos) - RACE_CAR.halfLength);
    if (side ** 2 + front ** 2 < rock.radius ** 2) return rock;
  }
  return null;
}

export function raceVehicleBlocked(x: number, z: number, yaw: number, center = projectRace(x, z)) {
  const limit = center.half + RACE_SHOULDER - 0.16;
  if (!(center.gap <= limit)) {
    // Allow driving over cliff edge (physics handles the fall!).
    if (raceCliffAt(center.distance, center.side)) return false;
    return true;
  }
  if (raceBoulderHit(x, z, yaw)) return true;
  if (center.gap < limit - 2.6) return false;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return chassis.some(([s, f]) => {
    const side = s * RACE_CAR.halfWidth;
    const front = f * RACE_CAR.halfLength;
    const corner = projectRace(x + side * cos + front * sin, z - side * sin + front * cos);
    if (corner.gap <= corner.half + RACE_SHOULDER - 0.16) return false;
    return !raceCliffAt(corner.distance, corner.side);
  });
}

export function raceGround(x: number, z: number) {
  const point = projectRace(x, z);
  const cliff = raceCliffAt(point.distance, point.side);
  if (cliff && point.gap > point.half + 0.85) {
    return point.y - Math.min(cliff.depth, (point.gap - point.half - 0.85) * 3.2);
  }
  return point.y - Math.max(0, point.gap - point.half - 1.55) * 0.16;
}

export function inRaceApproach(x: number, z: number, margin = 0) {
  return (x >= RACE_GATE.x - 4.1 - margin && x <= RACE_GATE.x + 6 + margin &&
    Math.abs(z - RACE_GATE.z) <= 4.5 + margin) || roadDistance(x, z, RACE_ACCESS_ROAD) <= 2.4 + margin;
}

export function atRaceGate(x: number, z: number) {
  return Math.hypot(x - RACE_GATE.x, z - RACE_GATE.z) <= RACE_GATE.range;
}

export function raceGrid(slot: number) {
  const clampedSlot = Math.max(0, Math.min(RACE_MAX_TEAMS - 1, slot));
  return raceAt(RACE_START - clampedSlot * 3.8, (clampedSlot - 1) * 3.5);
}

export function raceExit(slot = 1) {
  return { x: RACE_GATE.x + 0.8 + (slot % 2) * 2.25, z: RACE_GATE.z + (slot - 1) * 1.45, yaw: -Math.PI / 2 };
}

export function isRaceId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(value);
}

export function raceTime(milliseconds: number) {
  const time = Math.max(0, Math.floor(milliseconds));
  return `${Math.floor(time / 60_000)}:${String(Math.floor(time / 1000) % 60).padStart(2, '0')}.${String(time % 1000).padStart(3, '0')}`;
}
