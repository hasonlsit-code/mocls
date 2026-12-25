import { ALL_SEAT_TRANSFORMS, getSeatTransform } from './constants.js';
import { isStandingGesture, type StandingGesture } from './standingGestures.js';
import { LANDMARKS, POND_PIER, hitsLandmark, isPavilionDeck, isPierDeck, walkablePier } from './mapLandmarks.js';
import { BIKE_PARKING, CAR_MODELS, CAR_PARK, GARAGE, garageDoorway, garageWall, inCarPark, isBikeId, isCarId, MAP_RIDES, SWING, VEHICLE_SPEED, type MapRide, type MovingRide, type RidePosition, type VehicleId } from './mapRides.js';
import { canWalkInLodge, hitsLodge, isLodgeFloor, isLodgeFurniture, lodgeDoorway, lodgeFloorY, lodgeFurnitureSpot, lodgeLocal, lodgeWorld, lodgeWorldYaw, LODGE, LODGE_ENTRY, LODGE_LIFT, withinLodge, type LodgeFloor, type LodgeFurnitureId, type LodgeFurnitureKind } from './lodge.js';
import { inRaceApproach, inRaceBounds, isRaceId, raceGround, raceVehicleBlocked, RACE_GATE, RACE_SPEED } from './raceTrack.js';
import type { RallyRole } from '../types/raceGame.js';
import { DRIVE_ROUTES, RESERVED_PLOTS, routeDistance, villaRoadEdge, villaTurnaroundEdge, WALK_ROUTES } from './mapRoutes.js';
import { canWalkInVilla, hitsVilla, inVillaDistrict, isVillaLocation, nearVillaDoor, villaBySeat, villaDoorway, villaFloorHeight, villaLocal, villaNextLevel, villaPlotDistance, VILLAS, VILLA_DOOR, VILLA_LOT, type VillaLocation, type VillaSeat } from './villaDistrict.js';

export const POND = { x: 10.4, z: -4.9, radiusX: 3.55, radiusZ: 3.05, waterY: 0.04 };
export const BULLETIN_BOARD = { x: -5.30, z: -4.45, yaw: 0.34, width: 3.32 };
export const SHOOTING_RANGE = { x: 6.35, z: 5.15, yaw: -2.25, openDistance: 3.9 };
export const CHICKEN_COOP = { x: -7.66, z: -1.77, yaw: 0.68 };
export const WALK_EYE_HEIGHT = 1.42;
const WALK_SPEED = 4.4;
const SPRINT_SPEED = 7.0;
const MAX_WALK_STEP = 0.145;
const JUMP_SPEED = 4.6;
const GRAVITY = 12.8;

export interface WalkPose {
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  running?: true;
  height?: number;
  gesture?: StandingGesture;
  ride?: MapRide;
  floor?: LodgeFloor;
  furniture?: LodgeFurnitureId;
  lift?: true;
  race?: string;
  raceRole?: RallyRole;
  raceTeamId?: string;
  fall?: number;
  horn?: number;
  villa?: VillaLocation;
}

export function stepJump(height: number, velocity: number, delta: number, jump: boolean) {
  if (jump && height === 0 && velocity === 0) velocity = JUMP_SPEED;
  const nextHeight = height + (velocity - GRAVITY * delta / 2) * delta;
  return nextHeight > 0 ? { height: nextHeight, velocity: velocity - GRAVITY * delta } : { height: 0, velocity: 0 };
}

export function pondRadius(x: number, z: number): number {
  return Math.hypot((x - POND.x) / POND.radiusX, (z - POND.z) / POND.radiusZ);
}

