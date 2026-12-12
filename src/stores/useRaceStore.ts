import { create } from 'zustand';
import { newRaceMeter, stepRaceCar } from '../config/raceMotion';
import { atRaceGate, projectRace, raceAt, raceDelta, RACE_COURSE_VERSION, RACE_LAPS, RACE_LENGTH, RACE_TOTAL } from '../config/raceTrack';
import type { MovingRide } from '../config/mapRides';
import type { WalkPose } from '../config/world';
import type { RaceInput, RaceView } from '../types/raceGame';
import { useAuthStore } from './useAuthStore';
import { getRaceEntry, returnFromRace, setRaceGrid, stopAtRaceGate, useWalkStore, walkFrame } from './useWalkStore';

type ActiveCar = WalkPose & { race: string; ride: Extract<MovingRide, { kind: 'car' }> };
type RaceAction = 'create' | 'join' | 'start' | 'leave';

interface RaceHud {
  speed: number;
  mana: number;
  boosting: boolean;
  charging: boolean;
  distance: number;
  startsIn: number;
  elapsed: number;
  impact: number;
}

const emptyHud: RaceHud = { speed: 0, mana: 0, boosting: false, charging: false, distance: 0, startsIn: 0, elapsed: 0, impact: 0 };

interface RaceState {
  open: boolean;
  busy: boolean;
  view: RaceView | null;
  error: string;
  hud: RaceHud;
}

export const useRaceStore = create<RaceState>(() => ({ open: false, busy: false, view: null, error: '', hud: emptyHud }));

let epoch = 0;
let pending = false;
let dismissed: string | null = null;
let registered: string | null = null;
let active: {
  id: string;
  starts: number;
  stopped: boolean;
  lastHud: number;
  lastDistance: number;
  distance: number;
  resetAt: number;
  meter: ReturnType<typeof newRaceMeter>;
} | null = null;

export const raceTouch = { boost: false };
export const raceFeedback = () => active?.meter;

function receiveRace(view: RaceView, latency: number) {
  useRaceStore.setState({ view, error: '' });
  const room = view.room;
  const memberId = useAuthStore.getState().currentMember?.id;
  const driver = room?.drivers.find((item) => item.memberId === memberId && !item.left);
  if (!room || !driver || dismissed === room.id) {
    registered = null;
    walkFrame.raceWaiting = false;
    if (active) { returnFromRace(); active = null; }
    return;
  }
  const pose = walkFrame.pose;
  registered = room.id;
  walkFrame.raceWaiting = room.phase === 'waiting' && pose?.ride?.kind === 'car' && pose.ride.id === driver.carId;
  if (room.phase === 'running' && room.startsAt !== undefined && driver.finishMs === undefined && active?.id !== room.id && pose?.ride?.kind === 'car' && pose.ride.id === driver.carId) {
    if (setRaceGrid(room.id, driver.slot)) {
      const grid = walkFrame.pose!;
      active = { id: room.id, starts: performance.now() + room.startsAt - view.serverNow - latency / 2, stopped: false,
        lastHud: 0, lastDistance: projectRace(grid.x, grid.z).distance, distance: 0, resetAt: 0, meter: newRaceMeter() };
      raceTouch.boost = false;
      useRaceStore.setState({ open: false, hud: { ...emptyHud, startsIn: Math.max(0, active.starts - performance.now()) } });
    }
  }
  if (active?.id === room.id && !active.stopped && (driver.finishMs !== undefined || room.phase === 'finished')) {
    active.stopped = true;
    raceTouch.boost = false;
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
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
      body: JSON.stringify({ ...input, course: RACE_COURSE_VERSION }), signal: AbortSignal.timeout(7000), keepalive: input.action === 'leave',
    });
    const data = await response.json();
    if (revision !== epoch || sessionToken !== useAuthStore.getState().sessionToken) return;
    if (!response.ok) {
      if (showError || !useRaceStore.getState().view) useRaceStore.setState({ error: data?.error ?? 'Chưa kết nối được trường đua.' });
      return;
    }
    receiveRace(data as RaceView, performance.now() - start);
  } catch {
    if (revision === epoch && (showError || !useRaceStore.getState().view)) useRaceStore.setState({ error: 'Chưa kết nối được trường đua. Hãy thử lại.' });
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
  if (!pose || (!pose.race && !walkFrame.raceWaiting && (pose.floor !== undefined || !atRaceGate(pose.x, pose.z)))) return false;
  openRacePanel();
  return true;
}

