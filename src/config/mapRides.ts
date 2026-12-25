export interface RidePosition {
  x: number;
  z: number;
  yaw: number;
}

export const BIKE_PARKING = { x: -2.65, z: 13.15, yaw: Math.PI, clearing: 4.25 } as const;
export const BIKE_COLORS = {
  'bike-1': '#568f85',
  'bike-2': '#bf6953',
  'bike-3': '#d7a74e',
  'bike-4': '#538fbc',
  'bike-5': '#a77ea4',
  'bike-6': '#8d9e58',
  'bike-7': '#bb7655',
} as const;

export type BikeId = keyof typeof BIKE_COLORS;
export const BIKE_IDS = Object.keys(BIKE_COLORS) as BikeId[];

export const CAR_PARK = {
  minX: 11.6, maxX: 23.4, minZ: 10.6, maxZ: 25.0, ground: 0.42,
  aisleZ: 17.9, northZ: 13.3, southZ: 22.5, bay: 2.6,
} as const;
export const GARAGE = {
  doorX: CAR_PARK.minX + 0.14, doorHalf: 2.85, doorHeight: 3.12,
  panelX: CAR_PARK.minX - 0.45, panelZ: CAR_PARK.aisleZ + 3.3,
} as const;
export interface GarageState { open: boolean; revision: number; resetId: string | null }
export const INITIAL_GARAGE: GarageState = { open: false, revision: 0, resetId: null };
/** Centre line of the road from the gate path to the car park aisle. */
export const CAR_PARK_ROAD = [[4.68, 20.63], [6.42, 19.18], [8.6, 18.04], [10.25, 17.90], [11.62, 17.90]] as const;

interface CarModel {
  name: string;
  /** Half width and half length of the body in metres, used for collisions and dismounting. */
  half: readonly [number, number];
  /** Driver placement in the car's frame and the avatar scale that fits under the roof. */
  seat: readonly [number, number, number];
  /** First-person cockpit eye position in the car's local frame (behind steering wheel, under roof). */
  cockpitEye: readonly [number, number, number];
  scale: number;
  /** Top speed relative to the base car speed. */
  pace: number;
}

export const CAR_MODELS = {
  car: { name: 'Toyota Land Cruiser LC300', half: [0.9, 2.21], seat: [0.31, 0.30, -0.04], cockpitEye: [0.30, 1.24, -0.18], scale: 0.78, pace: 0.89 },
  porsche: { name: 'Porsche Panamera', half: [0.8, 2.0], seat: [0.3, -0.05, -0.12], cockpitEye: [0.30, 0.94, -0.10], scale: 0.71, pace: 1 },
  rangerover: { name: 'Range Rover', half: [0.83, 1.98], seat: [0.31, 0.28, -0.05], cockpitEye: [0.30, 1.18, -0.14], scale: 0.78, pace: 0.86 },
  mercedes: { name: 'Mercedes-Benz', half: [0.8, 2.05], seat: [0.3, 0.02, -0.1], cockpitEye: [0.30, 1.00, 0.00], scale: 0.73, pace: 0.92 },
  audi: { name: 'Audi', half: [0.79, 1.97], seat: [0.3, -0.05, -0.1], cockpitEye: [0.30, 0.94, -0.08], scale: 0.71, pace: 0.95 },
  vf9: { name: 'VinFast VF9', half: [0.83, 2.04], seat: [0.31, 0.24, 0.0], cockpitEye: [0.30, 1.16, -0.08], scale: 0.78, pace: 0.88 },
  lambo: { name: 'Lamborghini', half: [0.82, 1.8], seat: [0.3, -0.15, -0.2], cockpitEye: [0.30, 0.77, -0.22], scale: 0.67, pace: 1.12 },
} as const satisfies Record<string, CarModel>;

export type CarId = keyof typeof CAR_MODELS;
export const CAR_IDS = Object.keys(CAR_MODELS) as CarId[];
export type VehicleId = CarId | BikeId;
export type RideId = VehicleId | 'swing';

interface RideSpot extends RidePosition {
  kind: 'car' | 'swing' | 'bike';
  range: number;
  label: string;
  exit: string;
}

