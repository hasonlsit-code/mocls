import { create } from 'zustand';
import { canWalkAt, chooseArrival, getStandingPose, type WalkPose } from '../config/world';
import { lodgeDoorway, lodgeFurniture, lodgeFurnitureSpot, lodgeLocal, lodgeWorld, lodgeWorldYaw, LODGE, LODGE_ENTRY, LODGE_ENTRY_OPEN, LODGE_LIFT, type LodgeFloor, type LodgeFurnitureId } from '../config/lodge';
import { CAR_MODELS, GARAGE, garageDoorway, garageWall, getRideId, getRidePosition, INITIAL_GARAGE, isBikeId, isCarId, MAP_RIDES, RIDE_IDS, type GarageState, type MapRide, type RideId, type RidePlacements, type RidePosition } from '../config/mapRides';
import { inVillaDistrict, nearVillaDoor, VILLAS, type VillaSeat } from '../config/villaDistrict';
import { STANDING_GESTURES, type StandingAction } from '../config/standingGestures';
import { atRaceGate, raceExit, raceGrid } from '../config/raceTrack';
import { campfireAudio } from '../services/audioEngine';
import { requestGarage, requestRide, RideRequestError } from '../services/rideService';
import type { BackendMode } from '../types';
import { useAuthStore } from './useAuthStore';
import { useCampfireStore } from './useCampfireStore';
import { useUIStore } from './useUIStore';

export type WalkDirection = 'forward' | 'back' | 'left' | 'right';
const WALK_VIEWS = ['first', 'third', 'wide'] as const;
type WalkView = (typeof WALK_VIEWS)[number];
export const WALK_VIEW_LABELS: Record<WalkView, string> = { first: 'Góc thứ nhất', third: 'Góc thứ ba', wide: 'Góc rộng' };

export interface LodgeLiftTrip {
  /** The floor where the car stands, or the floor it left while travelling. */
  floor: LodgeFloor;
  /** Set while the doors close and the car travels. */
  target?: LodgeFloor;
  /** performance.now() times: the car starts moving once the doors have closed, and opens them again on arrival. */
  departAt: number;
  arriveAt: number;
  /** The close-door button keeps the doors shut until a floor or the open button is pressed. */
  shut: boolean;
}

type LodgeInteraction = 'enter' | 'exit' | 'lift' | 'leave' | 'stand' | LodgeFurnitureId;

interface WalkState {
  localPose: WalkPose | null;
  view: WalkView;
  peers: Record<string, { pose: WalkPose; seenAt: number }>;
  rides: RidePlacements;
  garage: GarageState;
  garagePending: boolean;
  ridePending: boolean;
  swingPush: boolean;
  sprintEnabled: boolean;
  houseEntry: { title: string; inside: boolean } | null;
  lodgeLift: LodgeLiftTrip | null;
  setPeer: (memberId: string, pose: WalkPose | null) => void;
  prunePeers: () => void;
}

export const useWalkStore = create<WalkState>((set, get) => ({
  localPose: null,
  view: 'first',
  peers: {},
  rides: {},
  garage: INITIAL_GARAGE,
  garagePending: false,
  ridePending: false,
  swingPush: false,
  sprintEnabled: false,
  houseEntry: null,
  lodgeLift: null,
  setPeer(memberId, pose) {
    const peers = get().peers;
    const previous = peers[memberId]?.pose?.ride;
    if (previous && (!pose?.ride || getRideId(previous) !== getRideId(pose.ride))) {
      // The driver publishes the dismount immediately. Read the final parking spot after the release request.
      window.clearTimeout(peerRefreshTimer);
      peerRefreshTimer = window.setTimeout(() => {
        const { mode, sessionToken } = useAuthStore.getState();
        void refreshRidePlacements(mode, sessionToken);
      }, 650);
    }
    if (pose) {
      set({ peers: { ...peers, [memberId]: { pose, seenAt: Date.now() } } });
      const local = walkFrame.pose;
      const self = useAuthStore.getState().currentMember?.id;
      if (self && memberId < self && local?.furniture && local.furniture === pose.furniture && local.floor === pose.floor) {
        standFromLodgeFurniture();
        useUIStore.getState().showToast('Chỗ này vừa có người dùng. Hãy chọn chỗ khác.');
      }
    } else if (peers[memberId]) {
      const next = { ...peers };
      delete next[memberId];
      set({ peers: next });
    }
  },
  prunePeers() {
    const { peers, setPeer } = get();
    const cutoff = Date.now() - 8500;
    for (const [id, peer] of Object.entries(peers)) {
      if (peer.seenAt < cutoff) setPeer(id, null);
    }
  },
}));

export const touchWalkDirections = new Map<number, WalkDirection>();
export const walkFrame = { pose: null as WalkPose | null, jumpQueued: false, gestureUntil: 0, raceWaiting: false, raceSlot: 2, throttle: 0 };
export const HORN_VISIBLE_MS = 1250;
let lastHornAt = 0;