export async function sendRaceAction(action: RaceAction) {
  const state = useRaceStore.getState();
  if (state.busy) return;
  let input: RaceInput;
  if (action === 'create' || action === 'join') {
    const placement = getRaceEntry();
    if (!placement) { useRaceStore.setState({ error: 'Lái ô tô từ bãi xe tới cổng Đèo Mây để tham gia.' }); return; }
    input = { ...placement, action };
  } else {
    const id = active?.id ?? state.view?.room?.id;
    if (!id) return;
    input = { action, raceId: id };
    if (action === 'leave') {
      dismissed = id;
      registered = null;
      active = null;
      raceTouch.boost = false;
      returnFromRace();
      closeRacePanel();
    }
  }
  useRaceStore.setState({ busy: true, error: '' });
  try {
    // A player who left a waiting room may explicitly take a slot again.
    if (action === 'join' || action === 'create') dismissed = null;
    await queryRace(input, true);
  } finally { useRaceStore.setState({ busy: false }); }
}

export function watchRace() {
  const timer = window.setInterval(() => {
    const pose = walkFrame.pose;
    if (registered && pose?.ride?.kind !== 'car') {
      const raceId = registered;
      registered = null;
      dismissed = raceId;
      active = null;
      walkFrame.raceWaiting = false;
      void queryRace({ action: 'leave', raceId }, true);
      return;
    }
    if (pose?.race && active && !active.stopped && performance.now() >= active.starts) {
      void queryRace({ action: 'progress', raceId: pose.race, x: pose.x, z: pose.z });
    } else if (useRaceStore.getState().open || registered || pose?.race) void queryRace({ action: 'view' });
  }, 1000);
  const onHide = () => { if (registered) void queryRace({ action: 'leave', raceId: registered }, true); };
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
    returnFromRace();
    useRaceStore.setState({ view: null, open: false, error: '', busy: false, hud: emptyHud });
  };
}

export function raceStep(pose: ActiveCar, forward: number, right: number, boost: boolean, delta: number): ActiveCar {
  if (!active || active.id !== pose.race) return pose;
  const now = performance.now();
  const ready = now >= active.starts && !active.stopped;
  const next = ready ? stepRaceCar(pose, forward, right, boost || raceTouch.boost, delta, active.meter)
    : { ...pose, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } };
  if (ready && next.moving) {
    const distance = projectRace(next.x, next.z).distance;
    active.distance += raceDelta(active.lastDistance, distance);
    active.lastDistance = distance;
  }
  if (now - active.lastHud >= 90) {
    active.lastHud = now;
    const previous = useRaceStore.getState().hud;
    useRaceStore.setState({ hud: { speed: next.ride.speed, mana: active.meter.mana, boosting: ready && active.meter.boosting,
      charging: ready && active.meter.charging, distance: Math.min(RACE_TOTAL, Math.max(0, active.distance)), startsIn: Math.max(0, active.starts - now),
      elapsed: active.stopped ? previous.elapsed : Math.max(0, now - active.starts), impact: ready ? active.meter.impact : 0 } });
  }
  return next;
}

export function resetRaceCar() {
  const pose = walkFrame.pose;
  if (!pose?.race || pose.ride?.kind !== 'car' || !active || active.stopped || performance.now() < active.starts || performance.now() < active.resetAt) return;
  const projection = projectRace(pose.x, pose.z);
  const { x, z, yaw } = raceAt(projection.distance);
  active.resetAt = performance.now() + 2400;
  active.lastDistance = projection.distance;
  active.meter.mana = Math.max(0, active.meter.mana - 14);
  active.meter.padTime = 0;
  const reset = { ...pose, x, z, yaw, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } };
  walkFrame.pose = reset;
  useWalkStore.setState({ localPose: reset });
}

export function raceLap(distance: number) {
  return Math.min(RACE_LAPS, Math.floor(distance / RACE_LENGTH) + 1);
}
