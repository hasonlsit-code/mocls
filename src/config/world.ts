import { ALL_SEAT_TRANSFORMS, getSeatTransform } from './constants';
import { isStandingGesture, type StandingGesture } from './standingGestures';
import { LANDMARKS, POND_PIER, hitsLandmark, isPavilionDeck, isPierDeck, walkablePier } from './mapLandmarks';

export const POND = { x: 10.4, z: -4.9, radiusX: 3.55, radiusZ: 3.05, waterY: 0.04 };
export const BULLETIN_BOARD = { x: -5.30, z: -4.45, yaw: 0.34, width: 3.32 };
export const SHOOTING_RANGE = { x: 6.35, z: 5.15, yaw: -2.25, openDistance: 3.9 };
export const CHICKEN_COOP = { x: -7.66, z: -1.77, yaw: 0.68 };
export const WALK_EYE_HEIGHT = 1.42;
const JUMP_SPEED = 4.6;
const GRAVITY = 12.8;

export interface WalkPose {
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  height?: number;
  gesture?: StandingGesture;
}

export function stepJump(height: number, velocity: number, delta: number, jump: boolean) {
  if (jump && height === 0 && velocity === 0) velocity = JUMP_SPEED;
  const nextHeight = height + (velocity - GRAVITY * delta / 2) * delta;
  return nextHeight > 0 ? { height: nextHeight, velocity: velocity - GRAVITY * delta } : { height: 0, velocity: 0 };
}

export function pondRadius(x: number, z: number): number {
  return Math.hypot((x - POND.x) / POND.radiusX, (z - POND.z) / POND.radiusZ);
}

export function getTerrainHeight(x: number, z: number): number {
  const distance = Math.hypot(x, z + 2);
  const blend = Math.max(0, Math.min(1, (distance - 6.8) / 14));
  const wave = Math.sin(x * 0.12) * Math.cos(z * 0.11) * 1.15 + Math.sin(x * 0.05 + z * 0.06) * 0.85;
  const meadow = Math.max(-0.15, wave * blend * blend);
  const radius = pondRadius(x, z);
  const bank = Math.max(0, Math.min(1, (radius - 0.79) / 0.23));
  const basin = -0.64 + (meadow + 0.74) * bank * bank * (3 - 2 * bank);
  return radius < 1.02 ? basin : meadow;
}

export function pierHeight(depth: number) {
  const shore = getTerrainHeight(POND_PIER.x, POND_PIER.shoreZ) + 0.03;
  const rampProgress = Math.max(0, Math.min(1, depth / POND_PIER.ramp));
  return shore + rampProgress * (POND_PIER.deckY - shore);
}

export const pavilionFloorHeight = getTerrainHeight(LANDMARKS.pavilion.x, LANDMARKS.pavilion.z) + 0.14;

export function getWalkingHeight(x: number, z: number) {
  const ground = getTerrainHeight(x, z);
  if (isPierDeck(x, z)) return Math.max(ground, pierHeight(POND_PIER.shoreZ - z));
  if (isPavilionDeck(x, z)) return Math.max(ground, pavilionFloorHeight);
  return ground;
}

export function getStandingPose(seatIndex: number): WalkPose {
  const { position: [x, , z], rotationY: yaw } = getSeatTransform(seatIndex);
  return { x: x + Math.sin(yaw) * 0.66, z: z + Math.cos(yaw) * 0.66, yaw, moving: false };
}

export const ARRIVAL_POINTS = [
  { x: -5.2, z: -1.1 }, { x: 4.85, z: -1.25 }, { x: 8.0, z: 0.55 },
  { x: -4.9, z: 3.0 }, { x: 1.55, z: 7.9 }, { x: 3.25, z: 4.6 },
  { x: -5.85, z: -6.5 }, { x: 6.95, z: -1.0 },
] as const;

export function chooseArrival(previous: number) {
  const available = ARRIVAL_POINTS.map((point, index) => ({ point, index }))
    .filter(({ point, index }) => index !== previous && canWalkAt(point.x, point.z));
  const { point, index } = available[Math.floor(Math.random() * available.length)] ?? { point: ARRIVAL_POINTS[0], index: 0 };
  return { index, pose: { ...point, yaw: Math.atan2(-point.x, -point.z), moving: false } };
}

