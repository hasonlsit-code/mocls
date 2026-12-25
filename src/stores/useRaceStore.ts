import { create } from 'zustand';
import { newRaceMeter, stepRaceCar, type RivalCarRef } from '../config/raceMotion';
import {
  atRaceGate,
  projectRace,
  raceAt,
  raceDelta,
  RACE_COURSE_VERSION,
  RACE_LAPS,
  RACE_LENGTH,
  RACE_TOTAL,
} from '../config/raceTrack';
import {
  addMudSplash,
  createMudState,
  stepMud,
  triggerDriverWiper,
  triggerNavigatorWash,
  WASHER_COOLDOWN_MS,
  WIPER_COOLDOWN_MS,
  type MudState,
} from '../config/rallyMud';
import type { MovingRide } from '../config/mapRides';
import type { WalkPose } from '../config/world';
import {
  readRallySync,
  type RaceInput,
  type RaceTeam,
  type RaceView,
  type RallyCalloutKind,
  type RallyRole,
  type RallySyncMessage,
  type RallyTelemetry,
} from '../types/raceGame';
import { useAuthStore } from './useAuthStore';
import { useUIStore } from './useUIStore';
import { setVoiceCarPartner, joinSharedVoice, useVoiceStore } from './useVoiceStore';
import { getRaceEntry, returnFromRace, setRaceGrid, stopAtRaceGate, useWalkStore, walkFrame } from './useWalkStore';

type ActiveCar = WalkPose & { race: string; ride: Extract<MovingRide, { kind: 'car' }> };

export interface ActiveCalloutBanner {
  callout: RallyCalloutKind;
  until: number;
  nonce: number;
}

export interface RaceHudState {
  role: RallyRole | null;
  speed: number;
  mana: number;
  boosting: boolean;
  charging: boolean;
  drifting: boolean;
  inMud: boolean;
  mud: number;
  wiperCooldown: number;
  washerCooldown: number;
  distance: number;
  falls: number;
  falling: boolean;
  cliffDanger: 1 | -1 | 0;
  startsIn: number;
  elapsed: number;
  impact: number;
  callout: ActiveCalloutBanner | null;
  washedAt: number;
}

const emptyHud: RaceHudState = {
  role: null,
  speed: 0,
  mana: 0,
  boosting: false,
  charging: false,
  drifting: false,
  inMud: false,
  mud: 0,
  wiperCooldown: 0,
  washerCooldown: 0,
  distance: 0,
  falls: 0,
  falling: false,
  cliffDanger: 0,
  startsIn: 0,
  elapsed: 0,
  impact: 0,
  callout: null,
  washedAt: 0,
};

interface RaceState {
  open: boolean;
  busy: boolean;
  view: RaceView | null;
  error: string;
  role: RallyRole | null;
  teamId: string | null;
  partnerId: string | null;
  hud: RaceHudState;
}

export const useRaceStore = create<RaceState>(() => ({
  open: false,
  busy: false,
  view: null,
  error: '',
  role: null,
  teamId: null,
  partnerId: null,
  hud: emptyHud,
}));

let epoch = 0;
let pending = false;
let dismissed: string | null = null;
let registered: string | null = null;
let syncSender: ((message: RallySyncMessage) => void) | null = null;
let calloutNonce = 0;
let washNonce = 0;

/** Live sound effect pulse counters read by useVehicleAudio. */
export const rallySfx = {
  mudSplat: 0,
  mudIntensity: 0,
  wiper: 0,
  washer: 0,
  cliffFall: 0,
  radioBeep: 0,
};

/** Live mutable mud state for 60fps Canvas rendering without React re-renders. */
export const rallyMud: MudState = createMudState();

/** Latest high-frequency telemetry from every car (keyed by teamId). */
export const rallyTelemetries = new Map<string, RallyTelemetry & { receivedAt: number }>();

/** Navigator's smoothed 60fps render pose for their own team's car. */
export const navigatorSmoothCar = {
  valid: false,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  drift: 0,
  speed: 0,
  steer: 0,
  boosting: false,
  inMud: false,
  falling: false,
  fallDepth: 0,
  mud: 0,
  distance: 0,
  falls: 0,
};

let active: {
  id: string;
  teamId: string;
  role: RallyRole;
  starts: number;
  stopped: boolean;
  lastHud: number;
  lastSync: number;
  lastDistance: number;
  distance: number;
  resetAt: number;
  lastSplashSeen: number;
  lastWashSeen: number;
  wasFalling: boolean;
  meter: ReturnType<typeof newRaceMeter>;
} | null = null;