export function getTerrainHeight(x: number, z: number): number {
  const distance = Math.hypot(x, z + 2);
  const blend = Math.max(0, Math.min(1, (distance - 6.8) / 14));
  const wave = Math.sin(x * 0.12) * Math.cos(z * 0.11) * 1.15 + Math.sin(x * 0.05 + z * 0.06) * 0.85;
  const meadow = Math.max(-0.15, wave * blend * blend);
  const radius = pondRadius(x, z);
  const bank = Math.max(0, Math.min(1, (radius - 0.79) / 0.23));
  const basin = -0.64 + (meadow + 0.74) * bank * bank * (3 - 2 * bank);
  if (radius < 1.02) return basin;
  for (const plot of RESERVED_PLOTS) {
    const edge = Math.max(Math.abs(x - plot.x) - plot.halfX, Math.abs(z - plot.z) - plot.halfZ, 0);
    if (edge >= 1.65) continue;
    const t = edge / 1.65;
    return plot.height + (meadow - plot.height) * t * t * (3 - 2 * t);
  }
  const villaEdge = villaPlotDistance(x, z);
  const districtEdge = Math.min(villaEdge, villaRoadEdge(x, z, 2.62) - 0.72);
  if (districtEdge <= 0) return VILLA_LOT.height;
  if (districtEdge < 1.9) {
    const t = districtEdge / 1.9;
    return VILLA_LOT.height + (meadow - VILLA_LOT.height) * t * t * (3 - 2 * t);
  }
  const laneOutside = Math.max(Math.abs(z - RACE_GATE.z) - 4.5, x - (RACE_GATE.x + 6), RACE_GATE.x - 4.1 - x, 0);
  if (laneOutside < 2.4) {
    const t = laneOutside / 2.4;
    return CAR_PARK.ground + (meadow - CAR_PARK.ground) * t * t * (3 - 2 * t);
  }
  // The car park is levelled, easing back into the meadow over a few metres.
  const outside = Math.max(CAR_PARK.minX - x, x - CAR_PARK.maxX, CAR_PARK.minZ - z, z - CAR_PARK.maxZ, 0);
  if (outside < 3) {
    const t = outside / 3;
    const blendOut = t * t * (3 - 2 * t);
    return CAR_PARK.ground + (meadow - CAR_PARK.ground) * blendOut;
  }
  return meadow;
}

export function pierHeight(depth: number) {
  const shore = getTerrainHeight(POND_PIER.x, POND_PIER.shoreZ) + 0.03;
  const rampProgress = Math.max(0, Math.min(1, depth / POND_PIER.ramp));
  return shore + rampProgress * (POND_PIER.deckY - shore);
}

export const pavilionFloorHeight = getTerrainHeight(LANDMARKS.pavilion.x, LANDMARKS.pavilion.z) + 0.14;

export function getWalkingHeight(x: number, z: number) {
  const ground = getTerrainHeight(x, z);
  if (isPierDeck(x, z)) return Math.max(ground, pierHeight(POND_PIER.shoreZ - z));
  if (isPavilionDeck(x, z)) return Math.max(ground, pavilionFloorHeight);
  const approach = lodgeLocal(x, z);
  if (Math.abs(approach.x) < 2.12 && approach.z > 4.36 && approach.z < 6.68) {
    const uphill = Math.min(1, (6.68 - approach.z) / 0.73);
    return Math.max(ground, ground + (LODGE.base - ground) * uphill);
  }
  return ground;
}

/** What the player is doing with a piece of lodge furniture, if anything. */
export function furnitureKind(pose: WalkPose): LodgeFurnitureKind | undefined {
  return pose.floor !== undefined && pose.furniture ? lodgeFurnitureSpot(pose.floor, pose.furniture)?.kind : undefined;
}

export function getPoseGround(pose: WalkPose, x = pose.x, z = pose.z) {
  if (pose.race) return raceGround(x, z);
  if (pose.villa) return villaFloorHeight(pose.villa, x, z);
  return pose.floor === undefined ? getWalkingHeight(x, z) : lodgeFloorY(pose.floor);
}

export function getStandingPose(seatIndex: number): WalkPose {
  const { position: [x, , z], rotationY: yaw } = getSeatTransform(seatIndex);
  return { x: x + Math.sin(yaw) * 0.66, z: z + Math.cos(yaw) * 0.66, yaw, moving: false };
}

export const ARRIVAL_POINTS = [
  { x: -5.2, z: -1.1 }, { x: 4.85, z: -1.25 }, { x: 8.0, z: 0.55 },
  { x: -4.9, z: 3.0 }, { x: 1.55, z: 7.9 }, { x: 3.25, z: 4.6 },
  { x: -5.85, z: -6.5 }, { x: 6.95, z: -1.0 },
] as const;

