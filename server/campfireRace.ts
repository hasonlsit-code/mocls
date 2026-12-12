import { randomUUID } from 'node:crypto';
import { isCarId, type CarId } from '../src/config/mapRides.js';
import { canDriveAt, isRidePosition } from '../src/config/world.js';
import { atRaceGate, inRaceRoad, isRaceId, projectRace, raceDelta, raceGrid, RACE_CAPACITY, RACE_COUNTDOWN, RACE_COURSE_VERSION, RACE_LAPS, RACE_LENGTH, RACE_LIMIT, RACE_SECTORS, RACE_SPEED, RACE_TOTAL } from '../src/config/raceTrack.js';
import type { RaceDriver, RaceRecord, RaceRoomView, RaceView } from '../src/types/raceGame.js';

interface Driver extends RaceDriver {
  seenAt: number;
  lastAt?: number;
  lastDistance?: number;
}

interface Room extends Omit<RaceRoomView, 'drivers'> {
  drivers: Driver[];
}

export interface RaceState {
  room: Room | null;
  records: RaceRecord[];
}

export interface RaceStore {
  read(): Promise<{ state: RaceState; revision: number }>;
  write(revision: number, state: RaceState): Promise<boolean>;
  ownsCar(member: string, car: CarId, lease: string, now: number): Promise<boolean>;
}

export class RaceError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function view(state: RaceState, now: number): RaceView {
  const room = state.room;
  return { room: room ? { ...room, drivers: room.drivers.map(({ seenAt, lastAt, lastDistance, ...driver }) => driver) } : null,
    records: state.records.filter((record) => record.course === RACE_COURSE_VERSION), serverNow: now };
}

function finishIfDone(room: Room, now: number) {
  if (room.phase !== 'running' || room.startsAt === undefined) return false;
  if (now < room.startsAt + RACE_LIMIT && room.drivers.some((driver) => !driver.left && driver.finishMs === undefined)) return false;
  room.phase = 'finished';
  return true;
}

function refresh(state: RaceState, now: number) {
  const room = state.room;
  if (!room) return false;
  if (room.course !== RACE_COURSE_VERSION) { state.room = null; return true; }
  if (room.phase !== 'waiting') return finishIfDone(room, now);
  const waiting = room.drivers.filter((driver) => now - driver.seenAt < 22_000);
  if (waiting.length === room.drivers.length) return false;
  if (!waiting.length) state.room = null;
  else {
    room.drivers = waiting;
    if (!waiting.some((driver) => driver.memberId === room.host)) room.host = waiting[0].memberId;
  }
  return true;
}

function registerProgress(state: RaceState, room: Room, driver: Driver, input: Record<string, unknown>, now: number) {
  const { x, z } = input;
  if (typeof x !== 'number' || typeof z !== 'number' || !inRaceRoad(x, z)) throw new RaceError('Xe phải ở trên đường đua.', 400);
  if (room.startsAt === undefined || now < room.startsAt || driver.finishMs !== undefined || driver.left) return false;
  const previous = driver.lastAt ?? room.startsAt;
  if (now <= previous) return false;
  const point = projectRace(x, z);
  const prior = driver.lastDistance ?? projectRace(raceGrid(driver.slot).x, raceGrid(driver.slot).z).distance;
  const change = raceDelta(prior, point.distance);
  const allowance = 2.0 + (now - previous) / 1000 * (RACE_SPEED.boosted * 1.12);
  if (Math.abs(change) > allowance) return false;
  const travelled = driver.distance + change;
  const completed = Math.floor(Math.max(0, travelled) / RACE_LENGTH);
  const inLap = Math.max(0, travelled) % RACE_LENGTH / RACE_LENGTH;
  driver.gates = Math.max(driver.gates, completed * RACE_SECTORS.length + RACE_SECTORS.filter((gate) => gate <= inLap).length);
  if (travelled >= RACE_TOTAL && driver.gates >= RACE_LAPS * RACE_SECTORS.length && change > 0) {
    const crossing = (RACE_TOTAL - driver.distance) / change;
    const minimum = Math.ceil(RACE_TOTAL / (RACE_SPEED.boosted * 1.1) * 1000);
    driver.finishMs = Math.max(minimum, Math.round(previous + (now - previous) * crossing - room.startsAt));
    const ownRecord = (item: RaceRecord) => item.memberId === driver.memberId && item.course === RACE_COURSE_VERSION;
    const record = state.records.find(ownRecord);
    if (!record || driver.finishMs < record.timeMs) {
      state.records = [...state.records.filter((item) => !ownRecord(item)), { memberId: driver.memberId, carId: driver.carId, timeMs: driver.finishMs, course: RACE_COURSE_VERSION }]
        .sort((a, b) => a.timeMs - b.timeMs);
    }
  }
  driver.distance = travelled;
  driver.lastAt = now;
  driver.lastDistance = point.distance;
  finishIfDone(room, now);
  return true;
}

