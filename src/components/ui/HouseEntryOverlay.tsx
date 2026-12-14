import { House } from 'lucide-react';
import { useWalkStore } from '../../stores/useWalkStore';

export function HouseEntryOverlay() {
  const entry = useWalkStore((state) => state.houseEntry);
  if (!entry) return null;

  return (
    <div role="status" className="fixed inset-0 z-[100] grid place-items-center bg-[#101b21] text-ivory">
      <div className="flex flex-col items-center gap-3 px-5 text-center">
        <div className="grid h-14 w-14 place-items-center rounded-2xl border border-campfire/45 bg-[#26343a] text-campfire">
          <House size={25} aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-ivory/75">Đang vào nhà…</p>
        <p className="font-serif text-3xl font-semibold tracking-tight">{entry.title}</p>
        <span aria-hidden="true" className="mt-2 h-5 w-5 rounded-full border-2 border-ivory/20 border-t-campfire motion-safe:animate-spin" />
      </div>
    </div>
  );
}
