export const VILLA_DISTRICT = { minX: -32, maxX: 14, minZ: -42, maxZ: -14.9 } as const;
export const VILLA_AVENUE_Z = -28;
export const VILLA_LOT = { halfX: 4.75, halfZ: 5.55, height: 0.44 } as const;
export const VILLA_HOUSE = { halfX: 3.45, halfZ: 2.9, height: 6.35 } as const;

export const VILLAS = [
  { seat: 1, x: -25.5, z: -35.7, facing: 1, color: '#c98a68', accent: '#8e4c3d', roof: 'gable' },
  { seat: 2, x: -14.5, z: -35.7, facing: 1, color: '#78a195', accent: '#326d66', roof: 'flat' },
  { seat: 3, x: -3.5, z: -35.7, facing: 1, color: '#9baecf', accent: '#4e6994', roof: 'gable' },
  { seat: 4, x: 7.5, z: -35.7, facing: 1, color: '#d8bc6e', accent: '#946839', roof: 'flat' },
  { seat: 5, x: 2, z: -20.35, facing: -1, color: '#a6a077', accent: '#666847', roof: 'gable' },
  { seat: 6, x: -9, z: -20.35, facing: -1, color: '#b69bbd', accent: '#745984', roof: 'flat' },
  { seat: 7, x: -20, z: -20.35, facing: -1, color: '#d6a5a3', accent: '#955b64', roof: 'gable' },
] as const;

export type Villa = (typeof VILLAS)[number];
export type VillaSeat = Villa['seat'];
export interface VillaLocation { seat: VillaSeat; level: 1 | 'stair' | 2 }
export type VillaPoint = { x: number; z: number };

export const VILLA_LOWER_Y = 0.16;
export const VILLA_UPPER_Y = 2.80;
export const VILLA_CEILING_Y = 5.14;
export const VILLA_DOOR = { half: 0.77, height: 2.16, threshold: VILLA_HOUSE.halfZ + 0.13 } as const;
export const VILLA_STAIRS = { half: 0.67, bottom: 1.25, top: -1.71, steps: 14 } as const;
export const VILLA_UPPER_ROOM = { halfX: 3.075, halfZ: 2.56, z: -0.39 } as const;

export function villaPlan(villa: Villa) {
  const side = villa.seat % 2 ? 1 : -1;
  const upperX = side > 0 ? -0.42 : 0.46;
  return { side, upperX, entryX: side * 0.78, stairX: upperX - side * 1.84 };
}

export function villaLocal(villa: Villa, x: number, z: number): VillaPoint {
  return { x: (x - villa.x) * villa.facing, z: (z - villa.z) * villa.facing };
}

export function villaWorld(villa: Villa, x: number, z: number): VillaPoint {
  return { x: villa.x + x * villa.facing, z: villa.z + z * villa.facing };
}

export function villaBySeat(seat: VillaSeat) {
  return VILLAS[seat - 1];
}

export function isVillaLocation(value: unknown): value is VillaLocation {
  if (!value || typeof value !== 'object') return false;
  const { seat, level } = value as Partial<VillaLocation>;
  return typeof seat === 'number' && Number.isInteger(seat) && seat >= 1 && seat <= VILLAS.length &&
    (level === 1 || level === 2 || level === 'stair');
}

export function villaFloorHeight(location: VillaLocation, x: number, z: number) {
  if (location.level !== 'stair') return VILLA_LOT.height + (location.level === 1 ? VILLA_LOWER_Y : VILLA_UPPER_Y);
  const depth = villaLocal(villaBySeat(location.seat), x, z).z;
  const rise = Math.max(0, Math.min(1, (VILLA_STAIRS.bottom - depth) / (VILLA_STAIRS.bottom - VILLA_STAIRS.top)));
  return VILLA_LOT.height + VILLA_LOWER_Y + rise * (VILLA_UPPER_Y - VILLA_LOWER_Y);
}

export function nearVillaDoor(villa: Villa, x: number, z: number, reach: number) {
  const local = villaLocal(villa, x, z);
  return Math.abs(local.z - VILLA_HOUSE.halfZ) < reach && Math.abs(local.x - villaPlan(villa).entryX) < VILLA_DOOR.half + 0.55;
}

// Furniture footprints in local coordinates, mirrored to leave the entry and stair approaches clear.
export const VILLA_FURNITURE = {
  1: {
    sofa: [2.73, 0.52, 0.39, 1.02], coffee: [1.63, 0.55, 0.27, 0.51],
    dining: [1.57, -1.19, 0.92, 0.44], kitchen: [2.03, -2.47, 1.11, 0.30],
    studio: [0.0, -2.43, 0.68, 0.30],
  },
  2: {
    bed: [1.54, -1.51, 0.77, 0.91], chest: [2.53, 0.59, 0.32, 0.49],
    desk: [0.52, 1.49, 0.61, 0.31],
  },
} as const;

