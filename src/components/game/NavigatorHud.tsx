import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  ArrowUpRight,
  CornerUpLeft,
  CornerUpRight,
  Droplets,
  Mountain,
  MoveUp,
} from 'lucide-react';
import {
  projectRace,
  raceAt,
  raceDelta,
  RACE_CLIFFS,
  RACE_LAPS,
  RACE_LENGTH,
  RACE_MUD_ZONES,
  RACE_NOTES,
  RACE_PADS,
  RACE_POINTS,
  RACE_TOTAL,
  ROAD_LEFT,
  ROAD_RIGHT,
  raceTime,
  type RacePaceNote,
} from '../../config/raceTrack';
import { WASHER_COOLDOWN_MS } from '../../config/rallyMud';
import {
  navigatorSmoothCar,
  raceLap,
  rallyTelemetries,
  sendRallyCallout,
  sendWasherAssist,
  useRaceStore,
} from '../../stores/useRaceStore';
import type { RaceTeam, RallyCalloutKind } from '../../types/raceGame';

function projectHeadingUp(wx: number, wz: number, cx: number, cz: number, yaw: number, centerX: number, centerY: number, scale: number): [number, number] {
  const dx = wx - cx;
  const dz = wz - cz;
  const fwd = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const right = -dx * Math.cos(yaw) + dz * Math.sin(yaw);
  return [centerX + right * scale, centerY - fwd * scale];
}

function PaceArrow({ turn, severity }: { turn: RacePaceNote['turn']; severity: number }) {
  const color = severity <= 2 ? '#ff6148' : severity <= 3 ? '#ffbe4f' : severity <= 4 ? '#f2df68' : '#71f0c4';
  if (turn === 'left') return <CornerUpLeft size={34} style={{ color }} aria-hidden="true" />;
  if (turn === 'right') return <CornerUpRight size={34} style={{ color }} aria-hidden="true" />;
  if (turn === 's_left' || turn === 's_right') return <ArrowUpRight size={34} style={{ color }} aria-hidden="true" />;
  return <MoveUp size={34} style={{ color }} aria-hidden="true" />;
}

const CALLOUT_BUTTONS: ReadonlyArray<{ kind: RallyCalloutKind; label: string; keyHint: string; cls: string; Icon: typeof ArrowBigLeft }> = [
  { kind: 'left', label: 'Trái gắt', keyHint: 'A', cls: 'is-turn', Icon: ArrowBigLeft },
  { kind: 'right', label: 'Phải gắt', keyHint: 'D', cls: 'is-turn', Icon: ArrowBigRight },
  { kind: 'brake', label: 'Phanh!', keyHint: 'S', cls: 'is-danger', Icon: ArrowBigDown },
  { kind: 'gas', label: 'Ga mạnh', keyHint: 'W', cls: 'is-go', Icon: ArrowBigUp },
  { kind: 'cliff', label: 'Coi chừng vực!', keyHint: 'Q', cls: 'is-cliff', Icon: Mountain },
];

