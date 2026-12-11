import type { CSSProperties } from 'react';
import { Armchair, ArrowUpDown, BedDouble, Bike, DoorOpen, Dumbbell, Footprints, Hand, MousePointerClick, PenLine, Timer } from 'lucide-react';
import { LODGE_FLOORS, LODGE_ROOMS, lodgeFurnitureSpot, type LodgeFurnitureKind } from '../../config/lodge';
import { chooseLodgeFloor, interactWithLodge, nearbyLodge, toggleWalkView, useWalkStore, WALK_VIEW_LABELS } from '../../stores/useWalkStore';
import './lodgeControls.css';

const FURNITURE_ICONS: Record<LodgeFurnitureKind, typeof Armchair> = {
  chair: Armchair, bed: BedDouble, treadmill: Timer, cycle: Bike, press: Dumbbell, punch: Hand, board: PenLine,
};

export function LodgeControls() {
  const floor = useWalkStore((state) => state.localPose?.floor);
  const action = useWalkStore((state) => nearbyLodge(state.localPose, state));
  const resting = useWalkStore((state) => Boolean(state.localPose?.furniture));
  const view = useWalkStore((state) => state.view);
  const lift = useWalkStore((state) => state.lodgeLift);
  if (floor === undefined && !action) return null;

  const spot = floor !== undefined && action ? lodgeFurnitureSpot(floor, action) : undefined;
  const text = action === 'enter' ? 'Vào nhà' : action === 'exit' ? 'Ra ngoài' : action === 'lift' ? 'Vào thang máy'
    : action === 'leave' ? 'Ra khỏi thang máy' : action === 'stand' ? 'Đứng dậy' : spot?.label ?? 'Ngồi ghế';
  const Icon = action === 'enter' || action === 'exit' || action === 'leave' ? DoorOpen : action === 'lift' ? ArrowUpDown
    : action === 'stand' ? Footprints : spot ? FURNITURE_ICONS[spot.kind] : Armchair;

  return <div className="lodge-hud">
    {floor !== undefined && <div className="lodge-floor-indicator" aria-live="polite" style={{ '--floor-tint': LODGE_ROOMS[lift?.target ?? floor].accent } as CSSProperties}>
      <span className="lodge-floor-number" aria-label={`Tầng ${floor}`}>{floor}</span>
      <span>{lift?.target !== undefined ? `Đang ${lift.target > lift.floor ? 'lên' : 'xuống'} tầng ${lift.target} · ${LODGE_ROOMS[lift.target].name}` : LODGE_ROOMS[floor].name}</span>
    </div>}
    {lift && lift.target === undefined && <p className="lodge-lift-hint">
      <MousePointerClick size={15} aria-hidden="true" /> Click nút tầng trên bảng điều khiển trong cabin, hoặc bấm 1–9, 0 (tầng 10), − (sân thượng)
    </p>}
    {lift && <div className="sr-only" role="group" aria-label="Bảng nút thang máy">
      {LODGE_FLOORS.map((level) => <button key={level} type="button" className="focus:not-sr-only" disabled={lift.target !== undefined}
        aria-current={level === lift.floor ? 'location' : undefined} onClick={() => chooseLodgeFloor(level)}>
        Tầng {level}: {LODGE_ROOMS[level].name}
      </button>)}
    </div>}
    <div className="flex flex-wrap justify-end gap-1.5 md:justify-start">
      {resting && <button type="button" className="hearth-pill lodge-action" aria-label="Đổi góc nhìn" title="Đổi góc nhìn (V)" onClick={toggleWalkView}>
        {WALK_VIEW_LABELS[view]}
      </button>}
      {action && <button type="button" className="hearth-pill lodge-action" aria-label={text} onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
        interactWithLodge();
      }}>
        <Icon size={16} aria-hidden="true" /> {text}
        <kbd className="[@media(pointer:coarse)]:hidden" aria-hidden="true">E</kbd>
      </button>}
    </div>
  </div>;
}