export function chooseArrival(previous: number) {
  const available = ARRIVAL_POINTS.map((point, index) => ({ point, index }))
    .filter(({ point, index }) => index !== previous && canWalkAt(point.x, point.z));
  const { point, index } = available[Math.floor(Math.random() * available.length)] ?? { point: ARRIVAL_POINTS[0], index: 0 };
  return { index, pose: { ...point, yaw: Math.atan2(-point.x, -point.z), moving: false } };
}

export function withinBulletinBoard(x: number, z: number) {
  const dx = x - BULLETIN_BOARD.x;
  const dz = z - BULLETIN_BOARD.z;
  const side = dx * Math.cos(BULLETIN_BOARD.yaw) - dz * Math.sin(BULLETIN_BOARD.yaw);
  const forward = dx * Math.sin(BULLETIN_BOARD.yaw) + dz * Math.cos(BULLETIN_BOARD.yaw);
  return Math.abs(side) < BULLETIN_BOARD.width * 0.5 + 0.19 && Math.abs(forward) < 0.32;
}

export function canWalkAt(x: number, z: number, floor?: LodgeFloor, garageOpen = true): boolean {
  if (floor !== undefined) return canWalkInLodge(x, z, floor);
  const beyondVillage = Math.hypot(x, z + 1) > 24 && !inVillaDistrict(x, z) && villaTurnaroundEdge(x, z) > 0.32 && !inCarPark(x, z, -0.2) && !inRaceApproach(x, z);
  if ((beyondVillage && routeDistance(x, z, DRIVE_ROUTES) > 0.70 && routeDistance(x, z, WALK_ROUTES) > 0.25) || Math.hypot(x, z) < 1.23) return false;
  if (garageWall(x, z) || (!garageOpen && garageDoorway(x, z, 0.12))) return false;
  if (Math.hypot(x - RACE_GATE.x, Math.abs(z - RACE_GATE.z) - 4.28) < 0.33) return false;
  if (Math.abs(x) < 3.5 && z > -9.75 && z < -3.4) return false;
  if (withinBulletinBoard(x, z)) return false;
  if (hitsLandmark(x, z) || hitsLodge(x, z) || hitsVilla(x, z)) return false;
  const swing = MAP_RIDES.swing;
  const swingX = x - swing.x;
  const swingZ = z - swing.z;
  const swingSide = swingX * Math.cos(swing.yaw) - swingZ * Math.sin(swing.yaw);
  const swingDepth = swingX * Math.sin(swing.yaw) + swingZ * Math.cos(swing.yaw);
  if (Math.abs(Math.abs(swingSide) - 1.22) < 0.21 && Math.abs(Math.abs(swingDepth) - 0.72) < 0.22) return false;
  if (Math.abs(x - BIKE_PARKING.x) < 4.03 && Math.abs(z - BIKE_PARKING.z - 1.32) < 0.13) return false;
  const coopX = x - CHICKEN_COOP.x;
  const coopZ = z - CHICKEN_COOP.z;
  const coopSide = coopX * Math.cos(CHICKEN_COOP.yaw) - coopZ * Math.sin(CHICKEN_COOP.yaw);
  const coopDepth = coopX * Math.sin(CHICKEN_COOP.yaw) + coopZ * Math.cos(CHICKEN_COOP.yaw);
  if (Math.abs(coopSide) < 0.92 && Math.abs(coopDepth) < 0.69) return false;
  const rangeX = x - SHOOTING_RANGE.x;
  const rangeZ = z - SHOOTING_RANGE.z;
  const side = rangeX * Math.cos(SHOOTING_RANGE.yaw) - rangeZ * Math.sin(SHOOTING_RANGE.yaw);
  const forward = rangeX * Math.sin(SHOOTING_RANGE.yaw) + rangeZ * Math.cos(SHOOTING_RANGE.yaw);
  if (Math.abs(side) < 1.7 && Math.abs(forward) < 0.32) return false;
  if (!walkablePier(x, z) && (pondRadius(x, z) < 1.12 || (Math.abs(x - POND.x) < 2.1 && z > POND.z - 4.4 && z < POND.z - 2.5))) return false;

  return ALL_SEAT_TRANSFORMS.every(({ position: [sx, , sz], rotationY }) => {
    const dx = x - sx;
    const dz = z - sz;
    const forward = dx * Math.sin(rotationY) + dz * Math.cos(rotationY);
    const side = dx * Math.cos(rotationY) - dz * Math.sin(rotationY);
    return Math.abs(forward) > 0.45 || Math.abs(side) > 0.71;
  });
}

