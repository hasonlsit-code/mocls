import { randomUUID } from 'node:crypto';
import { isCarId, type CarId } from '../src/config/mapRides.js';
import { canDriveAt, isRidePosition } from '../src/config/world.js';
import {
  atRaceGate,
  inRaceRoad,
  isRaceId,
  projectRace,
  raceDelta,
  raceGrid,
  RACE_COUNTDOWN,
  RACE_COURSE_VERSION,
  RACE_LAPS,
  RACE_LENGTH,
  RACE_LIMIT,
  RACE_MAX_TEAMS,
  RACE_SECTORS,
  RACE_SPEED,
  RACE_TOTAL,
} from '../src/config/raceTrack.js';
import type { RaceRecord, RaceRoomView, RaceTeam, RaceView } from '../src/types/raceGame.js';

interface Team extends RaceTeam {
  driverSeenAt: number;
  navigatorSeenAt?: number;
  lastAt?: number;
  lastDistance?: number;
}

interface Room extends Omit<RaceRoomView, 'teams'> {
  teams: Team[];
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
  return {
    room: room
      ? {
          ...room,
          teams: room.teams.map(({ driverSeenAt, navigatorSeenAt, lastAt, lastDistance, ...team }) => team),
        }
      : null,
    records: state.records.filter((record) => record.course === RACE_COURSE_VERSION),
    serverNow: now,
  };
}

function finishIfDone(room: Room, now: number) {
  if (room.phase !== 'running' || room.startsAt === undefined) return false;
  if (now < room.startsAt + RACE_LIMIT && room.teams.some((team) => !team.left && team.finishMs === undefined)) return false;
  room.phase = 'finished';
  return true;
}

function refresh(state: RaceState, now: number) {
  const room = state.room;
  if (!room) return false;
  if (room.course !== RACE_COURSE_VERSION || !Array.isArray(room.teams)) {
    state.room = null;
    return true;
  }
  if (room.phase !== 'waiting') return finishIfDone(room, now);

  let changed = false;
  for (const team of room.teams) {
    if (team.navigatorId && team.navigatorSeenAt !== undefined && now - team.navigatorSeenAt > 25_000) {
      team.navigatorId = null;
      team.navigatorSeenAt = undefined;
      changed = true;
    }
  }
  const waiting = room.teams.filter((team) => now - team.driverSeenAt < 25_000);
  if (waiting.length !== room.teams.length) {
    changed = true;
    if (!waiting.length) {
      state.room = null;
    } else {
      room.teams = waiting;
      if (!waiting.some((team) => team.driverId === room.host)) room.host = waiting[0].driverId;
    }
  }
  return changed;
}

function findMemberTeam(room: Room | null, memberId: string) {
  if (!room) return undefined;
  return room.teams.find((team) => team.driverId === memberId || team.navigatorId === memberId);
}

