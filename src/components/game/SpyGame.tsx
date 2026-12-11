import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, Eye, EyeOff, Fingerprint, LockKeyhole, MessageCircle, RotateCcw, Users, Vote, X } from 'lucide-react';
import { requestSpyRoom } from '../../services/spyGameService';
import { useAuthStore } from '../../stores/useAuthStore';
import type { SpyAction, SpySnapshot } from '../../types/spyGame';
import { getInitials } from '../../utils/formatTime';
import './spyGame.css';

type Room = NonNullable<SpySnapshot['room']>;
type Roster = Map<string, { full_name: string; avatar_color: string }>;
const stages = ['Tập hợp', 'Mô tả', 'Bỏ phiếu', 'Kết quả'];
const stageIndex = { lobby: 0, clues: 1, vote: 2, result: 3 };

function memberName(id: string, roster: Roster) {
  return roster.get(id)?.full_name ?? 'Thành viên';
}

function Avatar({ id, roster }: { id: string; roster: Roster }) {
  const member = roster.get(id);
  return <span aria-hidden="true" className="spy-avatar" style={{ backgroundColor: member?.avatar_color ?? '#a8b99a' }}>{getInitials(member?.full_name ?? '?')}</span>;
}

function Countdown({ deadline, serverNow }: { deadline: number; serverNow: number }) {
  const [clock, setClock] = useState(Date.now);
  const offset = useRef(serverNow - Date.now());
  useEffect(() => { offset.current = serverNow - Date.now(); }, [serverNow]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - clock - offset.current) / 1000));
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <span className={`spy-countdown${seconds <= 10 ? ' spy-countdown-low' : ''}`} role="timer" aria-label={`Còn ${seconds} giây`}><Clock3 size={15} aria-hidden="true" />{time}</span>;
}

function ClueForm({ turn, disabled, submit }: { turn: number; disabled: boolean; submit: (action: SpyAction) => void }) {
  const [text, setText] = useState('');
  return (
    <form className="spy-clue-form" onSubmit={(event) => { event.preventDefault(); if (text.trim()) submit({ action: 'clue', turn, text }); }}>
      <label htmlFor="spy-clue">Gợi ý của bạn</label>
      <p id="spy-clue-hint">Mô tả một đặc điểm gần nghĩa. Tránh nói thẳng từ khóa.</p>
      <div className="spy-clue-input">
        <input id="spy-clue" maxLength={90} value={text} onChange={(event) => setText(event.target.value)} placeholder="Nhập một gợi ý ngắn…" aria-describedby="spy-clue-hint" autoComplete="off" />
        <button className="spy-button spy-primary" type="submit" disabled={disabled || !text.trim()}>Gửi gợi ý <ArrowRight size={15} aria-hidden="true" /></button>
      </div>
    </form>
  );
}

function ClueLog({ room, roster }: { room: Room; roster: Roster }) {
  return (
    <section className="spy-clue-log" aria-label="Sổ manh mối">
      <h3><MessageCircle size={16} aria-hidden="true" /> Sổ manh mối</h3>
      {room.clues.length === 0 && <p>Gợi ý của mọi người sẽ xuất hiện ở đây.</p>}
      <div className="spy-clue-columns">
        {([1, 2] as const).map((round) => {
          const clues = room.clues.filter((clue) => clue.round === round);
          if (!clues.length) return null;
          return <div key={round} className="spy-clue-column">
            <h4>Vòng {round}</h4>
            <ul>{clues.map((clue) => <li key={clue.playerId}>
              <Avatar id={clue.playerId} roster={roster} />
              <div><strong>{memberName(clue.playerId, roster)}</strong><p>{clue.text ?? <em>Hết giờ</em>}</p></div>
            </li>)}</ul>
          </div>;
        })}
      </div>
    </section>
  );
}

function Ballots({ room, memberId, roster, disabled, submit }: {
  room: Room; memberId: string; roster: Roster; disabled: boolean; submit: (action: SpyAction) => void;
}) {
  const [choice, setChoice] = useState('');
  const voting = room.phase === 'vote';
  const canVote = voting && room.players.includes(memberId) && !room.myVote;
  const selected = room.myVote ?? choice;
  return (
    <div className="spy-ballots">
      <div className="spy-ballot-heading"><span>{voting ? 'Chọn người bạn nghi ngờ' : 'Bảng phiếu'}</span><span>{room.votesCast}/{room.players.length} đã bỏ phiếu</span></div>
      <ul className="spy-ballot-list">
        {room.players.map((id) => {
          const count = room.votes[id] ?? 0;
          const name = memberName(id, roster);
          const labels = <>
            <Avatar id={id} roster={roster} /> <span className="spy-ballot-name">{name}{id === memberId && <small> Bạn</small>}</span>
            {room.results?.spyId === id && <Fingerprint size={16} className="spy-result-icon" aria-label="Gián điệp" />}
            <span className="spy-ballot-count" aria-label={`${count} phiếu`}>{count} <small>phiếu</small></span>
            <span className="spy-tally" aria-hidden="true" style={{ width: `${100 * count / room.players.length}%` }} />
          </>;
          return <li key={id}>
            {canVote && id !== memberId
              ? <button type="button" className="spy-ballot-item" aria-pressed={choice === id} onClick={() => setChoice(id)}>{labels}</button>
              : <div className="spy-ballot-item" data-selected={selected === id || undefined}>{labels}</div>}
          </li>;
        })}
      </ul>
      {canVote && <button type="button" className="spy-button spy-primary" onClick={() => submit({ action: 'vote', target: choice })} disabled={disabled || !choice}><Vote size={16} aria-hidden="true" /> Chốt phiếu</button>}
      {voting && room.myVote && <p className="spy-vote-confirm"><Check size={16} aria-hidden="true" /> Đã chốt phiếu cho {memberName(room.myVote, roster)}.</p>}
    </div>
  );
}

