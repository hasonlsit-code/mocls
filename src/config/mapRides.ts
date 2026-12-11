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
export type VehicleId = 'car' | BikeId;
export type RideId = VehicleId | 'swing';

interface RideSpot extends RidePosition {
  kind: 'car' | 'swing' | 'bike';
  range: number;
  label: string;
  exit: string;
}

export const MAP_RIDES: Record<RideId, RideSpot> = {
  car: { kind: 'car', x: 6.55, z: 13.69, yaw: -2.86, range: 2.7, label: 'Lên xe', exit: 'Xuống xe' },
  swing: { kind: 'swing', x: -4.87, z: 8.81, yaw: 2.66, range: 2.4, label: 'Ngồi xích đu', exit: 'Rời xích đu' },
  ...Object.fromEntries(BIKE_IDS.map((id, index) => [id, {
    kind: 'bike', x: BIKE_PARKING.x + (index - 3) * 1.14, z: BIKE_PARKING.z, yaw: BIKE_PARKING.yaw,
    range: 1.72, label: 'Lên xe đạp', exit: 'Xuống xe đạp',
  }])) as Record<BikeId, RideSpot>,
};

export const RIDE_IDS = Object.keys(MAP_RIDES) as RideId[];

export type MovingRide = ({ kind: 'car' } | { kind: 'bike'; id: BikeId }) & { speed: number; steer: number };
export type MapRide = MovingRide | { kind: 'swing'; angle: number };
export interface RidePlacement {
  position: RidePosition;
  occupied: boolean;
}
export type RidePlacements = Partial<Record<RideId, RidePlacement>>;

export const VEHICLE_SPEED = { car: { forward: 6.8, reverse: 2.85 }, bike: { forward: 5.4, reverse: 1.4 } } as const;
export const BICYCLE_PEDALS = { y: 0.44, z: -0.045, radius: 0.108, riderY: 0.36, riderZ: -0.28 } as const;
export const SWING = { hinge: 2.49, line: 1.91, maxAngle: 0.44 } as const;

export function isRideId(value: unknown): value is RideId {
  return typeof value === 'string' && Object.hasOwn(MAP_RIDES, value);
}

export function isBikeId(value: unknown): value is BikeId {
  return typeof value === 'string' && Object.hasOwn(BIKE_COLORS, value);
}

export function getRideId(ride: MapRide): RideId {
  return ride.kind === 'bike' ? ride.id : ride.kind;
}

export function getRidePosition({ x, z, yaw }: RidePosition): RidePosition {
  return { x, z, yaw };
}
