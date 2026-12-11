import { create } from 'zustand';
import { canWalkAt, chooseArrival, getStandingPose, type WalkPose } from '../config/world';
import { getRideId, getRidePosition, isBikeId, MAP_RIDES, RIDE_IDS, type MapRide, type RideId, type RidePlacements, type RidePosition } from '../config/mapRides';
import { STANDING_GESTURES, type StandingAction } from '../config/standingGestures';
import { requestRide, RideRequestError } from '../services/rideService';
import type { BackendMode } from '../types';
import { useAuthStore } from './useAuthStore';
import { useCampfireStore } from './useCampfireStore';
import { useUIStore } from './useUIStore';

export type WalkDirection = 'forward' | 'back' | 'left' | 'right';
const WALK_VIEWS = ['first', 'third', 'wide'] as const;
type WalkView = (typeof WALK_VIEWS)[number];
export const WALK_VIEW_LABELS: Record<WalkView, string> = { first: 'Góc thứ nhất', third: 'Góc thứ ba', wide: 'Góc rộng' };

interface WalkState {
  localPose: WalkPose | null;
  view: WalkView;
  peers: Record<string, { pose: WalkPose; seenAt: number }>;
  rides: RidePlacements;
  ridePending: boolean;
  swingPush: boolean;
  setPeer: (memberId: string, pose: WalkPose | null) => void;
  prunePeers: () => void;
}

export const useWalkStore = create<WalkState>((set, get) => ({
  localPose: null,
  view: 'first',
  peers: {},
  rides: {},
  ridePending: false,
  swingPush: false,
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
export const walkFrame = { pose: null as WalkPose | null, jumpQueued: false, gestureUntil: 0 };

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
const pendingReleases = new Map<RideId, RideLease>();

export function isRideOccupied(rideId: RideId, state: WalkState) {
  return state.rides[rideId]?.occupied || Object.values(state.peers).some(({ pose }) => pose.ride && getRideId(pose.ride) === rideId);
}

export function nearbyRide(pose: WalkPose | null, state = useWalkStore.getState()): RideId | null {
  if (!pose || pose.ride || (pose.height ?? 0) > 0.12) return null;
  let available: RideId | null = null;
  let occupied: RideId | null = null;
  let nearest = Infinity;
  let nearestOccupied = Infinity;
  for (const id of RIDE_IDS) {
    const spot = state.rides[id]?.position ?? MAP_RIDES[id];
    const distance = Math.hypot(pose.x - spot.x, pose.z - spot.z);
    if (distance > MAP_RIDES[id].range) continue;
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
    const { rides } = await requestRide(mode, token, 'list');
    if (!rides || revision !== placementRevision || useAuthStore.getState().sessionToken !== token) return;
    for (const id of pendingReleases.keys()) rides[id] = useWalkStore.getState().rides[id];
    useWalkStore.setState({ rides });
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
    useWalkStore.setState({ rides: {} });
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
    releaseRide(rideLease, pose?.ride && pose.ride.kind !== 'swing' ? getRidePosition(pose) : undefined);
  }
  rideLease = null;
  useWalkStore.setState({ ridePending: false, swingPush: false });
}

function setWorldPose(pose: WalkPose, view: WalkView) {
  touchWalkDirections.clear();
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  walkFrame.pose = pose;
  useWalkStore.setState({ localPose: pose, view });
}

function dismountRide(message?: string) {
  const pose = walkFrame.pose;
  cancelRideLease();
  if (!pose?.ride) return;
  const offsets = pose.ride.kind === 'car' ? [[-1.28, 0], [1.28, 0], [0, -1.52], [0, 1.52]]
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
      const position = pose?.ride && pose.ride.kind !== 'swing' ? getRidePosition(pose) : undefined;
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
      Math.hypot(current.x - position.x, current.z - position.z) > MAP_RIDES[rideId].range + 0.1 || useAuthStore.getState().sessionToken !== sessionToken) {
      releaseRide(lease);
      return;
    }
    rideLease = lease;
    const ride: MapRide = isBikeId(rideId) ? { kind: 'bike', id: rideId, speed: 0, steer: 0 }
      : rideId === 'car' ? { kind: 'car', speed: 0, steer: 0 } : { kind: 'swing', angle: 0 };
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
  if (localPose) useWalkStore.setState({ view: WALK_VIEWS[(WALK_VIEWS.indexOf(view) + 1) % WALK_VIEWS.length] });
}

export function requestWalkJump() {
  const { localPose } = useWalkStore.getState();
  if (localPose && !localPose.ride) walkFrame.jumpQueued = true;
}

export function performStandingAction(type: StandingAction) {
  const pose = walkFrame.pose;
  const { localPose, view } = useWalkStore.getState();
  if (!localPose || !pose || pose.ride || (pose.height ?? 0) > 0 || walkFrame.jumpQueued) return;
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
  useCampfireStore.getState().setFocusedMember(null);
  useUIStore.getState().setCameraPreset('my_seat');
  walkFrame.pose = pose;
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  useWalkStore.setState({ localPose: pose, view });
}

export function standUp() {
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
  if (rideLease || useWalkStore.getState().ridePending) cancelRideLease();
  touchWalkDirections.clear();
  walkFrame.pose = null;
  walkFrame.jumpQueued = false;
  walkFrame.gestureUntil = 0;
  if (useWalkStore.getState().localPose) {
    useWalkStore.setState({ localPose: null });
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