export function soundCarHorn() {
  const pose = walkFrame.pose;
  const horn = Date.now();
  if (pose?.ride?.kind !== 'car' || horn - lastHornAt < 520) return false;
  lastHornAt = horn;
  const next = { ...pose, horn };
  walkFrame.pose = next;
  useWalkStore.setState({ localPose: next });
  return true;
}

interface RideLease {
  rideId: RideId;
  id: string;
  token: string;
  mode: BackendMode;
  expiresAt: number;
  timer?: number;
}

let rideLease: RideLease | null = null;
let rideRequest = 0;
let placementRevision = 0;
let peerRefreshTimer: number | undefined;
let lodgeLiftTimer: number | undefined;
const pendingReleases = new Map<RideId, RideLease>();
let garageOpenedAt = 0;

export function garagePassable() {
  return useWalkStore.getState().garage.open && (useUIStore.getState().reducedMotion || performance.now() >= garageOpenedAt);
}

function applyRidePlacements(rides: RidePlacements, garage?: GarageState) {
  const state = useWalkStore.getState();
  if (garage && garage.revision < state.garage.revision) return;
  const reset = garage?.resetId && garage.resetId !== state.garage.resetId;
  if (garage?.open && !state.garage.open) garageOpenedAt = performance.now() + 720;
  for (const id of pendingReleases.keys()) {
    if (reset && isCarId(id)) pendingReleases.delete(id);
    else rides[id] = state.rides[id];
  }
  const lease = rideLease;
  if (reset && lease && isCarId(lease.rideId)) {
    if (!rides[lease.rideId]?.occupied) {
      window.clearTimeout(lease.timer);
      rideLease = null;
      dismountRide('Ô tô đã được đưa về showroom.');
    } else {
      window.clearTimeout(lease.timer);
      keepRide(lease, 0);
    }
  }
  useWalkStore.setState({ rides, garage: garage ?? state.garage });
}

export async function changeGarage(reset = false): Promise<boolean> {
  const { mode, sessionToken } = useAuthStore.getState();
  const state = useWalkStore.getState();
  if (!sessionToken || mode === 'static_demo' || state.garagePending) return false;
  const open = !state.garage.open;
  if (!reset && !open && [walkFrame.pose, ...Object.values(state.peers).map(({ pose }) => pose)].some(
    (pose) => pose && !pose.race && pose.floor === undefined && garageDoorway(pose.x, pose.z, pose.ride ? 2.15 : 0.4)
  )) {
    useUIStore.getState().showToast('Lối cửa đang có người hoặc xe.');
    return false;
  }
  placementRevision += 1;
  useWalkStore.setState({ garagePending: true });
  try {
    const { garage, rides } = await requestGarage(mode, sessionToken, reset ? 'garage-reset' : 'garage-door', open);
    if (sessionToken !== useAuthStore.getState().sessionToken || !rides || !garage) return false;
    placementRevision += 1;
    applyRidePlacements(rides, garage);
    if (reset) useUIStore.getState().showToast('Đã đưa cả 7 ô tô về showroom.');
    return true;
  } catch (error) {
    useUIStore.getState().showToast(error instanceof RideRequestError ? error.message : 'Chưa cập nhật được gara. Hãy thử lại.');
    return false;
  } finally {
    if (sessionToken === useAuthStore.getState().sessionToken) useWalkStore.setState({ garagePending: false });
  }
}

export function interactWithGarage() {
  const pose = walkFrame.pose;
  if (!pose || pose.race || pose.floor !== undefined || Math.hypot(pose.x - GARAGE.panelX, pose.z - GARAGE.panelZ) > 1.55) return false;
  void changeGarage();
  return true;
}

export function isRideOccupied(rideId: RideId, state: WalkState) {
  return state.rides[rideId]?.occupied || Object.values(state.peers).some(({ pose }) => pose.ride && getRideId(pose.ride) === rideId);
}

function reachesCar(pose: WalkPose, position: RidePosition) {
  const open = garagePassable();
  for (let step = 1; step < 13; step += 1) {
    const x = pose.x + (position.x - pose.x) * step / 13;
    const z = pose.z + (position.z - pose.z) * step / 13;
    if (garageWall(x, z) || (!open && garageDoorway(x, z))) return false;
  }
  return true;
}

export function nearbyRide(pose: WalkPose | null, state = useWalkStore.getState()): RideId | null {
  if (!pose || pose.ride || pose.floor !== undefined || (pose.height ?? 0) > 0.12) return null;
  let available: RideId | null = null;
  let occupied: RideId | null = null;
  let nearest = Infinity;
  let nearestOccupied = Infinity;
  for (const id of RIDE_IDS) {
    const spot = state.rides[id]?.position ?? MAP_RIDES[id];
    const distance = Math.hypot(pose.x - spot.x, pose.z - spot.z);
    if (distance > MAP_RIDES[id].range || (isCarId(id) && !reachesCar(pose, spot))) continue;
    if (isRideOccupied(id, state)) {
      if (distance < nearestOccupied) { nearestOccupied = distance; occupied = id; }
    } else if (distance < nearest) {
      nearest = distance;
      available = id;
    }
  }
  return available ?? occupied;
}

