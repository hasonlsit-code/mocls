export const LODGE = {
  name: 'Anh Em Home', x: -15.65, z: 4.05, yaw: Math.PI / 2,
  halfWidth: 6.45, halfDepth: 4.76, floorHeight: 3.45, base: 0.16,
} as const;

export const LODGE_FLOORS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export type LodgeFloor = (typeof LODGE_FLOORS)[number];
export const LODGE_TOP_FLOOR = 11 as const;
/** Floors 1–10 are enclosed rooms; floor 11 is the open roof terrace on top of floor 10. */
export const LODGE_ROOM_FLOORS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export const LODGE_ROOMS = {
  1: { name: 'Sinh hoạt chung', detail: 'Bếp, bàn ăn và góc nghỉ', accent: '#c78a50', fabric: '#687e5e', wall: '#c8ad8d', wood: '#846247' },
  2: { name: 'Đọc sách', detail: 'Thư viện và bàn đọc', accent: '#c69b55', fabric: '#71856d', wall: '#c2b49a', wood: '#715245' },
  3: { name: 'Chơi game', detail: 'Dàn máy và góc arcade', accent: '#9876e0', fabric: '#64548f', wall: '#8a8cac', wood: '#514d70' },
  4: { name: 'Streamer', detail: 'Máy quay và đèn studio', accent: '#e98e87', fabric: '#a0637c', wall: '#c4a3a6', wood: '#795266' },
  5: { name: 'Thể thao', detail: 'Khu tập gym và rổ bóng', accent: '#e68b53', fabric: '#537e78', wall: '#aeb3a2', wood: '#596967' },
  6: { name: 'Coder', detail: 'Bàn lập trình và máy chủ', accent: '#73c1a8', fabric: '#4c777c', wall: '#91aba6', wood: '#4a6569' },
  7: { name: 'Đạp xe', detail: 'Xe trưng bày và bàn sửa xe', accent: '#c6b462', fabric: '#8d8052', wall: '#bbba97', wood: '#766a50' },
  8: { name: 'Sang chảnh', detail: 'Phòng khách và giường tầng cao', accent: '#d2ab6d', fabric: '#2d6c60', wall: '#d0bf9b', wood: '#63554e' },
  9: { name: 'Phòng gym', detail: 'Máy chạy, xe đạp tập, đẩy tạ, bao cát', accent: '#e2574c', fabric: '#2f3a3f', wall: '#9ea4a6', wood: '#3f4649' },
  10: { name: 'Phòng họp', detail: 'Bàn dài và bảng chiến thuật', accent: '#5fa8d8', fabric: '#33475a', wall: '#b9c0c4', wood: '#5a4636' },
  11: { name: 'Sân thượng', detail: 'Ghế ngắm cảnh và vườn cây', accent: '#8fc06a', fabric: '#d8cfb8', wall: '#9aa59a', wood: '#8a6446' },
} as const;

export function isLodgeFloor(value: unknown): value is LodgeFloor {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= LODGE_TOP_FLOOR;
}

export function lodgeFloorY(floor: LodgeFloor) {
  return LODGE.base + (floor - 1) * LODGE.floorHeight;
}

/** Height of the roof deck above the lodge base; the parapet and lift housing rise above it. */
export const LODGE_ROOF_Y = LODGE.floorHeight * (LODGE_TOP_FLOOR - 1);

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
export const LODGE_ENTRY_TRAVEL = 1.22;
export const LODGE_ENTRY_OPEN = 0.90;
export const LODGE_LIFT = { x: -4.77, z: -3.37, width: 2.44, depth: 2.43, doorZ: -2.13, landingZ: -1.76, cabinZ: -3.21 } as const;
export const LODGE_TABLE = { x: 3.51, z: 0.30, width: 1.54, depth: 2.50 } as const;
/** Front balconies on floors 2–10, reached through a glass door in the middle of the facade. */
export const LODGE_BALCONY = { width: 5.6, depth: 1.75, door: 1.7 } as const;
export const LODGE_MEETING_TABLE = { x: 1.2, z: 0.3, width: 4.2, depth: 1.36 } as const;
export const LODGE_BOARD = { x: LODGE.halfWidth - 0.13, z: 0.3, width: 3.2, height: 1.8, y: 1.62 } as const;

