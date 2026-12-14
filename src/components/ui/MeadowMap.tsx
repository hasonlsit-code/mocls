import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { getSeatTransform } from '../../config/constants';
import { DRIVE_ROUTES, MAP_DESTINATIONS, RESERVED_PLOTS, VILLA_TURNAROUND, WALK_ROUTES, type MapPoint } from '../../config/mapRoutes';
import { VILLA_HOUSE, VILLA_LOT, VILLAS } from '../../config/villaDistrict';
import { useAuthStore } from '../../stores/useAuthStore';
import { useWalkStore } from '../../stores/useWalkStore';
import './meadowMap.css';

const width = 720;
const height = 650;
const scale = 9.4;
const pixel = ([x, z]: MapPoint): [number, number] => [341 + x * scale, 402 + z * scale];
const ink = '#203d3e';
const sand = '#ba9b6f';
const road = '#56646a';

function renderMap(ctx: CanvasRenderingContext2D, position: MapPoint | null, selected: number) {
  const rect = ([x, z]: MapPoint, [w, h]: MapPoint, tint: string, turn = 0) => {
    ctx.save();
    ctx.translate(...pixel([x, z]));
    ctx.rotate(turn);
    ctx.fillStyle = tint;
    ctx.fillRect(-w * scale / 2, -h * scale / 2, w * scale, h * scale);
    ctx.restore();
  };
  ctx.fillStyle = '#ebe3d1';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#a492702f';
  ctx.lineWidth = 1;
  for (let x = -30; x <= 36; x += 5) {
    ctx.beginPath(); ctx.moveTo(pixel([x, 0])[0], 0); ctx.lineTo(pixel([x, 0])[0], height); ctx.stroke();
  }
  for (let z = -40; z <= 24; z += 5) {
    ctx.beginPath(); ctx.moveTo(0, pixel([0, z])[1]); ctx.lineTo(width, pixel([0, z])[1]); ctx.stroke();
  }

  for (const lot of RESERVED_PLOTS) {
    const [x, y] = pixel([lot.x - lot.halfX, lot.z - lot.halfZ]);
    ctx.fillStyle = '#d4d5ad';
    ctx.fillRect(x, y, lot.halfX * scale * 2, lot.halfZ * scale * 2);
    ctx.strokeStyle = '#8b9070';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x, y, lot.halfX * scale * 2, lot.halfZ * scale * 2);
    ctx.setLineDash([]);
    ctx.fillStyle = '#48573d';
    ctx.font = '600 12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(lot.name.replace('Quỹ đất ', ''), x + lot.halfX * scale, y + lot.halfZ * scale + 4);
  }

  for (const villa of VILLAS) {
    rect([villa.x, villa.z], [VILLA_LOT.halfX * 2, VILLA_LOT.halfZ * 2], '#cfceaa');
    rect([villa.x, villa.z], [VILLA_HOUSE.halfX * 2, VILLA_HOUSE.halfZ * 2], villa.color);
    ctx.font = '700 15px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    ctx.fillText(String(villa.seat), ...pixel([villa.x, villa.z]));
  }

  ctx.fillStyle = '#8babac';
  ctx.beginPath();
  ctx.ellipse(...pixel([10.4, -4.9]), 3.65 * scale, 3.05 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  rect([-15.65, 4.05], [9.5, 12.9], '#b29e89');
  rect([0, -6.6], [7, 6.1], '#b0997e');
  rect([17.5, 17.8], [11.8, 14.4], '#a7b1a5');
  rect([31.87, 5.9], [8.99, 8.72], '#a7b1a5');
  rect([3.15, 10.95], [2.9, 0.65], '#9b7656');
  rect([10.35, -2.54], [1.47, 3.37], '#b39a78');
  rect([6.35, 5.15], [3.4, 0.55], '#a98e72', 2.25);

  ctx.beginPath();
  ctx.arc(...pixel([VILLA_TURNAROUND.x, VILLA_TURNAROUND.z]), VILLA_TURNAROUND.radius * scale, 0, Math.PI * 2);
  ctx.fillStyle = road;
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [routes, color] of [[WALK_ROUTES, sand], [DRIVE_ROUTES, road]] as const) for (const route of routes) {
    ctx.beginPath();
    route.points.forEach((point, index) => { if (index === 0) ctx.moveTo(...pixel(point)); else ctx.lineTo(...pixel(point)); });
    ctx.lineWidth = route.width * scale * (route.id === 'villa-drive' ? 0.96 : color === road ? 0.74 : 0.84);
    ctx.strokeStyle = color;
    ctx.stroke();
    if (color === road) {
      ctx.setLineDash([5, 8]);
      ctx.strokeStyle = '#e8d19f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.font = '700 15px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  MAP_DESTINATIONS.forEach((destination, index) => {
    const [x, y] = pixel(destination.at);
    ctx.beginPath();
    ctx.arc(x, y, index === selected ? 16 : 12.5, 0, Math.PI * 2);
    ctx.fillStyle = index === selected ? '#785031' : ink;
    ctx.fill();
    ctx.strokeStyle = '#f9efda';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff2d7';
    ctx.fillText(String(index + 1), x, y + 0.3);
  });
  if (position) {
    const [x, y] = pixel(position);
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#277b72';
    ctx.fill();
    ctx.strokeStyle = '#fff4d9';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.font = '700 15px system-ui';
  ctx.fillText('Bắc ↑', width - 39, 27);
}

export function MeadowMap({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const pose = useWalkStore((state) => state.localPose);
  const seat = useAuthStore((state) => state.currentMember?.seat_index);
  const seatPosition = seat === undefined ? undefined : getSeatTransform(seat).position;
  const x = pose?.x ?? seatPosition?.[0];
  const z = pose?.z ?? seatPosition?.[2];
  const destination = MAP_DESTINATIONS[selected];

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  useEffect(() => {
    const ctx = surface.current?.getContext('2d');
    if (ctx) renderMap(ctx, x !== undefined && z !== undefined ? [x, z] : null, selected);
  }, [selected, x, z]);

  function selectPin(event: MouseEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const mx = (event.clientX - bounds.left) / bounds.width * width;
    const my = (event.clientY - bounds.top) / bounds.height * height;
    const distances = MAP_DESTINATIONS.map(({ at }) => {
      const [px, py] = pixel(at);
      return Math.hypot(mx - px, my - py);
    });
    const nearest = Math.min(...distances);
    if (nearest < 25) setSelected(distances.indexOf(nearest));
  }

  return <dialog className="meadow-map" ref={dialog} aria-labelledby="meadow-map-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header>
      <h2 id="meadow-map-title">Bản đồ Bình Nguyên</h2>
      <button className="meadow-map-close" type="button" aria-label="Đóng bản đồ" onClick={onClose} autoFocus><X size={21} aria-hidden="true" /></button>
    </header>
    <div className="meadow-map-grid">
      <div>
        <canvas ref={surface} width={width} height={height} onClick={selectPin} role="img" aria-label="Sơ đồ các tuyến đường, địa điểm và vị trí của bạn" />
        <ul className="meadow-map-key">
          <li><i className="meadow-key-walking" />Lối đi bộ</li>
          <li><i className="meadow-key-driving" />Đường ô tô</li>
          <li><i className="meadow-key-plot" />Quỹ đất và biệt thự</li>
          <li><i className="meadow-key-position" />Bạn đang ở đây</li>
        </ul>
      </div>
      <section aria-label="Các địa điểm">
        <div className="meadow-map-places">
          {MAP_DESTINATIONS.map(({ id, name }, index) => (
            <button key={id} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}><span>{index + 1}</span>{name}</button>
          ))}
        </div>
        <p className="meadow-map-hint" aria-live="polite">{destination.hint}</p>
      </section>
    </div>
  </dialog>;
}