export function villaDoorway(villa: Villa, x: number) {
  return Math.abs(x - villaPlan(villa).entryX) <= VILLA_DOOR.half - 0.17;
}

function inStairLane(villa: Villa, x: number) {
  return Math.abs(x - villaPlan(villa).stairX) <= VILLA_STAIRS.half - 0.13;
}

export function canWalkInVilla(villa: Villa, { x, z }: VillaPoint, level: VillaLocation['level']) {
  if (level === 'stair') return inStairLane(villa, x) && z >= VILLA_STAIRS.top && z <= VILLA_STAIRS.bottom;
  const { side, upperX, stairX } = villaPlan(villa);
  if (level === 1) {
    if (z > VILLA_HOUSE.halfZ - 0.25) return z < VILLA_DOOR.threshold && villaDoorway(villa, x);
    if (Math.abs(x) > VILLA_HOUSE.halfX - 0.25 || z < -VILLA_HOUSE.halfZ + 0.25) return false;
  } else if (Math.abs(x - upperX) > VILLA_UPPER_ROOM.halfX - 0.25 ||
    Math.abs(z - VILLA_UPPER_ROOM.z) > VILLA_UPPER_ROOM.halfZ - 0.25) return false;

  const nearStair = Math.abs(x - stairX) < VILLA_STAIRS.half + 0.17;
  if (nearStair && (level === 1 ? z >= VILLA_STAIRS.top - 0.10 && z < VILLA_STAIRS.bottom
    : z > VILLA_STAIRS.top && z < VILLA_STAIRS.bottom + 0.17)) return false;
  for (const [fx, fz, w, d] of Object.values(VILLA_FURNITURE[level])) {
    if (Math.abs(x - side * fx) < w + 0.12 && Math.abs(z - fz) < d + 0.12) return false;
  }
  return true;
}

export function villaNextLevel(villa: Villa, level: VillaLocation['level'], here: VillaPoint, next: VillaPoint) {
  const { top, bottom } = VILLA_STAIRS;
  if (level === 'stair') return next.z >= bottom ? 1 : next.z <= top ? 2 : level;
  if (inStairLane(villa, next.x) &&
    ((level === 1 && here.z >= bottom && next.z < bottom) || (level === 2 && here.z <= top && next.z > top))) return 'stair';
  return level;
}

export function villaCameraBlocked(x: number, y: number, z: number, location?: VillaLocation) {
  if (!location) return hitsVilla(x, z, y);
  const villa = villaBySeat(location.seat);
  const room = villaLocal(villa, x, z);
  const relativeY = y - VILLA_LOT.height;
  const { upperX, stairX } = villaPlan(villa);
  if (relativeY < VILLA_LOWER_Y + 0.18 || relativeY > VILLA_CEILING_Y - 0.08) return true;
  const upstairs = relativeY >= VILLA_UPPER_Y;
  const edge = upstairs
    ? Math.abs(room.x - upperX) > VILLA_UPPER_ROOM.halfX - 0.20 || Math.abs(room.z - VILLA_UPPER_ROOM.z) > VILLA_UPPER_ROOM.halfZ - 0.20
    : Math.abs(room.x) > VILLA_HOUSE.halfX - 0.20 || Math.abs(room.z) > VILLA_HOUSE.halfZ - 0.20;
  if (edge) return true;
  const inOpening = Math.abs(room.x - stairX) < VILLA_STAIRS.half && room.z >= VILLA_STAIRS.top && room.z <= VILLA_STAIRS.bottom;
  return !inOpening && Math.abs(relativeY - VILLA_UPPER_Y) < 0.21;
}

export function inVillaDistrict(x: number, z: number) {
  return x >= VILLA_DISTRICT.minX && x <= VILLA_DISTRICT.maxX && z >= VILLA_DISTRICT.minZ && z <= VILLA_DISTRICT.maxZ;
}

export function villaPlotDistance(x: number, z: number) {
  if (x < VILLA_DISTRICT.minX - 3 || x > VILLA_DISTRICT.maxX + 3 || z < VILLA_DISTRICT.minZ - 3 || z > VILLA_DISTRICT.maxZ + 3) return Infinity;
  let nearest = Infinity;
  for (const villa of VILLAS) {
    nearest = Math.min(nearest, Math.max(Math.abs(x - villa.x) - VILLA_LOT.halfX, Math.abs(z - villa.z) - VILLA_LOT.halfZ));
  }
  return nearest;
}

export function hitsVilla(x: number, z: number, y = 0) {
  if (!inVillaDistrict(x, z) || y > VILLA_LOT.height + VILLA_HOUSE.height) return false;
  return VILLAS.some((villa) =>
    Math.abs(x - villa.x) < VILLA_HOUSE.halfX + 0.13 && Math.abs(z - villa.z) < VILLA_HOUSE.halfZ + 0.13);
}