export function withinBulletinBoard(x: number, z: number) {
  const dx = x - BULLETIN_BOARD.x;
  const dz = z - BULLETIN_BOARD.z;
  const side = dx * Math.cos(BULLETIN_BOARD.yaw) - dz * Math.sin(BULLETIN_BOARD.yaw);
  const forward = dx * Math.sin(BULLETIN_BOARD.yaw) + dz * Math.cos(BULLETIN_BOARD.yaw);
  return Math.abs(side) < BULLETIN_BOARD.width * 0.5 + 0.19 && Math.abs(forward) < 0.32;
}

export function canWalkAt(x: number, z: number): boolean {
  if (Math.hypot(x, z + 1) > 24 || Math.hypot(x, z) < 1.23) return false;
  if (Math.abs(x) < 3.5 && z > -9.75 && z < -3.4) return false;
  if (withinBulletinBoard(x, z)) return false;
  if (hitsLandmark(x, z)) return false;
  const coopX = x - CHICKEN_COOP.x;
  const coopZ = z - CHICKEN_COOP.z;
  const coopSide = coopX * Math.cos(CHICKEN_COOP.yaw) - coopZ * Math.sin(CHICKEN_COOP.yaw);
  const coopDepth = coopX * Math.sin(CHICKEN_COOP.yaw) + coopZ * Math.cos(CHICKEN_COOP.yaw);
  if (Math.abs(coopSide) < 0.92 && Math.abs(coopDepth) < 0.69) return false;
  const rangeX = x - SHOOTING_RANGE.x;
  const rangeZ = z - SHOOTING_RANGE.z;
  const side = rangeX * Math.cos(SHOOTING_RANGE.yaw) - rangeZ * Math.sin(SHOOTING_RANGE.yaw);
  const forward = rangeX * Math.sin(SHOOTING_RANGE.yaw) + rangeZ * Math.cos(SHOOTING_RANGE.yaw);
  if (Math.abs(side) < 1.7 && Math.abs(forward) < 0.32) return false;
  if (!walkablePier(x, z) && (pondRadius(x, z) < 1.12 || (Math.abs(x - POND.x) < 2.1 && z > POND.z - 4.4 && z < POND.z - 2.5))) return false;

  return ALL_SEAT_TRANSFORMS.every(({ position: [sx, , sz], rotationY }) => {
    const dx = x - sx;
    const dz = z - sz;
    const forward = dx * Math.sin(rotationY) + dz * Math.cos(rotationY);
    const side = dx * Math.cos(rotationY) - dz * Math.sin(rotationY);
    return Math.abs(forward) > 0.45 || Math.abs(side) > 0.71;
  });
}

export function stepWalk(pose: WalkPose, yaw: number, forward: number, right: number, distance: number): WalkPose {
  const length = Math.hypot(forward, right);
  if (!length) return { ...pose, yaw, moving: false };

  const scale = distance / Math.max(1, length);
  const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * right) * scale;
  const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * right) * scale;
  if (canWalkAt(pose.x + dx, pose.z + dz)) {
    return { ...pose, x: pose.x + dx, z: pose.z + dz, yaw, moving: Boolean(dx || dz) };
  }

  const x = canWalkAt(pose.x + dx, pose.z) ? pose.x + dx : pose.x;
  const z = canWalkAt(x, pose.z + dz) ? pose.z + dz : pose.z;
  return { ...pose, x, z, yaw, moving: x !== pose.x || z !== pose.z };
}

export function isWalkPose(pose: unknown): pose is WalkPose {
  if (!pose || typeof pose !== 'object') return false;
  const { x, z, yaw, moving, height, gesture } = pose as Partial<WalkPose>;
  return typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z)
    && typeof yaw === 'number' && Math.abs(yaw) <= Math.PI && typeof moving === 'boolean'
    && (height === undefined || (typeof height === 'number' && height >= 0 && height <= 0.9))
    && (gesture === undefined || isStandingGesture(gesture)) && canWalkAt(x, z);
}
