import { create } from 'zustand';
import { canWalkAt, chooseArrival, getStandingPose, type WalkPose } from '../config/world';
import { MAP_RIDES, type RideKind } from '../config/mapRides';
import { STANDING_GESTURES, type StandingAction } from '../config/standingGestures';
import { requestRide, RideRequestError } from '../services/rideService';
import type { BackendMode } from '../types';
import { useAuthStore } from './useAuthStore';
import { useCampfireStore } from './useCampfireStore';
import { useUIStore } from './useUIStore';

export type WalkDirection = 'forward' | 'back' | 'left' | 'right';
const WALK_VIEWS = ['first', 'third', 'wide'] as const;
type WalkView = (typeof WALK_VIEWS)[number];

interface WalkState {
  localPose: WalkPose | null;
  view: WalkView;
  peers: Record<string, { pose: WalkPose; seenAt: number }>;
  ridePending: boolean;
  swingPush: boolean;
  setPeer: (memberId: string, pose: WalkPose | null) => void;
  prunePeers: () => void;
}

export const useWalkStore = create<WalkState>((set, get) => ({
  localPose: null,
  view: 'first',
  peers: {},
  ridePending: false,
  swingPush: false,
  setPeer(memberId, pose) {
    const peers = get().peers;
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
  kind: RideKind;
  id: string;
  token: string;
  mode: BackendMode;
  expiresAt: number;
  timer?: number;
}

let rideLease: RideLease | null = null;
let rideRequest = 0;

export function nearbyRide(pose: WalkPose | null): RideKind | null {
  if (!pose || pose.ride || (pose.height ?? 0) > 0.12) return null;
  for (const kind of ['car', 'swing'] as const) {
    const spot = MAP_RIDES[kind];
    if (Math.hypot(pose.x - spot.x, pose.z - spot.z) <= spot.range) return kind;
  }
  return null;
}

function releaseRide(lease: RideLease) {
  window.clearTimeout(lease.timer);
  void requestRide(lease.mode, lease.token, lease.kind, 'release', lease.id).catch(() => {});
}

function cancelRideLease() {
  rideRequest += 1;
  if (rideLease) releaseRide(rideLease);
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
  const offsets = pose.ride.kind === 'car' ? [[-1.28, 0], [1.28, 0], [0, -1.52], [0, 1.52]] : [[0, 1.56], [-1.63, 0], [1.63, 0], [0, -1.46]];
  const sine = Math.sin(pose.yaw);
  const cosine = Math.cos(pose.yaw);
  const exit = offsets.map(([side, front]) => ({ x: pose.x + side * cosine + front * sine, z: pose.z - side * sine + front * cosine }))
    .find(({ x, z }) => canWalkAt(x, z));
  setWorldPose({ x: exit?.x ?? pose.x, z: exit?.z ?? pose.z, yaw: pose.yaw, moving: false }, 'third');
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
      const reply = await requestRide(lease.mode, lease.token, lease.kind, 'renew', lease.id);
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
  const kind = nearbyRide(pose);
  if (!kind) return false;
  if (useWalkStore.getState().ridePending) return true;
  const { phase, mode, sessionToken } = useAuthStore.getState();
  if (phase !== 'ready' || !sessionToken) return false;
  if (mode === 'static_demo') {
    useUIStore.getState().showToast('Hãy vào máy chủ Bình Nguyên để dùng chỗ chơi này.');
    return true;
  }
  const revision = ++rideRequest;
  const requestedAt = performance.now();
  useWalkStore.setState({ ridePending: true });
  void requestRide(mode, sessionToken, kind, 'claim').then(({ leaseId, duration }) => {
    if (!leaseId || !duration) throw new Error('Chưa giữ được chỗ. Hãy thử lại.');
    const lease: RideLease = { kind, id: leaseId, mode, token: sessionToken, expiresAt: requestedAt + duration };
    if (revision !== rideRequest || nearbyRide(walkFrame.pose) !== kind || useAuthStore.getState().sessionToken !== sessionToken) {
      releaseRide(lease);
      return;
    }
    rideLease = lease;
    const { x, z, yaw } = MAP_RIDES[kind];
    setWorldPose({ x, z, yaw, moving: false, ride: kind === 'car' ? { kind, speed: 0, steer: 0 } : { kind, angle: 0 } }, 'third');
    keepRide(lease);
  }).catch((error: unknown) => {
    if (revision === rideRequest) useUIStore.getState().showToast(error instanceof RideRequestError ? error.message : 'Chưa kết nối được. Hãy thử lại.');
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
  if (localPose && !localPose.ride) useWalkStore.setState({ view: WALK_VIEWS[(WALK_VIEWS.indexOf(view) + 1) % WALK_VIEWS.length] });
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
