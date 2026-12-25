import type { CarId } from '../config/mapRides.js';

export type RallyRole = 'driver' | 'navigator';

export type RallyCalloutKind = 'left' | 'right' | 'brake' | 'gas' | 'cliff' | 'mud';

export interface RaceTeam {
  teamId: string;
  carId: CarId;
  slot: number;
  driverId: string;
  navigatorId: string | null;
  distance: number;
  gates: number;
  falls: number;
  finishMs?: number;
  left?: boolean;
  navigatorLeft?: boolean;
}

export interface RaceRecord {
  teamKey: string;
  driverId: string;
  navigatorId: string;
  carId: CarId;
  timeMs: number;
  falls?: number;
  course: string;
}

export interface RaceRoomView {
  id: string;
  course: string;
  phase: 'waiting' | 'running' | 'finished';
  host: string;
  teams: RaceTeam[];
  startsAt?: number;
}

export interface RaceView {
  room: RaceRoomView | null;
  records: RaceRecord[];
  serverNow: number;
}

export type RaceInput =
  | { action: 'view' }
  | { action: 'create' | 'join_driver'; carId: CarId; leaseId: string; x: number; z: number; yaw: number }
  | { action: 'join_navigator'; teamId: string; x: number; z: number }
  | { action: 'start' | 'leave'; raceId: string }
  | { action: 'progress'; raceId: string; x: number; z: number; falls?: number; falling?: boolean };

export interface RallyTelemetry {
  kind: 'telemetry';
  raceId: string;
  teamId: string;
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steer: number;
  drift: number;
  boosting: boolean;
  charging: boolean;
  inMud: boolean;
  mud: number;
  mudPulse?: number;
  mudAmount?: number;
  mudSource?: 'puddle' | 'roostertail' | 'drift';
  wiperAt?: number;
  falling: boolean;
  fallDepth: number;
  distance: number;
  falls: number;
  at: number;
}

export interface RallyCalloutMessage {
  kind: 'callout';
  raceId: string;
  teamId: string;
  callout: RallyCalloutKind;
  at: number;
}

export interface RallyWashMessage {
  kind: 'wash';
  raceId: string;
  teamId: string;
  at: number;
}

export type RallySyncMessage = RallyTelemetry | RallyCalloutMessage | RallyWashMessage;

const UUID_PATTERN = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const CALLOUT_SET = new Set<RallyCalloutKind>(['left', 'right', 'brake', 'gas', 'cliff', 'mud']);

export function isRallyCallout(value: unknown): value is RallyCalloutKind {
  return typeof value === 'string' && CALLOUT_SET.has(value as RallyCalloutKind);
}

export function readRallySync(value: unknown): RallySyncMessage | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const { kind, raceId, teamId, at } = raw;
  if (typeof raceId !== 'string' || !UUID_PATTERN.test(raceId)) return null;
  if (typeof teamId !== 'string' || !UUID_PATTERN.test(teamId)) return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;

  if (kind === 'callout') {
    if (!isRallyCallout(raw.callout)) return null;
    return { kind: 'callout', raceId, teamId, callout: raw.callout, at };
  }
  if (kind === 'wash') {
    return { kind: 'wash', raceId, teamId, at };
  }
  if (kind === 'telemetry') {
    const nums = [raw.x, raw.z, raw.y, raw.yaw, raw.pitch, raw.roll, raw.speed, raw.steer, raw.drift, raw.mud, raw.fallDepth, raw.distance, raw.falls];
    if (nums.some((n) => typeof n !== 'number' || !Number.isFinite(n))) return null;
    if (typeof raw.boosting !== 'boolean' || typeof raw.charging !== 'boolean' || typeof raw.inMud !== 'boolean' || typeof raw.falling !== 'boolean') return null;
    const mudSource = raw.mudSource === 'puddle' || raw.mudSource === 'roostertail' || raw.mudSource === 'drift' ? raw.mudSource : undefined;
    return {
      kind: 'telemetry',
      raceId,
      teamId,
      x: raw.x as number,
      z: raw.z as number,
      y: raw.y as number,
      yaw: raw.yaw as number,
      pitch: raw.pitch as number,
      roll: raw.roll as number,
      speed: raw.speed as number,
      steer: raw.steer as number,
      drift: raw.drift as number,
      boosting: raw.boosting,
      charging: raw.charging,
      inMud: raw.inMud,
      mud: Math.max(0, Math.min(100, raw.mud as number)),
      mudPulse: typeof raw.mudPulse === 'number' && Number.isFinite(raw.mudPulse) ? raw.mudPulse : undefined,
      mudAmount: typeof raw.mudAmount === 'number' && Number.isFinite(raw.mudAmount) ? raw.mudAmount : undefined,
      mudSource,
      wiperAt: typeof raw.wiperAt === 'number' && Number.isFinite(raw.wiperAt) ? raw.wiperAt : undefined,
      falling: raw.falling,
      fallDepth: raw.fallDepth as number,
      distance: raw.distance as number,
      falls: Math.max(0, Math.floor(raw.falls as number)),
      at,
    };
  }
  return null;
}