const CAR_BAYS: Record<CarId, readonly [x: number, z: number, yaw: number]> = {
  car: [13.4, CAR_PARK.northZ, Math.PI],
  porsche: [16.0, CAR_PARK.northZ, Math.PI],
  lambo: [18.6, CAR_PARK.northZ, Math.PI],
  mercedes: [21.2, CAR_PARK.northZ, Math.PI],
  rangerover: [14.7, CAR_PARK.southZ, 0],
  audi: [17.3, CAR_PARK.southZ, 0],
  vf9: [19.9, CAR_PARK.southZ, 0],
};

export const MAP_RIDES: Record<RideId, RideSpot> = {
  ...Object.fromEntries(CAR_IDS.map((id) => {
    const [x, z, yaw] = CAR_BAYS[id];
    return [id, { kind: 'car', x, z, yaw, range: 3.0, label: `Lên ${CAR_MODELS[id].name}`, exit: 'Xuống xe' }];
  })) as Record<CarId, RideSpot>,
  swing: { kind: 'swing', x: -4.87, z: 8.81, yaw: 2.66, range: 2.4, label: 'Ngồi xích đu', exit: 'Rời xích đu' },
  ...Object.fromEntries(BIKE_IDS.map((id, index) => [id, {
    kind: 'bike', x: BIKE_PARKING.x + (index - 3) * 1.14, z: BIKE_PARKING.z, yaw: BIKE_PARKING.yaw,
    range: 1.72, label: 'Lên xe đạp', exit: 'Xuống xe đạp',
  }])) as Record<BikeId, RideSpot>,
};

export const RIDE_IDS = Object.keys(MAP_RIDES) as RideId[];

export type MovingRide = ({ kind: 'car'; id: CarId } | { kind: 'bike'; id: BikeId }) & { speed: number; steer: number };
export type MapRide = MovingRide | { kind: 'swing'; angle: number };
export interface RidePlacement {
  position: RidePosition;
  occupied: boolean;
}
export type RidePlacements = Partial<Record<RideId, RidePlacement>>;

export const VEHICLE_SPEED = { car: { forward: 8.4, reverse: 2.85 }, bike: { forward: 5.4, reverse: 1.4 } } as const;
export const BICYCLE_PEDALS = { y: 0.44, z: -0.045, radius: 0.108, riderY: 0.36, riderZ: -0.28 } as const;
export const SWING = { hinge: 2.49, line: 1.91, maxAngle: 0.44 } as const;

export function isRideId(value: unknown): value is RideId {
  return typeof value === 'string' && Object.hasOwn(MAP_RIDES, value);
}

export function isBikeId(value: unknown): value is BikeId {
  return typeof value === 'string' && Object.hasOwn(BIKE_COLORS, value);
}

export function isCarId(value: unknown): value is CarId {
  return typeof value === 'string' && Object.hasOwn(CAR_MODELS, value);
}

export function getRideId(ride: MapRide): RideId {
  return ride.kind === 'swing' ? 'swing' : ride.id;
}

export function getRidePosition({ x, z, yaw }: RidePosition): RidePosition {
  return { x, z, yaw };
}

export function inCarPark(x: number, z: number, pad = 0) {
  return x > CAR_PARK.minX - pad && x < CAR_PARK.maxX + pad && z > CAR_PARK.minZ - pad && z < CAR_PARK.maxZ + pad;
}

function segmentDistanceSquared(x: number, z: number, a: readonly [number, number], b: readonly [number, number]) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0;
  const offsetX = x - a[0] - t * dx;
  const offsetZ = z - a[1] - t * dz;
  return offsetX * offsetX + offsetZ * offsetZ;
}

export function roadDistance(x: number, z: number, road: readonly (readonly [number, number])[]) {
  let best = Infinity;
  for (let i = 1; i < road.length; i += 1) best = Math.min(best, segmentDistanceSquared(x, z, road[i - 1], road[i]));
  return Math.sqrt(best);
}

export function garageDoorway(x: number, z: number, pad = 0) {
  return Math.abs(x - GARAGE.doorX) < 0.22 + pad && Math.abs(z - CAR_PARK.aisleZ) < GARAGE.doorHalf + pad;
}

export function garageWall(x: number, z: number) {
  const { minX, maxX, minZ, maxZ } = CAR_PARK;
  if (!inCarPark(x, z, 0.15)) return false;
  return z < minZ + 0.28 || z > maxZ - 0.28 || x > maxX - 0.28 ||
    (x < GARAGE.doorX + 0.13 && Math.abs(z - CAR_PARK.aisleZ) >= GARAGE.doorHalf);
}
