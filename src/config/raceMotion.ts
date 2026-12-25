import {
  clampRace,
  projectRace,
  raceAngle,
  raceAt,
  raceBoulderHit,
  raceCliffAt,
  raceDelta,
  raceMudAt,
  raceVehicleBlocked,
  RACE_LENGTH,
  RACE_PAD_LENGTH,
  RACE_PAD_WIDTH,
  RACE_PADS,
  RACE_SPEED,
} from './raceTrack.js';
import type { MovingRide } from './mapRides.js';
import type { MudSplashSource } from './rallyMud.js';

interface RaceMotionPose {
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  ride: Extract<MovingRide, { kind: 'car' }>;
  race: string;
}

export interface RivalCarRef {
  x: number;
  z: number;
  speed: number;
  distance: number;
}

export interface RaceMeter {
  mana: number;
  boosting: boolean;
  charging: boolean;
  padTime: number;
  lastPad: number;
  impact: number;
  hit: number;
  // Rally feel & hazards
  drift: number;
  drifting: boolean;
  inMud: boolean;
  mudSplashEvent: number;
  mudSplashAmount: number;
  mudSplashSource: MudSplashSource;
  mudCooldown: number;
  // Real cliff fall physics
  falling: boolean;
  fallTime: number;
  fallY: number;
  fallVy: number;
  fallVx: number;
  fallVz: number;
  fallPitch: number;
  fallRoll: number;
  falls: number;
  safeDistance: number;
  cliffDanger: 1 | -1 | 0;
  // Suspension / G-force feedback
  gRoll: number;
  gPitch: number;
  airborneY: number;
}

export function newRaceMeter(): RaceMeter {
  return {
    mana: 30,
    boosting: false,
    charging: false,
    padTime: 0,
    lastPad: -1,
    impact: 0,
    hit: 0,
    drift: 0,
    drifting: false,
    inMud: false,
    mudSplashEvent: 0,
    mudSplashAmount: 0,
    mudSplashSource: 'puddle',
    mudCooldown: 0,
    falling: false,
    fallTime: 0,
    fallY: 0,
    fallVy: 0,
    fallVx: 0,
    fallVz: 0,
    fallPitch: 0,
    fallRoll: 0,
    falls: 0,
    safeDistance: 24,
    cliffDanger: 0,
    gRoll: 0,
    gPitch: 0,
    airborneY: 0,
  };
}

function triggerSplash(meter: RaceMeter, amount: number, source: MudSplashSource, cooldown: number) {
  if (meter.mudCooldown > 0) return;
  meter.mudSplashEvent += 1;
  meter.mudSplashAmount = amount;
  meter.mudSplashSource = source;
  meter.mudCooldown = cooldown;
}