export async function actOnRace(store: RaceStore, memberId: string, value: unknown, now = Date.now()): Promise<RaceView> {
  if (!value || typeof value !== 'object') throw new RaceError('Thiếu thao tác trên đường đua.', 400);
  const input = value as Record<string, unknown>;
  if (input.course !== RACE_COURSE_VERSION) throw new RaceError('Đèo Mây đã đổi đường đua. Hãy tải lại trang để chơi bản mới.', 409);
  const { action, raceId, carId, leaseId } = input;
  if (action === 'create' || action === 'join') {
    if (!isCarId(carId) || !isRaceId(leaseId) || !isRidePosition(input) || !atRaceGate(input.x, input.z) || !canDriveAt(carId, input.x, input.z, input.yaw)) {
      throw new RaceError('Lái ô tô tới cổng Đèo Mây để vào phòng.', 400);
    }
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const row = await store.read();
    if ((action === 'create' || action === 'join') && !await store.ownsCar(memberId, carId as CarId, leaseId as string, now)) {
      throw new RaceError('Hãy lên một chiếc ô tô còn trống rồi thử lại.', 409);
    }
    const state = structuredClone(row.state);
    let changed = refresh(state, now);
    const room = state.room;
    const driver = room?.drivers.find((item) => item.memberId === memberId);
    if (action === 'view') {
      if (room?.phase === 'waiting' && driver && now - driver.seenAt > 5000) { driver.seenAt = now; changed = true; }
    } else if (action === 'create' || action === 'join') {
      if (!isCarId(carId)) throw new RaceError('Xe không hợp lệ.', 400);
      if (room?.phase === 'running') throw new RaceError('Đang có một cuộc đua. Hãy chờ ván tiếp theo.', 409);
      if (action === 'create') {
        if (room?.phase === 'waiting') throw new RaceError('Đã có phòng đang chờ. Bạn có thể tham gia.', 409);
        state.room = { id: randomUUID(), course: RACE_COURSE_VERSION, phase: 'waiting', host: memberId, drivers: [{ memberId, carId, slot: 0, distance: 0, gates: 0, seenAt: now }] };
      } else {
        if (room?.phase !== 'waiting') throw new RaceError('Phòng đua đã đóng.', 409);
        if (driver) {
          if (driver.carId !== carId) throw new RaceError('Hãy rời phòng trước khi đổi xe.', 409);
          return view(state, now);
        }
        if (room.drivers.length >= RACE_CAPACITY || room.drivers.some((item) => item.carId === carId)) throw new RaceError('Phòng đã đủ 5 xe hoặc xe này đã vào phòng.', 409);
        const slot = Array.from({ length: RACE_CAPACITY }, (_, index) => index).find((index) => !room.drivers.some((item) => item.slot === index))!;
        room.drivers.push({ memberId, carId, slot, distance: 0, gates: 0, seenAt: now });
      }
      changed = true;
    } else {
      if (!room || room.id !== raceId || !driver) return view(state, now);
      if (action === 'start') {
        if (room.phase !== 'waiting' || memberId !== room.host || room.drivers.length < 2) throw new RaceError('Cần ít nhất hai tay đua để chủ phòng bắt đầu.', 409);
        room.phase = 'running';
        room.startsAt = now + RACE_COUNTDOWN;
        const lanes = room.drivers.length;
        room.drivers.forEach((item, i) => { item.slot = Math.floor((RACE_CAPACITY - lanes) / 2) + i; });
        changed = true;
      } else if (action === 'leave') {
        if (room.phase === 'waiting') {
          room.drivers = room.drivers.filter((item) => item !== driver);
          if (!room.drivers.length) state.room = null;
          else if (room.host === memberId) room.host = room.drivers[0].memberId;
          changed = true;
        } else if (room.phase === 'running' && !driver.left && driver.finishMs === undefined) {
          driver.left = true;
          finishIfDone(room, now);
          changed = true;
        }
      } else if (action === 'progress' && room.phase === 'running') {
        changed = registerProgress(state, room, driver, input, now) || changed;
      }
    }
    if (!changed || await store.write(row.revision, state)) return view(state, now);
  }
  throw new RaceError('Phòng đang bận cập nhật. Hãy thử lại.', 503);
}

export function createLocalRaceStore(ownsCar: RaceStore['ownsCar']): RaceStore & { clearRoom(): void } {
  let state: RaceState = { room: null, records: [] };
  let revision = 0;
  return {
    clearRoom() {
      state = { ...state, room: null };
      revision += 1;
    },
    async read() { return { state, revision }; },
    async write(expected, next) {
      if (revision !== expected) return false;
      state = next;
      revision += 1;
      return true;
    },
    ownsCar,
  };
}
