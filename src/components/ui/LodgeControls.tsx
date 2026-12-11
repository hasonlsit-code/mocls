import { type CSSProperties, useEffect, useRef } from 'react';
import { Armchair, ArrowUpDown, BedDouble, Bike, BookOpen, Building2, Code2, DoorOpen, Dumbbell, Footprints, Gamepad2, Gem, Sofa, Video, X } from 'lucide-react';
import { LODGE, LODGE_FLOORS, LODGE_ROOMS } from '../../config/lodge';
import { chooseLodgeFloor, closeLodgeLift, interactWithLodge, nearbyLodge, toggleWalkView, useWalkStore, WALK_VIEW_LABELS } from '../../stores/useWalkStore';
import './lodgeControls.css';

const floorIcons = [Sofa, BookOpen, Gamepad2, Video, Dumbbell, Code2, Bike, Gem];

export function LodgeControls() {
  const floor = useWalkStore((state) => state.localPose?.floor);
  const action = useWalkStore((state) => nearbyLodge(state.localPose, state));
  const resting = useWalkStore((state) => Boolean(state.localPose?.furniture));
  const view = useWalkStore((state) => state.view);
  const lift = useWalkStore((state) => state.lodgeLift);
  if (lift || (floor === undefined && !action)) return null;

  const text = action === 'enter' ? 'Vào nhà' : action === 'exit' ? 'Ra ngoài' : action === 'lift' ? 'Mở thang máy'
    : action === 'stand' ? 'Đứng dậy' : action === 'bed' ? 'Nằm nghỉ' : 'Ngồi ghế';
  const Icon = action === 'enter' || action === 'exit' ? DoorOpen : action === 'lift' ? ArrowUpDown
    : action === 'stand' ? Footprints : action === 'bed' ? BedDouble : Armchair;

  return <div className="lodge-hud">
    {floor !== undefined && <div className="lodge-floor-indicator" aria-live="polite" style={{ '--floor-tint': LODGE_ROOMS[floor].accent } as CSSProperties}>
      <span className="lodge-floor-number" aria-label={`Tầng ${floor}`}>{floor}</span>
      <span>{LODGE_ROOMS[floor].name}</span>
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

export function LodgeLiftDialog() {
  const trip = useWalkStore((state) => state.lodgeLift);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = trip !== null;
  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, [open]);

  if (!trip) return null;
  const floors = [...LODGE_FLOORS].reverse();
  const target = trip.to;
  return <dialog ref={dialog} className="lodge-lift" aria-labelledby="lodge-lift-title" onCancel={(event) => {
    event.preventDefault();
    closeLodgeLift();
  }}>
    <header className="lodge-lift-header">
      <div className="lodge-lift-emblem"><Building2 size={23} strokeWidth={1.6} aria-hidden="true" /></div>
      <div><div className="lodge-lift-building">{LODGE.name}</div><h2 id="lodge-lift-title">Thang máy</h2></div>
      <button className="lodge-lift-close" type="button" aria-label="Đóng thang máy" disabled={target !== undefined} onClick={closeLodgeLift}><X size={20} /></button>
    </header>
    <div className="lodge-lift-readout" aria-live="polite">
      <ArrowUpDown size={17} aria-hidden="true" />
      <span>{target === undefined ? <>Bạn đang ở tầng <strong>{trip.from}</strong>. Chọn tầng muốn đến.</>
        : <>Đang {target > trip.from ? 'lên' : 'xuống'} tầng <strong>{target}</strong></>}</span>
      {target !== undefined && <span className="lodge-lift-progress" style={{ '--lift-duration': `${trip.duration}ms` } as CSSProperties} aria-hidden="true" />}
    </div>
    <ol className="lodge-lift-floors" reversed>
      {floors.map((floor) => {
        const room = LODGE_ROOMS[floor];
        const Icon = floorIcons[floor - 1];
        return <li key={floor}>
          <button type="button" aria-label={`Tầng ${floor}: ${room.name}`} aria-current={floor === trip.from ? 'location' : undefined}
            data-target={target === floor || undefined} disabled={target !== undefined} onClick={() => chooseLodgeFloor(floor)}
            style={{ '--floor-tint': room.accent } as CSSProperties}>
            <span className="lodge-lift-index" aria-hidden="true">{floor}</span>
            <span className="lodge-lift-copy"><strong>{room.name}</strong><small>{room.detail}</small></span>
            <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </li>;
      })}
    </ol>
  </dialog>;
}