export const raceTouch = { boost: false, drift: false };
export const raceFeedback = () => active?.meter;
export const isRaceActive = () => Boolean(active && !active.stopped);

export function setRallySyncSender(sender: ((message: RallySyncMessage) => void) | null) {
  syncSender = sender;
}

function resetMudInPlace() {
  const fresh = createMudState();
  Object.assign(rallyMud, fresh);
}

function findMyTeam(room: RaceView['room'], memberId?: string): { team: RaceTeam; role: RallyRole } | null {
  if (!room || !memberId) return null;
  for (const team of room.teams) {
    if (team.driverId === memberId && !team.left) return { team, role: 'driver' };
    if (team.navigatorId === memberId && !team.navigatorLeft && !team.left) return { team, role: 'navigator' };
  }
  return null;
}

export function getTeamTelemetry(teamId?: string | null) {
  if (!teamId) return undefined;
  return rallyTelemetries.get(teamId);
}

function syncVoicePartner(partnerId: string | null) {
  const prev = useRaceStore.getState().partnerId;
  if (partnerId && partnerId !== prev) {
    setVoiceCarPartner(partnerId, true);
    if (!useVoiceStore.getState().voice) joinSharedVoice();
  } else if (!partnerId && prev) {
    setVoiceCarPartner(null);
  }
}

export function receiveRallySync(fromMemberId: string, raw: unknown) {
  const msg = readRallySync(raw);
  if (!msg || !active || msg.raceId !== active.id) return;
  const senderTeam = useRaceStore.getState().view?.room?.teams.find((t) => t.teamId === msg.teamId);
  if (!senderTeam) return;
  const now = performance.now();

  if (msg.kind === 'telemetry') {
    if (senderTeam.driverId !== fromMemberId) return;
    const prev = rallyTelemetries.get(msg.teamId);
    rallyTelemetries.set(msg.teamId, { ...msg, receivedAt: now });
    if (msg.teamId === active.teamId && active.role === 'navigator') {
      if (msg.mudPulse !== undefined && msg.mudPulse > 0 && msg.mudPulse !== (prev?.mudPulse ?? 0)) {
        addMudSplash(rallyMud, msg.mudAmount ?? 0.65, msg.mudSource ?? 'puddle', now);
        rallySfx.mudSplat += 1;
        rallySfx.mudIntensity = msg.mudAmount ?? 0.65;
      }
      if (msg.wiperAt !== undefined && msg.wiperAt > 0 && msg.wiperAt !== (prev?.wiperAt ?? 0)) {
        rallyMud.wiperAt = now;
        rallySfx.wiper += 1;
      }
      if (msg.falling && !prev?.falling) {
        rallySfx.cliffFall += 1;
      }
    }
    return;
  }

  if (msg.teamId !== active.teamId) return;
  if (senderTeam.navigatorId !== fromMemberId) return;

  if (msg.kind === 'callout' && active.role === 'driver') {
    const banner: ActiveCalloutBanner = { callout: msg.callout, until: now + 2400, nonce: ++calloutNonce };
    rallySfx.radioBeep += 1;
    useRaceStore.setState((state) => ({ hud: { ...state.hud, callout: banner } }));
    return;
  }

  if (msg.kind === 'wash' && active.role === 'driver') {
    if (triggerNavigatorWash(rallyMud, now)) {
      rallySfx.washer += 1;
      washNonce += 1;
      useRaceStore.setState((state) => ({ hud: { ...state.hud, washedAt: now, mud: rallyMud.coverage } }));
    }
  }
}

export function triggerWiper() {
  if (!active || active.stopped || active.role !== 'driver') return false;
  const now = performance.now();
  if (now < active.starts) return false;
  const ok = triggerDriverWiper(rallyMud, now);
  if (ok) {
    rallySfx.wiper += 1;
    useRaceStore.setState((state) => ({
      hud: { ...state.hud, wiperCooldown: WIPER_COOLDOWN_MS, mud: rallyMud.coverage },
    }));
  }
  return ok;
}

export function sendRallyCallout(callout: RallyCalloutKind) {
  if (!active || active.stopped || active.role !== 'navigator') return false;
  const now = performance.now();
  const msg: RallySyncMessage = { kind: 'callout', raceId: active.id, teamId: active.teamId, callout, at: Date.now() };
  syncSender?.(msg);
  rallySfx.radioBeep += 1;
  useRaceStore.setState((state) => ({
    hud: { ...state.hud, callout: { callout, until: now + 1500, nonce: ++calloutNonce } },
  }));
  return true;
}

