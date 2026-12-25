import { roadDistance } from './mapRides.js';

export const RACE_NAME = 'Đèo Mây';
export const RACE_COURSE_VERSION = 'deo-may-rally-coop-v1';
export const RACE_GATE = { x: 31.2, z: 5.9, range: 4.2 } as const;
export const RACE_ACCESS_ROAD = [[9.8, 17.94], [8.94, 15.36], [8.3, 12.4], [9.8, 8.1], [14.1, 5.9], [RACE_GATE.x - 3.72, RACE_GATE.z]] as const;
export const RACE_ORIGIN = { x: 960, z: 780 } as const;
export const RACE_SCALE = 2.65;
export const RACE_LAPS = 2;
export const RACE_MAX_TEAMS = 3;
/** Kept as alias for any existing UI imports. */
export const RACE_CAPACITY = RACE_MAX_TEAMS;
export const RACE_START = 24;
/** High-speed rally speeds in m/s (~202 km/h normal, ~281 km/h nitro boost). */
export const RACE_SPEED = { forward: 56, reverse: 9, boosted: 78 } as const;
export const RACE_SHOULDER = 1.6;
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

// Winding mountain rally loop (~3.3-3.6 km per lap) with dramatic elevation, hairpins, S-bends & narrow cliff ledges.
const route: readonly Control[] = [
  [-105, 118, 8.0, 11.4],
  [-38, 118, 8.0, 11.4],
  [32, 118, 11.0, 10.6],
  [96, 114, 17.0, 9.8],
  [148, 92, 24.0, 8.6],
  [168, 48, 31.0, 7.6],
  [146, 12, 37.0, 7.2],
  [100, 14, 41.0, 7.4],
  [68, -6, 44.0, 7.2],
  [96, -34, 48.0, 7.5],
  [148, -42, 52.0, 7.6],
  [174, -76, 55.0, 7.2],
  [148, -118, 52.0, 7.4],
  [98, -134, 47.0, 8.0],
  [44, -124, 40.0, 8.6],
  [4, -92, 34.0, 7.3],
  [-38, -86, 34.0, 7.2],
  [-74, -118, 38.0, 7.5],
  [-118, -132, 44.0, 7.4],
  [-166, -112, 49.0, 7.2],
  [-178, -68, 45.0, 7.2],
  [-136, -42, 38.0, 7.5],
  [-86, -42, 33.0, 7.3],
  [-68, -16, 27.0, 7.1],
  [-106, 8, 22.0, 7.5],
  [-158, 12, 18.0, 8.0],
  [-182, 46, 14.0, 8.4],
  [-172, 86, 10.0, 9.6],
  [-144, 110, 8.5, 10.6],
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
      half: smooth(a[3], b[3], c[3], d[3], t) * 1.12,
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
export const RACE_BRIDGE = { from: RACE_LENGTH * 0.495, to: RACE_LENGTH * 0.548 } as const;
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

// Outer-edge open chasm drop-offs (NO solid guardrail — real falling danger!)
const cliffDefs: ReadonlyArray<readonly [fromFrac: number, toFrac: number, side: 1 | -1, depth: number, name: string]> = [
  [0.145, 0.215, ROAD_RIGHT, 42, 'Vực Dốc Đông'],
  [0.240, 0.292, ROAD_LEFT, 46, 'Vực Tay Áo Thượng'],
  [0.340, 0.405, ROAD_RIGHT, 52, 'Vực Sống Lưng Mây'],
  [0.498, 0.545, ROAD_LEFT, 48, 'Vực Cầu Đá Trái'],
  [0.498, 0.545, ROAD_RIGHT, 48, 'Vực Cầu Đá Phải'],
  [0.625, 0.690, ROAD_RIGHT, 50, 'Vực Đèo Bắc'],
  [0.745, 0.802, ROAD_LEFT, 44, 'Vực Chữ S'],
  [0.822, 0.875, ROAD_RIGHT, 38, 'Vực Dốc Sương'],
  [0.902, 0.942, ROAD_RIGHT, 34, 'Vực Hạ Đèo'],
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

// 15 strategic mud zones across the lap (left, right, and full-road crossings).
export const RACE_MUD_ZONES: readonly RaceMudZone[] = [
  { id: 0, at: 0.058, length: 42, side: 3.2, width: 7.4, intensity: 0.68 },
  { id: 1, at: 0.118, length: 46, side: -2.8, width: 7.8, intensity: 0.8 },
  { id: 2, at: 0.178, length: 44, side: 0, width: 15.6, intensity: 0.92 },
  { id: 3, at: 0.258, length: 38, side: 2.5, width: 8.5, intensity: 0.84 },
  { id: 4, at: 0.312, length: 50, side: 0, width: 15.8, intensity: 0.95 },
  { id: 5, at: 0.372, length: 42, side: -2.6, width: 8.2, intensity: 0.86 },
  { id: 6, at: 0.435, length: 48, side: 2.4, width: 8.4, intensity: 0.78 },
  { id: 7, at: 0.482, length: 36, side: 0, width: 14.5, intensity: 0.88 },
  { id: 8, at: 0.568, length: 44, side: -3.0, width: 8.0, intensity: 0.82 },
  { id: 9, at: 0.618, length: 48, side: 0, width: 15.0, intensity: 0.96 },
  { id: 10, at: 0.692, length: 40, side: 2.9, width: 7.8, intensity: 0.85 },
  { id: 11, at: 0.742, length: 46, side: 0, width: 14.8, intensity: 0.94 },
  { id: 12, at: 0.805, length: 42, side: -2.4, width: 8.4, intensity: 0.86 },
  { id: 13, at: 0.862, length: 48, side: 0, width: 15.2, intensity: 0.90 },
  { id: 14, at: 0.935, length: 38, side: 2.2, width: 8.2, intensity: 0.76 },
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
  { at: 0.035, side: -3.4 },
  { at: 0.102, side: 3.6 },
  { at: 0.228, side: -3.0 },
  { at: 0.352, side: 3.2 },
  { at: 0.468, side: -2.8 },
  { at: 0.598, side: 3.4 },
  { at: 0.728, side: -3.0 },
  { at: 0.885, side: 3.5 },
] as const;
export const RACE_PAD_LENGTH = 16;
export const RACE_PAD_WIDTH = 5.4;

export const RACE_BOULDERS = [
  [0.132, ROAD_LEFT, 1.38],
  [0.214, ROAD_RIGHT, 1.46],
  [0.326, ROAD_LEFT, 1.42],
  [0.448, ROAD_RIGHT, 1.38],
  [0.576, ROAD_LEFT, 1.45],
  [0.674, ROAD_RIGHT, 1.4],
  [0.778, ROAD_LEFT, 1.44],
  [0.892, ROAD_RIGHT, 1.35],
].map(([fraction, side, radius]) => {
  const road = raceAt(fraction * RACE_LENGTH);
  return { ...raceAt(road.distance, side * (road.half + 0.32)), side: side as 1 | -1, radius };
});

// Auto-generate crisp WRC-style pace notes around the entire loop for the Navigator tablet.
export const RACE_NOTES: readonly RacePaceNote[] = (() => {
  const notes: RacePaceNote[] = [];
  const step = 108;
  for (let d = 55; d < RACE_LENGTH - 35; d += step) {
    const p0 = raceAt(d);
    const p1 = raceAt(d + 52);
    const p2 = raceAt(d + 104);
    const bend1 = raceAngle(p1.yaw - p0.yaw);
    const bend2 = raceAngle(p2.yaw - p1.yaw);
    const peak = Math.abs(bend1) >= Math.abs(bend2) ? bend1 : bend2;
    const absBend = Math.abs(peak);
    const isS = Math.sign(bend1) !== 0 && Math.sign(bend2) !== 0 && Math.sign(bend1) !== Math.sign(bend2) && Math.min(Math.abs(bend1), Math.abs(bend2)) > 0.24;
    let severity: RacePaceNote['severity'] = 6;
    if (absBend > 0.95) severity = 1;
    else if (absBend > 0.72) severity = 2;
    else if (absBend > 0.5) severity = 3;
    else if (absBend > 0.32) severity = 4;
    else if (absBend > 0.16) severity = 5;

    const turn: RacePaceNote['turn'] = absBend < 0.13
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
      ? 'Cầu Đá Trắng'
      : turn === 'straight'
        ? 'Thẳng tốc độ'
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
      hasMud: Boolean(mud),
      mudSide: mud ? (Math.abs(mud.side) < 1 ? 0 : mud.side > 0 ? ROAD_LEFT : ROAD_RIGHT) : undefined,
      hasBoulder: boulder?.side,
      hasBoost: Boolean(pad),
      bridge,
    });
  }
  return notes;
})();

export function inRaceBounds(x: number, z: number) {
  return Math.abs(x - RACE_ORIGIN.x) <= 235 * RACE_SCALE && Math.abs(z - RACE_ORIGIN.z) <= 185 * RACE_SCALE;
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
  if (center.gap < limit - 2.8) return false;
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
  if (cliff && point.gap > point.half + 0.9) {
    return point.y - Math.min(cliff.depth, (point.gap - point.half - 0.9) * 3.1);
  }
  return point.y - Math.max(0, point.gap - point.half - 1.65) * 0.15;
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
  return raceAt(RACE_START - clampedSlot * 3.2, (clampedSlot - 1) * 4.2);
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