async function refreshRidePlacements(mode: BackendMode, token: string) {
  if (!token || mode === 'static_demo') return;
  const revision = ++placementRevision;
  try {
    const { rides, garage } = await requestRide(mode, token, 'list');
    if (!rides || revision !== placementRevision || useAuthStore.getState().sessionToken !== token) return;
    applyRidePlacements(rides, garage);
  } catch { /* retry on the next poll */ }
}

export function watchRidePlacements(mode: BackendMode, token: string) {
  if (!token || mode === 'static_demo') return;
  const refresh = () => { if (!document.hidden) void refreshRidePlacements(mode, token); };
  refresh();
  const timer = window.setInterval(refresh, 4200);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    window.clearInterval(timer);
    window.clearTimeout(peerRefreshTimer);
    document.removeEventListener('visibilitychange', refresh);
    placementRevision += 1;
    useWalkStore.setState({ rides: {}, garage: INITIAL_GARAGE, garagePending: false });
  };
}

function releaseRide(lease: RideLease, position?: RidePosition) {
  window.clearTimeout(lease.timer);
  const { rideId, mode, token } = lease;
  placementRevision += 1;
  pendingReleases.set(rideId, lease);
  if (position) useWalkStore.setState(({ rides }) => ({ rides: { ...rides, [rideId]: { position, occupied: false } } }));
  const send = () => requestRide(mode, token, 'release', rideId, lease.id, position);
  void send().catch((error: unknown) => {
    if (document.hidden || (error instanceof RideRequestError && error.status < 500)) return;
    return send();
  }).catch(() => {}).finally(() => {
    if (pendingReleases.get(rideId) === lease) pendingReleases.delete(rideId);
    if (!document.hidden && useAuthStore.getState().sessionToken === token) void refreshRidePlacements(mode, token);
  });
}

function cancelRideLease() {
  rideRequest += 1;
  if (rideLease) {
    const pose = walkFrame.pose;
    releaseRide(rideLease, pose?.race ? raceExit(walkFrame.raceSlot) : pose?.ride && pose.ride.kind !== 'swing' ? getRidePosition(pose) : undefined);
  }
  rideLease = null;
  useWalkStore.setState({ ridePending: false, swingPush: false });
}

// Any pose outside the car ends the local lift trip, so a later visit never finds the doors stuck shut.
function clearLodgeLift() {
  window.clearTimeout(lodgeLiftTimer);
  if (useWalkStore.getState().lodgeLift) useWalkStore.setState({ lodgeLift: null });
}

function setWorldPose(pose: WalkPose, view: WalkView) {
  walkFrame.throttle = 0;
  if (!pose.lift) clearLodgeLift();
  touchWalkDirections.clear();
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  walkFrame.pose = pose;
  useWalkStore.setState({ localPose: pose, view, ...(pose.ride || pose.furniture || pose.lift ? { sprintEnabled: false } : {}) });
}

let entryTimer: number | undefined;
let entryDeadline: number | undefined;
let entryShownAt = 0;
let entryFrameSeen = false;

function clearHouseEntry() {
  window.clearTimeout(entryTimer);
  window.clearTimeout(entryDeadline);
  if (useWalkStore.getState().houseEntry) useWalkStore.setState({ houseEntry: null });
}

export function beginHouseEntry(destination: WalkPose, current: WalkPose) {
  const state = useWalkStore.getState();
  if (state.houseEntry) return;
  const entry = { title: destination.villa ? `Biệt thự ${destination.villa.seat}` : LODGE.name, inside: false };
  const stopped = { ...current, moving: false, running: undefined };
  walkFrame.pose = stopped;
  walkFrame.jumpQueued = false;
  entryShownAt = performance.now();
  entryFrameSeen = false;
  useWalkStore.setState({ localPose: stopped, houseEntry: entry });
  // Paint the DOM cover before React mounts the room or Three compiles its materials.
  window.requestAnimationFrame(() => {
    if (useWalkStore.getState().houseEntry !== entry) return;
    entryTimer = window.setTimeout(() => {
      if (useWalkStore.getState().houseEntry !== entry) return;
      if (useAuthStore.getState().phase !== 'ready') { clearHouseEntry(); return; }
      setWorldPose({ ...destination, moving: false, running: undefined, height: 0, gesture: undefined }, state.view);
      useWalkStore.setState({ houseEntry: { ...entry, inside: true } });
      entryDeadline = window.setTimeout(clearHouseEntry, 1800);
    }, 90);
  });
}