export function sendWasherAssist() {
  if (!active || active.stopped || active.role !== 'navigator') return false;
  const now = performance.now();
  if (!triggerNavigatorWash(rallyMud, now)) return false;
  rallySfx.washer += 1;
  syncSender?.({ kind: 'wash', raceId: active.id, teamId: active.teamId, at: Date.now() });
  useRaceStore.setState((state) => ({
    hud: { ...state.hud, washerCooldown: WASHER_COOLDOWN_MS, washedAt: now },
  }));
  return true;
}

function receiveRace(view: RaceView, latency: number) {
  const room = view.room;
  const memberId = useAuthStore.getState().currentMember?.id;
  const membership = findMyTeam(room, memberId);

  if (!room || !membership || dismissed === room.id) {
    registered = null;
    walkFrame.raceWaiting = false;
    syncVoicePartner(null);
    if (active) {
      const driverAbandoned = Boolean(
        active.role === 'navigator' &&
        room?.id === active.id &&
        room.teams.some((t) => t.teamId === active!.teamId && t.left)
      );
      returnFromRace();
      active = null;
      resetMudInPlace();
      rallyTelemetries.clear();
      navigatorSmoothCar.valid = false;
      if (driverAbandoned) useUIStore.getState().showToast('Tài xế đã rời chặng đua.');
    }
    useRaceStore.setState({ view, error: '', role: null, teamId: null, partnerId: null });
    return;
  }

  const { team, role } = membership;
  const partnerId = role === 'driver' ? team.navigatorId : team.driverId;
  syncVoicePartner(partnerId);
  useRaceStore.setState({ view, error: '', role, teamId: team.teamId, partnerId });

  const pose = walkFrame.pose;
  registered = room.id;
  walkFrame.raceWaiting = room.phase === 'waiting' && (role === 'navigator' || (pose?.ride?.kind === 'car' && pose.ride.id === team.carId));

  const readyToGrid =
    room.phase === 'running' &&
    room.startsAt !== undefined &&
    team.finishMs === undefined &&
    active?.id !== room.id &&
    (role === 'navigator' || (pose?.ride?.kind === 'car' && pose.ride.id === team.carId));

  if (readyToGrid && setRaceGrid(room.id, team.slot, role, team.teamId)) {
    const grid = walkFrame.pose!;
    resetMudInPlace();
    rallyTelemetries.clear();
    navigatorSmoothCar.valid = false;
    active = {
      id: room.id,
      teamId: team.teamId,
      role,
      starts: performance.now() + room.startsAt! - view.serverNow - latency / 2,
      stopped: false,
      lastHud: 0,
      lastSync: 0,
      lastDistance: projectRace(grid.x, grid.z).distance,
      distance: 0,
      resetAt: 0,
      lastSplashSeen: 0,
      lastWashSeen: washNonce,
      wasFalling: false,
      meter: newRaceMeter(),
    };
    active.meter.safeDistance = active.lastDistance;
    raceTouch.boost = false;
    raceTouch.drift = false;
    useRaceStore.setState({
      open: false,
      hud: { ...emptyHud, role, startsIn: Math.max(0, active.starts - performance.now()) },
    });
  }

  if (active?.id === room.id && !active.stopped && (team.finishMs !== undefined || room.phase === 'finished')) {
    active.stopped = true;
    raceTouch.boost = false;
    raceTouch.drift = false;
    useRaceStore.setState({ open: true });
  }
}

async function queryRace(input: RaceInput, showError = false) {
  const { sessionToken, mode } = useAuthStore.getState();
  if (!sessionToken || mode === 'static_demo' || (pending && !showError)) return;
  const revision = ++epoch;
  const start = performance.now();
  pending = true;
  try {
    const response = await fetch(mode === 'local_demo' ? '/api/local-campfire/race' : '/api/campfire-race', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
      body: JSON.stringify({ ...input, course: RACE_COURSE_VERSION }),
      signal: AbortSignal.timeout(7000),
      keepalive: input.action === 'leave',
    });
    const data = await response.json();
    if (revision !== epoch || sessionToken !== useAuthStore.getState().sessionToken) return;
    if (!response.ok) {
      if (showError || !useRaceStore.getState().view) {
        useRaceStore.setState({ error: data?.error ?? 'Chưa kết nối được trường đua.' });
      }
      return;
    }
    receiveRace(data as RaceView, performance.now() - start);
  } catch {
    if (revision === epoch && (showError || !useRaceStore.getState().view)) {
      useRaceStore.setState({ error: 'Chưa kết nối được trường đua. Hãy thử lại.' });
    }
  } finally {
    if (revision === epoch) pending = false;
  }
}

