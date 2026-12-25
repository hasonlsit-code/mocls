import { useEffect, useRef, type CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  AudioLines,
  Camera,
  CarFront,
  Compass,
  Flag,
  LogOut,
  Mountain,
  RotateCcw,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { CAR_MODELS } from '../../config/mapRides';
import {
  atRaceGate,
  RACE_LAPS,
  RACE_MAX_TEAMS,
  RACE_NAME,
  RACE_SPEED,
  RACE_TOTAL,
  ROAD_LEFT,
  raceTime,
} from '../../config/raceTrack';
import { WIPER_COOLDOWN_MS } from '../../config/rallyMud';
import { vehicleGear } from '../../services/vehicleAudio';
import {
  closeRacePanel,
  openRacePanel,
  raceLap,
  raceTouch,
  resetRaceCar,
  sendRaceAction,
  triggerWiper,
  useRaceStore,
} from '../../stores/useRaceStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import { soundCarHorn, toggleWalkView, useWalkStore } from '../../stores/useWalkStore';
import type { RaceTeam, RallyCalloutKind } from '../../types/raceGame';
import { MudWindshield } from './MudWindshield';
import { NavigatorHud } from './NavigatorHud';
import { RallyVoiceBar } from './RallyVoiceBar';
import './raceGame.css';

const orderTeams = (a: RaceTeam, b: RaceTeam) =>
  Number(Boolean(a.left)) - Number(Boolean(b.left)) ||
  (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity) ||
  b.distance - a.distance ||
  a.slot - b.slot;

const streakAngles = [-170, -152, -135, -118, -96, -78, -58, 44, 62, 82, 102, 120, 140, 158, 174];
const speedBars = Array.from({ length: 22 }, (_, index) => index + 1);

const CALLOUT_META: Record<RallyCalloutKind, { label: string; cls: string; Icon: typeof ArrowBigLeft }> = {
  left: { label: 'RẼ TRÁI GẮT!', cls: 'is-turn', Icon: ArrowBigLeft },
  right: { label: 'RẼ PHẢI GẮT!', cls: 'is-turn', Icon: ArrowBigRight },
  brake: { label: 'PHANH GẤP!', cls: 'is-danger', Icon: ArrowBigDown },
  gas: { label: 'GA HẾT CỠ!', cls: 'is-go', Icon: ArrowBigUp },
  cliff: { label: 'COI CHỪNG VỰC!', cls: 'is-cliff', Icon: Mountain },
  mud: { label: 'BÙN LẦY PHÍA TRƯỚC!', cls: 'is-mud', Icon: AlertTriangle },
};

function RaceVelocity({ speed, boosting }: { speed: number; boosting: boolean }) {
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const intensity = Math.max(0, Math.min(1, (speed - 110) / 135));
  if (reducedMotion || (!boosting && intensity === 0)) return null;
  return (
    <div
      className="race-velocity"
      data-boosting={boosting || undefined}
      aria-hidden="true"
      style={{ '--intensity': intensity, '--streak-time': `${0.7 - intensity * 0.36}s` } as CSSProperties}
    >
      {streakAngles.map((angle, index) => (
        <i
          key={angle}
          style={{
            '--angle': `${angle}deg`,
            '--offset': `${-(index % 7) * 0.11}s`,
            '--length': `${3.2 + (index % 4) * 1.9}vmin`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function RaceHud() {
  const race = useWalkStore((state) => state.localPose?.race);
  const raceRole = useWalkStore((state) => state.localPose?.raceRole);
  const nearby = useWalkStore((state) => {
    const pose = state.localPose;
    return !!pose && !pose.race && pose.floor === undefined && atRaceGate(pose.x, pose.z);
  });
  const hud = useRaceStore((state) => state.hud);
  const room = useRaceStore((state) => state.view?.room);
  const myTeamId = useRaceStore((state) => state.teamId);
  const partnerId = useRaceStore((state) => state.partnerId);
  const member = useAuthStore((state) => state.currentMember?.id);
  const muted = useUIStore((state) => state.isMuted);
  const toggleMute = useUIStore((state) => state.toggleMute);

  const myTeam = room?.teams.find((t) => (t.driverId === member && !t.left) || (t.navigatorId === member && !t.navigatorLeft));
  const waitingRoom = room?.phase === 'waiting' ? room : null;
  const openNavSeats = waitingRoom ? waitingRoom.teams.filter((t) => !t.navigatorId).length : 0;

  if (!race) {
    if (!nearby && !(waitingRoom && (myTeam || openNavSeats > 0))) return null;
    const label = myTeam && waitingRoom
      ? `Phòng Rally ${waitingRoom.teams.length}/${RACE_MAX_TEAMS} xe`
      : waitingRoom && openNavSeats > 0
        ? `Đèo Mây đang chờ Hoa tiêu (${openNavSeats})`
        : `Bãi đua ${RACE_NAME} · 2P`;
    return (
      <button
        className="race-gate-button"
        type="button"
        aria-label={label}
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur();
          openRacePanel();
        }}
      >
        <Flag size={17} aria-hidden="true" /> {label} <kbd>E</kbd>
      </button>
    );
  }

  const teams = room?.teams ?? [];
  const isNavigator = raceRole === 'navigator' || hud.role === 'navigator';
  const elapsed = myTeam?.finishMs ?? hud.elapsed;
  const finished = myTeam?.finishMs !== undefined || room?.phase === 'finished';
  const pace = Math.round(Math.abs(hud.speed) * 3.6);
  const filledBars = Math.round((pace / (RACE_SPEED.boosted * 3.6)) * speedBars.length);
  const volumeLabel = muted ? 'Bật âm thanh' : 'Tắt âm thanh';
  const wiperReady = hud.wiperCooldown <= 0;
  const wiperRatio = Math.min(1, hud.wiperCooldown / WIPER_COOLDOWN_MS);
  const position =
    [...teams.map((t) => (t.teamId === myTeamId && t.finishMs === undefined ? { ...t, distance: hud.distance } : t))]
      .sort(orderTeams)
      .findIndex((t) => t.teamId === myTeamId) + 1;
  const calloutMeta = hud.callout ? CALLOUT_META[hud.callout.callout] : null;

  return (
    <div className="race-hud" data-role={isNavigator ? 'navigator' : 'driver'}>
      {/* High-speed radial streaks */}
      <RaceVelocity speed={pace} boosting={hud.boosting} />

      {/* Progressive mud splatter across windshield (full opacity for Driver, subtle passenger glass for Navigator) */}
      <MudWindshield subtle={isNavigator} />

      {/* Shared Live Voice Intercom Bar (ALWAYS visible above mud!) */}
      <div className="rally-voice-top">
        <RallyVoiceBar partnerId={partnerId} compact />
      </div>

      {/* Punch-through Navigator Callout Banner (renders ABOVE mud layer so Driver ALWAYS sees it!) */}
      {calloutMeta && (
        <div key={hud.callout!.nonce} className={`rally-callout-banner ${calloutMeta.cls}`} role="alert">
          <calloutMeta.Icon size={44} aria-hidden="true" />
          <span>{calloutMeta.label}</span>
        </div>
      )}

      {/* Dramatic Cliff Fall Alert */}
      {hud.falling && (
        <div className="rally-fall-banner" role="alert">
          <AlertTriangle size={34} aria-hidden="true" />
          <div>
            <strong>RƠI XUỐNG VỰC!</strong>
            <span>Đang cứu hộ kéo xe lên đường…</span>
          </div>
        </div>
      )}

      {isNavigator ? (
        <NavigatorHud teams={teams} myTeamId={myTeamId} />
      ) : (
        <>
          {/* Driver Readings: NO tactical track map! Only speed, gear, nitro, mud %, lap & progress strip */}
          <div className="race-readings" data-boosting={hud.boosting || undefined} data-impact={hud.impact > 0.17 || undefined} data-mud={hud.inMud || undefined}>
            <div className="race-timing">
              <span>Vòng <strong>{raceLap(hud.distance)}/{RACE_LAPS}</strong></span>
              <span>Hạng <strong>{position || '–'}/{teams.length || '–'}</strong></span>
              <time>{raceTime(elapsed).slice(0, -1)}</time>
            </div>
            <div className="race-pace">
              <strong>{pace}</strong><span>km/h</span>
              {hud.drifting && <em className="race-drift-badge">DRIFT</em>}
              <div className="race-gear"><span>Số</span><b>{hud.speed < -0.2 ? 'R' : pace > 0 ? vehicleGear(pace) : 'N'}</b></div>
            </div>
            <div className="race-speed-bars" aria-hidden="true">
              {speedBars.map((bar) => <i key={bar} data-filled={bar <= filledBars || undefined} data-turbo={bar > 15 || undefined} />)}
            </div>
            <div className="race-energy" data-boosting={hud.boosting || undefined}>
              <Zap size={15} aria-hidden="true" />
              <div className="race-energy-track" role="progressbar" aria-label="Nitro tăng tốc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.mana)}>
                <span style={{ width: `${hud.mana}%` }} />
              </div>
              <span>{hud.impact > 0.17 ? 'Va chạm' : hud.boosting ? 'NITRO!' : hud.charging ? 'Drift +N' : `${Math.floor(hud.mana)}%`}</span>
            </div>
            <div className="race-progress-line" aria-label="Tiến độ chặng đua">
              <span style={{ width: `${Math.min(100, (hud.distance / RACE_TOTAL) * 100)}%` }} />
            </div>
          </div>

          {/* Top-right compact mud & cliff status badge (instead of minimap!) */}
          <div className="race-driver-badges">
            <div className={`race-mud-badge${hud.mud >= 60 ? ' is-high' : ''}`}>
              <span>Bùn kính</span>
              <strong>{hud.mud}%</strong>
            </div>
            {hud.cliffDanger !== 0 && !hud.falling && (
              <div className="race-cliff-warn">
                <AlertTriangle size={14} aria-hidden="true" /> Vực {hud.cliffDanger === ROAD_LEFT ? 'TRÁI' : 'PHẢI'}!
              </div>
            )}
            {hud.falls > 0 && <div className="race-falls-badge">Rơi vực: {hud.falls}</div>}
          </div>

          {/* Driver Wiper button */}
          <button
            type="button"
            className={`race-wiper-btn${wiperReady ? ' is-ready' : ''}`}
            disabled={!wiperReady || finished || hud.startsIn > 0}
            onClick={() => triggerWiper()}
            title="Gạt bùn kính lái (F)"
          >
            <Wind size={18} aria-hidden="true" />
            <span>{wiperReady ? 'Gạt kính' : `${Math.ceil(hud.wiperCooldown / 1000)}s`}</span>
            <kbd>F</kbd>
            {!wiperReady && <i className="race-wiper-fill" style={{ width: `${(1 - wiperRatio) * 100}%` }} />}
          </button>

          {/* Mobile touch buttons: Drift + Boost */}
          <button
            className="race-drift-touch"
            type="button"
            aria-label="Giữ để drift"
            disabled={finished || hud.startsIn > 0}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); raceTouch.drift = true; }}
            onPointerUp={() => { raceTouch.drift = false; }}
            onPointerCancel={() => { raceTouch.drift = false; }}
            onLostPointerCapture={() => { raceTouch.drift = false; }}
          >
            <span>Drift</span>
          </button>
          <button
            className="race-boost"
            type="button"
            aria-label="Giữ để tăng tốc Nitro"
            disabled={finished || hud.startsIn > 0 || (hud.mana < 18 && !hud.boosting)}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); raceTouch.boost = true; }}
            onPointerUp={() => { raceTouch.boost = false; }}
            onPointerCancel={() => { raceTouch.boost = false; }}
            onLostPointerCapture={() => { raceTouch.boost = false; }}
          >
            <Zap size={23} aria-hidden="true" />
            <span>Nitro</span>
          </button>

          <div className="race-keys">
            <span><kbd>Shift</kbd> Nitro</span>
            <span><kbd>Space</kbd> Drift</span>
            <span><kbd>F</kbd> Gạt kính</span>
            <span><kbd>R</kbd> Cứu hộ</span>
            <span><kbd>M</kbd> Mic</span>
          </div>
        </>
      )}

      {hud.startsIn > 0 && (
        <div className="race-countdown" role="status">
          <Flag size={28} aria-hidden="true" />
          <strong>{Math.ceil(hud.startsIn / 1000)}</strong>
          <span>{isNavigator ? 'Mở mic dẫn đường cho tài xế!' : 'Lắng nghe Hoa tiêu · Sẵn sàng xuất phát!'}</span>
        </div>
      )}

      <div className="race-actions">
        {!isNavigator && (
          <button type="button" className="race-tool" aria-label="Bấm còi" title="Bấm còi (B)" onClick={() => soundCarHorn()}>
            <AudioLines size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="race-tool" aria-label={volumeLabel} title={volumeLabel} onClick={toggleMute}>
          {muted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}
        </button>
        {isNavigator && (
          <button type="button" className="race-tool" aria-label="Đổi góc nhìn" title="Đổi góc nhìn (V)" onClick={toggleWalkView}>
            <Camera size={17} aria-hidden="true" />
          </button>
        )}
        {!isNavigator && (
          <button type="button" className="race-tool" aria-label="Cứu hộ về giữa đường" title="Cứu hộ (R)" disabled={finished} onClick={resetRaceCar}>
            <RotateCcw size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="race-tool" title="Bảng phòng đua" onClick={openRacePanel}>
          <Flag size={16} aria-hidden="true" /> {finished ? 'Kết quả' : 'Phòng đua'}
        </button>
      </div>
    </div>
  );
}

export function RaceDialog() {
  const open = useRaceStore((state) => state.open);
  const busy = useRaceStore((state) => state.busy);
  const view = useRaceStore((state) => state.view);
  const error = useRaceStore((state) => state.error);
  const partnerId = useRaceStore((state) => state.partnerId);
  const currentMember = useAuthStore((state) => state.currentMember);
  const seats = useAuthStore((state) => state.seats);
  const mode = useAuthStore((state) => state.mode);
  const onTrack = useWalkStore((state) => Boolean(state.localPose?.race));
  const atGate = useWalkStore((state) => {
    const pose = state.localPose;
    return !!pose && !pose.race && pose.floor === undefined && atRaceGate(pose.x, pose.z);
  });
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
  const teams = [...(room?.teams ?? [])].sort(room?.phase === 'waiting' ? (a, b) => a.slot - b.slot : orderTeams);
  const myTeam = teams.find((t) => (t.driverId === currentMember?.id && !t.left) || (t.navigatorId === currentMember?.id && !t.navigatorLeft));
  const finishedTeams = teams.filter((t) => t.finishMs !== undefined).sort(orderTeams);
  const winner = finishedTeams[0];
  const name = (id?: string | null) => (id ? seats.find((member) => member.id === id)?.full_name ?? 'Tay đua' : 'Chưa có');
  const waiting = room?.phase === 'waiting';
  const racing = room?.phase === 'running';
  const fullCars = teams.length >= RACE_MAX_TEAMS;
  const allReady = teams.length >= 1 && teams.every((t) => Boolean(t.driverId && t.navigatorId));

  return (
    <dialog className="race-dialog" ref={dialog} aria-labelledby="race-title" onCancel={(event) => { event.preventDefault(); closeRacePanel(); }}>
      <header className="race-banner">
        <div className="race-badge"><Flag size={28} strokeWidth={1.6} aria-hidden="true" /></div>
        <div>
          <h2 id="race-title">{RACE_NAME} Rally · Đua đôi 2P</h2>
          <p>{RACE_LAPS} vòng · {(RACE_TOTAL / 1000).toFixed(1).replace('.', ',')} km · Tối đa {RACE_MAX_TEAMS} xe (1 Tài xế + 1 Hoa tiêu / xe)</p>
        </div>
        <button type="button" className="race-close" aria-label="Đóng bảng đua" onClick={closeRacePanel}>
          <X size={21} aria-hidden="true" />
        </button>
      </header>

      <div className="race-lobby-voice">
        <RallyVoiceBar partnerId={partnerId} />
      </div>

      <div className="race-dialog-content">
        <section aria-label="Đội đua">
          <h3><CarFront size={17} aria-hidden="true" />{waiting ? `Bãi xuất phát · ${teams.length}/${RACE_MAX_TEAMS} xe` : racing ? 'Thứ hạng trực tiếp' : 'Phòng đua đôi'}</h3>
          {winner && (
            <p className="race-winner">
              <Trophy size={17} aria-hidden="true" /> {name(winner.driverId)} &amp; {name(winner.navigatorId)} vô địch với {raceTime(winner.finishMs!)}
            </p>
          )}

          {!teams.length ? (
            <p className="race-empty">
              {view
                ? 'Chưa có xe nào. Một bạn hãy lái ô tô tới cổng để tạo xe (Tài xế), bạn còn lại đi tới cổng để lên ghế Hoa tiêu!'
                : mode === 'static_demo'
                  ? 'Hãy vào máy chủ Bình Nguyên để đua đôi cùng bạn bè.'
                  : error
                    ? 'Thử mở lại bảng đua.'
                    : 'Đang tải phòng đua…'}
            </p>
          ) : (
            <ol className="race-team-list">
              {teams.map((team, idx) => {
                const complete = Boolean(team.driverId && team.navigatorId);
                return (
                  <li key={team.teamId} className={`race-team-card${complete ? ' is-ready' : ''}`}>
                    <div className="race-team-head">
                      <span className="race-index">{idx + 1}</span>
                      <strong>{CAR_MODELS[team.carId].name}</strong>
                      <span className="race-result">
                        {team.finishMs !== undefined
                          ? raceTime(team.finishMs)
                          : team.left
                            ? 'Bỏ cuộc'
                            : racing
                              ? `Vòng ${raceLap(Math.max(0, team.distance))}/${RACE_LAPS}`
                              : complete
                                ? 'Đủ 2/2'
                                : 'Chờ Hoa tiêu'}
                      </span>
                    </div>
                    <div className="race-team-seats">
                      <div className="race-seat-pill is-driver">
                        <CarFront size={14} aria-hidden="true" />
                        <span>Tài xế: <strong>{name(team.driverId)}</strong>{team.driverId === room?.host ? ' ★' : ''}</span>
                      </div>
                      <div className={`race-seat-pill is-nav${team.navigatorId ? ' is-filled' : ''}`}>
                        <Compass size={14} aria-hidden="true" />
                        <span>Hoa tiêu: <strong>{team.navigatorId ? name(team.navigatorId) : 'Trống'}</strong></span>
                        {waiting && !myTeam && !team.navigatorId && atGate && (
                          <button
                            type="button"
                            className="race-join-nav-btn"
                            disabled={busy}
                            onClick={() => void sendRaceAction('join_navigator', team.teamId)}
                          >
                            Lên ghế Hoa tiêu
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="race-room-actions">
            {waiting && myTeam && currentMember?.id === room?.host && (
              <button className="race-primary" type="button" disabled={busy || !allReady} onClick={() => void sendRaceAction('start')}>
                <Flag size={16} /> Xuất phát ({teams.length} xe)
              </button>
            )}
            {view && waiting && !myTeam && atGateWithCar && !fullCars && (
              <button className="race-primary" type="button" disabled={busy} onClick={() => void sendRaceAction('join_driver')}>
                <CarFront size={16} /> Tạo xe (Tài xế)
              </button>
            )}
            {view && !waiting && !racing && atGateWithCar && (
              <button className="race-primary" type="button" disabled={busy} onClick={() => void sendRaceAction('create')}>
                <Flag size={16} /> Tạo phòng mới (Tài xế)
              </button>
            )}
            {(onTrack || (waiting && myTeam)) && (
              <button className="race-secondary" type="button" disabled={busy} onClick={() => void sendRaceAction('leave')}>
                <LogOut size={16} /> {onTrack ? 'Rời chặng đua' : 'Rời ghế'}
              </button>
            )}
          </div>

          {waiting && myTeam && !allReady && (
            <p className="race-note">Mỗi xe bắt buộc có đủ 1 Tài xế + 1 Hoa tiêu mới bấm Xuất phát được.</p>
          )}
          {!onTrack && !myTeam && view && !atGate && (
            <p className="race-note">Lái ô tô tới cổng Đèo Mây để làm Tài xế, hoặc đi bộ tới cổng để làm Hoa tiêu.</p>
          )}
          {!onTrack && !myTeam && view && atGate && !atGateWithCar && waiting && teams.every((t) => Boolean(t.navigatorId)) && (
            <p className="race-note">Các xe hiện đã đủ Hoa tiêu. Bạn hãy lái thêm 1 ô tô tới cổng để mở xe mới nhé.</p>
          )}
          {error && <p className="race-error" role="alert">{error}</p>}
        </section>

        <section aria-label="Kỷ lục Đèo Rừng Mù Rally">
          <h3><Timer size={18} aria-hidden="true" />Kỷ lục cặp đôi</h3>
          {!view?.records.length ? (
            <p className="race-empty">Chưa có cặp đôi nào hoàn thành {RACE_LAPS} vòng {RACE_NAME}.</p>
          ) : (
            <ol className="race-list race-records">
              {view.records.map((record, index) => (
                <li key={record.teamKey}>
                  <span className="race-index">{index + 1}</span>
                  <span className="race-driver">
                    <strong>{name(record.driverId)} &amp; {name(record.navigatorId)}</strong>
                    <small>{CAR_MODELS[record.carId].name}{record.falls ? ` · ${record.falls} lần rơi vực` : ''}</small>
                  </span>
                  <time className="race-result">{raceTime(record.timeMs)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </dialog>
  );
}
