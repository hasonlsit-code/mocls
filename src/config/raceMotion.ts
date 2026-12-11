import { clampRace, projectRace, raceAngle, raceAt, raceDelta, RACE_LENGTH, RACE_PADS, RACE_SPEED } from './raceTrack.js';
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
}

export function newRaceMeter(): RaceMeter {
  return { mana: 0, boosting: false, charging: false, padTime: 0, lastPad: -1 };
}

export function stepRaceCar<T extends RaceMotionPose>(pose: T, forward: number, right: number, boost: boolean, dt: number, meter: RaceMeter): T {
  const current = projectRace(pose.x, pose.z);
  const rough = current.gap > current.half - 0.55;
  const bend = raceAngle(raceAt(current.distance + 10).yaw - current.yaw);
  const linedUp = Math.abs(raceAngle(pose.yaw - current.yaw)) < 0.47;
  const cleanTurn = !rough && linedUp && pose.ride.speed > 8 && Math.abs(current.side) < current.half * 0.79 &&
    Math.abs(bend) > 0.046 && Math.abs(right) > 0.16 && Math.sign(-right) === Math.sign(bend);
  meter.padTime = Math.max(0, meter.padTime - dt);
  const pad = forward > 0 && linedUp && pose.ride.speed > 6
    ? RACE_PADS.findIndex((strip) => Math.abs(raceDelta(current.distance, strip.at * RACE_LENGTH)) < 3.3 && Math.abs(strip.side - current.side) < 2.15)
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

  const target = forward < 0 ? -RACE_SPEED.reverse : forward * (rough ? 8.1 : meter.boosting ? RACE_SPEED.boosted : RACE_SPEED.forward);
  const slowing = pose.ride.speed * forward < 0 || forward === 0;
  const gain = slowing ? (forward === 0 ? 5.6 : 20) : meter.boosting ? 12 : 8.4;
  const speed = pose.ride.speed + clampRace(target - pose.ride.speed, -gain * dt, gain * dt);
  const steer = pose.ride.steer + clampRace(right - pose.ride.steer, -7.6 * dt, 7.6 * dt);
  const yaw = raceAngle(pose.yaw - steer * Math.sign(speed || forward) * Math.min(1.55, 0.36 + Math.abs(speed) * 0.19) * dt);
  const x = pose.x + Math.sin(yaw) * speed * dt;
  const z = pose.z + Math.cos(yaw) * speed * dt;
  const next = projectRace(x, z);
  if (next.gap > next.half + 0.98) {
    meter.padTime = 0;
    meter.boosting = false;
    meter.charging = false;
    return { ...pose, yaw, moving: false, ride: { ...pose.ride, speed: 0, steer } };
  }
  return { ...pose, x, z, yaw, moving: Math.abs(speed) > 0.04, ride: { ...pose.ride, speed, steer } };
}