export function openRacePanel() {
  stopAtRaceGate();
  useRaceStore.setState({ open: true, error: '' });
  void queryRace({ action: 'view' });
}

export function closeRacePanel() {
  useRaceStore.setState({ open: false });
}

export function interactWithRace() {
  const pose = walkFrame.pose;
  if (!pose || pose.race) return false;
  if (!walkFrame.raceWaiting && (pose.floor !== undefined || !atRaceGate(pose.x, pose.z))) return false;
  openRacePanel();
  return true;
}

export async function sendRaceAction(action: 'create' | 'join_driver' | 'join_navigator' | 'start' | 'leave', teamId?: string) {
  const state = useRaceStore.getState();
  if (state.busy) return;
  let input: RaceInput;

  if (action === 'create' || action === 'join_driver') {
    const placement = getRaceEntry();
    if (!placement) {
      useRaceStore.setState({ error: 'Lái ô tô từ bãi xe tới cổng Đèo Mây để đăng ký ghế Tài xế.' });
      return;
    }
    input = { ...placement, action };
  } else if (action === 'join_navigator') {
    const pose = walkFrame.pose;
    if (!pose || pose.floor !== undefined || !atRaceGate(pose.x, pose.z) || !teamId) {
      useRaceStore.setState({ error: 'Tới cổng Đèo Mây để lên ghế Hoa tiêu.' });
      return;
    }
    input = { action: 'join_navigator', teamId, x: pose.x, z: pose.z };
  } else {
    const id = active?.id ?? state.view?.room?.id;
    if (!id) return;
    input = { action, raceId: id };
    if (action === 'leave') {
      dismissed = id;
      registered = null;
      active = null;
      raceTouch.boost = false;
      raceTouch.drift = false;
      resetMudInPlace();
      rallyTelemetries.clear();
      navigatorSmoothCar.valid = false;
      syncVoicePartner(null);
      returnFromRace();
      closeRacePanel();
    }
  }

  useRaceStore.setState({ busy: true, error: '' });
  try {
    if (action === 'create' || action === 'join_driver' || action === 'join_navigator') dismissed = null;
    await queryRace(input, true);
  } finally {
    useRaceStore.setState({ busy: false });
  }
}

export function watchRace() {
  void queryRace({ action: 'view' });
  const timer = window.setInterval(() => {
    const pose = walkFrame.pose;
    const role = active?.role ?? useRaceStore.getState().role;
    if (registered && role === 'driver' && pose?.ride?.kind !== 'car') {
      const raceId = registered;
      registered = null;
      dismissed = raceId;
      active = null;
      walkFrame.raceWaiting = false;
      syncVoicePartner(null);
      void queryRace({ action: 'leave', raceId }, true);
      return;
    }
    if (pose?.race && active && active.role === 'driver' && !active.stopped && performance.now() >= active.starts) {
      void queryRace({
        action: 'progress',
        raceId: pose.race,
        x: pose.x,
        z: pose.z,
        falls: active.meter.falls,
        falling: active.meter.falling,
      });
    } else if (useRaceStore.getState().open || registered || pose?.race || (pose && pose.floor === undefined && atRaceGate(pose.x, pose.z))) {
      void queryRace({ action: 'view' });
    }
  }, 1100);
  const onHide = () => {
    if (registered) void queryRace({ action: 'leave', raceId: registered }, true);
  };
  window.addEventListener('pagehide', onHide);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener('pagehide', onHide);
    epoch += 1;
    pending = false;
    registered = null;
    dismissed = null;
    active = null;
    raceTouch.boost = false;
    raceTouch.drift = false;
    resetMudInPlace();
    rallyTelemetries.clear();
    navigatorSmoothCar.valid = false;
    syncVoicePartner(null);
    returnFromRace();
    useRaceStore.setState({ view: null, open: false, error: '', busy: false, role: null, teamId: null, partnerId: null, hud: emptyHud });
  };
}

