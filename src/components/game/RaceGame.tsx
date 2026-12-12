import { useEffect, useRef, type CSSProperties } from 'react';
import { AudioLines, Camera, Flag, LogOut, RotateCcw, Timer, Trophy, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { CAR_MODELS } from '../../config/mapRides';
import { atRaceGate, raceAt, RACE_CAPACITY, RACE_LAPS, RACE_NAME, RACE_POINTS, RACE_SPEED, RACE_START, RACE_TOTAL, raceTime } from '../../config/raceTrack';
import { vehicleGear } from '../../services/vehicleAudio';
import { closeRacePanel, openRacePanel, raceLap, raceTouch, resetRaceCar, sendRaceAction, useRaceStore } from '../../stores/useRaceStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import { soundCarHorn, toggleWalkView, useWalkStore } from '../../stores/useWalkStore';
import type { RaceDriver } from '../../types/raceGame';
import './raceGame.css';

const order = (a: RaceDriver, b: RaceDriver) => Number(Boolean(a.left)) - Number(Boolean(b.left)) ||
  (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity) || b.distance - a.distance || a.slot - b.slot;

const minX = Math.min(...RACE_POINTS.map((p) => p.x));
const maxX = Math.max(...RACE_POINTS.map((p) => p.x));
const minZ = Math.min(...RACE_POINTS.map((p) => p.z));
const maxZ = Math.max(...RACE_POINTS.map((p) => p.z));
const streakAngles = [-168, -149, -130, -112, -88, -72, -54, 47, 65, 83, 105, 124, 143, 164];
const speedBars = Array.from({ length: 18 }, (_, index) => index + 1);

function RaceVelocity({ speed, boosting }: { speed: number; boosting: boolean }) {
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const intensity = Math.max(0, Math.min(1, (speed - 85) / 84));
  if (reducedMotion || (!boosting && intensity === 0)) return null;
  return <div className="race-velocity" data-boosting={boosting || undefined} aria-hidden="true"
    style={{ '--intensity': intensity, '--streak-time': `${0.82 - intensity * 0.38}s` } as CSSProperties}>
    {streakAngles.map((angle, index) => <i key={angle} style={{
      '--angle': `${angle}deg`, '--offset': `${-(index % 7) * 0.13}s`, '--length': `${2.7 + index % 4 * 1.45}vmin`,
    } as CSSProperties} />)}
  </div>;
}

function RaceMap({ distance, drivers, member }: { distance: number; drivers: RaceDriver[]; member?: string }) {
  const element = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = element.current?.getContext('2d');
    if (!ctx) return;
    const coordinates = (x: number, z: number): [number, number] => [18 + 224 * (x - minX) / (maxX - minX), 15 + 164 * (z - minZ) / (maxZ - minZ)];
    ctx.clearRect(0, 0, 260, 194);
    ctx.beginPath();
    RACE_POINTS.forEach((point, index) => {
      const [x, y] = coordinates(point.x, point.z);
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#71888a';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#27444b';
    ctx.stroke();
    const marker = (distanceOnRoad: number, color: string, size: number) => {
      const point = raceAt(distanceOnRoad + RACE_START);
      ctx.beginPath(); ctx.arc(...coordinates(point.x, point.z), size, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    };
    marker(0, '#f5e6c9', 4);
    for (const driver of drivers) if (!driver.left && driver.memberId !== member) marker(driver.distance, '#efaf6f', 6);
    marker(distance, '#55f0d5', 7.7);
  }, [distance, drivers, member]);
  return <canvas ref={element} width={260} height={194} className="race-map" aria-label="Bản đồ Đèo Mây và vị trí các xe" />;
}

export function RaceHud() {
  const race = useWalkStore((state) => state.localPose?.race);
  const nearby = useWalkStore((state) => {
    const pose = state.localPose;
    return !!pose && !pose.race && pose.floor === undefined && atRaceGate(pose.x, pose.z);
  });
  const hud = useRaceStore((state) => state.hud);
  const room = useRaceStore((state) => state.view?.room);
  const member = useAuthStore((state) => state.currentMember?.id);
  const muted = useUIStore((state) => state.isMuted);
  const toggleMute = useUIStore((state) => state.toggleMute);
  const participant = room?.drivers.find((driver) => driver.memberId === member && !driver.left);
  if (!race) return nearby || (room?.phase === 'waiting' && participant) ? <button className="race-gate-button" type="button" aria-label={participant && room?.phase === 'waiting' ? 'Phòng đua' : `Bãi đua ${RACE_NAME}`} onClick={(event) => {
    if (event.detail > 0) event.currentTarget.blur();
    openRacePanel();
  }}><Flag size={17} aria-hidden="true" /> {participant && room?.phase === 'waiting' ? `Phòng đua ${room.drivers.length}/${RACE_CAPACITY}` : `Bãi đua ${RACE_NAME}`} <kbd>E</kbd></button> : null;
  const drivers = room?.drivers ?? [];
  const position = [...drivers.map((item) => item.memberId === member && item.finishMs === undefined ? { ...item, distance: hud.distance } : item)].sort(order).findIndex((driver) => driver.memberId === member) + 1;
  const elapsed = participant?.finishMs ?? hud.elapsed;
  const finished = participant?.finishMs !== undefined || room?.phase === 'finished';
  const pace = Math.round(Math.abs(hud.speed) * 3.6);
  const filledBars = Math.round(pace / (RACE_SPEED.boosted * 3.6) * speedBars.length);
  const volumeLabel = muted ? 'Bật âm thanh' : 'Tắt âm thanh';
  return <div className="race-hud">
    <RaceVelocity speed={pace} boosting={hud.boosting} />
    <div className="race-readings" data-boosting={hud.boosting || undefined} data-impact={hud.impact > 0.17 || undefined}>
      <div className="race-timing"><span>Vòng <strong>{raceLap(hud.distance)}/{RACE_LAPS}</strong></span><span>Hạng <strong>{position || '–'}/{drivers.length || '–'}</strong></span><time>{raceTime(elapsed).slice(0, -1)}</time></div>
      <div className="race-pace">
        <strong>{pace}</strong><span>km/h</span>
        <div className="race-gear"><span>Số</span><b>{hud.speed < -0.2 ? 'R' : pace > 0 ? vehicleGear(pace) : 'N'}</b></div>
      </div>
      <div className="race-speed-bars" aria-hidden="true">
        {speedBars.map((bar) => <i key={bar} data-filled={bar <= filledBars || undefined} data-turbo={bar > 12 || undefined} />)}
      </div>
      <div className="race-energy" data-boosting={hud.boosting || undefined}>
        <Zap size={16} aria-hidden="true" />
        <div className="race-energy-track" role="progressbar" aria-label="Năng lượng tăng tốc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.mana)}><span style={{ width: `${hud.mana}%` }} /></div>
        <span>{hud.impact > 0.17 ? 'Va chạm' : hud.boosting ? 'Tăng tốc' : hud.charging ? 'Cua đẹp' : `${Math.floor(hud.mana)}%`}</span>
      </div>
    </div>
    <RaceMap distance={hud.distance} drivers={drivers} member={member} />
    {hud.startsIn > 0 && <div className="race-countdown" role="status"><Flag size={25} aria-hidden="true" /><strong>{Math.ceil(hud.startsIn / 1000)}</strong><span>Chuẩn bị xuất phát</span></div>}
    <div className="race-actions">
      <button type="button" className="race-tool" aria-label="Bấm còi" title="Bấm còi (B)" onClick={() => soundCarHorn()}><AudioLines size={17} aria-hidden="true" /></button>
      <button type="button" className="race-tool" aria-label={volumeLabel} title={volumeLabel} onClick={toggleMute}>{muted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}</button>
      <button type="button" className="race-tool" aria-label="Đổi góc nhìn" title="Đổi góc nhìn (V)" onClick={toggleWalkView}><Camera size={17} aria-hidden="true" /></button>
      <button type="button" className="race-tool" aria-label="Đưa xe về giữa đường" title="Đưa xe về giữa đường (R)" disabled={finished} onClick={resetRaceCar}><RotateCcw size={17} aria-hidden="true" /></button>
      <button type="button" className="race-tool" title="Phòng đua (E)" onClick={openRacePanel}><Flag size={16} aria-hidden="true" /> {finished ? 'Kết quả' : 'Phòng đua'}</button>
    </div>
    <button className="race-boost" type="button" aria-label="Giữ để tăng tốc" disabled={finished || hud.startsIn > 0 || (hud.mana < 22 && !hud.boosting)}
      onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); raceTouch.boost = true; }}
      onPointerUp={() => { raceTouch.boost = false; }} onPointerCancel={() => { raceTouch.boost = false; }} onLostPointerCapture={() => { raceTouch.boost = false; }}>
      <Zap size={23} aria-hidden="true" /><span>Tăng tốc</span>
    </button>
    <div className="race-keys"><span><kbd>Shift</kbd> Tăng tốc</span><span><kbd>B</kbd> Còi</span><span><kbd>R</kbd> Đặt lại xe</span></div>
  </div>;
}