function stepInsideVilla(pose: WalkPose, location: VillaLocation, yaw: number, dx: number, dz: number, doorOpen: boolean): WalkPose {
  const villa = villaBySeat(location.seat);
  const here = villaLocal(villa, pose.x, pose.z);
  const move = (x: number, z: number): WalkPose | undefined => {
    const next = villaLocal(villa, x, z);
    if (location.level === 1 && next.z >= VILLA_DOOR.threshold && villaDoorway(villa, next.x)) {
      if (!doorOpen) return;
      return { ...pose, x, z, yaw, moving: true, villa: undefined };
    }
    const level = villaNextLevel(villa, location.level, here, next);
    if (!canWalkInVilla(villa, next, level)) return;
    return { ...pose, x, z, yaw, moving: true, villa: level === location.level ? location : { seat: villa.seat, level } };
  };
  return move(pose.x + dx, pose.z + dz) ?? (dx ? move(pose.x + dx, pose.z) : undefined) ??
    (dz ? move(pose.x, pose.z + dz) : undefined) ?? { ...pose, yaw, moving: false };
}

export function stepWalk(pose: WalkPose, yaw: number, forward: number, right: number, distance: number,
  garageOpen = true, lodgeEntryOpen = true, villaOpen: (seat: VillaSeat) => boolean = () => true): WalkPose {
  const length = Math.hypot(forward, right);
  if (!length) return { ...pose, yaw, moving: false };

  const scale = distance / Math.max(1, length);
  const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * right) * scale;
  const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * right) * scale;
  if (pose.villa) {
    return stepInsideVilla(pose, pose.villa, yaw, dx, dz, villaOpen(pose.villa.seat));
  }
  if (pose.floor === undefined && inVillaDistrict(pose.x, pose.z)) {
    for (const villa of VILLAS) {
      if (!nearVillaDoor(villa, pose.x, pose.z, 0.55) || !villaOpen(villa.seat)) continue;
      const next = villaLocal(villa, pose.x + dx, pose.z + dz);
      if (next.z < VILLA_DOOR.threshold && canWalkInVilla(villa, next, 1)) {
        return { ...pose, x: pose.x + dx, z: pose.z + dz, yaw, moving: true, villa: { seat: villa.seat, level: 1 } };
      }
    }
  }
  const next = lodgeLocal(pose.x + dx, pose.z + dz);
  const here = lodgeLocal(pose.x, pose.z);
  const outside = pose.floor === undefined;
  const atEntrance = (outside || pose.floor === 1) && Math.abs(here.z - LODGE_ENTRY.z) < 0.65;
  const beyondDoor = (depth: number) => outside ? depth < LODGE_ENTRY.z : depth >= LODGE_ENTRY.z;
  if (atEntrance && beyondDoor(next.z) && lodgeDoorway(next.x) && lodgeEntryOpen && (pose.height ?? 0) < 0.12) {
    return { ...lodgeWorld(next.x, next.z), floor: outside ? 1 : undefined, yaw, moving: true };
  }

  // Separate the two axes for wall sliding, while keeping the closed glass doors solid.
  const allowed = (x: number, z: number) => {
    if (atEntrance && lodgeDoorway(LODGE.z - z) && beyondDoor(x - LODGE.x)) return false;
    return canWalkAt(x, z, pose.floor, garageOpen);
  };
  if (allowed(pose.x + dx, pose.z + dz)) {
    return { ...pose, x: pose.x + dx, z: pose.z + dz, yaw, moving: true };
  }

  const x = allowed(pose.x + dx, pose.z) ? pose.x + dx : pose.x;
  const z = allowed(x, pose.z + dz) ? pose.z + dz : pose.z;
  return { ...pose, x, z, yaw, moving: x !== pose.x || z !== pose.z };
}

