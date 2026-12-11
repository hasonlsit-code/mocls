import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Crosshair, Infinity as Unlimited, Target, Timer, Trophy, X } from 'lucide-react';
import { SHOOTING_DURATION, SHOOTING_HEIGHT, SHOOTING_INTERVAL, SHOOTING_WIDTH, pulseImpact, type ShootingChallenge, type ShootingImpact, type ShootingShot } from '../../config/shooting';
import { showShootingStandings, useShootingLeaderboard } from '../../hooks/useShootingLeaderboard';
import { finishShooting, startShooting, type ShootingResult } from '../../services/shootingService';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import { makeRangeBackdrop, paintRange } from './shootingCanvas';
import './shooting.css';

type Phase = 'ready' | 'starting' | 'shooting' | 'saving' | 'finished';
interface Run {
  challenge: ShootingChallenge;
  starts: number;
  shots: ShootingShot[];
  impacts: ShootingImpact[];
  applied: number;
  visibleFrom: number;
  points: number;
  hits: number;
  finished: boolean;
}

const initial = { seconds: SHOOTING_DURATION / 1000, points: 0, countdown: false };
const keyboardAim: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

export function ShootingGame({ onClose }: { onClose: () => void }) {
  const token = useAuthStore((state) => state.sessionToken);
  const mode = useAuthStore((state) => state.mode);
  const currentMember = useAuthStore((state) => state.currentMember);
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const standings = useShootingLeaderboard(true);
  const [phase, setPhase] = useState<Phase>('ready');
  const [metrics, setMetrics] = useState(initial);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ShootingResult | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Run | null>(null);
  const aim = useRef<[number, number]>([SHOOTING_WIDTH / 2, SHOOTING_HEIGHT / 2]);
  const trigger = useRef<number | 'keyboard' | null>(null);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const save = useCallback(async (round: Run) => {
    setMessage('');
    setPhase('saving');
    try {
      const stored = await finishShooting(mode, token, round.challenge.id, round.shots);
      setResult(stored);
      showShootingStandings(stored.members);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Chưa lưu được điểm.');
    } finally { setPhase('finished'); }
  }, [mode, token]);

  const fire = useCallback((round: Run, at: number) => {
    const previous = round.shots.at(-1);
    if (round.finished || at < 0 || at >= SHOOTING_DURATION || (previous && at - previous.at < SHOOTING_INTERVAL)) return;
    const [x, y] = aim.current;
    const shot = { x, y, at };
    round.shots.push(shot);
    round.impacts.push(pulseImpact(round.challenge.seed, shot));
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const backdrop = makeRangeBackdrop();
    let frame: number;
    let lastMetrics = initial;
    function draw(now: number) {
      if (!ctx) return;
      const round = game.current;
      const elapsed = round ? now - round.starts : now % 60_000;
      if (round && !round.finished) {
        if (trigger.current !== null) fire(round, elapsed);
        while (round.applied < round.impacts.length && round.impacts[round.applied].at <= elapsed) {
          const hit = round.impacts[round.applied++];
          round.points += hit.points;
          if (hit.points > 0) round.hits += 1;
        }
        const next = { seconds: Math.max(0, Math.ceil((SHOOTING_DURATION - Math.max(0, elapsed)) / 1000)), points: round.points, countdown: elapsed < 0 };
        if (next.seconds !== lastMetrics.seconds || next.points !== lastMetrics.points || next.countdown !== lastMetrics.countdown) {
          lastMetrics = next;
          setMetrics(next);
        }
        if (elapsed >= SHOOTING_DURATION && round.applied === round.impacts.length) {
          round.finished = true;
          trigger.current = null;
          void save(round);
        }
      }
      if (round) {
        while (round.visibleFrom < round.impacts.length && round.impacts[round.visibleFrom].at + 650 < elapsed) round.visibleFrom += 1;
      }
      paintRange(ctx, backdrop, {
        seed: round?.challenge.seed ?? 624591, elapsed, aim: aim.current, reducedMotion,
        impacts: round?.impacts.slice(round.visibleFrom) ?? [],
      });
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [save, fire, reducedMotion]);

  async function begin() {
    setMessage('');
    setResult(null);
    setPhase('starting');
    try {
      const { challenge } = await startShooting(mode, token);
      game.current = {
        challenge, starts: performance.now() + Math.max(0, challenge.startsAt - challenge.serverNow),
        shots: [], impacts: [], applied: 0, visibleFrom: 0, points: 0, hits: 0, finished: false,
      };
      trigger.current = null;
      setMetrics({ ...initial, countdown: true });
      setPhase('shooting');
      canvas.current?.focus({ preventScroll: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Chưa mở được lượt bắn.');
      setPhase('ready');
    }
  }

  function updateAim(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    aim.current = [clamp((event.clientX - box.left) / box.width * SHOOTING_WIDTH, SHOOTING_WIDTH),
      clamp((event.clientY - box.top) / box.height * SHOOTING_HEIGHT, SHOOTING_HEIGHT)];
  }

  function press(by: number | 'keyboard') {
    const round = game.current;
    if (!round || round.finished || trigger.current !== null) return;
    trigger.current = by;
    fire(round, performance.now() - round.starts);
  }

  function release(by: number | 'keyboard') {
    if (trigger.current === by) trigger.current = null;
  }

  const round = game.current;
  return (
    <dialog ref={dialog} aria-labelledby="shooting-title" className="shooting-dialog" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="shooting-header">
        <div><Crosshair size={24} aria-hidden="true" /><h2 id="shooting-title">Sân bắn súng</h2></div>
        <button type="button" className="shooting-close" onClick={onClose} aria-label="Rời sân bắn"><X size={21} /></button>
      </header>
      <div className="shooting-layout">
        <div className="shooting-game">
          <div className="shooting-metrics">
            <span><Target size={16} aria-hidden="true" /><b>{metrics.points}</b> điểm</span>
            <span className="shooting-ammo"><Unlimited size={22} aria-hidden="true" /> Đạn vô hạn</span>
            <span><Timer size={16} aria-hidden="true" /><b>{metrics.seconds}s</b></span>
          </div>
          <div className="shooting-stage">
            <canvas ref={canvas} width={SHOOTING_WIDTH} height={SHOOTING_HEIGHT} tabIndex={0}
              aria-label="Ba bia di động. Nhấn để bắn hoặc giữ để bắn liên tục. Dùng phím mũi tên để ngắm và phím cách để bắn."
              onPointerMove={(event) => { if (event.isPrimary) updateAim(event); }}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                updateAim(event);
                event.currentTarget.setPointerCapture(event.pointerId);
                press(event.pointerId);
              }}
              onPointerUp={(event) => release(event.pointerId)}
              onPointerCancel={(event) => release(event.pointerId)}
              onLostPointerCapture={(event) => release(event.pointerId)}
              onBlur={() => { trigger.current = null; }}
              onKeyDown={(event) => {
                if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) press('keyboard'); }
                const direction = keyboardAim[event.code];
                if (direction) {
                  event.preventDefault();
                  const speed = event.shiftKey ? 3 : 11;
                  aim.current = [clamp(aim.current[0] + direction[0] * speed, SHOOTING_WIDTH),
                    clamp(aim.current[1] + direction[1] * speed, SHOOTING_HEIGHT)];
                }
              }}
              onKeyUp={(event) => { if (event.code === 'Space') { event.preventDefault(); release('keyboard'); } }}
            />
            {phase !== 'shooting' && (
              <div className="shooting-overlay">
                {phase === 'ready' && <><h3>Thử thách bia từ xa</h3><p>Ba bia di chuyển liên tục trong {initial.seconds} giây. Bia càng xa càng nhỏ, trúng tâm được nhiều điểm nhất.</p><button type="button" onClick={() => void begin()}>Bắt đầu thử thách</button></>}
                {phase === 'starting' && <p role="status">Đang chuẩn bị sân bắn…</p>}
                {phase === 'saving' && <p role="status">Đang chấm và lưu điểm…</p>}
                {phase === 'finished' && <><h3>{result ? `${result.score} điểm` : 'Hết lượt bắn'}</h3>
                  <p>{round?.hits ?? 0} lần trúng bia trong {round?.shots.length ?? 0} phát. {result && (result.improved ? 'Bạn vừa lập kỷ lục cá nhân.' : `Kỷ lục cá nhân ${result.record} điểm.`)}</p>
                  <div className="shooting-result-actions">
                    <button type="button" onClick={() => void begin()}>Bắn lại</button>
                    {!result && message && round && <button type="button" onClick={() => void save(round)}>Gửi lại điểm</button>}
                  </div></>}
                {message && <p role="alert" className="shooting-error">{message}</p>}
              </div>
            )}
            {phase === 'shooting' && metrics.countdown && <div className="shooting-countdown" role="status">Sẵn sàng…</div>}
          </div>
          <p className="shooting-tip"><Crosshair size={16} aria-hidden="true" /> Nhấn hoặc chạm để bắn, giữ để bắn liên tục. Dùng phím mũi tên hoặc chuột để ngắm đón hướng bia, phím cách để bắn.</p>
        </div>
        <aside className="shooting-leaders">
          <h3><Trophy size={17} aria-hidden="true" /> Kỷ lục bắn súng</h3>
          {standings.length ? <ol>{standings.map((member, index) => (
            <li key={member.id} data-current={member.id === currentMember?.id}><span className="shooting-rank">{index + 1}</span><span>{member.name}</span><strong>{member.score}</strong></li>
          ))}</ol> : <p>Đang tải bảng điểm…</p>}
        </aside>
      </div>
    </dialog>
  );
}
