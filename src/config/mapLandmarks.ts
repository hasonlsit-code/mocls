import { BIKE_PARKING, carParkRoadDistance, inCarPark, MAP_RIDES } from './mapRides.js';
import { withinLodge } from './lodge.js';
import { inRaceApproach } from './raceTrack.js';

type MapPoint = readonly [x: number, z: number];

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

export const LANDMARK_PATHS = [
  [[1.12, 4.8], [-0.12, 5.95], [-2.44, 6.1], [-4.42, 5.98], [-5.31, 5.86]],
  [[-4.42, 5.98], [-5.2, 3.72], [-7.84, 1.69], [-9.33, 0.24], [-9.67, -2.24], [-9.22, -4.63], [-9.52, -5.31]],
  [[3.24, 0.75], [4.92, 0.96], [6.56, 1.12], [8.03, 0.87], [9.18, 0.63], [10.1, 0.17], [10.35, -0.94]],
  [[9.18, 0.63], [10.7, 1.78], [12.1, 2.19], [12.71, 1.5]],
  [[-4.42, 5.98], [-4.92, 6.76], [-4.74, 7.68]],
  [[3.15, 11.65], [4.19, 12.42], [5.54, 13.32]],
  [[2.61, 11.03], [1.01, 11.67], [-2.61, 11.7], [-5.38, 11.74]],
  [[-5.20, 3.72], [-7.16, 3.27], [-8.99, 3.62], [-10.33, 4.05]],
  [[1.01, 11.67], [1.92, 12.86], [2.02, 14.62], [0.82, 15.42], [-0.86, 15.56], [-2.65, 15.42]],
] as const satisfies readonly (readonly MapPoint[])[];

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
  if (Math.hypot(x - LANDMARKS.mill.x, z - LANDMARKS.mill.z) < 1.4) return true;
  if (localBox(x, z, LANDMARKS.tea, 0, -0.19, 1.12, 0.72)) return true;
  if (localBox(x, z, LANDMARKS.pavilion, 0, -0.93, 1, 0.24)) return true;
  for (const side of [-1, 1]) {
    if (localBox(x, z, LANDMARKS.gate, side * 1.37, 0, 0.31, 0.38)) return true;
    if (localBox(x, z, LANDMARKS.pavilion, side * 1.28, 0, 0.19, 1.19)) return true;
  }
  return isPierDeck(x, z) && !walkablePier(x, z);
}

function distanceToSegment(x: number, z: number, a: MapPoint, b: MapPoint) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}

export function nearLandmark(x: number, z: number, buffer: number, pathHalfWidth: number) {
  return Object.values(LANDMARKS).some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.clearing + buffer) ||
    inRaceApproach(x, z, Math.max(0, buffer)) ||
    (Math.abs(x - BIKE_PARKING.x) < BIKE_PARKING.clearing + buffer && Math.abs(z - BIKE_PARKING.z) < 2.2 + buffer) ||
    Math.hypot(x - MAP_RIDES.swing.x, z - MAP_RIDES.swing.z) < 2.18 + buffer ||
    inCarPark(x, z, 1.2 + buffer) || carParkRoadDistance(x, z) < 1.9 + Math.max(0, buffer) ||
    withinLodge(x, z, Math.max(0.55, buffer + 0.8)) ||
    isPierDeck(x, z, buffer) ||
    LANDMARK_PATHS.some((path) => path.some((point, index) => index > 0 && distanceToSegment(x, z, path[index - 1], point) < pathHalfWidth));
}
