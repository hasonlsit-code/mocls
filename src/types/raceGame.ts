import type { CarId } from '../config/mapRides.js';

export interface RaceDriver {
  memberId: string;
  carId: CarId;
  slot: number;
  distance: number;
  gates: number;
  finishMs?: number;
  left?: boolean;
}

export interface RaceRecord {
  memberId: string;
  carId: CarId;
  timeMs: number;
  course?: string;
}

export interface RaceRoomView {
  id: string;
  course: string;
  phase: 'waiting' | 'running' | 'finished';
  host: string;
  drivers: RaceDriver[];
  startsAt?: number;
}

export interface RaceView {
  room: RaceRoomView | null;
  records: RaceRecord[];
  serverNow: number;
}

export type RaceInput =
  | { action: 'view' }
  | { action: 'create' | 'join'; carId: CarId; leaseId: string; x: number; z: number; yaw: number }
  | { action: 'start' | 'leave'; raceId: string }
  | { action: 'progress'; raceId: string; x: number; z: number };
