export const MAP_RIDES = {
  car: { x: 6.55, z: 13.69, yaw: -2.86, range: 2.7, label: 'Lên xe', exit: 'Xuống xe' },
  swing: { x: -4.87, z: 8.81, yaw: 2.66, range: 2.4, label: 'Ngồi xích đu', exit: 'Rời xích đu' },
} as const;

export type RideKind = keyof typeof MAP_RIDES;
export type MapRide = { kind: 'car'; speed: number; steer: number } | { kind: 'swing'; angle: number };

export const CAR_SPEED = { forward: 6.8, reverse: 2.85 } as const;
export const SWING = { hinge: 2.49, line: 1.91, maxAngle: 0.44 } as const;

export function isRideKind(value: unknown): value is RideKind {
  return value === 'car' || value === 'swing';
}