export function raceStep(pose: ActiveCar, forward: number, right: number, handbrake: boolean, boost: boolean, delta: number): ActiveCar {
  if (!active || active.id !== pose.race || active.role !== 'driver') return pose;
  const now = performance.now();
  const ready = now >= active.starts && !active.stopped;
  const meter = active.meter;

  // Gather rival car positions for roostertail mud sprays
  const rivals: RivalCarRef[] = [];
  for (const [tid, tel] of rallyTelemetries) {
    if (tid === active.teamId || now - tel.receivedAt > 2500) continue;
    rivals.push({ x: tel.x, z: tel.z, speed: tel.speed, distance: tel.distance });
  }

  const next = ready
    ? stepRaceCar(pose, forward, right, handbrake || raceTouch.drift, boost || raceTouch.boost, delta, meter, rivals)
    : { ...pose, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } };

  // Handle mud splash events from puddles / rival roostertails / shoulder drift
  if (ready && meter.mudSplashEvent !== active.lastSplashSeen) {
    active.lastSplashSeen = meter.mudSplashEvent;
    addMudSplash(rallyMud, meter.mudSplashAmount, meter.mudSplashSource, now);
    rallySfx.mudSplat += 1;
    rallySfx.mudIntensity = meter.mudSplashAmount;
  }
  if (ready && meter.falling && !active.wasFalling) {
    rallySfx.cliffFall += 1;
  }
  active.wasFalling = meter.falling;

  if (ready) {
    stepMud(rallyMud, delta, next.ride.speed);
  }

  // Track forward distance (ignore crazy jumps while tumbling off a cliff)
  if (ready && next.moving && !meter.falling) {
    const distance = projectRace(next.x, next.z).distance;
    const change = raceDelta(active.lastDistance, distance);
    if (Math.abs(change) < 42) active.distance += change;
    active.lastDistance = distance;
  }

  const fallDepth = meter.falling ? Math.max(0, -meter.fallY) : 0;
  const finalPose: ActiveCar = {
    ...next,
    fall: fallDepth > 0.05 ? Math.min(58, fallDepth) : undefined,
  };

  // High-frequency 25 Hz telemetry broadcast for Navigator & rival cars
  if (now - active.lastSync >= 40) {
    active.lastSync = now;
    const proj = projectRace(finalPose.x, finalPose.z);
    const groundY = proj.y + (meter.falling ? meter.fallY : meter.airborneY);
    const tel: RallyTelemetry = {
      kind: 'telemetry',
      raceId: active.id,
      teamId: active.teamId,
      x: finalPose.x,
      z: finalPose.z,
      y: groundY,
      yaw: finalPose.yaw,
      pitch: meter.falling ? meter.fallPitch : meter.gPitch,
      roll: meter.falling ? meter.fallRoll : meter.gRoll,
      speed: finalPose.ride.speed,
      steer: finalPose.ride.steer,
      drift: meter.drift,
      boosting: ready && meter.boosting,
      charging: ready && meter.charging,
      inMud: ready && meter.inMud,
      mud: Math.round(rallyMud.coverage),
      mudPulse: meter.mudSplashEvent,
      mudAmount: meter.mudSplashAmount,
      mudSource: meter.mudSplashSource,
      wiperAt: rallyMud.wiperAt || undefined,
      falling: meter.falling,
      fallDepth,
      distance: Math.max(0, active.distance),
      falls: meter.falls,
      at: Date.now(),
    };
    rallyTelemetries.set(active.teamId, { ...tel, receivedAt: now });
    syncSender?.(tel);
  }

  if (now - active.lastHud >= 75) {
    active.lastHud = now;
    const previous = useRaceStore.getState().hud;
    const callout = previous.callout && previous.callout.until > now ? previous.callout : null;
    useRaceStore.setState({
      hud: {
        role: 'driver',
        speed: finalPose.ride.speed,
        mana: meter.mana,
        boosting: ready && meter.boosting,
        charging: ready && meter.charging,
        drifting: ready && meter.drifting,
        inMud: ready && meter.inMud,
        mud: Math.round(rallyMud.coverage),
        wiperCooldown: Math.max(0, rallyMud.wiperCooldownUntil - now),
        washerCooldown: 0,
        distance: Math.min(RACE_TOTAL, Math.max(0, active.distance)),
        falls: meter.falls,
        falling: meter.falling,
        cliffDanger: meter.cliffDanger,
        startsIn: Math.max(0, active.starts - now),
        elapsed: active.stopped ? previous.elapsed : Math.max(0, now - active.starts),
        impact: ready ? meter.impact : 0,
        callout,
        washedAt: previous.washedAt,
      },
    });
  }
  return finalPose;
}

