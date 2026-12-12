import { roadDistance } from './mapRides.js';

export const RACE_NAME = 'Đèo Mây';
export const RACE_COURSE_VERSION = 'deo-may-express';
export const RACE_GATE = { x: 31.2, z: 5.9, range: 3.4 } as const;
export const RACE_ACCESS_ROAD = [[9.8, 17.94], [8.94, 15.36], [8.3, 12.4], [9.8, 8.1], [14.1, 5.9], [RACE_GATE.x - 3.72, RACE_GATE.z]] as const;
export const RACE_ORIGIN = { x: 940, z: 760 } as const;
export const RACE_SCALE = 2.18;
export const RACE_LAPS = 3;
export const RACE_CAPACITY = 5;
export const RACE_START = 18;
export const RACE_SPEED = { forward: 32.2, reverse: 5.2, boosted: 47 } as const;
export const RACE_SHOULDER = 1.45;
export const RACE_CAR = { halfWidth: 0.88, halfLength: 2.12 } as const;
export const RACE_COUNTDOWN = 5800;
export const RACE_LIMIT = 6 * 60_000;

type Control = readonly [x: number, z: number, y: number, half: number];
const route: readonly Control[] = [
  [-88, 104, 6.0, 11.3], [-23, 104, 6.4, 11.3], [57, 102, 10.3, 10.2],
  [113, 81, 16.6, 9.3], [135, 36, 22.9, 8.2], [112, 7, 25.8, 8.0],
  [72, 10, 27.1, 8.6], [45, -9, 25.2, 7.9], [64, -39, 20.8, 8.2],
  [121, -55, 17.8, 8.7], [133, -91, 14.4, 9.2], [91, -116, 12, 9.8],
  [19, -111, 8.7, 10.1], [-21, -83, 8.8, 8.2], [-66, -94, 13.4, 8.4],
  [-111, -120, 19.5, 8.9], [-153, -103, 23.9, 8.1], [-158, -66, 27.2, 8.6],
  [-122, -37, 24.8, 9.0], [-77, -43, 20.0, 8.2], [-57, -23, 14.9, 7.9],
  [-86, -3, 10.6, 8.1], [-134, -1, 7.4, 8.9], [-158, 27, 4.5, 8.8],
  [-147, 67, 4.8, 9.5], [-116, 91, 5.2, 10.5],
];

const subdivisions = 10;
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
      y: smooth(a[2], b[2], c[2], d[2], t) * 1.58,
      half: smooth(a[3], b[3], c[3], d[3], t) * 1.19,
    };
  });
});

let length = 0;
export const RACE_POINTS: readonly RacePoint[] = raw.map((point, index) => {
  const previous = raw[(index + raw.length - 1) % raw.length];
  const next = raw[(index + 1) % raw.length];
  if (index > 0) length += Math.hypot(point.x - previous.x, point.z - previous.z);
  const tangent = Math.hypot(next.x - previous.x, next.z - previous.z);
  const tx = (next.x - previous.x) / tangent;
  const tz = (next.z - previous.z) / tangent;
  return { ...point, distance: length, tx, tz, yaw: Math.atan2(tx, tz) };
});
export const RACE_LENGTH = length + Math.hypot(raw[0].x - raw.at(-1)!.x, raw[0].z - raw.at(-1)!.z);
export const RACE_TOTAL = RACE_LENGTH * RACE_LAPS;
export const RACE_BRIDGE = { from: RACE_LENGTH * 0.409, to: RACE_LENGTH * 0.451 } as const;
export const RACE_SECTORS = [0.135, 0.28, 0.425, 0.565, 0.715, 0.865, 1] as const;
export const RACE_PADS = [
  { at: 0.058, side: -4.6 }, { at: 0.235, side: 4.2 }, { at: 0.432, side: -4.0 },
  { at: 0.587, side: 4.6 }, { at: 0.766, side: -4.3 }, { at: 0.914, side: 4.5 },
] as const;
export const RACE_PAD_LENGTH = 12;
export const RACE_PAD_WIDTH = 4.8;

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
  return { x: a.x + (b.x - a.x) * ratio, z: a.z + (b.z - a.z) * ratio, y: a.y + (b.y - a.y) * ratio,
    half: a.half + (b.half - a.half) * ratio, tx: tx / tangent, tz: tz / tangent, yaw: Math.atan2(tx, tz), distance };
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

export const RACE_BOULDERS = [
  [0.145, 1, 1.24], [0.248, -1, 1.43], [0.548, 1, 1.31], [0.707, -1, 1.47], [0.842, 1, 1.31],
].map(([fraction, side, radius]) => {
  const road = raceAt(fraction * RACE_LENGTH);
  return { ...raceAt(road.distance, side * (road.half + 0.40)), radius };
});

export function inRaceRoad(x: number, z: number) {
  if (Math.abs(x - RACE_ORIGIN.x) > 182 * RACE_SCALE || Math.abs(z - RACE_ORIGIN.z) > 150 * RACE_SCALE) return false;
  const point = projectRace(x, z);
  return point.gap <= point.half + RACE_SHOULDER && !RACE_BOULDERS.some((rock) => Math.hypot(x - rock.x, z - rock.z) < rock.radius);
}

const chassis = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const;

export function raceVehicleBlocked(x: number, z: number, yaw: number, center = projectRace(x, z)) {
  const limit = center.half + RACE_SHOULDER - 0.16;
  if (!(center.gap <= limit)) return true;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (const rock of RACE_BOULDERS) {
    const dx = rock.x - x;
    const dz = rock.z - z;
    if (Math.abs(dx) > 4.2 || Math.abs(dz) > 4.2) continue;
    const side = Math.max(0, Math.abs(dx * cos - dz * sin) - RACE_CAR.halfWidth);
    const front = Math.max(0, Math.abs(dx * sin + dz * cos) - RACE_CAR.halfLength);
    if (side ** 2 + front ** 2 < rock.radius ** 2) return true;
  }
  if (center.gap < limit - 2.8) return false;
  return chassis.some(([s, f]) => {
    const side = s * RACE_CAR.halfWidth;
    const front = f * RACE_CAR.halfLength;
    const corner = projectRace(x + side * cos + front * sin, z - side * sin + front * cos);
    return corner.gap > corner.half + RACE_SHOULDER - 0.16;
  });
}

export function raceGround(x: number, z: number) {
  const point = projectRace(x, z);
  return point.y - Math.max(0, point.gap - point.half - 1.65) * 0.13;
}

export function inRaceApproach(x: number, z: number, margin = 0) {
  return (x >= RACE_GATE.x - 4.1 - margin && x <= RACE_GATE.x + 6 + margin &&
    Math.abs(z - RACE_GATE.z) <= 4.5 + margin) || roadDistance(x, z, RACE_ACCESS_ROAD) <= 2.4 + margin;
}

export function atRaceGate(x: number, z: number) {
  return Math.hypot(x - RACE_GATE.x, z - RACE_GATE.z) <= RACE_GATE.range;
}

export function raceGrid(slot: number) {
  return raceAt(RACE_START, (slot - 2) * 3.45);
}

export function raceExit(slot = 2) {
  return { x: RACE_GATE.x + 0.8 + (slot % 2) * 2.25, z: RACE_GATE.z + (slot - 2) * 1.43, yaw: -Math.PI / 2 };
}

export function isRaceId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(value);
}

export function raceTime(milliseconds: number) {
  const time = Math.max(0, Math.floor(milliseconds));
  return `${Math.floor(time / 60_000)}:${String(Math.floor(time / 1000) % 60).padStart(2, '0')}.${String(time % 1000).padStart(3, '0')}`;
}
