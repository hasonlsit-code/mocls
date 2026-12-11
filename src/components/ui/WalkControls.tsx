import { useEffect } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Footprints } from 'lucide-react';
import { standUp, touchWalkDirections, useWalkStore, type WalkDirection } from '../../stores/useWalkStore';

const DIRECTIONS = [
  { id: 'forward', label: 'Đi tới', Icon: ChevronUp, cell: 'col-start-2 row-start-1' },
  { id: 'left', label: 'Đi sang trái', Icon: ChevronLeft, cell: 'col-start-1 row-start-2' },
  { id: 'back', label: 'Đi lùi', Icon: ChevronDown, cell: 'col-start-2 row-start-2' },
  { id: 'right', label: 'Đi sang phải', Icon: ChevronRight, cell: 'col-start-3 row-start-2' },
] satisfies Array<{ id: WalkDirection; label: string; Icon: typeof ChevronUp; cell: string }>;

export function WalkControls() {
  const walking = useWalkStore((s) => s.localPose !== null);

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
    <div className="fixed left-3 bottom-[9.85rem] md:bottom-[7.7rem] xl:left-5 xl:bottom-[4.1rem] z-20 grid grid-cols-3 gap-1 touch-none [@media(pointer:fine)]:hidden" role="group" aria-label="Điều khiển di chuyển">
      {DIRECTIONS.map(({ id, label, Icon, cell }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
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
    </div>
  );
}