export function stepRaceCar<T extends RaceMotionPose>(
  pose: T,
  forward: number,
  right: number,
  handbrake: boolean,
  boost: boolean,
  dt: number,
  meter: RaceMeter,
  rivalCars: readonly RivalCarRef[] = []
): T {
  meter.impact = Math.max(0, meter.impact - dt * 1.9);
  meter.padTime = Math.max(0, meter.padTime - dt);
  meter.mudCooldown = Math.max(0, meter.mudCooldown - dt);

  // Active cliff plunge & auto-rescue recovery!
  if (meter.falling) {
    meter.fallTime += dt;
    meter.fallVy -= 26 * dt;
    meter.fallY += meter.fallVy * dt;
    meter.fallPitch = Math.min(1.25, meter.fallPitch + dt * 1.65);
    meter.fallRoll += dt * 1.25;
    const x = pose.x + meter.fallVx * dt;
    const z = pose.z + meter.fallVz * dt;
    meter.boosting = false;
    meter.charging = false;
    meter.drifting = false;
    meter.inMud = false;

    if (meter.fallTime >= 1.65 || meter.fallY < -34) {
      const recover = raceAt(meter.safeDistance - 16);
      meter.falling = false;
      meter.fallTime = 0;
      meter.fallY = 0;
      meter.fallVy = 0;
      meter.fallVx = 0;
      meter.fallVz = 0;
      meter.fallPitch = 0;
      meter.fallRoll = 0;
      meter.falls += 1;
      meter.drift = 0;
      meter.gRoll = 0;
      meter.gPitch = 0;
      meter.padTime = 0;
      meter.impact = 0.65;
      meter.hit += 1;
      return {
        ...pose,
        x: recover.x,
        z: recover.z,
        yaw: recover.yaw,
        moving: false,
        ride: { ...pose.ride, speed: 0, steer: 0 },
      };
    }
    return {
      ...pose,
      x,
      z,
      moving: true,
      ride: { ...pose.ride, speed: pose.ride.speed * (1 - dt * 0.4) },
    };
  }

  const current = projectRace(pose.x, pose.z);
  const currentSpeed = Math.abs(pose.ride.speed);
  const lookAhead = 22 + currentSpeed * 0.46;
  const rough = current.gap > current.half - 0.55;
  const bend = raceAngle(raceAt(current.distance + lookAhead).yaw - current.yaw);
  const linedUp = Math.abs(raceAngle(pose.yaw - current.yaw)) < 0.72;

  // Track safe distance while cleanly on asphalt
  if (current.gap < current.half - 1.4) {
    meter.safeDistance = current.distance;
  }

  // Warn driver about imminent exposed cliff side
  const leftCliff = raceCliffAt(current.distance + 28, 1);
  const rightCliff = raceCliffAt(current.distance + 28, -1);
  meter.cliffDanger = leftCliff && current.side > current.half * 0.25 ? 1 : rightCliff && current.side < -current.half * 0.25 ? -1 : 0;

  // Check mud zone underneath wheels
  const mudZone = raceMudAt(current.distance, current.side);
  meter.inMud = Boolean(mudZone);
  if (mudZone && currentSpeed > 11) {
    triggerSplash(meter, mudZone.intensity * clampRace(currentSpeed / 42, 0.5, 1.35), 'puddle', 0.48);
  }

  // Check rival roostertail mud spray ahead
  if (!mudZone && currentSpeed > 18) {
    for (const rival of rivalCars) {
      if (rival.speed < 20) continue;
      const ahead = raceDelta(current.distance, rival.distance);
      if (ahead > 5 && ahead < 32 && Math.hypot(rival.x - pose.x, rival.z - pose.z) < 34) {
        const proj = projectRace(rival.x, rival.z);
        if (Math.abs(proj.side - current.side) < 4.2) {
          triggerSplash(meter, 0.72 + (1 - ahead / 32) * 0.45, 'roostertail', 0.62);
          break;
        }
      }
    }
  }

  // Boost pad detection
  const pad = forward > 0 && linedUp && pose.ride.speed > 10
    ? RACE_PADS.findIndex((strip) =>
        Math.abs(raceDelta(current.distance, strip.at * RACE_LENGTH)) < RACE_PAD_LENGTH / 2 &&
        Math.abs(strip.side - current.side) < RACE_PAD_WIDTH / 2
      )
    : -1;
  if (pad >= 0 && pad !== meter.lastPad) {
    meter.lastPad = pad;
    meter.padTime = 1.85;
    meter.mana = Math.min(100, meter.mana + 30);
  } else if (pad === -1 && meter.lastPad >= 0) {
    const prev = RACE_PADS[meter.lastPad];
    if (Math.abs(raceDelta(current.distance, prev.at * RACE_LENGTH)) > RACE_PAD_LENGTH * 2) {
      meter.lastPad = -1;
    }
  }

  // Handbrake drift mechanic
  const wantDrift = handbrake && Math.abs(right) > 0.1 && pose.ride.speed > 14;
  meter.drifting = wantDrift;
  const targetDrift = wantDrift ? -right * 0.44 : -right * clampRace(currentSpeed / 65, 0, 1) * 0.12;
  meter.drift += clampRace(targetDrift - meter.drift, -3.2 * dt, 3.2 * dt);

  if (wantDrift && rough && currentSpeed > 18) {
    triggerSplash(meter, 0.42, 'drift', 0.65);
  } else if (wantDrift && currentSpeed > 26 && Math.random() < dt * 2.5) {
    triggerSplash(meter, 0.25, 'drift', 0.9);
  }

  const cleanTurn = !rough && linedUp && pose.ride.speed > 18 && Math.abs(bend) > 0.1 && Math.abs(right) > 0.15 && Math.sign(-right) === Math.sign(bend);
  const manual = boost && forward > 0 && (meter.boosting && meter.padTime === 0 ? meter.mana > 0.2 : meter.mana >= 18);
  meter.boosting = (manual || meter.padTime > 0) && forward > 0;
  meter.charging = (cleanTurn || wantDrift) && !manual;
  const chargeRate = wantDrift ? 38 : cleanTurn ? 20 + Math.min(14, Math.abs(bend) * 32) : 4.5;
  meter.mana = clampRace(meter.mana + (manual ? -28 : chargeRate) * dt, 0, 100);

  // High-speed punchy rally acceleration & grip curve
  const mudFactor = meter.inMud && !meter.boosting ? 0.72 : meter.inMud ? 0.88 : 1;
  const roughFactor = rough && !meter.boosting ? 0.68 : 1;
  const top = (meter.boosting ? RACE_SPEED.boosted : RACE_SPEED.forward) * mudFactor * roughFactor;
  const gripSpeed = wantDrift ? Math.max(28, top * 0.88) : Math.sqrt(36 * lookAhead / Math.max(0.055, Math.abs(bend)));
  const target = forward < 0 ? -RACE_SPEED.reverse : forward * Math.min(top, Math.max(24, gripSpeed));

  const slowing = pose.ride.speed * forward < 0 || forward === 0 || pose.ride.speed > target;
  const lowEndTorque = 1 + (1 - clampRace(currentSpeed / 36, 0, 1)) * 0.65;
  const gain = slowing
    ? (forward === 0 ? 11 : pose.ride.speed * forward < 0 ? 44 : wantDrift ? 18 : 22)
    : (meter.boosting ? 32 : 21.5) * lowEndTorque;

  const speed = pose.ride.speed + clampRace(target - pose.ride.speed, -gain * dt, gain * dt);
  const steer = pose.ride.steer + clampRace(right - pose.ride.steer, -8.5 * dt, 8.5 * dt);

  // Suspension G-force visual feedback
  const accel = (speed - pose.ride.speed) / Math.max(0.008, dt);
  meter.gPitch += clampRace(clampRace(-accel * 0.0022, -0.055, 0.055) - meter.gPitch, -0.35 * dt, 0.35 * dt);
  meter.gRoll += clampRace(clampRace(steer * clampRace(currentSpeed / 40, 0, 1) * 0.095, -0.1, 0.1) - meter.gRoll, -0.6 * dt, 0.6 * dt);
  // Subtle micro-hop at crest / mud bumps
  meter.airborneY = meter.inMud ? Math.sin(current.distance * 0.9) * 0.045 : 0;

  const baseTurn = Math.min(0.68 + Math.abs(speed) * 0.068, 2.35 / (1 + Math.abs(speed) * 0.014));
  const turnMult = wantDrift ? 1.48 : 1.0;
  const turn = -steer * Math.sign(speed || forward) * baseTurn * turnMult * dt;
  const heading = pose.yaw + turn / 2;
  const travel = speed * dt;
  const dx = Math.sin(heading) * travel;
  const dz = Math.cos(heading) * travel;

  const steps = Math.max(1, Math.ceil((Math.abs(travel) + Math.abs(turn) * 2.4) / 0.62));
  let x = pose.x;
  let z = pose.z;
  let yaw = pose.yaw;

  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const nextX = pose.x + dx * t;
    const nextZ = pose.z + dz * t;
    const nextYaw = raceAngle(pose.yaw + turn * t);
    const nextProj = projectRace(nextX, nextZ);

    // Check if the car drove off an open cliff edge!
    const cliff = raceCliffAt(nextProj.distance, nextProj.side);
    if (cliff && nextProj.gap > nextProj.half + 0.95) {
      meter.falling = true;
      meter.fallTime = 0;
      meter.fallY = 0;
      meter.fallVy = 2.8;
      meter.fallVx = Math.sin(nextYaw) * Math.max(10, Math.abs(speed) * 0.72);
      meter.fallVz = Math.cos(nextYaw) * Math.max(10, Math.abs(speed) * 0.72);
      meter.fallPitch = 0.08;
      meter.fallRoll = Math.sign(nextProj.side || 1) * 0.14;
      meter.boosting = false;
      meter.padTime = 0;
      meter.impact = 0.9;
      meter.hit += 1;
      return { ...pose, x: nextX, z: nextZ, yaw: nextYaw, moving: true, ride: { ...pose.ride, speed, steer } };
    }

    // Boulder hard impact
    if (raceBoulderHit(nextX, nextZ, nextYaw)) {
      if (Math.abs(speed) > 6) {
        meter.impact = Math.min(1, Math.abs(speed) / 36);
        meter.hit += 1;
      }
      meter.padTime = 0;
      meter.boosting = false;
      return { ...pose, x, z, yaw, moving: false, ride: { ...pose.ride, speed: -speed * 0.2, steer } };
    }

    // Guardrail / mountain wall: glancing scrape keeps momentum (58%) and aligns smoothly along tangent!
    if (raceVehicleBlocked(nextX, nextZ, nextYaw, nextProj)) {
      if (Math.abs(speed) > 7) {
        meter.impact = Math.min(0.85, Math.abs(speed) / 48);
        meter.hit += 1;
      }
      meter.padTime = 0;
      meter.boosting = false;
      const alignedYaw = raceAngle(nextYaw + raceAngle(nextProj.yaw - nextYaw) * 0.45);
      const slideSpeed = speed * 0.58;
      return { ...pose, x, z, yaw: alignedYaw, moving: Math.abs(slideSpeed) > 0.1, ride: { ...pose.ride, speed: slideSpeed, steer } };
    }

    x = nextX;
    z = nextZ;
    yaw = nextYaw;
  }

  return { ...pose, x, z, yaw, moving: Math.abs(speed) > 0.04, ride: { ...pose.ride, speed, steer } };
}