export function stepWalkFrame(pose: WalkPose, yaw: number, forward: number, right: number, delta: number, sprint: boolean,
  garageOpen: boolean, lodgeEntryOpen: boolean, villaOpen: (seat: VillaSeat) => boolean) {
  // Low frame rates still cover the same distance, with short collision checks for walls and thresholds.
  const distance = Math.min(delta, 0.15) * (sprint ? SPRINT_SPEED : WALK_SPEED);
  const count = forward || right ? Math.max(1, Math.ceil(distance / MAX_WALK_STEP)) : 1;
  let next = pose;
  for (let tick = 0; tick < count; tick += 1) {
    const step = stepWalk(next, yaw, forward, right, distance / count, garageOpen, lodgeEntryOpen, villaOpen);
    const entering = (!next.villa && step.villa) || (next.floor === undefined && step.floor === 1);
    next = step;
    if (entering || !next.moving) break;
  }
  const moving = next.x !== pose.x || next.z !== pose.z;
  return { ...next, moving, running: moving && sprint ? true as const : undefined };
}

export function isRidePosition(position: unknown): position is RidePosition {
  if (!position || typeof position !== 'object') return false;
  const { x, z, yaw } = position as Partial<RidePosition>;
  return typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z)
    && typeof yaw === 'number' && Math.abs(yaw) <= Math.PI;
}

export function isWalkPose(pose: unknown): pose is WalkPose {
  if (!isRidePosition(pose)) return false;
  const { x, z, yaw, moving, running, height, gesture, ride, floor, furniture, lift, race, horn, villa } = pose as WalkPose;
  const valid = typeof moving === 'boolean'
    && (height === undefined || (typeof height === 'number' && height >= 0 && height <= 0.9))
    && (gesture === undefined || isStandingGesture(gesture))
    && (running === undefined || (running === true && moving && !ride && !furniture && !lift));
  if (!valid) return false;
  if (horn !== undefined && (typeof horn !== 'number' || !Number.isSafeInteger(horn) || horn <= 0 || ride?.kind !== 'car')) return false;
  if (villa !== undefined) {
    if (!isVillaLocation(villa) || ride !== undefined || race !== undefined || floor !== undefined || furniture !== undefined || lift !== undefined) return false;
    const home = villaBySeat(villa.seat);
    return canWalkInVilla(home, villaLocal(home, x, z), villa.level);
  }
  if (race !== undefined) {
    const { raceRole, raceTeamId, fall } = pose as WalkPose;
    if (!isRaceId(race) || floor !== undefined || furniture !== undefined || lift !== undefined || gesture || height) return false;
    if (raceTeamId !== undefined && !isRaceId(raceTeamId)) return false;
    if (raceRole === 'navigator') {
      return ride === undefined && inRaceBounds(x, z);
    }
    if (fall !== undefined && (typeof fall !== 'number' || !Number.isFinite(fall) || fall < 0 || fall > 60)) return false;
    const validCar = ride?.kind === 'car' && isCarId(ride.id) && typeof ride.speed === 'number' &&
      ride.speed >= -RACE_SPEED.reverse && ride.speed <= RACE_SPEED.boosted * 1.1 &&
      typeof ride.steer === 'number' && Math.abs(ride.steer) <= 1;
    if (!validCar) return false;
    return fall && fall > 0 ? inRaceBounds(x, z) : !raceVehicleBlocked(x, z, yaw);
  }
  if (floor !== undefined) {
    if (!isLodgeFloor(floor) || ride !== undefined) return false;
    const room = lodgeLocal(x, z);
    if (lift !== undefined) return lift === true && furniture === undefined && !moving && !height && !gesture &&
      Math.hypot(room.x - LODGE_LIFT.x, room.z - LODGE_LIFT.cabinZ) < 0.04;
    if (furniture !== undefined) {
      const spot = isLodgeFurniture(furniture) ? lodgeFurnitureSpot(floor, furniture) : undefined;
      if (!spot || moving || height || gesture) return false;
      return Math.hypot(room.x - spot.x, room.z - spot.z) < 0.04 && Math.cos(yaw - lodgeWorldYaw(spot.yaw)) > 0.999;
    }
    return canWalkInLodge(x, z, floor);
  }
  if (furniture !== undefined || lift !== undefined) return false;
  if (ride === undefined) return canWalkAt(x, z);
  if (!ride || gesture || height) return false;
  if ((ride.kind === 'car' && isCarId(ride.id)) || (ride.kind === 'bike' && isBikeId(ride.id))) {
    const speeds = VEHICLE_SPEED[ride.kind];
    return typeof ride.speed === 'number' && ride.speed >= -speeds.reverse && ride.speed <= speeds.forward * 1.15 &&
      typeof ride.steer === 'number' && Math.abs(ride.steer) <= 1 && canDriveAt(ride.id, x, z, yaw);
  }
  return ride.kind === 'swing' && typeof ride.angle === 'number' && Math.abs(ride.angle) <= SWING.maxAngle &&
    Math.hypot(x - MAP_RIDES.swing.x, z - MAP_RIDES.swing.z) < 0.04 && Math.abs(yaw - MAP_RIDES.swing.yaw) < 0.04;
}

