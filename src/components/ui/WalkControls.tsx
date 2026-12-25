import { useEffect } from 'react';
import { Armchair, AudioLines, Bike, Camera, CarFront, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Footprints, Zap } from 'lucide-react';
import { getRideId, MAP_RIDES } from '../../config/mapRides';
import { interactWithRide, isRideOccupied, nearbyRide, soundCarHorn, standUp, toggleSprint, toggleSwingPush, toggleWalkView, touchWalkDirections, useWalkStore, WALK_VIEW_LABELS, type WalkDirection } from '../../stores/useWalkStore';
import { LodgeControls } from './LodgeControls';
import { useAuthStore } from '../../stores/useAuthStore';
import { useRaceStore } from '../../stores/useRaceStore';

const DIRECTIONS = [
  { id: 'forward', label: 'Đi tới', Icon: ChevronUp, cell: 'col-start-2 row-start-1' },
  { id: 'left', label: 'Đi sang trái', Icon: ChevronLeft, cell: 'col-start-1 row-start-2' },
  { id: 'back', label: 'Đi lùi', Icon: ChevronDown, cell: 'col-start-2 row-start-2' },
  { id: 'right', label: 'Đi sang phải', Icon: ChevronRight, cell: 'col-start-3 row-start-2' },
] satisfies Array<{ id: WalkDirection; label: string; Icon: typeof ChevronUp; cell: string }>;

const VEHICLE_LABELS = { forward: 'Tiến xe', back: 'Lùi xe', left: 'Rẽ trái', right: 'Rẽ phải' };

function RideControls() {
  const racing = useWalkStore((state) => Boolean(state.localPose?.race));
  const memberId = useAuthStore((state) => state.currentMember?.id);
  const waiting = useRaceStore((state) => state.view?.room?.phase === 'waiting' && state.view.room.teams.some((team) => team.driverId === memberId || team.navigatorId === memberId));
  const ride = useWalkStore((state) => state.localPose?.ride ? getRideId(state.localPose.ride) : null);
  const nearby = useWalkStore((state) => nearbyRide(state.localPose, state));
  const pending = useWalkStore((state) => state.ridePending);
  const pumping = useWalkStore((state) => state.swingPush);
  const view = useWalkStore((state) => state.view);
  const occupied = useWalkStore((state) => nearby !== null && isRideOccupied(nearby, state));
  const id = ride ?? nearby;
  if (!id || racing || (ride && waiting)) return null;
  const { kind, label, exit } = MAP_RIDES[id];
  const Icon = kind === 'car' ? CarFront : kind === 'bike' ? Bike : Armchair;
  const text = pending ? 'Đang giữ chỗ…' : occupied ? 'Đang có người dùng' : ride ? exit : label;
  return (
    <div className={`fixed right-3 z-20 flex max-w-[calc(100vw-9rem)] flex-wrap items-center justify-end gap-1.5 md:right-auto md:left-[10.85rem] md:max-w-none ${ride ? 'bottom-[3.6rem] md:bottom-[5.15rem] xl:bottom-[4.25rem]' : 'bottom-[7.1rem] md:bottom-[8rem] xl:bottom-[4.2rem]'}`}>
      {ride && kind !== 'swing' && <span className="hearth-pill hidden rounded-full px-3 py-2 text-[11px] text-ivory/80 [@media(pointer:fine)]:inline">W/S tiến lùi · A/D rẽ</span>}
      {ride === 'swing' && <button type="button" aria-pressed={pumping} onClick={toggleSwingPush} className="hearth-pill min-h-10 rounded-full px-3 text-xs font-semibold text-ivory aria-pressed:border-campfire aria-pressed:text-campfire-glow">
        Đung đưa
      </button>}
      {ride && kind === 'car' && <button type="button" aria-label="Bấm còi" title="Bấm còi (B)" onClick={() => soundCarHorn()} className="hearth-pill grid min-h-10 min-w-10 place-items-center rounded-full text-campfire">
        <AudioLines size={17} aria-hidden="true" />
      </button>}
      {ride && <button type="button" aria-label="Đổi góc nhìn" title="Đổi góc nhìn (V)" onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
        toggleWalkView();
      }} className="hearth-pill flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ivory">
        <Camera size={15} className="text-campfire" aria-hidden="true" /> {WALK_VIEW_LABELS[view]}
      </button>}
      <button type="button" disabled={pending || occupied} aria-label={text} onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
        interactWithRide();
      }} className="hearth-pill flex min-h-10 items-center gap-2 rounded-full border-campfire/45 px-3 text-xs font-semibold text-ivory disabled:opacity-60">
        <Icon size={16} className="text-campfire" aria-hidden="true" /> {text}
        {!pending && !occupied && <kbd className="rounded border border-ivory/20 px-1 text-[10px] text-ivory/75 [@media(pointer:coarse)]:hidden" aria-hidden="true">E</kbd>}
      </button>
    </div>
  );
}