export function hasBalcony(floor: LodgeFloor) {
  return floor >= 2 && floor <= 10;
}

export type LodgeFurnitureKind = 'chair' | 'bed' | 'treadmill' | 'cycle' | 'press' | 'punch' | 'board';
interface FurnitureSpot {
  kind: LodgeFurnitureKind;
  x: number;
  z: number;
  yaw: number;
  /** Half size of the piece for collisions; standing spots have none. */
  half?: readonly [number, number];
  label: string;
}

const CHAIR = [0.21, 0.22] as const;
const homeFurniture = {
  'chair-1': { kind: 'chair', x: 2.23, z: -0.40, yaw: Math.PI / 2, half: CHAIR, label: 'Ngồi ghế' },
  'chair-2': { kind: 'chair', x: 2.23, z: 0.99, yaw: Math.PI / 2, half: CHAIR, label: 'Ngồi ghế' },
  'chair-3': { kind: 'chair', x: 4.79, z: -0.40, yaw: -Math.PI / 2, half: CHAIR, label: 'Ngồi ghế' },
  'chair-4': { kind: 'chair', x: 4.79, z: 0.99, yaw: -Math.PI / 2, half: CHAIR, label: 'Ngồi ghế' },
  'chair-5': { kind: 'chair', x: 3.51, z: -1.36, yaw: 0, half: CHAIR, label: 'Ngồi ghế' },
  'chair-6': { kind: 'chair', x: 3.51, z: 1.98, yaw: Math.PI, half: CHAIR, label: 'Ngồi ghế' },
  'chair-7': { kind: 'chair', x: -2.98, z: 2.84, yaw: -Math.PI / 2, half: CHAIR, label: 'Ngồi ghế' },
  bed: { kind: 'bed', x: 4.72, z: -3.50, yaw: 0, half: [0.75, 1.03], label: 'Nằm nghỉ' },
} as const satisfies Record<string, FurnitureSpot>;

const balconyFurniture = {
  'balcony-1': { kind: 'chair', x: -2.02, z: LODGE.halfDepth + 0.88, yaw: 0, half: CHAIR, label: 'Ngồi ban công' },
  'balcony-2': { kind: 'chair', x: 2.02, z: LODGE.halfDepth + 0.88, yaw: 0, half: CHAIR, label: 'Ngồi ban công' },
} as const satisfies Record<string, FurnitureSpot>;

const gymFurniture = {
  'treadmill-1': { kind: 'treadmill', x: 2.05, z: 2.55, yaw: 0, half: [0.42, 0.92], label: 'Chạy bộ' },
  'treadmill-2': { kind: 'treadmill', x: 3.45, z: 2.55, yaw: 0, half: [0.42, 0.92], label: 'Chạy bộ' },
  'cycle-1': { kind: 'cycle', x: 4.95, z: 2.6, yaw: 0, half: [0.3, 0.62], label: 'Đạp xe tập' },
  'cycle-2': { kind: 'cycle', x: -2.3, z: 2.6, yaw: 0, half: [0.3, 0.62], label: 'Đạp xe tập' },
  'press-1': { kind: 'press', x: 3.0, z: -1.45, yaw: 0, half: [0.42, 0.95], label: 'Đẩy tạ' },
  'punch-1': { kind: 'punch', x: 5.15, z: -0.45, yaw: Math.PI, label: 'Đấm bao cát' },
} as const satisfies Record<string, FurnitureSpot>;