const bikeFootprint = [[0, 0], [-0.23, 0.34], [0.23, 0.34], [0, 1.06], [0, -1.06]] as const;
const carFootprints = Object.fromEntries(Object.entries(CAR_MODELS).map(([id, { half: [w, l] }]) => [id, [
  [0, 0], [-w, -l + 0.12], [w, -l + 0.12], [-w, l - 0.12], [w, l - 0.12], [0, l], [0, -l], [-w, 0], [w, 0],
]])) as Record<keyof typeof CAR_MODELS, number[][]>;

export function canDriveAt(id: VehicleId, x: number, z: number, yaw: number, garageOpen = true) {
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  if (!garageOpen) {
    const [halfW, halfL] = isCarId(id) ? CAR_MODELS[id].half : [0.23, 1.06];
    const dx = x - GARAGE.doorX;
    const dz = z - CAR_PARK.aisleZ;
    const c = Math.abs(cosine);
    const s = Math.abs(sine);
    const doorDepth = 0.16;
    const doorWidth = GARAGE.doorHalf;
    if (
      Math.abs(dx) < doorDepth + halfW * c + halfL * s &&
      Math.abs(dz) < doorWidth + halfW * s + halfL * c &&
      Math.abs(dx * cosine - dz * sine) < halfW + doorDepth * c + doorWidth * s &&
      Math.abs(dx * sine + dz * cosine) < halfL + doorDepth * s + doorWidth * c
    ) return false;
  }
  return (isCarId(id) ? carFootprints[id] : bikeFootprint).every(([side, front]) => {
    const px = x + side * cosine + front * sine;
    const pz = z - side * sine + front * cosine;
    return !withinLodge(px, pz, 0.28) && canWalkAt(px, pz, undefined, garageOpen) && pondRadius(px, pz) >= 1.15 && !isPierDeck(px, pz, 0.13) && !isPavilionDeck(px, pz);
  });
}

export function isVehiclePosition(id: VehicleId, position: unknown): position is RidePosition {
  return isRidePosition(position) && canDriveAt(id, position.x, position.z, position.yaw);
}

function approach(value: number, target: number, change: number) {
  return value + Math.max(-change, Math.min(change, target - value));
}

export function stepVehicle(pose: WalkPose & { ride: MovingRide }, forward: number, right: number, delta: number, garageOpen = true): WalkPose {
  const speeds = VEHICLE_SPEED[pose.ride.kind];
  const bicycle = pose.ride.kind === 'bike';
  const pace = pose.ride.kind === 'car' ? CAR_MODELS[pose.ride.id].pace : 1;
  const throttle = forward < 0 ? -speeds.reverse : forward * speeds.forward * pace;
  const braking = throttle !== 0 && pose.ride.speed * throttle < 0;
  const acceleration = braking ? 11.4 : throttle === 0 ? 4.9 : bicycle ? 4.5 : 6.2;
  const speed = approach(pose.ride.speed, throttle, acceleration * delta);
  const steer = approach(pose.ride.steer, right, 5.7 * delta);
  const angle = pose.yaw - steer * Math.sign(speed) * Math.min(Math.abs(speed) * (bicycle ? 1.12 : 0.73), bicycle ? 2.55 : 1.82) * delta;
  const yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
  const x = pose.x + Math.sin(yaw) * speed * delta;
  const z = pose.z + Math.cos(yaw) * speed * delta;
  if (!canDriveAt(pose.ride.id, x, z, yaw, garageOpen)) return { ...pose, moving: false, ride: { ...pose.ride, speed: 0, steer } };
  return { ...pose, x, z, yaw, moving: Math.abs(speed) > 0.03, ride: { ...pose.ride, speed, steer } };
}
