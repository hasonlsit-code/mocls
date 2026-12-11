import { create } from 'zustand';
import { chooseArrival, getStandingPose, type WalkPose } from '../config/world';
import { STANDING_GESTURES, type StandingAction } from '../config/standingGestures';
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
  setPeer: (memberId: string, pose: WalkPose | null) => void;
  prunePeers: () => void;
}

export const useWalkStore = create<WalkState>((set, get) => ({
  localPose: null,
  view: 'first',
  peers: {},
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

export function toggleWalkView() {
  const { view, localPose } = useWalkStore.getState();
  if (localPose) useWalkStore.setState({ view: WALK_VIEWS[(WALK_VIEWS.indexOf(view) + 1) % WALK_VIEWS.length] });
}

export function requestWalkJump() {
  if (useWalkStore.getState().localPose) walkFrame.jumpQueued = true;
}

export function performStandingAction(type: StandingAction) {
  const pose = walkFrame.pose;
  const { localPose, view } = useWalkStore.getState();
  if (!localPose || !pose || (pose.height ?? 0) > 0 || walkFrame.jumpQueued) return;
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
    useWalkStore.setState({ view: 'first' });
    useUIStore.setState((state) => ({
      cameraPreset: 'my_seat',
      cameraResetNonce: state.cameraResetNonce + 1,
    }));
    return;
  }
  campfire.setFocusedMember(campfire.focusedMemberId === memberId ? null : memberId);
}
