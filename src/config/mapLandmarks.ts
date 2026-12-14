import { BIKE_PARKING, inCarPark, MAP_RIDES } from './mapRides.js';
import { withinLodge } from './lodge.js';
import { inRaceApproach } from './raceTrack.js';
import { villaPlotDistance } from './villaDistrict.js';
import { DRIVE_ROUTES, RESERVED_PLOTS, routeDistance, villaTurnaroundEdge, WALK_ROUTES, WAYFINDING } from './mapRoutes.js';

export const LANDMARKS = {
  gate: { x: 3.15, z: 10.95, yaw: 0.06, clearing: 2.5 },
  // Behind the bicycle rack, facing the bikes and the gate path.
  tea: { x: -2.65, z: 16.5, yaw: Math.PI, clearing: 2.5 },
  mill: { x: -10.35, z: -6.8, yaw: 0.48, clearing: 2.9 },
  pavilion: { x: 12.88, z: 0.31, yaw: -0.23, clearing: 2.65 },
} as const;

export const POND_PIER = {
  x: 10.35, shoreZ: -0.84, length: 3.37, landingStart: 1.98,
  halfWidth: 0.76, halfLanding: 1.16, deckY: 0.29, ramp: 0.97,
} as const;

export function pierHalfWidth(depth: number) {
  return depth >= POND_PIER.landingStart ? POND_PIER.halfLanding : POND_PIER.halfWidth;
}

export function isPierDeck(x: number, z: number, padding = 0) {
  const depth = POND_PIER.shoreZ - z;
  return depth >= -padding && depth <= POND_PIER.length + padding &&
    Math.abs(x - POND_PIER.x) < pierHalfWidth(depth + padding) + padding;
}

export function walkablePier(x: number, z: number) {
  const { x: center, shoreZ, length, landingStart, halfWidth } = POND_PIER;
  const depth = shoreZ - z;
  const side = Math.abs(x - center);
  return depth >= 0 && depth < length - 0.21 && side < pierHalfWidth(depth) - 0.18 &&
    !(depth >= landingStart && depth < landingStart + 0.19 && side > halfWidth - 0.18);
}

function localBox(x: number, z: number, landmark: { x: number; z: number; yaw: number }, lx: number, lz: number, halfX: number, halfZ: number) {
  const dx = x - landmark.x;
  const dz = z - landmark.z;
  const side = dx * Math.cos(landmark.yaw) - dz * Math.sin(landmark.yaw);
  const front = dx * Math.sin(landmark.yaw) + dz * Math.cos(landmark.yaw);
  return Math.abs(side - lx) < halfX && Math.abs(front - lz) < halfZ;
}

export function isPavilionDeck(x: number, z: number) {
  return localBox(x, z, LANDMARKS.pavilion, 0, 0, 1.32, 1.13);
}

export function hitsLandmark(x: number, z: number) {
  if (WAYFINDING.some((sign) => Math.hypot(x - sign.x, z - sign.z) < 0.14) ||
    RESERVED_PLOTS.some(({ sign }) => Math.hypot(x - sign.x, z - sign.z) < 0.14)) return true;
  if (Math.hypot(x - LANDMARKS.mill.x, z - LANDMARKS.mill.z) < 1.4) return true;
  if (localBox(x, z, LANDMARKS.tea, 0, -0.19, 1.12, 0.72)) return true;
  if (localBox(x, z, LANDMARKS.pavilion, 0, -0.93, 1, 0.24)) return true;
  for (const side of [-1, 1]) {
    if (localBox(x, z, LANDMARKS.gate, side * 1.37, 0, 0.31, 0.38)) return true;
    if (localBox(x, z, LANDMARKS.pavilion, side * 1.28, 0, 0.19, 1.19)) return true;
  }
  return isPierDeck(x, z) && !walkablePier(x, z);
}

export function nearLandmark(x: number, z: number, buffer: number, pathHalfWidth: number) {
  return Object.values(LANDMARKS).some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.clearing + buffer) ||
    inRaceApproach(x, z, Math.max(0, buffer)) ||
    (Math.abs(x - BIKE_PARKING.x) < BIKE_PARKING.clearing + buffer && Math.abs(z - BIKE_PARKING.z) < 2.2 + buffer) ||
    Math.hypot(x - MAP_RIDES.swing.x, z - MAP_RIDES.swing.z) < 2.18 + buffer ||
    inCarPark(x, z, 1.2 + buffer) ||
    withinLodge(x, z, Math.max(0.55, buffer + 0.8)) ||
    isPierDeck(x, z, buffer) ||
    RESERVED_PLOTS.some((plot) => Math.abs(x - plot.x) < plot.halfX + Math.max(0, buffer) && Math.abs(z - plot.z) < plot.halfZ + Math.max(0, buffer)) ||
    villaPlotDistance(x, z) < Math.max(0, buffer) || villaTurnaroundEdge(x, z) < Math.max(0.3, buffer) ||
    routeDistance(x, z, WALK_ROUTES, pathHalfWidth) < pathHalfWidth || routeDistance(x, z, DRIVE_ROUTES, pathHalfWidth) < pathHalfWidth;
}
