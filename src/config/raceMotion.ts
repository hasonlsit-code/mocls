import { clampRace, projectRace, raceAngle, raceAt, raceDelta, raceVehicleBlocked, RACE_LENGTH, RACE_PAD_LENGTH, RACE_PAD_WIDTH, RACE_PADS, RACE_SPEED } from './raceTrack.js';
import type { MovingRide } from './mapRides.js';

interface RaceMotionPose {
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  ride: Extract<MovingRide, { kind: 'car' }>;
  race: string;
}

export interface RaceMeter {
  mana: number;
  boosting: boolean;
  charging: boolean;
  padTime: number;
  lastPad: number;
  impact: number;
  hit: number;
}

export function newRaceMeter(): RaceMeter {
  return { mana: 0, boosting: false, charging: false, padTime: 0, lastPad: -1, impact: 0, hit: 0 };
}

export function stepRaceCar<T extends RaceMotionPose>(pose: T, forward: number, right: number, boost: boolean, dt: number, meter: RaceMeter): T {
  const current = projectRace(pose.x, pose.z);
  const currentSpeed = Math.abs(pose.ride.speed);
  const lookAhead = 16 + currentSpeed * 0.49;
  const rough = current.gap > current.half - 0.55;
  const bend = raceAngle(raceAt(current.distance + lookAhead).yaw - current.yaw);
  const linedUp = Math.abs(raceAngle(pose.yaw - current.yaw)) < 0.47;
  const cleanTurn = !rough && linedUp && pose.ride.speed > 16 && Math.abs(current.side) < current.half * 0.79 &&
    Math.abs(bend) > 0.085 && Math.abs(right) > 0.16 && Math.sign(-right) === Math.sign(bend);
  meter.impact = Math.max(0, meter.impact - dt * 1.95);
  meter.padTime = Math.max(0, meter.padTime - dt);
  const pad = forward > 0 && linedUp && pose.ride.speed > 10
    ? RACE_PADS.findIndex((strip) => Math.abs(raceDelta(current.distance, strip.at * RACE_LENGTH)) < RACE_PAD_LENGTH / 2 && Math.abs(strip.side - current.side) < RACE_PAD_WIDTH / 2)
    : -1;
  if (pad >= 0 && pad !== meter.lastPad) {
    meter.lastPad = pad;
    meter.padTime = 1.55;
    meter.mana = Math.min(100, meter.mana + 24);
  }
  const manual = boost && forward > 0 && !rough && (meter.boosting && meter.padTime === 0 ? meter.mana > 0.15 : meter.mana >= 22);
  meter.boosting = (manual || meter.padTime > 0) && forward > 0 && !rough;
  meter.charging = cleanTurn && !manual;
  meter.mana = clampRace(meter.mana + (manual ? -32 : cleanTurn ? 15 + Math.min(10, Math.abs(bend) * 30) : 0) * dt, 0, 100);

  const gripSpeed = Math.sqrt(26 * lookAhead / Math.max(0.02, Math.abs(bend)));
  const top = meter.boosting ? RACE_SPEED.boosted : RACE_SPEED.forward;
  const target = forward < 0 ? -RACE_SPEED.reverse : forward * Math.min(top, rough ? 15 : Math.max(19, gripSpeed));
  const slowing = pose.ride.speed * forward < 0 || forward === 0 || pose.ride.speed > target;
  const gain = slowing ? (forward === 0 ? 8 : pose.ride.speed * forward < 0 ? 31 : 15) : meter.boosting ? 19 : 12.2;
  const speed = pose.ride.speed + clampRace(target - pose.ride.speed, -gain * dt, gain * dt);
  const steer = pose.ride.steer + clampRace(right - pose.ride.steer, -7.4 * dt, 7.4 * dt);
  const turnRate = Math.min(0.55 + Math.abs(speed) * 0.095, 2.0 / (1 + Math.abs(speed) * 0.025));
  const turn = -steer * Math.sign(speed || forward) * turnRate * dt;
  const heading = pose.yaw + turn / 2;
  const travel = speed * dt;
  const dx = Math.sin(heading) * travel;
  const dz = Math.cos(heading) * travel;
  const steps = Math.max(1, Math.ceil((Math.abs(travel) + Math.abs(turn) * 2.2) / 0.56));
  let x = pose.x;
  let z = pose.z;
  let yaw = pose.yaw;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const nextX = pose.x + dx * t;
    const nextZ = pose.z + dz * t;
    const nextYaw = raceAngle(pose.yaw + turn * t);
    if (raceVehicleBlocked(nextX, nextZ, nextYaw)) {
      if (Math.abs(speed) > 5.5) {
        meter.impact = Math.min(1, Math.abs(speed) / 34);
        meter.hit += 1;
      }
      meter.padTime = 0;
      meter.boosting = false;
      meter.charging = false;
      if (!raceVehicleBlocked(x, z, nextYaw)) yaw = nextYaw;
      return { ...pose, x, z, yaw, moving: false, ride: { ...pose.ride, speed: 0, steer } };
    }
    x = nextX;
    z = nextZ;
    yaw = nextYaw;
  }
  return { ...pose, x, z, yaw, moving: Math.abs(speed) > 0.04, ride: { ...pose.ride, speed, steer } };
}