export function finishHouseEntryFrame() {
  if (entryFrameSeen || !useWalkStore.getState().houseEntry?.inside) return;
  entryFrameSeen = true;
  entryTimer = window.setTimeout(clearHouseEntry, Math.max(32, 430 - (performance.now() - entryShownAt)));
}

export function toggleSprint() {
  const { localPose, houseEntry } = useWalkStore.getState();
  if (localPose && !localPose.ride && !localPose.furniture && !localPose.lift && !houseEntry) {
    useWalkStore.setState((state) => ({ sprintEnabled: !state.sprintEnabled }));
  }
}

export function getRaceEntry() {
  const pose = walkFrame.pose;
  if (!pose || pose.race || pose.ride?.kind !== 'car' || !rideLease || rideLease.rideId !== pose.ride.id || !atRaceGate(pose.x, pose.z)) return null;
  return { ...getRidePosition(pose), carId: pose.ride.id, leaseId: rideLease.id };
}

export function stopAtRaceGate() {
  const pose = walkFrame.pose;
  if (pose?.ride?.kind === 'car' && !pose.race && atRaceGate(pose.x, pose.z)) {
    setWorldPose({ ...pose, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } }, useWalkStore.getState().view);
  }
}

export function setRaceGrid(race: string, slot: number, role: 'driver' | 'navigator' = 'driver', teamId?: string) {
  const pose = walkFrame.pose;
  if (!pose || (pose.race === race && pose.raceRole === role)) return false;
  const { x, z, yaw } = raceGrid(slot);
  walkFrame.raceSlot = slot;
  walkFrame.raceWaiting = false;
  if (role === 'navigator') {
    if (rideLease) cancelRideLease();
    setWorldPose({ x, z, yaw, race, raceRole: 'navigator', raceTeamId: teamId, moving: false }, 'first');
    return true;
  }
  if (pose.ride?.kind !== 'car' || !rideLease) return false;
  setWorldPose({ x, z, yaw, race, raceRole: 'driver', raceTeamId: teamId, moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } }, 'first');
  return true;
}

export function returnFromRace() {
  const pose = walkFrame.pose;
  walkFrame.raceWaiting = false;
  if (!pose?.race) return;
  if (pose.raceRole === 'navigator' || pose.ride?.kind !== 'car') {
    const exit = raceExit(walkFrame.raceSlot);
    setWorldPose({ x: exit.x, z: exit.z, yaw: exit.yaw, moving: false }, 'third');
    return;
  }
  setWorldPose({ ...raceExit(walkFrame.raceSlot), moving: false, ride: { ...pose.ride, speed: 0, steer: 0 } }, 'third');
}

export function nearbyLodge(pose: WalkPose | null, state = useWalkStore.getState()): LodgeInteraction | null {
  if (pose?.lift) return state.lodgeLift && state.lodgeLift.target === undefined ? 'leave' : null;
  if (!pose || pose.ride || (pose.height ?? 0) > 0.12) return null;
  const position = lodgeLocal(pose.x, pose.z);
  const door = lodgeDoorway(position.x) && Math.abs(position.z - LODGE_ENTRY.z) < 1.33;
  if (pose.floor === undefined) return door ? 'enter' : null;
  if (pose.furniture) return 'stand';
  if (door && pose.floor === 1) return 'exit';
  if (Math.hypot(position.x - LODGE_LIFT.x, position.z - LODGE_LIFT.landingZ) < 1.13) return 'lift';
  let nearest: LodgeFurnitureId | null = null;
  let distance = Infinity;
  for (const [id, spot] of Object.entries(lodgeFurniture(pose.floor)) as [LodgeFurnitureId, ReturnType<typeof lodgeFurniture>[string]][]) {
    const gap = Math.hypot(spot.x - position.x, spot.z - position.z);
    const reach = spot.kind === 'bed' ? 1.28 : spot.kind === 'treadmill' || spot.kind === 'press' ? 1.35 : spot.kind === 'cycle' ? 1.05 : 0.95;
    if (gap >= distance || gap > reach) continue;
    if (Object.values(state.peers).some(({ pose: peer }) => peer.floor === pose.floor && peer.furniture === id)) continue;
    nearest = id;
    distance = gap;
  }
  return nearest;
}

export function standFromLodgeFurniture() {
  const pose = walkFrame.pose;
  if (!pose?.furniture || pose.floor === undefined) return false;
  const spot = lodgeFurnitureSpot(pose.floor, pose.furniture);
  if (!spot) return false;
  const side = (spot.half?.[0] ?? 0.15) + 0.38;
  const front = (spot.half?.[1] ?? 0.15) + 0.4;
  const offsets = spot.kind === 'bed' ? [[-1.04, 0], [1.04, 0], [0, 1.23]]
    : spot.kind === 'chair' ? [[0, -0.68], [-0.57, 0], [0.57, 0], [0, 0.69]]
      : !spot.half ? [[0, 0], [0, -0.45], [0, 0.45]] : [[0, -front], [-side, 0], [side, 0], [0, front]];
  const cosine = Math.cos(spot.yaw);
  const sine = Math.sin(spot.yaw);
  const exit = offsets.map(([side, front]) => lodgeWorld(spot.x + side * cosine + front * sine, spot.z - side * sine + front * cosine))
    .find(({ x, z }) => canWalkAt(x, z, pose.floor));
  if (!exit) return false;
  setWorldPose({ ...exit, yaw: pose.yaw, floor: pose.floor, moving: false }, useWalkStore.getState().view);
  return true;
}

