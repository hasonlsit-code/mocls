import { useEffect, useRef, useState } from 'react';
import { ChevronsDownUp, ChevronsUpDown, RotateCcw } from 'lucide-react';
import { inCarPark } from '../../config/mapRides';
import { changeGarage, useWalkStore } from '../../stores/useWalkStore';
import './garageControls.css';

export function GarageControls() {
  const nearby = useWalkStore(({ localPose: pose }) => Boolean(pose && !pose.race && pose.floor === undefined && inCarPark(pose.x, pose.z, 2.3)));
  const open = useWalkStore((state) => state.garage.open);
  const busy = useWalkStore((state) => state.garagePending);
  const [confirm, setConfirm] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!confirm || !nearby) return;
    node?.showModal();
    return () => node?.close();
  }, [confirm, nearby]);
  useEffect(() => { if (!nearby) setConfirm(false); }, [nearby]);
  if (!nearby) return null;
  const DoorIcon = open ? ChevronsDownUp : ChevronsUpDown;
  return <>
    <section className="garage-console" aria-label="Điều khiển gara">
      <div className="garage-console-heading">
        <h2>Gara Anh Em</h2><span className="garage-door-status" data-open={open || undefined}>{open ? 'Cửa mở' : 'Cửa đóng'}</span>
      </div>
      <div className="garage-console-actions">
        <button type="button" disabled={busy || confirm} onClick={() => void changeGarage()}><DoorIcon size={17} aria-hidden="true" />{open ? 'Đóng cửa' : 'Mở cửa'}</button>
        <button type="button" disabled={busy || confirm} onClick={() => setConfirm(true)}><RotateCcw size={15} aria-hidden="true" />Đưa xe về gara</button>
      </div>
    </section>
    {confirm && <dialog ref={dialog} className="garage-confirm" aria-labelledby="garage-confirm-title" onCancel={(event) => { event.preventDefault(); setConfirm(false); }}>
      <h2 id="garage-confirm-title">Đưa cả 7 ô tô về showroom?</h2>
      <p>Người đang lái sẽ xuống xe. Nếu đang có cuộc đua, ván đó sẽ kết thúc.</p>
      <div className="garage-console-actions">
        <button type="button" autoFocus onClick={() => setConfirm(false)}>Hủy</button>
        <button type="button" disabled={busy} onClick={async () => { if (await changeGarage(true)) setConfirm(false); }}>Đưa xe về gara</button>
      </div>
    </dialog>}
  </>;
}