export function SpyGame({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const memberId = useAuthStore((state) => state.currentMember?.id) ?? '';
  const seats = useAuthStore((state) => state.seats);
  const token = useAuthStore((state) => state.sessionToken);
  const mode = useAuthStore((state) => state.mode);
  const [state, setState] = useState<SpySnapshot | null>(null);
  const [connectionError, setConnectionError] = useState('');
  const [actionError, setActionError] = useState('');
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const roster: Roster = new Map(seats.map((member) => [member.id, member]));
  const room = state?.room ?? null;
  const phase = room?.phase ?? 'lobby';
  const joined = room?.players.includes(memberId) ?? false;
  const minimum = state?.minPlayers ?? 3;
  const capacity = state?.maxPlayers ?? 7;
  const count = room?.players.length ?? 0;
  const activeStage = stageIndex[phase];
  const currentTurn = room?.turnId === memberId;
  const unavailable = !state || busy || Boolean(connectionError);
  const wordShown = revealed === room?.id && Boolean(room?.word);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => { setActionError(''); }, [room?.id, room?.phase, room?.turn]);

  function accept(next: SpySnapshot) {
    setState((previous) => !previous || next.revision > previous.revision ||
      (next.revision === previous.revision && next.serverNow >= previous.serverNow) ? next : previous);
  }

  useEffect(() => {
    if (mode === 'static_demo' || !token) return;
    const abort = new AbortController();
    let timer: number | undefined;
    async function poll() {
      try {
        const next = await requestSpyRoom(mode, token, { action: 'view' }, undefined, abort.signal);
        if (!abort.signal.aborted) {
          accept(next);
          setConnectionError('');
        }
      } catch (error) {
        if (!abort.signal.aborted) setConnectionError((error as Error).message);
      } finally {
        if (!abort.signal.aborted) timer = window.setTimeout(poll, document.hidden ? 4500 : 1600);
      }
    }
    void poll();
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, [mode, token]);

  async function send(action: SpyAction) {
    if (unavailable || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionError('');
    try {
      accept(await requestSpyRoom(mode, token, action, room?.id));
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const result = room?.results;
  const resultText = result && (result.caught ? 'Mọi người đã tìm đúng người.' : result.accusedIds.length > 1
    ? 'Số phiếu cao nhất bị hòa.' : result.accusedIds.length ? `${memberName(result.accusedIds[0], roster)} nhận nhiều phiếu nhất.` : 'Hết giờ mà chưa có phiếu nào.');

  return (
    <dialog ref={dialog} className="spy-dialog" aria-labelledby="spy-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="spy-header">
        <div className="spy-brand"><span><Fingerprint size={24} aria-hidden="true" /></span><h1 id="spy-title">Ai là gián điệp?</h1></div>
        <button type="button" className="spy-close" aria-label="Đóng bàn gián điệp" onClick={onClose}><X size={21} aria-hidden="true" /></button>
      </header>
      <ol className="spy-stages" aria-label="Tiến trình ván chơi">
        {stages.map((stage, index) => <li key={stage} aria-current={index === activeStage ? 'step' : undefined} data-done={index < activeStage || undefined}>
          <span aria-hidden="true">{index < activeStage ? <Check size={13} /> : index + 1}</span>{stage}
        </li>)}
      </ol>
      <div className="spy-board">
        <aside className="spy-vault">
          {result ? <div className="spy-reveal-result">
            <Fingerprint size={26} aria-hidden="true" />
            <h2>Hồ sơ đã mở</h2>
            <dl><div><dt>Từ của cả nhóm</dt><dd>{result.commonWord}</dd></div><div><dt>Từ của gián điệp</dt><dd>{result.spyWord}</dd></div></dl>
          </div> : room?.word ? <div className="spy-word-panel">
            <LockKeyhole size={19} aria-hidden="true" />
            <h2>Từ khóa của bạn</h2>
            {wordShown && <strong className="spy-word">{room.word}</strong>}
            <button type="button" className="spy-button spy-outline" aria-expanded={wordShown} onClick={() => setRevealed(wordShown ? null : room.id)}>
              {wordShown ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}{wordShown ? 'Ẩn từ khóa' : 'Xem từ khóa'}
            </button>
          </div> : <div className="spy-vault-rules">
            <h2>{phase === 'lobby' ? 'Luật chơi' : 'Bạn đang theo dõi'}</h2>
            {phase === 'lobby' ? <ul>
              <li>Cả nhóm nhận cùng một từ. Một người nhận từ gần nghĩa và tự đoán vai của mình.</li>
              <li>Mỗi người lần lượt đưa gợi ý trong hai vòng, rồi bỏ phiếu tìm gián điệp.</li>
              <li>Hòa phiếu hoặc chọn nhầm thì gián điệp thắng.</li>
            </ul> : <p>Bạn có thể tham gia khi bàn mở ván tiếp theo.</p>}
          </div>}
        </aside>
        <div className="spy-main">
          {mode === 'static_demo' && <p className="spy-alert" role="status">Hãy vào máy chủ Bình Nguyên để chơi cùng mọi người.</p>}
          {mode !== 'static_demo' && !state && !connectionError && <p role="status">Đang mở bàn…</p>}
          {connectionError && <p className="spy-alert" role="alert">{connectionError}</p>}
          {actionError && <p className="spy-alert" role="alert">{actionError}</p>}
          {state && phase === 'lobby' && <section aria-labelledby="spy-lobby-title">
            <div className="spy-stage-header"><div><h2 id="spy-lobby-title">Phòng chờ</h2><p>{count < minimum ? `Cần thêm ${minimum - count} người để bắt đầu.` : 'Đủ người rồi. Bắt đầu khi cả bàn sẵn sàng.'}</p></div>
              <span className="spy-countdown"><Users size={16} aria-hidden="true" /> {count}/{capacity}</span>
            </div>
            {count > 0 && <ul className="spy-roster">{room?.players.map((id) => <li key={id}><Avatar id={id} roster={roster} /><span>{memberName(id, roster)}</span>{id === memberId && <small>Bạn</small>}</li>)}</ul>}
            <div className="spy-actions">{joined ? <>
              <button type="button" className="spy-button spy-primary" disabled={unavailable || count < minimum} onClick={() => { void send({ action: 'start' }); }}>Bắt đầu ván <ArrowRight size={16} aria-hidden="true" /></button>
              <button type="button" className="spy-button spy-outline" disabled={unavailable} onClick={() => { void send({ action: 'leave' }); }}>Rời bàn</button>
            </> : <button type="button" className="spy-button spy-primary" disabled={unavailable || count >= capacity} onClick={() => { void send({ action: 'join' }); }}>Tham gia bàn <ArrowRight size={16} aria-hidden="true" /></button>}</div>
          </section>}
          {state && room && phase === 'clues' && <section aria-labelledby="spy-turn-title">
            <div className="spy-stage-header"><div><p className="spy-round">Vòng {room.round}/2</p><h2 id="spy-turn-title" role="status">{currentTurn ? 'Đến lượt bạn' : `Đến lượt ${memberName(room.turnId ?? '', roster)}`}</h2></div>
              {room.deadline && <Countdown deadline={room.deadline} serverNow={state.serverNow} />}
            </div>
            <ol className="spy-turn-order" aria-label="Thứ tự mô tả">{room.players.map((id, index) => <li key={id} aria-current={id === room.turnId ? 'step' : undefined} data-done={index < room.turn % room.players.length || undefined} title={memberName(id, roster)}>
              <Avatar id={id} roster={roster} /><span>{memberName(id, roster).split(' ').at(-1)}</span>
            </li>)}</ol>
            {currentTurn ? <ClueForm key={`${room.id}-${room.turn}`} turn={room.turn} disabled={unavailable} submit={send} /> : <p>Đọc gợi ý và để ý xem ai đang mô tả khác mọi người.</p>}
          </section>}
          {state && room && (phase === 'vote' || result) && <section aria-labelledby="spy-vote-title">
            <div className="spy-stage-header"><div><h2 id="spy-vote-title">{result ? (result.caught ? 'Đã bắt được gián điệp' : 'Gián điệp thoát thân') : 'Ai là gián điệp?'}</h2>
              {result && <p><strong>{memberName(result.spyId, roster)}</strong> là gián điệp. {resultText}</p>}
            </div>{room.deadline && <Countdown deadline={room.deadline} serverNow={state.serverNow} />}</div>
            <Ballots key={room.id} room={room} roster={roster} memberId={memberId} disabled={unavailable} submit={send} />
            {result && <button type="button" className="spy-button spy-primary spy-replay" disabled={unavailable} onClick={() => { void send({ action: 'replay' }); }}><RotateCcw size={16} aria-hidden="true" /> Mở ván mới</button>}
          </section>}
          {room && phase !== 'lobby' && <ClueLog room={room} roster={roster} />}
        </div>
      </div>
    </dialog>
  );
}