export function RaceDialog() {
  const open = useRaceStore((state) => state.open);
  const busy = useRaceStore((state) => state.busy);
  const view = useRaceStore((state) => state.view);
  const error = useRaceStore((state) => state.error);
  const currentMember = useAuthStore((state) => state.currentMember);
  const seats = useAuthStore((state) => state.seats);
  const mode = useAuthStore((state) => state.mode);
  const onTrack = useWalkStore((state) => Boolean(state.localPose?.race));
  const atGateWithCar = useWalkStore((state) => {
    const pose = state.localPose;
    return !!pose && !pose.race && pose.ride?.kind === 'car' && atRaceGate(pose.x, pose.z);
  });
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, [open]);
  if (!open) return null;
  const room = view?.room;
  const drivers = [...(room?.drivers ?? [])].sort(room?.phase === 'waiting' ? (a, b) => a.slot - b.slot : order);
  const local = drivers.find((item) => item.memberId === currentMember?.id && !item.left);
  const finished = drivers.filter((item) => item.finishMs !== undefined).sort(order);
  const winner = finished[0];
  const name = (id: string) => seats.find((member) => member.id === id)?.full_name ?? 'Tay đua';
  const waiting = room?.phase === 'waiting';
  const racing = room?.phase === 'running';
  const full = drivers.length >= RACE_CAPACITY;

  return <dialog className="race-dialog" ref={dialog} aria-labelledby="race-title" onCancel={(event) => { event.preventDefault(); closeRacePanel(); }}>
    <header className="race-banner">
      <div className="race-badge"><Flag size={28} strokeWidth={1.6} aria-hidden="true" /></div>
      <div><h2 id="race-title">Đường đua {RACE_NAME}</h2><p>{RACE_LAPS} vòng · {(RACE_TOTAL / 1000).toFixed(1).replace('.', ',')} km · 2–{RACE_CAPACITY} tay đua</p></div>
      <button type="button" className="race-close" aria-label="Đóng bảng đua" onClick={closeRacePanel}><X size={21} aria-hidden="true" /></button>
    </header>
    <div className="race-dialog-content">
      <section aria-label="Phòng đua">
        <h3><Flag size={17} aria-hidden="true" />{waiting ? `Vạch xuất phát · ${drivers.length}/${RACE_CAPACITY}` : racing ? 'Thứ hạng trong ván' : 'Phòng đua'}</h3>
        {winner && <p className="race-winner"><Trophy size={17} aria-hidden="true" /> {name(winner.memberId)} về nhất với {raceTime(winner.finishMs!)}</p>}
        {!drivers.length ? <p className="race-empty">{view ? 'Chưa có phòng đang chờ.' : mode === 'static_demo' ? 'Hãy vào máy chủ Bình Nguyên để đua cùng bạn bè.' : error ? 'Thử mở lại bảng đua.' : 'Đang tải phòng đua…'}</p>
          : <ol className="race-list">{drivers.map((driver, index) => <li key={driver.memberId}>
            <span className="race-index">{index + 1}</span>
            <span className="race-driver"><strong>{name(driver.memberId)}</strong><small>{CAR_MODELS[driver.carId].name}{waiting && driver.memberId === room.host ? ' · Chủ phòng' : ''}</small></span>
            <span className="race-result">{driver.finishMs !== undefined ? raceTime(driver.finishMs) : driver.left || room?.phase === 'finished' ? 'Chưa về đích' : racing ? `Vòng ${raceLap(Math.max(0, driver.distance))}/${RACE_LAPS}` : 'Đang chờ'}</span>
          </li>)}</ol>}
        <div className="race-room-actions">
          {waiting && local && local.memberId === room.host && <button className="race-primary" type="button" disabled={busy || drivers.length < 2} onClick={() => void sendRaceAction('start')}><Flag size={16} /> Bắt đầu</button>}
          {view && waiting && !local && atGateWithCar && !full && <button className="race-primary" type="button" disabled={busy} onClick={() => void sendRaceAction('join')}>Vào phòng</button>}
          {view && !waiting && !racing && atGateWithCar && <button className="race-primary" type="button" disabled={busy} onClick={() => void sendRaceAction('create')}>Tạo phòng</button>}
          {(onTrack || (waiting && local)) && <button className="race-secondary" type="button" disabled={busy} onClick={() => void sendRaceAction('leave')}><LogOut size={16} /> {onTrack ? 'Về cổng' : 'Rời phòng'}</button>}
        </div>
        {waiting && local && drivers.length < 2 && <p className="race-note">Chờ thêm một tay đua để bắt đầu.</p>}
        {!onTrack && !local && view && !atGateWithCar && <p className="race-note">Lái ô tô từ bãi xe tới cổng để tham gia.</p>}
        {error && <p className="race-error" role="alert">{error}</p>}
      </section>
      <section aria-label="Kỷ lục Đèo Mây">
        <h3><Timer size={18} aria-hidden="true" />Kỷ lục Đèo Mây</h3>
        {!view?.records.length ? <p className="race-empty">Kết quả sẽ xuất hiện khi có người hoàn thành {RACE_LAPS} vòng.</p> : <ol className="race-list race-records">{view.records.map((record, index) =>
          <li key={record.memberId}><span className="race-index">{index + 1}</span><span className="race-driver"><strong>{name(record.memberId)}</strong><small>{CAR_MODELS[record.carId].name}</small></span><time className="race-result">{raceTime(record.timeMs)}</time></li>)}</ol>}
      </section>
    </div>
  </dialog>;
}