/** Called each animation frame on the Navigator's client to smoothly track their Driver's car. */
export function stepNavigatorFrame(delta: number) {
  if (!active || active.role !== 'navigator') return;
  const now = performance.now();
  const tel = rallyTelemetries.get(active.teamId);
  if (tel) {
    const k = 1 - Math.exp(-18 * Math.min(delta, 0.05));
    if (!navigatorSmoothCar.valid || Math.hypot(tel.x - navigatorSmoothCar.x, tel.z - navigatorSmoothCar.z) > 35) {
      navigatorSmoothCar.x = tel.x;
      navigatorSmoothCar.y = tel.y;
      navigatorSmoothCar.z = tel.z;
      navigatorSmoothCar.yaw = tel.yaw;
      navigatorSmoothCar.valid = true;
    } else {
      navigatorSmoothCar.x += (tel.x - navigatorSmoothCar.x) * k;
      navigatorSmoothCar.y += (tel.y - navigatorSmoothCar.y) * k;
      navigatorSmoothCar.z += (tel.z - navigatorSmoothCar.z) * k;
      const dyaw = Math.atan2(Math.sin(tel.yaw - navigatorSmoothCar.yaw), Math.cos(tel.yaw - navigatorSmoothCar.yaw));
      navigatorSmoothCar.yaw += dyaw * k;
    }
    navigatorSmoothCar.pitch += (tel.pitch - navigatorSmoothCar.pitch) * k;
    navigatorSmoothCar.roll += (tel.roll - navigatorSmoothCar.roll) * k;
    navigatorSmoothCar.drift += (tel.drift - navigatorSmoothCar.drift) * k;
    navigatorSmoothCar.speed = tel.speed;
    navigatorSmoothCar.steer = tel.steer;
    navigatorSmoothCar.boosting = tel.boosting;
    navigatorSmoothCar.inMud = tel.inMud;
    navigatorSmoothCar.falling = tel.falling;
    navigatorSmoothCar.fallDepth = tel.fallDepth;
    navigatorSmoothCar.mud = tel.mud;
    navigatorSmoothCar.distance = tel.distance;
    navigatorSmoothCar.falls = tel.falls;
  }

  stepMud(rallyMud, delta, navigatorSmoothCar.speed);

  if (now - active.lastHud >= 85) {
    active.lastHud = now;
    const previous = useRaceStore.getState().hud;
    const callout = previous.callout && previous.callout.until > now ? previous.callout : null;
    useRaceStore.setState({
      hud: {
        role: 'navigator',
        speed: navigatorSmoothCar.speed,
        mana: 0,
        boosting: navigatorSmoothCar.boosting,
        charging: false,
        drifting: Math.abs(navigatorSmoothCar.drift) > 0.16,
        inMud: navigatorSmoothCar.inMud,
        mud: navigatorSmoothCar.mud,
        wiperCooldown: 0,
        washerCooldown: Math.max(0, rallyMud.washerCooldownUntil - now),
        distance: Math.min(RACE_TOTAL, Math.max(0, navigatorSmoothCar.distance)),
        falls: navigatorSmoothCar.falls,
        falling: navigatorSmoothCar.falling,
        cliffDanger: 0,
        startsIn: Math.max(0, active.starts - now),
        elapsed: active.stopped ? previous.elapsed : Math.max(0, now - active.starts),
        impact: 0,
        callout,
        washedAt: previous.washedAt,
      },
    });
  }
}

export function resetRaceCar() {
  const pose = walkFrame.pose;
  if (!pose?.race || pose.ride?.kind !== 'car' || !active || active.role !== 'driver' || active.stopped) return;
  const now = performance.now();
  if (now < active.starts || now < active.resetAt) return;
  const projection = projectRace(pose.x, pose.z);
  const { x, z, yaw } = raceAt(projection.distance - (active.meter.falling ? 16 : 0));
  active.resetAt = now + 2200;
  active.lastDistance = projection.distance;
  active.meter.falling = false;
  active.meter.fallTime = 0;
  active.meter.fallY = 0;
  active.meter.fallVy = 0;
  active.meter.fallPitch = 0;
  active.meter.fallRoll = 0;
  active.meter.mana = Math.max(0, active.meter.mana - 14);
  active.meter.padTime = 0;
  const reset = { ...pose, x, z, yaw, fall: undefined, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } };
  walkFrame.pose = reset;
  useWalkStore.setState({ localPose: reset });
}

export function raceLap(distance: number) {
  return Math.min(RACE_LAPS, Math.floor(distance / RACE_LENGTH) + 1);
}