// Facing the button panel on the side wall, with the doors just out of view to the right.
const LIFT_VIEW_YAW = 1.15;
export const LODGE_LIFT_DOOR_SECONDS = 1.05;

function liftPose(floor: LodgeFloor): WalkPose {
  return { ...lodgeWorld(LODGE_LIFT.x, LODGE_LIFT.cabinZ), floor, yaw: lodgeWorldYaw(LIFT_VIEW_YAW), moving: false, lift: true };
}

// Holding forward while stepping in must not carry the player straight back out.
let liftExitArmed = false;

function enterLodgeLift(floor: LodgeFloor) {
  window.clearTimeout(lodgeLiftTimer);
  liftExitArmed = false;
  setWorldPose(liftPose(floor), 'first');
  useWalkStore.setState({ lodgeLift: { floor, departAt: 0, arriveAt: 0, shut: false } });
  campfireAudio.playLiftCue('chime');
}

function leaveLodgeLift() {
  const trip = useWalkStore.getState().lodgeLift;
  if (!trip || trip.target !== undefined) return false;
  setWorldPose({ ...lodgeWorld(LODGE_LIFT.x, LODGE_LIFT.landingZ + 0.13), floor: trip.floor, yaw: lodgeWorldYaw(0), moving: false }, 'first');
  return true;
}

/** True while the local car is idle with its doors open, so the player may step out. */
export function lodgeLiftDoorsOpen(trip = useWalkStore.getState().lodgeLift) {
  return Boolean(trip && trip.target === undefined && !trip.shut);
}

export function setLodgeLiftDoors(open: boolean) {
  const trip = useWalkStore.getState().lodgeLift;
  if (!trip || trip.target !== undefined || trip.shut === !open) return;
  useWalkStore.setState({ lodgeLift: { ...trip, shut: !open } });
}

export function chooseLodgeFloor(floor: LodgeFloor) {
  const trip = useWalkStore.getState().lodgeLift;
  if (!trip || trip.target !== undefined || !walkFrame.pose?.lift) return;
  if (floor === trip.floor) {
    setLodgeLiftDoors(true);
    return;
  }
  const reduced = useUIStore.getState().reducedMotion;
  const now = performance.now();
  // The doors finish closing before the car moves; longer trips cruise a little longer between floors.
  const departAt = now + (trip.shut ? 250 : reduced ? 320 : LODGE_LIFT_DOOR_SECONDS * 1000 + 150);
  const arriveAt = departAt + (reduced ? 450 : 1250 + 520 * Math.abs(floor - trip.floor));
  useWalkStore.setState({ lodgeLift: { floor: trip.floor, target: floor, departAt, arriveAt, shut: false } });
  campfireAudio.playLiftCue('travel', (departAt - now) / 1000, (arriveAt - departAt) / 1000);
  window.clearTimeout(lodgeLiftTimer);
  lodgeLiftTimer = window.setTimeout(() => {
    if (useWalkStore.getState().lodgeLift?.target !== floor || !walkFrame.pose?.lift) return;
    setWorldPose(liftPose(floor), useWalkStore.getState().view);
    useWalkStore.setState({ lodgeLift: { floor, departAt: 0, arriveAt: 0, shut: false } });
    campfireAudio.playLiftCue('chime');
  }, arriveAt - now);
}

/** Displayed floor and travel direction of the local car at a moment in time. */
export function lodgeLiftReadout(trip: LodgeLiftTrip, now: number) {
  if (trip.target === undefined) return { floor: trip.floor, direction: 0 };
  const direction = Math.sign(trip.target - trip.floor);
  const progress = smoothStep(Math.max(0, Math.min(1, (now - trip.departAt) / (trip.arriveAt - trip.departAt))));
  return { floor: Math.round(trip.floor + (trip.target - trip.floor) * progress) as LodgeFloor, direction };
}

function smoothStep(t: number) {
  return t * t * (3 - 2 * t);
}

/** Small vertical camera offset that sells the car starting, cruising and braking. */
export function lodgeLiftSway(now: number) {
  const trip = useWalkStore.getState().lodgeLift;
  if (!trip || trip.target === undefined || now < trip.departAt || now > trip.arriveAt || useUIStore.getState().reducedMotion) return 0;
  const t = (now - trip.departAt) / (trip.arriveAt - trip.departAt);
  const direction = Math.sign(trip.target - trip.floor);
  const kick = Math.exp(-(((t - 0.05) / 0.05) ** 2)) - Math.exp(-(((t - 0.95) / 0.05) ** 2));
  return -kick * 0.014 * direction + Math.sin(now * 0.083) * 0.0011 * Math.sin(t * Math.PI);
}