function registerProgress(state: RaceState, room: Room, team: Team, input: Record<string, unknown>, now: number) {
  const { x, z, falls, falling } = input;
  let changed = false;
  if (typeof falls === 'number' && Number.isFinite(falls) && falls > team.falls) {
    team.falls = Math.min(99, Math.floor(falls));
    changed = true;
  }
  // Falling off a cliff is valid gameplay; don't throw 400 while plummeting/recovering!
  if (falling === true) return changed;
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return changed;
  if (!inRaceRoad(x, z)) return changed;
  if (room.startsAt === undefined || now < room.startsAt || team.finishMs !== undefined || team.left) return changed;

  const previous = team.lastAt ?? room.startsAt;
  if (now <= previous) return changed;
  const point = projectRace(x, z);
  const prior = team.lastDistance ?? projectRace(raceGrid(team.slot).x, raceGrid(team.slot).z).distance;
  const change = raceDelta(prior, point.distance);
  const allowance = 5.0 + ((now - previous) / 1000) * (RACE_SPEED.boosted * 1.18);
  if (Math.abs(change) > allowance) {
    // Player may have just recovered from a cliff fall — resync anchor silently.
    team.lastAt = now;
    team.lastDistance = point.distance;
    return true;
  }

  const travelled = team.distance + change;
  const completed = Math.floor(Math.max(0, travelled) / RACE_LENGTH);
  const inLap = (Math.max(0, travelled) % RACE_LENGTH) / RACE_LENGTH;
  team.gates = Math.max(team.gates, completed * RACE_SECTORS.length + RACE_SECTORS.filter((gate) => gate <= inLap).length);

  if (travelled >= RACE_TOTAL && team.gates >= RACE_LAPS * RACE_SECTORS.length - 1 && change > 0) {
    const crossing = Math.max(0, Math.min(1, (RACE_TOTAL - team.distance) / change));
    const minimum = Math.ceil((RACE_TOTAL / (RACE_SPEED.boosted * 1.12)) * 1000);
    team.finishMs = Math.max(minimum, Math.round(previous + (now - previous) * crossing - room.startsAt));
    if (team.navigatorId) {
      const pair = [team.driverId, team.navigatorId].sort();
      const teamKey = `${pair[0]}:${pair[1]}`;
      const record = state.records.find((item) => item.teamKey === teamKey && item.course === RACE_COURSE_VERSION);
      if (!record || team.finishMs < record.timeMs) {
        state.records = [
          ...state.records.filter((item) => !(item.teamKey === teamKey && item.course === RACE_COURSE_VERSION)),
          {
            teamKey,
            driverId: team.driverId,
            navigatorId: team.navigatorId,
            carId: team.carId,
            timeMs: team.finishMs,
            falls: team.falls,
            course: RACE_COURSE_VERSION,
          },
        ].sort((a, b) => a.timeMs - b.timeMs);
      }
    }
  }

  team.distance = travelled;
  team.lastAt = now;
  team.lastDistance = point.distance;
  finishIfDone(room, now);
  return true;
}