const meetingFurniture = {
  'seat-1': { kind: 'chair', x: 0.0, z: -0.62, yaw: 0, half: CHAIR, label: 'Ngồi họp' },
  'seat-2': { kind: 'chair', x: 1.2, z: -0.62, yaw: 0, half: CHAIR, label: 'Ngồi họp' },
  'seat-3': { kind: 'chair', x: 2.4, z: -0.62, yaw: 0, half: CHAIR, label: 'Ngồi họp' },
  'seat-4': { kind: 'chair', x: 0.0, z: 1.22, yaw: Math.PI, half: CHAIR, label: 'Ngồi họp' },
  'seat-5': { kind: 'chair', x: 1.2, z: 1.22, yaw: Math.PI, half: CHAIR, label: 'Ngồi họp' },
  'seat-6': { kind: 'chair', x: 2.4, z: 1.22, yaw: Math.PI, half: CHAIR, label: 'Ngồi họp' },
  board: { kind: 'board', x: 5.05, z: -1.5, yaw: 0.72, label: 'Vẽ bảng chiến thuật' },
} as const satisfies Record<string, FurnitureSpot>;

const roofFurniture = {
  'roof-1': { kind: 'chair', x: -2.7, z: 3.05, yaw: 0, half: [0.3, 0.55], label: 'Ngắm cảnh' },
  'roof-2': { kind: 'chair', x: -0.9, z: 3.05, yaw: 0, half: [0.3, 0.55], label: 'Ngắm cảnh' },
  'roof-3': { kind: 'chair', x: 0.9, z: 3.05, yaw: 0, half: [0.3, 0.55], label: 'Ngắm cảnh' },
  'roof-4': { kind: 'chair', x: 2.7, z: 3.05, yaw: 0, half: [0.3, 0.55], label: 'Ngắm cảnh' },
  'roof-5': { kind: 'chair', x: 2.5, z: -3.45, yaw: Math.PI, half: [0.3, 0.3], label: 'Ngắm núi' },
  'roof-6': { kind: 'chair', x: 4.3, z: -3.45, yaw: Math.PI, half: [0.3, 0.3], label: 'Ngắm núi' },
} as const satisfies Record<string, FurnitureSpot>;

type FurnitureMap = Readonly<Record<string, FurnitureSpot>>;
export type LodgeFurnitureId = keyof typeof homeFurniture | keyof typeof balconyFurniture | keyof typeof gymFurniture
  | keyof typeof meetingFurniture | keyof typeof roofFurniture;

const floorFurniture = {} as Record<LodgeFloor, FurnitureMap>;
for (const floor of LODGE_FLOORS) {
  const room: FurnitureMap = floor <= 8 ? homeFurniture : floor === 9 ? gymFurniture : floor === 10 ? meetingFurniture : roofFurniture;
  floorFurniture[floor] = hasBalcony(floor) ? { ...room, ...balconyFurniture } : room;
}

/** Furniture placed on one floor; every floor has its own pieces. */
export function lodgeFurniture(floor: LodgeFloor): FurnitureMap {
  return floorFurniture[floor];
}

export function lodgeFurnitureSpot(floor: LodgeFloor, id: string): FurnitureSpot | undefined {
  return Object.hasOwn(floorFurniture[floor], id) ? floorFurniture[floor][id] : undefined;
}