/** Walking forward into the open doors from the landing steps into the car. */
export function walksIntoLodgeLift(pose: WalkPose, yaw: number, forward: number, right: number) {
  if (pose.floor === undefined || pose.lift || pose.furniture || pose.ride || (pose.height ?? 0) > 0.12 || useWalkStore.getState().lodgeLift) return false;
  const here = lodgeLocal(pose.x, pose.z);
  if (Math.abs(here.x - LODGE_LIFT.x) > 0.62 || here.z > LODGE_LIFT.doorZ + 0.4) return false;
  const dx = Math.sin(yaw) * forward - Math.cos(yaw) * right;
  const dz = Math.cos(yaw) * forward + Math.sin(yaw) * right;
  // The building faces east, so a westward step (world -x) heads into the car.
  if (dx > -0.6 * Math.hypot(dx, dz)) return false;
  enterLodgeLift(pose.floor);
  return true;
}

/** Walking forward through the open doors leaves the car. */
export function walksOutOfLodgeLift(pose: WalkPose, yaw: number, forward: number) {
  if (!pose.lift) return false;
  if (forward <= 0) {
    liftExitArmed = true;
    return false;
  }
  // Facing roughly toward the doors (world +x).
  return liftExitArmed && lodgeLiftDoorsOpen() && Math.sin(yaw) > 0.35 && leaveLodgeLift();
}

export const villaDoorProgress = VILLAS.map(() => 0);
const villaDoorHold = VILLAS.map(() => 0);
export const villaDoorOpen = (seat: VillaSeat) => villaDoorProgress[seat - 1] >= 0.83;

export function updateVillaDoors(delta: number, now: number) {
  const { peers } = useWalkStore.getState();
  const walkers = [walkFrame.pose, ...Object.values(peers).map(({ pose }) => pose)]
    .filter((pose): pose is WalkPose => Boolean(pose && !pose.ride && !pose.race && !pose.floor &&
      (!pose.villa || pose.villa.level === 1) && inVillaDistrict(pose.x, pose.z)));
  const instant = useUIStore.getState().reducedMotion;
  for (const [index, villa] of VILLAS.entries()) {
    if (walkers.some(({ x, z }) => nearVillaDoor(villa, x, z, 2.1))) villaDoorHold[index] = now + 950;
    const open = now < villaDoorHold[index];
    villaDoorProgress[index] = instant ? Number(open) : open
      ? Math.min(1, villaDoorProgress[index] + delta * 2.85)
      : Math.max(0, villaDoorProgress[index] - delta * 1.9);
  }
}

let entryRequest: 'enter' | 'exit' | null = null;
let entryHoldUntil = 0;
export const lodgeEntrance = { progress: 0 };

function triggersLodgeDoor(pose: WalkPose | null) {
  if (!pose || pose.ride || pose.race || (pose.floor !== undefined && pose.floor !== 1)) return false;
  const position = lodgeLocal(pose.x, pose.z);
  return Math.abs(position.x) < LODGE_ENTRY.width / 2 + 0.32 && Math.abs(position.z - LODGE_ENTRY.z) < 2.15;
}

export function updateLodgeEntrance(delta: number, now: number) {
  const state = useWalkStore.getState();
  const pose = walkFrame.pose;
  if (triggersLodgeDoor(pose) || Object.values(state.peers).some(({ pose: peer }) => triggersLodgeDoor(peer))) {
    entryHoldUntil = now + 1150;
  }
  const target = now < entryHoldUntil ? 1 : 0;
  const progress = lodgeEntrance.progress;
  const step = Math.min(delta, 0.05) * (target ? 2.6 : 1.75);
  lodgeEntrance.progress = useUIStore.getState().reducedMotion ? target
    : target ? Math.min(1, progress + step) : Math.max(0, progress - step);
  if (!entryRequest) return false;
  if (nearbyLodge(pose, state) !== entryRequest) {
    entryRequest = null;
    return false;
  }
  if (lodgeEntrance.progress < LODGE_ENTRY_OPEN) return false;
  const entering = entryRequest === 'enter';
  entryRequest = null;
  if (!pose) return false;
  const destination: WalkPose = { ...lodgeWorld(0, entering ? LODGE_ENTRY.inside : LODGE_ENTRY.outside), floor: entering ? 1 : undefined,
    yaw: lodgeWorldYaw(entering ? Math.PI : 0), moving: false };
  if (entering) beginHouseEntry(destination, pose);
  else setWorldPose(destination, state.view);
  return true;
}

