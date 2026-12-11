export const LODGE = {
  name: 'Nhà Tám Tầng', x: -15.65, z: 4.05, yaw: Math.PI / 2,
  halfWidth: 6.45, halfDepth: 4.76, floorHeight: 3.45, base: 0.16,
} as const;

export const LODGE_FLOORS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type LodgeFloor = (typeof LODGE_FLOORS)[number];

export const LODGE_ROOMS = {
  1: { name: 'Sinh hoạt chung', detail: 'Bếp, bàn ăn và góc nghỉ', accent: '#c78a50', fabric: '#687e5e', wall: '#c8ad8d', wood: '#846247' },
  2: { name: 'Đọc sách', detail: 'Thư viện và bàn đọc', accent: '#c69b55', fabric: '#71856d', wall: '#c2b49a', wood: '#715245' },
  3: { name: 'Chơi game', detail: 'Dàn máy và góc arcade', accent: '#9876e0', fabric: '#64548f', wall: '#8a8cac', wood: '#514d70' },
  4: { name: 'Streamer', detail: 'Máy quay và đèn studio', accent: '#e98e87', fabric: '#a0637c', wall: '#c4a3a6', wood: '#795266' },
  5: { name: 'Thể thao', detail: 'Khu tập gym và rổ bóng', accent: '#e68b53', fabric: '#537e78', wall: '#aeb3a2', wood: '#596967' },
  6: { name: 'Coder', detail: 'Bàn lập trình và máy chủ', accent: '#73c1a8', fabric: '#4c777c', wall: '#91aba6', wood: '#4a6569' },
  7: { name: 'Đạp xe', detail: 'Xe trưng bày và bàn sửa xe', accent: '#c6b462', fabric: '#8d8052', wall: '#bbba97', wood: '#766a50' },
  8: { name: 'Sang chảnh', detail: 'Phòng khách và giường tầng cao', accent: '#d2ab6d', fabric: '#2d6c60', wall: '#d0bf9b', wood: '#63554e' },
} as const;

export function isLodgeFloor(value: unknown): value is LodgeFloor {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 8;
}

export function lodgeFloorY(floor: LodgeFloor) {
  return LODGE.base + (floor - 1) * LODGE.floorHeight;
}

// The front of the building faces east. Coordinates in the room are shared by the models and physics.
export function lodgeLocal(x: number, z: number) {
  return { x: LODGE.z - z, z: x - LODGE.x };
}

export function lodgeWorld(x: number, z: number) {
  return { x: LODGE.x + z, z: LODGE.z - x };
}

export function lodgeWorldYaw(yaw: number) {
  return Math.atan2(Math.sin(LODGE.yaw + yaw), Math.cos(LODGE.yaw + yaw));
}

export const LODGE_ENTRY = { x: 0, z: LODGE.halfDepth, width: 2.64, inside: 3.96, outside: 5.53 } as const;
export const LODGE_LIFT = { x: -4.77, z: -3.37, width: 2.44, depth: 2.43, doorZ: -2.13, landingZ: -1.76, cabinZ: -3.21 } as const;
export const LODGE_TABLE = { x: 3.51, z: 0.30, width: 1.54, depth: 2.50 } as const;

export const LODGE_FURNITURE = {
  'chair-1': { kind: 'chair', x: 2.23, z: -0.40, yaw: Math.PI / 2 },
  'chair-2': { kind: 'chair', x: 2.23, z: 0.99, yaw: Math.PI / 2 },
  'chair-3': { kind: 'chair', x: 4.79, z: -0.40, yaw: -Math.PI / 2 },
  'chair-4': { kind: 'chair', x: 4.79, z: 0.99, yaw: -Math.PI / 2 },
  'chair-5': { kind: 'chair', x: 3.51, z: -1.36, yaw: 0 },
  'chair-6': { kind: 'chair', x: 3.51, z: 1.98, yaw: Math.PI },
  'chair-7': { kind: 'chair', x: -2.98, z: 2.84, yaw: -Math.PI / 2 },
  bed: { kind: 'bed', x: 4.72, z: -3.50, yaw: 0 },
} as const;

export type LodgeFurnitureId = keyof typeof LODGE_FURNITURE;
export const LODGE_FURNITURE_IDS = Object.keys(LODGE_FURNITURE) as LodgeFurnitureId[];