export function NavigatorHud({ teams, myTeamId }: { teams: RaceTeam[]; myTeamId: string | null }) {
  const radarRef = useRef<HTMLCanvasElement>(null);
  const hud = useRaceStore((s) => s.hud);
  const pace = Math.round(Math.abs(hud.speed) * 3.6);
  const washRatio = Math.min(1, hud.washerCooldown / WASHER_COOLDOWN_MS);
  const washReady = hud.washerCooldown <= 0;
  const elapsed = hud.elapsed;
  const myTeam = teams.find((t) => t.teamId === myTeamId);
  const position = [...teams]
    .map((t) => (t.teamId === myTeamId && t.finishMs === undefined ? { ...t, distance: hud.distance } : t))
    .sort((a, b) => Number(Boolean(a.left)) - Number(Boolean(b.left)) || (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity) || b.distance - a.distance)
    .findIndex((t) => t.teamId === myTeamId) + 1;

  // Upcoming 3 WRC pace notes computed from current track distance
  const currentProj = navigatorSmoothCar.valid ? projectRace(navigatorSmoothCar.x, navigatorSmoothCar.z) : null;
  const trackDist = currentProj?.distance ?? 24;
  const upcoming = [...RACE_NOTES]
    .map((note) => ({ note, ahead: raceDelta(trackDist, note.distance) }))
    .map((item) => ({ ...item, ahead: item.ahead < -24 ? item.ahead + RACE_LENGTH : item.ahead }))
    .filter((item) => item.ahead >= -18)
    .sort((a, b) => a.ahead - b.ahead)
    .slice(0, 3);

  // 60fps Heading-Up Tactical Radar Canvas
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const canvas = radarRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const cx = w * 0.5;
          const cy = h * 0.72; // Place car near bottom so Navigator sees ~290m ahead!
          const scale = 1.08;
          const carX = navigatorSmoothCar.valid ? navigatorSmoothCar.x : raceAt(24).x;
          const carZ = navigatorSmoothCar.valid ? navigatorSmoothCar.z : raceAt(24).z;
          const yaw = navigatorSmoothCar.valid ? navigatorSmoothCar.yaw : raceAt(24).yaw;

          // Deep tactical background + range rings
          ctx.fillStyle = '#0c1c20';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(84, 232, 212, 0.14)';
          ctx.lineWidth = 1;
          for (const dist of [75, 150, 225, 300]) {
            ctx.beginPath();
            ctx.arc(cx, cy, dist * scale, Math.PI, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(130, 220, 208, 0.45)';
            ctx.font = '10px ui-monospace, monospace';
            ctx.fillText(`${dist}m`, cx + 4, cy - dist * scale + 12);
          }

          // Track asphalt ribbon
          ctx.beginPath();
          RACE_POINTS.forEach((p, idx) => {
            const [px, py] = projectHeadingUp(p.x, p.z, carX, carZ, yaw, cx, cy, scale);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.lineJoin = 'round';
          ctx.lineWidth = 22;
          ctx.strokeStyle = '#36464a';
          ctx.stroke();
          ctx.lineWidth = 16;
          ctx.strokeStyle = '#232f33';
          ctx.stroke();

          // Center dashed line
          ctx.setLineDash([7, 9]);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(235, 222, 195, 0.45)';
          ctx.stroke();
          ctx.setLineDash([]);

          // Nitro boost strips (Cyan)
          for (const pad of RACE_PADS) {
            const p = raceAt(pad.at * RACE_LENGTH, pad.side);
            const [px, py] = projectHeadingUp(p.x, p.z, carX, carZ, yaw, cx, cy, scale);
            ctx.fillStyle = '#4cf0d6';
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Mud zones (Bold Brown patches on exact left/right lane!)
          for (const zone of RACE_MUD_ZONES) {
            const start = zone.at * RACE_LENGTH - zone.length / 2;
            const steps = 6;
            ctx.beginPath();
            for (let i = 0; i <= steps; i += 1) {
              const p = raceAt(start + (zone.length * i) / steps, zone.side);
              const [px, py] = projectHeadingUp(p.x, p.z, carX, carZ, yaw, cx, cy, scale);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.lineCap = 'round';
            ctx.lineWidth = Math.max(7, zone.width * scale * 0.92);
            ctx.strokeStyle = 'rgba(138, 79, 32, 0.85)';
            ctx.stroke();
            const mid = raceAt(zone.at * RACE_LENGTH, zone.side);
            const [mx, my] = projectHeadingUp(mid.x, mid.z, carX, carZ, yaw, cx, cy, scale);
            if (my > 14 && my < h - 14 && mx > 18 && mx < w - 18) {
              ctx.fillStyle = '#ffd1a3';
              ctx.font = 'bold 9px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('BÙN', mx, my + 3);
            }
          }

          // Open Cliff Drop-Offs (Bold RED danger lines on EXACT left/right edge!)
          for (const cliff of RACE_CLIFFS) {
            const steps = 16;
            ctx.beginPath();
            for (let i = 0; i <= steps; i += 1) {
              const d = cliff.from + ((cliff.to - cliff.from) * i) / steps;
              const base = raceAt(d);
              const p = raceAt(d, cliff.side * (base.half + 1.4));
              const [px, py] = projectHeadingUp(p.x, p.z, carX, carZ, yaw, cx, cy, scale);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#ff3e2d';
            ctx.setLineDash([8, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
            const midD = (cliff.from + cliff.to) / 2;
            const midBase = raceAt(midD);
            const midP = raceAt(midD, cliff.side * (midBase.half + 8));
            const [lx, ly] = projectHeadingUp(midP.x, midP.z, carX, carZ, yaw, cx, cy, scale);
            if (ly > 14 && ly < h - 14 && lx > 22 && lx < w - 22) {
              ctx.fillStyle = '#ff8a7a';
              ctx.font = 'bold 10px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('VỰC', lx, ly);
            }
          }

          // Blind crest warning triangles (Yellow)
          for (const note of RACE_NOTES) {
            if (!note.blindCrest) continue;
            const p = raceAt(note.distance);
            const [cx0, cy0] = projectHeadingUp(p.x, p.z, carX, carZ, yaw, cx, cy, scale);
            if (cy0 < 12 || cy0 > h - 12 || cx0 < 12 || cx0 > w - 12) continue;
            ctx.fillStyle = '#ffd447';
            ctx.beginPath();
            ctx.moveTo(cx0, cy0 - 7);
            ctx.lineTo(cx0 - 6, cy0 + 4);
            ctx.lineTo(cx0 + 6, cy0 + 4);
            ctx.closePath();
            ctx.fill();
          }

          // Rival cars (Amber dots)
          for (const [tid, tel] of rallyTelemetries) {
            if (tid === myTeamId || performance.now() - tel.receivedAt > 3000) continue;
            const [rx, ry] = projectHeadingUp(tel.x, tel.z, carX, carZ, yaw, cx, cy, scale);
            ctx.fillStyle = '#ffb357';
            ctx.beginPath();
            ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#1d140a';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Own car triangle vector at (cx, cy) pointing UP
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = navigatorSmoothCar.falling ? '#ff4633' : '#55f0d5';
          ctx.beginPath();
          ctx.moveTo(0, -13);
          ctx.lineTo(-9, 10);
          ctx.lineTo(0, 6);
          ctx.lineTo(9, 10);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#081b1e';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(raf);
  }, [myTeamId]);

  return (
    <div className="nav-hud">
      {/* Top-Left: Driver Telemetry & Windshield Mud Meter */}
      <div className="nav-status-card" data-mud-high={hud.mud >= 60 || undefined}>
        <div className="nav-status-top">
          <span>Vòng <strong>{raceLap(hud.distance)}/{RACE_LAPS}</strong></span>
          <span>Hạng <strong>{position || '–'}/{teams.length || '–'}</strong></span>
          <time>{raceTime(elapsed).slice(0, -1)}</time>
        </div>
        <div className="nav-speed-row">
          <div>
            <strong>{pace}</strong> <span>km/h</span>
          </div>
          {hud.falls > 0 && <span className="nav-falls">Rơi vực: {hud.falls}</span>}
          {myTeam && <span className="nav-progress">{Math.min(100, Math.round((hud.distance / RACE_TOTAL) * 100))}%</span>}
        </div>
        <div className="nav-mud-meter">
          <div className="nav-mud-label">
            <span>{hud.mud >= 65 ? '🚨 Kính tài xế rất bẩn!' : 'Độ bẩn kính lái'}</span>
            <strong>{hud.mud}%</strong>
          </div>
          <div className="nav-mud-track">
            <span style={{ width: `${hud.mud}%` }} data-danger={hud.mud >= 60 || undefined} />
          </div>
        </div>
        {hud.falling && <div className="nav-fall-alert">⚠️ XE VỪA RƠI XUỐNG VỰC!</div>}
      </div>

      {/* Left/Center: Live Heading-Up Tactical Radar */}
      <div className="nav-radar-panel">
        <div className="nav-radar-header">
          <span>Bản đồ Hoa tiêu (Hướng xe ↑)</span>
          <span className="nav-legend">
            <i className="leg-cliff" /> Vực
            <i className="leg-mud" /> Bùn
            <i className="leg-boost" /> Boost
          </span>
        </div>
        <canvas ref={radarRef} width={340} height={320} className="nav-radar-canvas" aria-label="Radar chỉ đường hướng xe" />
      </div>

      {/* Right: Upcoming 3 Pace Notes Roadbook */}
      <div className="nav-pacenotes" aria-label="Ghi chú cua sắp tới">
        {upcoming.map(({ note, ahead }, idx) => (
          <div key={`${note.distance}-${idx}`} className={`nav-note${idx === 0 ? ' is-next' : ''}`}>
            <PaceArrow turn={note.turn} severity={note.severity} />
            <div className="nav-note-body">
              <div className="nav-note-title">
                <strong>{note.title}</strong>
                <span className="nav-note-dist">{Math.max(0, Math.round(ahead))}m</span>
              </div>
              <div className="nav-note-tags">
                {note.blindCrest && <span className="tag-crest">▲ Dốc mù</span>}
                {note.cliffSide !== undefined && (
                  <span className="tag-cliff">
                    <AlertTriangle size={11} aria-hidden="true" /> Vực {note.cliffSide === ROAD_LEFT ? 'TRÁI' : 'PHẢI'}
                  </span>
                )}
                {note.hasMud && (
                  <span className="tag-mud">
                    Bùn {note.mudSide === ROAD_LEFT ? 'trái' : note.mudSide === ROAD_RIGHT ? 'phải' : 'giữa'}
                  </span>
                )}
                {note.hasBoulder !== undefined && (
                  <span className="tag-rock">Đá {note.hasBoulder === ROAD_LEFT ? 'trái' : 'phải'}</span>
                )}
                {note.hasBoost && <span className="tag-boost">Boost</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom: Quick Callouts + Washer Assist */}
      <div className="nav-controls-bar" role="group" aria-label="Ra lệnh nhanh và xịt rửa kính">
        <div className="nav-callout-grid">
          {CALLOUT_BUTTONS.map(({ kind, label, keyHint, cls, Icon }) => (
            <button
              key={kind}
              type="button"
              className={`nav-callout-btn ${cls}`}
              onClick={() => sendRallyCallout(kind)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
              <kbd>{keyHint}</kbd>
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`nav-wash-btn${washReady ? ' is-ready' : ''}`}
          disabled={!washReady}
          onClick={() => sendWasherAssist()}
        >
          <Droplets size={22} aria-hidden="true" />
          <span>{washReady ? 'Xịt rửa kính!' : `Hồi ${Math.ceil(hud.washerCooldown / 1000)}s`}</span>
          <kbd>E</kbd>
          {!washReady && <i className="nav-wash-fill" style={{ width: `${(1 - washRatio) * 100}%` }} />}
        </button>
      </div>
    </div>
  );
}