export async function actOnRace(store: RaceStore, memberId: string, value: unknown, now = Date.now()): Promise<RaceView> {
  if (!value || typeof value !== 'object') throw new RaceError('Thiếu thao tác trên đường đua.', 400);
  const input = value as Record<string, unknown>;
  if (input.course !== RACE_COURSE_VERSION) {
    throw new RaceError('Đèo Mây đã nâng cấp bản đua 2 người. Hãy tải lại trang để chơi bản mới.', 409);
  }
  const { action, raceId, carId, leaseId, teamId } = input;

  if (action === 'create' || action === 'join_driver') {
    if (!isCarId(carId) || !isRaceId(leaseId) || !isRidePosition(input) || !atRaceGate(input.x, input.z) || !canDriveAt(carId, input.x, input.z, input.yaw)) {
      throw new RaceError('Lái ô tô tới cổng Đèo Mây để đăng ký ghế Tài xế.', 400);
    }
  }
  if (action === 'join_navigator') {
    if (!isRaceId(teamId) || typeof input.x !== 'number' || typeof input.z !== 'number' || !atRaceGate(input.x, input.z)) {
      throw new RaceError('Tới cổng Đèo Mây để lên ghế Hoa tiêu.', 400);
    }
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const row = await store.read();
    if ((action === 'create' || action === 'join_driver') && !(await store.ownsCar(memberId, carId as CarId, leaseId as string, now))) {
      throw new RaceError('Hãy lên một chiếc ô tô còn trống rồi thử lại.', 409);
    }

    const rawState = row.state ?? { room: null, records: [] };
    const state: RaceState = structuredClone({
      room: rawState.room ?? null,
      records: Array.isArray(rawState.records) ? rawState.records : [],
    });

    let changed = refresh(state, now);
    const room = state.room;
    const myTeam = findMemberTeam(room, memberId);

    if (action === 'view') {
      if (room?.phase === 'waiting' && myTeam) {
        if (myTeam.driverId === memberId && now - myTeam.driverSeenAt > 4000) {
          myTeam.driverSeenAt = now;
          changed = true;
        } else if (myTeam.navigatorId === memberId && now - (myTeam.navigatorSeenAt ?? 0) > 4000) {
          myTeam.navigatorSeenAt = now;
          changed = true;
        }
      }
    } else if (action === 'create' || action === 'join_driver') {
      if (!isCarId(carId)) throw new RaceError('Xe không hợp lệ.', 400);
      if (room?.phase === 'running') throw new RaceError('Đang có một cuộc đua. Hãy chờ ván tiếp theo.', 409);
      if (action === 'create') {
        if (room?.phase === 'waiting') throw new RaceError('Đã có phòng đang chờ. Bạn có thể tham gia làm Tài xế hoặc Hoa tiêu.', 409);
        state.room = {
          id: randomUUID(),
          course: RACE_COURSE_VERSION,
          phase: 'waiting',
          host: memberId,
          teams: [
            {
              teamId: randomUUID(),
              carId,
              slot: 0,
              driverId: memberId,
              navigatorId: null,
              distance: 0,
              gates: 0,
              falls: 0,
              driverSeenAt: now,
            },
          ],
        };
      } else {
        if (room?.phase !== 'waiting') throw new RaceError('Phòng đua đã đóng.', 409);
        if (myTeam) {
          if (myTeam.driverId === memberId && myTeam.carId === carId) return view(state, now);
          throw new RaceError('Hãy rời ghế hiện tại trước khi đổi xe.', 409);
        }
        if (room.teams.length >= RACE_MAX_TEAMS) throw new RaceError(`Phòng đã đủ ${RACE_MAX_TEAMS} xe.`, 409);
        if (room.teams.some((team) => team.carId === carId)) throw new RaceError('Chiếc xe này đã được đăng ký.', 409);
        const slot = Array.from({ length: RACE_MAX_TEAMS }, (_, index) => index).find((index) => !room.teams.some((team) => team.slot === index))!;
        room.teams.push({
          teamId: randomUUID(),
          carId,
          slot,
          driverId: memberId,
          navigatorId: null,
          distance: 0,
          gates: 0,
          falls: 0,
          driverSeenAt: now,
        });
      }
      changed = true;
    } else if (action === 'join_navigator') {
      if (room?.phase !== 'waiting') throw new RaceError('Phòng đua chưa mở hoặc đã xuất phát.', 409);
      const target = room.teams.find((team) => team.teamId === teamId);
      if (!target) throw new RaceError('Không tìm thấy xe này trong phòng.', 404);
      if (target.navigatorId === memberId) return view(state, now);
      if (myTeam) throw new RaceError('Hãy rời ghế hiện tại trước khi chọn xe khác.', 409);
      if (target.navigatorId) throw new RaceError('Xe này đã có Hoa tiêu rồi.', 409);
      target.navigatorId = memberId;
      target.navigatorSeenAt = now;
      changed = true;
    } else {
      if (!room || room.id !== raceId || !myTeam) return view(state, now);
      if (action === 'start') {
        if (room.phase !== 'waiting' || memberId !== room.host) {
          throw new RaceError('Chỉ chủ phòng mới có thể bấm xuất phát.', 409);
        }
        if (!room.teams.length || !room.teams.every((team) => Boolean(team.driverId && team.navigatorId))) {
          throw new RaceError('Mỗi xe cần đủ 2 người (1 Tài xế + 1 Hoa tiêu) mới xuất phát được!', 409);
        }
        room.phase = 'running';
        room.startsAt = now + RACE_COUNTDOWN;
        room.teams.forEach((team, index) => {
          team.slot = index;
          team.distance = 0;
          team.gates = 0;
          team.falls = 0;
        });
        changed = true;
      } else if (action === 'leave') {
        if (room.phase === 'waiting') {
          if (myTeam.navigatorId === memberId) {
            myTeam.navigatorId = null;
            myTeam.navigatorSeenAt = undefined;
          } else {
            room.teams = room.teams.filter((team) => team !== myTeam);
            if (!room.teams.length) state.room = null;
            else if (room.host === memberId) room.host = room.teams[0].driverId;
          }
          changed = true;
        } else if (room.phase === 'running') {
          if (myTeam.navigatorId === memberId && !myTeam.navigatorLeft) {
            myTeam.navigatorLeft = true;
            changed = true;
          } else if (myTeam.driverId === memberId && !myTeam.left && myTeam.finishMs === undefined) {
            myTeam.left = true;
            finishIfDone(room, now);
            changed = true;
          }
        }
      } else if (action === 'progress' && room.phase === 'running' && myTeam.driverId === memberId) {
        changed = registerProgress(state, room, myTeam, input, now) || changed;
      }
    }

    if (!changed || (await store.write(row.revision, state))) return view(state, now);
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