export function isLodgeFurniture(value: unknown): value is LodgeFurnitureId {
  return typeof value === 'string' && Object.hasOwn(LODGE_FURNITURE, value);
}

type Footprint = readonly [x: number, z: number, halfWidth: number, halfDepth: number];
const roomObstacles: Record<LodgeFloor, readonly Footprint[]> = {
  1: [[-5.65, 1.06, 0.56, 2.6], [-4.12, 2.84, 0.56, 0.68]],
  2: [[-5.62, 0.64, 0.49, 2.18], [-4.12, 2.84, 0.56, 0.68], [1.12, -4.06, 1.05, 0.40]],
  3: [[-5.53, 0.23, 0.51, 1.68], [-4.23, 2.75, 0.66, 1.25]],
  4: [[-5.50, 0.48, 0.64, 1.89], [-4.16, 2.75, 0.61, 0.94]],
  5: [[-5.59, 0.41, 0.56, 1.67], [-4.15, 2.85, 0.56, 0.81]],
  6: [[-5.53, 0.27, 0.53, 1.62], [-4.19, 2.78, 0.66, 1.14]],
  7: [[-5.30, 0.40, 0.88, 1.84], [-4.16, 2.87, 0.59, 0.93]],
  8: [[-5.55, 0.50, 0.53, 1.96], [-4.16, 2.86, 0.64, 1.03], [1.00, -4.10, 1.12, 0.35]],
};

function inBox(x: number, z: number, [cx, cz, w, d]: Footprint, pad = 0) {
  return Math.abs(x - cx) < w + pad && Math.abs(z - cz) < d + pad;
}

export function withinLodge(x: number, z: number, pad = 0) {
  const room = lodgeLocal(x, z);
  return Math.abs(room.x) < LODGE.halfWidth + pad && Math.abs(room.z) < LODGE.halfDepth + pad;
}

export function lodgeDoorway(side: number) {
  return Math.abs(side) < LODGE_ENTRY.width / 2 - 0.18;
}

export function hitsLodge(x: number, z: number) {
  const room = lodgeLocal(x, z);
  if (withinLodge(x, z, 0.12) && !(lodgeDoorway(room.x) && room.z > 4.36)) return true;
  return inBox(Math.abs(room.x), room.z, [2.03, 5.93, 0.20, 0.20]) || inBox(Math.abs(room.x), room.z, [2.61, 5.46, 0.43, 0.45]);
}

export function canWalkInLodge(x: number, z: number, floor: LodgeFloor) {
  const room = lodgeLocal(x, z);
  const far = floor === 1 && lodgeDoorway(room.x) ? LODGE.halfDepth + 0.07 : LODGE.halfDepth - 0.23;
  if (Math.abs(room.x) > LODGE.halfWidth - 0.23 || room.z < -LODGE.halfDepth + 0.23 || room.z > far) return false;
  if (inBox(room.x, room.z, [LODGE_TABLE.x, LODGE_TABLE.z, LODGE_TABLE.width / 2, LODGE_TABLE.depth / 2], 0.16)) return false;
  if (inBox(room.x, room.z, [LODGE_LIFT.x, LODGE_LIFT.z, LODGE_LIFT.width / 2, LODGE_LIFT.depth / 2], 0.13)) return false;
  for (const id of LODGE_FURNITURE_IDS) {
    const spot = LODGE_FURNITURE[id];
    if (inBox(room.x, room.z, [spot.x, spot.z, id === 'bed' ? 0.75 : 0.21, id === 'bed' ? 1.03 : 0.22], 0.14)) return false;
  }
  return !roomObstacles[floor].some((obstacle) => inBox(room.x, room.z, obstacle, 0.15));
}

export function lodgeCameraBlocked(x: number, y: number, z: number, floor?: LodgeFloor) {
  if (floor === undefined) return y < lodgeFloorY(8) + LODGE.floorHeight + 0.5 && hitsLodge(x, z);
  const room = lodgeLocal(x, z);
  const ground = lodgeFloorY(floor);
  return Math.abs(room.x) > LODGE.halfWidth - 0.22 || Math.abs(room.z) > LODGE.halfDepth - 0.14 ||
    y < ground + 0.20 || y > ground + LODGE.floorHeight - 0.34 ||
    inBox(room.x, room.z, [LODGE_LIFT.x, LODGE_LIFT.z, LODGE_LIFT.width / 2, LODGE_LIFT.depth / 2]);
}