export function interactWithLodge() {
  const pose = walkFrame.pose;
  const interaction = nearbyLodge(pose);
  if (!pose || !interaction) return false;
  if (interaction === 'enter' || interaction === 'exit') {
    entryRequest = interaction;
    return true;
  }
  if (interaction === 'stand') return standFromLodgeFurniture();
  if (pose.floor === undefined) return false;
  if (interaction === 'lift') {
    enterLodgeLift(pose.floor);
    return true;
  }
  if (interaction === 'leave') return leaveLodgeLift();
  const spot = lodgeFurnitureSpot(pose.floor, interaction);
  if (!spot) return false;
  setWorldPose({ ...lodgeWorld(spot.x, spot.z), floor: pose.floor, yaw: lodgeWorldYaw(spot.yaw), moving: false, furniture: interaction }, 'third');
  return true;
}

function dismountRide(message?: string) {
  const previous = walkFrame.pose;
  cancelRideLease();
  walkFrame.raceWaiting = false;
  const pose = previous?.race ? { ...previous, ...raceExit(walkFrame.raceSlot) } : previous;
  if (!pose?.ride) return;
  const car = pose.ride.kind === 'car' ? CAR_MODELS[pose.ride.id].half : null;
  // Out of the driver's door first, then the passenger side, then behind or ahead of the car.
  const offsets = car ? [[car[0] + 0.55, 0], [-car[0] - 0.55, 0], [0, -car[1] - 0.3], [0, car[1] + 0.3]]
    : pose.ride.kind === 'bike' ? [[-0.58, 0], [0.58, 0], [0, -1.16], [0, 1.16]] : [[0, 1.56], [-1.63, 0], [1.63, 0], [0, -1.46]];
  const sine = Math.sin(pose.yaw);
  const cosine = Math.cos(pose.yaw);
  const exit = offsets.map(([side, front]) => ({ x: pose.x + side * cosine + front * sine, z: pose.z - side * sine + front * cosine }))
    .find(({ x, z }) => canWalkAt(x, z));
  setWorldPose({ x: exit?.x ?? pose.x, z: exit?.z ?? pose.z, yaw: pose.yaw, moving: false }, useWalkStore.getState().view);
  if (message) useUIStore.getState().showToast(message);
}

export function checkRideExpiry() {
  if (!rideLease || performance.now() < rideLease.expiresAt) return;
  dismountRide('Lượt sử dụng đã kết thúc. Bạn có thể lên lại.');
}

function keepRide(lease: RideLease, delay = 7800) {
  lease.timer = window.setTimeout(async () => {
    if (rideLease !== lease) return;
    const requestedAt = performance.now();
    try {
      const pose = walkFrame.pose;
      const position = pose?.ride && pose.ride.kind !== 'swing' && !pose.race ? getRidePosition(pose) : undefined;
      const reply = await requestRide(lease.mode, lease.token, 'renew', lease.rideId, lease.id, position);
      if (rideLease !== lease) return;
      lease.expiresAt = requestedAt + (reply.duration ?? 0);
      keepRide(lease);
    } catch (error) {
      if (rideLease !== lease) return;
      if (error instanceof RideRequestError && (error.status === 401 || error.status === 409)) {
        dismountRide('Lượt sử dụng đã kết thúc. Bạn có thể lên lại.');
      } else {
        checkRideExpiry();
        if (rideLease === lease) keepRide(lease, 1800);
      }
    }
  }, delay);
}

export function interactWithRide(): boolean {
  const pose = walkFrame.pose;
  if (pose?.race || walkFrame.raceWaiting) return false;
  if (pose?.ride) {
    dismountRide();
    return true;
  }
  const rideId = nearbyRide(pose);
  if (!rideId) return false;
  if (useWalkStore.getState().ridePending || pendingReleases.has(rideId)) return true;
  const { phase, mode, sessionToken } = useAuthStore.getState();
  if (phase !== 'ready' || !sessionToken) return false;
  if (mode === 'static_demo') {
    useUIStore.getState().showToast('Hãy vào máy chủ Bình Nguyên để dùng chỗ chơi này.');
    return true;
  }
  const revision = ++rideRequest;
  const requestedAt = performance.now();
  useWalkStore.setState({ ridePending: true });
  void requestRide(mode, sessionToken, 'claim', rideId).then(({ leaseId, duration, position }) => {
    if (!leaseId || !duration || !position) throw new Error('Chưa giữ được chỗ. Hãy thử lại.');
    const lease: RideLease = { rideId, id: leaseId, mode, token: sessionToken, expiresAt: requestedAt + duration };
    const current = walkFrame.pose;
    if (revision !== rideRequest || !current || current.ride || (current.height ?? 0) > 0.12 ||
      (isCarId(rideId) && !reachesCar(current, position)) ||
      Math.hypot(current.x - position.x, current.z - position.z) > MAP_RIDES[rideId].range + 0.1 || useAuthStore.getState().sessionToken !== sessionToken) {
      releaseRide(lease);
      return;
    }
    rideLease = lease;
    const ride: MapRide = isBikeId(rideId) ? { kind: 'bike', id: rideId, speed: 0, steer: 0 }
      : isCarId(rideId) ? { kind: 'car', id: rideId, speed: 0, steer: 0 } : { kind: 'swing', angle: 0 };
    placementRevision += 1;
    useWalkStore.setState(({ rides }) => ({ rides: { ...rides, [rideId]: { position, occupied: true } } }));
    setWorldPose({ ...position, moving: false, ride }, 'third');
    keepRide(lease);
  }).catch((error: unknown) => {
    if (revision === rideRequest) {
      void refreshRidePlacements(mode, sessionToken);
      useUIStore.getState().showToast(error instanceof RideRequestError ? error.message : 'Chưa kết nối được. Hãy thử lại.');
    }
  }).finally(() => {
    if (revision === rideRequest) useWalkStore.setState({ ridePending: false });
  });
  return true;
}