const ALL_FURNITURE_IDS = new Set(LODGE_FLOORS.flatMap((floor) => Object.keys(floorFurniture[floor])));
export function isLodgeFurniture(value: unknown): value is LodgeFurnitureId {
  return typeof value === 'string' && ALL_FURNITURE_IDS.has(value);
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
  // Gym: punching bag, dumbbell rack, squat rack and kettlebell shelf.
  9: [[5.15, -1.25, 0.32, 0.32], [3.0, -4.3, 1.45, 0.32], [-4.35, 1.1, 0.75, 0.65], [-5.95, 3.0, 0.32, 1.1]],
  // Meeting room: credenza under the screen side, coffee bar and lounge sofa.
  10: [[-5.75, 1.2, 0.42, 1.6], [-3.0, 3.85, 1.25, 0.45], [3.9, -4.3, 1.5, 0.3]],
  // Roof: planter strips, front tree planters and the pergola posts.
  11: [[5.75, 0, 0.42, 3.9], [-5.75, 1.15, 0.42, 2.75], [-4.4, 4.05, 0.6, 0.45], [4.4, 4.05, 0.6, 0.45],
    [1.6, -1.55, 0.12, 0.12], [5.5, -1.55, 0.12, 0.12]],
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

/** Lift box in room coordinates; on the roof the machine housing is a little larger. */
function hitsLift(x: number, z: number, floor: LodgeFloor, pad: number) {
  const grow = floor === LODGE_TOP_FLOOR ? 0.1 : 0;
  return inBox(x, z, [LODGE_LIFT.x, LODGE_LIFT.z, LODGE_LIFT.width / 2 + grow, LODGE_LIFT.depth / 2 + grow], pad);
}

function onBalcony(x: number, z: number) {
  const { halfDepth: D } = LODGE;
  const door = Math.abs(x) < LODGE_BALCONY.door / 2 - 0.2 && z < D + 0.35;
  const deck = z > D + 0.1 && z < D + LODGE_BALCONY.depth - 0.22 && Math.abs(x) < LODGE_BALCONY.width / 2 - 0.22;
  // Little side tables beside the balcony chairs.
  const table = Math.abs(Math.abs(x) - 1.42) < 0.36 && Math.abs(z - (D + 0.88)) < 0.36;
  return (door || deck) && !table;
}

export function canWalkInLodge(x: number, z: number, floor: LodgeFloor) {
  const room = lodgeLocal(x, z);
  const { halfWidth: W, halfDepth: D } = LODGE;
  if (floor === LODGE_TOP_FLOOR) {
    if (Math.abs(room.x) > W - 0.36 || Math.abs(room.z) > D - 0.36) return false;
  } else if (hasBalcony(floor) && room.z > D - 0.25) {
    if (!onBalcony(room.x, room.z)) return false;
  } else {
    const far = floor === 1 && lodgeDoorway(room.x) ? D + 0.07 : D - 0.23;
    if (Math.abs(room.x) > W - 0.23 || room.z < -D + 0.23 || room.z > far) return false;
  }
  if (floor <= 8 && inBox(room.x, room.z, [LODGE_TABLE.x, LODGE_TABLE.z, LODGE_TABLE.width / 2, LODGE_TABLE.depth / 2], 0.16)) return false;
  if (floor === 10 && inBox(room.x, room.z, [LODGE_MEETING_TABLE.x, LODGE_MEETING_TABLE.z, LODGE_MEETING_TABLE.width / 2, LODGE_MEETING_TABLE.depth / 2], 0.16)) return false;
  if (hitsLift(room.x, room.z, floor, 0.13)) return false;
  for (const spot of Object.values(floorFurniture[floor])) {
    if (spot.half && inBox(room.x, room.z, [spot.x, spot.z, spot.half[0], spot.half[1]], 0.14)) return false;
  }
  return !roomObstacles[floor].some((obstacle) => inBox(room.x, room.z, obstacle, 0.15));
}

/** A lodge pose that can be seen from outside: a balcony or the roof terrace. */
export function isLodgeExterior(x: number, z: number, floor: LodgeFloor) {
  return floor === LODGE_TOP_FLOOR || (hasBalcony(floor) && lodgeLocal(x, z).z > LODGE.halfDepth);
}

export function lodgeCameraBlocked(x: number, y: number, z: number, floor?: LodgeFloor) {
  const room = lodgeLocal(x, z);
  const { halfWidth: W, halfDepth: D } = LODGE;
  if (floor === undefined) {
    return y < LODGE.base + LODGE_ROOF_Y + 1.25 && hitsLodge(x, z);
  }
  const ground = lodgeFloorY(floor);
  if (y < ground + 0.2) return true;
  if (floor === LODGE_TOP_FLOOR) return hitsLift(room.x, room.z, floor, 0.05) && y < ground + 3.2;
  // The wall band is wider than a camera sample step, so a probe never slips through it.
  const insideShell = Math.abs(room.x) < W + 0.3 && Math.abs(room.z) < D + 0.3;
  if (!insideShell) return y > ground + LODGE.floorHeight - 0.3 && y < ground + LODGE.floorHeight + 0.4;
  return Math.abs(room.x) > W - 0.22 || Math.abs(room.z) > D - 0.14 ||
    y > ground + LODGE.floorHeight - 0.34 || hitsLift(room.x, room.z, floor, 0);
}