export function WalkControls() {
  const walking = useWalkStore((s) => s.localPose !== null);
  const raceRole = useWalkStore((s) => s.localPose?.raceRole);
  const ride = useWalkStore((s) => s.localPose?.ride?.kind);
  const sprint = useWalkStore((s) => s.sprintEnabled);
  const resting = useWalkStore((s) => Boolean(s.localPose?.furniture || s.localPose?.lift));

  useEffect(() => () => { touchWalkDirections.clear(); }, []);

  if (!walking) return (
    <div className="fixed left-3 bottom-[7.25rem] xl:left-5 xl:bottom-[4.1rem] z-20 flex flex-col items-start gap-2">
      <button
        type="button"
        title="Đứng dậy (Q)"
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur();
          standUp();
        }}
        className="hearth-pill rounded-full px-3.5 py-2 text-xs font-semibold text-ivory flex items-center gap-1.5 cursor-pointer"
      >
        <Footprints size={15} className="text-campfire" /> Đứng dậy
      </button>
    </div>
  );

  return (
    <>
    {ride !== 'swing' && raceRole !== 'navigator' && !resting && <div className="fixed left-3 bottom-[9.85rem] md:bottom-[7.7rem] xl:left-5 xl:bottom-[4.1rem] z-20 grid grid-cols-3 gap-1 touch-none [@media(pointer:fine)]:hidden" role="group" aria-label={ride ? 'Điều khiển xe' : 'Điều khiển di chuyển'}>
      {DIRECTIONS.map(({ id, label, Icon, cell }) => (
        <button
          key={id}
          type="button"
          aria-label={ride ? VEHICLE_LABELS[id] : label}
          className={`hearth-pill grid h-11 w-11 place-items-center rounded-xl text-ivory active:text-campfire ${cell}`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            touchWalkDirections.set(event.pointerId, id);
          }}
          onPointerUp={(event) => { touchWalkDirections.delete(event.pointerId); }}
          onPointerCancel={(event) => { touchWalkDirections.delete(event.pointerId); }}
          onLostPointerCapture={(event) => { touchWalkDirections.delete(event.pointerId); }}
        >
          <Icon size={22} aria-hidden="true" />
        </button>
      ))}
    </div>}
    {!ride && !resting && <button type="button" aria-pressed={sprint} title="Giữ Shift khi di chuyển để chạy" onClick={(event) => {
      if (event.detail > 0) event.currentTarget.blur();
      toggleSprint();
    }} className="hearth-pill fixed bottom-[7.25rem] left-3 z-20 flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ivory aria-pressed:border-campfire aria-pressed:text-campfire-glow xl:bottom-[4.1rem] xl:left-5">
      <Zap size={15} className="text-campfire" aria-hidden="true" /> Chạy
      <kbd className="rounded border border-ivory/20 px-1 text-[10px] [@media(pointer:coarse)]:hidden" aria-hidden="true">Shift</kbd>
    </button>}
    <RideControls />
    <LodgeControls />
    </>
  );
}