export function toggleSwingPush() {
  if (walkFrame.pose?.ride?.kind === 'swing') useWalkStore.setState((state) => ({ swingPush: !state.swingPush }));
}

export function releaseRideOnPageHide() {
  if (rideLease || useWalkStore.getState().ridePending) dismountRide();
}

export function toggleWalkView() {
  const { view, localPose } = useWalkStore.getState();
  if (!localPose) return;
  if (localPose.race) {
    // Drivers are strictly locked to first-person cockpit view inside the car!
    if (localPose.raceRole !== 'navigator') return;
    useWalkStore.setState({ view: view === 'first' ? 'third' : 'first' });
    return;
  }
  useWalkStore.setState({ view: WALK_VIEWS[(WALK_VIEWS.indexOf(view) + 1) % WALK_VIEWS.length] });
}

export function requestWalkJump() {
  const { localPose } = useWalkStore.getState();
  if (localPose && !localPose.ride && !localPose.furniture && !localPose.lift && !useWalkStore.getState().houseEntry) walkFrame.jumpQueued = true;
}

export function performStandingAction(type: StandingAction) {
  const pose = walkFrame.pose;
  const { localPose, view } = useWalkStore.getState();
  if (!localPose || !pose || pose.ride || pose.furniture || pose.lift || (pose.height ?? 0) > 0 || walkFrame.jumpQueued) return;
  const visibleView = view === 'first' ? 'third' : view;
  if (type === 'jump') {
    useWalkStore.setState({ view: visibleView });
    requestWalkJump();
    return;
  }
  if (pose.moving || touchWalkDirections.size > 0) return;
  const id = Date.now();
  if (pose.gesture && id - pose.gesture.id < 300) return;
  const nextPose = { ...pose, gesture: { type, id } };
  walkFrame.gestureUntil = performance.now() + STANDING_GESTURES[type].duration;
  walkFrame.pose = nextPose;
  useWalkStore.setState({ localPose: nextPose, view: visibleView });
}

function beginWalking(pose: WalkPose, view: WalkView) {
  clearHouseEntry();
  clearLodgeLift();
  useCampfireStore.getState().setFocusedMember(null);
  useUIStore.getState().setCameraPreset('my_seat');
  walkFrame.pose = pose;
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  useWalkStore.setState({ localPose: pose, view, sprintEnabled: false });
}

export function standUp() {
  if (standFromLodgeFurniture()) return;
  const { phase, currentMember } = useAuthStore.getState();
  if (phase !== 'ready' || !currentMember || useWalkStore.getState().localPose) return;
  beginWalking(getStandingPose(currentMember.seat_index), 'first');
}

export function spawnStanding(memberId: string) {
  const key = `bnbm_arrival_${memberId}`;
  let previous = -1;
  try { previous = Number(localStorage.getItem(key) ?? '-1'); } catch { /* storage is optional */ }
  const arrival = chooseArrival(previous);
  try { localStorage.setItem(key, String(arrival.index)); } catch { /* storage is optional */ }
  beginWalking(arrival.pose, 'third');
}

export function returnToSeat() {
  clearHouseEntry();
  if (rideLease || useWalkStore.getState().ridePending) cancelRideLease();
  clearLodgeLift();
  touchWalkDirections.clear();
  walkFrame.pose = null;
  walkFrame.throttle = 0;
  walkFrame.raceWaiting = false;
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  if (useWalkStore.getState().localPose) {
    useWalkStore.setState({ localPose: null, sprintEnabled: false });
  }
}

export function selectCampfireMember(memberId: string) {
  const campfire = useCampfireStore.getState();
  if (memberId === useAuthStore.getState().currentMember?.id) {
    campfire.setFocusedMember(null);
    if (!useWalkStore.getState().localPose?.ride) useWalkStore.setState({ view: 'first' });
    useUIStore.setState((state) => ({
      cameraPreset: 'my_seat',
      cameraResetNonce: state.cameraResetNonce + 1,
    }));
    return;
  }
  campfire.setFocusedMember(campfire.focusedMemberId === memberId ? null : memberId);
}
