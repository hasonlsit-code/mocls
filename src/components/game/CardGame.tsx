import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, Ban, Check, ChevronLeft, CircleHelp, Crown, Flame, Layers3,
  Leaf, Loader2, MoonStar, Plus, Sun, Waves, X,
} from 'lucide-react';
import { CardRoomRequestError, requestCardRoom } from '../../services/cardGameService';
import { useAuthStore } from '../../stores/useAuthStore';
import type { CardGameAction, CardRoomSnapshot, CardSuit, GameCard } from '../../types/cardGame';
import { getInitials } from '../../utils/formatTime';
import './cardGame.css';

const suits = {
  ember: { name: 'Than hồng', Icon: Flame },
  leaf: { name: 'Lá thông', Icon: Leaf },
  tide: { name: 'Nước đêm', Icon: Waves },
  sun: { name: 'Ánh mai', Icon: Sun },
} as const;
const suitOptions = Object.entries(suits) as [CardSuit, typeof suits[CardSuit]][];
const actionCards = {
  skip: { label: 'Chặn lượt', Icon: Ban },
  reverse: { label: 'Đảo chiều', Icon: ArrowLeftRight },
  draw_two: { label: 'Rút hai', Icon: Layers3 },
  wild: { label: 'Đổi màu', Icon: MoonStar },
} as const;

function cardLabel(card: GameCard) {
  const rank = card.kind === 'number' ? String(card.value) : actionCards[card.kind].label;
  return card.suit ? `${rank} · ${suits[card.suit].name}` : rank;
}

function CardFace({ card }: { card: GameCard }) {
  const SupportIcon = card.suit ? suits[card.suit].Icon : MoonStar;
  const Glyph = card.kind === 'number' ? null : actionCards[card.kind].Icon;
  const corner = card.kind === 'number' ? card.value : card.kind === 'draw_two' ? '+2' : <SupportIcon size={12} />;
  return (
    <span className={`bnb-card bnb-suit-${card.suit ?? 'wild'}`} aria-hidden="true">
      <span className="bnb-card-corner">{corner}</span>
      <SupportIcon className="bnb-card-watermark" strokeWidth={1} />
      <span className="bnb-card-rank">
        {card.kind === 'number' ? card.value : card.kind === 'draw_two' ? '+2' : Glyph && <Glyph strokeWidth={1.75} />}
      </span>
      <span className="bnb-card-name">{card.kind === 'number' && card.suit ? suits[card.suit].name : cardLabel(card).split(' · ')[0]}</span>
      <span className="bnb-card-corner bnb-card-corner-end">{corner}</span>
    </span>
  );
}

export function CardGame({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const memberId = useAuthStore((state) => state.currentMember?.id);
  const seats = useAuthStore((state) => state.seats);
  const token = useAuthStore((state) => state.sessionToken);
  const mode = useAuthStore((state) => state.mode);
  const [snapshot, setSnapshot] = useState<CardRoomSnapshot | null>(null);
  const [actionError, setActionError] = useState('');
  const [connectionIssue, setConnectionIssue] = useState('');
  const [pending, setPending] = useState(false);
  const [wildId, setWildId] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestInFlight = useRef(false);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    if (mode === 'static_demo' || !token) return;
    let cancelled = false;
    let timer: number | undefined;
    const refresh = async () => {
      try {
        const next = await requestCardRoom(mode, token, { action: 'view' });
        if (!cancelled) {
          setSnapshot((previous) => !previous || previous.revision <= next.revision ? next : previous);
          setConnectionIssue('');
        }
      } catch (error) {
        if (!cancelled) setConnectionIssue((error as Error).message);
      } finally {
        if (!cancelled) timer = window.setTimeout(refresh, document.hidden ? 4500 : 1900);
      }
    };
    void refresh();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, token]);

  const room = snapshot?.room;
  const player = room?.players.find((item) => item.id === memberId);
  const isHost = Boolean(room && room.hostId === memberId);
  const isTurn = Boolean(player && room?.turnId === memberId);
  const readyCount = room?.players.filter((item) => item.ready).length ?? 0;
  const capacity = snapshot?.maxPlayers ?? snapshot?.requiredPlayers ?? 7;
  const minimum = snapshot?.minPlayers ?? 2;
  const roster = room?.phase === 'lobby'
    ? seats
    : seats.filter((seat) => room?.players.some((item) => item.id === seat.id));
  const wildCard = isTurn && wildId && room?.playable.includes(wildId) ? wildId : null;
  const displayName = (id?: string | null) => seats.find((seat) => seat.id === id)?.full_name || 'Thành viên';

  async function act(action: CardGameAction) {
    if (requestInFlight.current || !snapshot || connectionIssue) return;
    requestInFlight.current = true;
    setActionError('');
    setPending(true);
    try {
      let latest = snapshot;
      let next: CardRoomSnapshot | null = null;
      // Members can arrive at once. Retry their idempotent lobby changes on the same room.
      const canRetry = action.action === 'join' || action.action === 'leave' || action.action === 'start';
      for (let attempt = 0; !next; attempt += 1) {
        try {
          next = await requestCardRoom(mode, token, action, latest);
        } catch (error) {
          if (!canRetry || attempt >= 6 || !(error instanceof CardRoomRequestError) || error.status !== 409) throw error;
          latest = await requestCardRoom(mode, token, { action: 'view' });
          if (latest.room?.id !== snapshot.room?.id || latest.room?.phase !== 'lobby') throw error;
        }
      }
      setSnapshot((previous) => !previous || previous.revision <= next.revision ? next : previous);
      setWildId(null);
      setConfirmClose(false);
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      requestInFlight.current = false;
      setPending(false);
    }
  }

  function play(card: GameCard) {
    if (card.kind === 'wild') {
      setWildId((previous) => previous === card.id ? null : card.id);
    } else {
      void act({ action: 'play', cardId: card.id });
    }
  }

  function moveLabel() {
    const move = room?.lastMove;
    if (!move) return 'Mỗi người nhận 7 lá.';
    if (move.kind === 'draw') return move.count ? `${displayName(move.playerId)} đã rút một lá và qua lượt.` : 'Hết bài rút. Lượt đã chuyển.';
    if (move.targetId) return `${displayName(move.targetId)} rút ${move.count ?? 0} lá và mất lượt.`;
    return `${displayName(move.playerId)} vừa đánh ${room?.topCard ? cardLabel(room.topCard) : 'một lá'}.`;
  }

  const disabled = pending || Boolean(connectionIssue);
  return (
    <dialog ref={dialog} className="bnb-game" aria-labelledby="bnb-game-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="bnb-game-shell">
        <header className="bnb-game-header">
          <button type="button" className="bnb-game-icon" onClick={onClose} aria-label="Về đống lửa"><ChevronLeft size={21} /></button>
          <div>
            <div className="bnb-game-brand"><Flame size={16} aria-hidden="true" /> Bình Nguyên Bán Muối</div>
            <h2 id="bnb-game-title">Bài Bên Lửa</h2>
          </div>
          <button type="button" className="bnb-game-icon bnb-game-close" onClick={onClose} aria-label="Đóng bàn bài"><X size={20} /></button>
        </header>

        <div className="bnb-game-content">
          {mode === 'static_demo' ? (
            <div className="bnb-game-empty"><h3>Phòng chơi chung</h3><p>Mở website đã kết nối Supabase để chơi cùng nhóm.</p></div>
          ) : !snapshot ? (
            <div className="bnb-game-empty" role="status">{connectionIssue || <><Loader2 size={22} className="bnb-game-loader" /> Đang tải phòng bài…</>}</div>
          ) : (
            <>
              {(connectionIssue || actionError) && <p className="bnb-game-error" role="alert">{connectionIssue || actionError}</p>}
              {(!room || room.phase === 'lobby') && (
                <div className="bnb-game-lobby">
                  <div className="bnb-game-art" aria-hidden="true">
                    <CardFace card={{ id: 'art-leaf', kind: 'number', suit: 'leaf', value: 3 }} />
                    <CardFace card={{ id: 'art-ember', kind: 'number', suit: 'ember', value: 7 }} />
                    <CardFace card={{ id: 'art-wild', kind: 'wild', suit: null }} />
                  </div>
                  <div className="bnb-game-lobby-copy">
                    <h3>{room ? 'Phòng chờ' : 'Rủ cả nhóm vào bàn'}</h3>
                    <p>{room ? `${readyCount}/${capacity} người đã sẵn sàng · Cần ít nhất ${minimum} người` : 'Người tạo phòng sẽ làm chủ phòng và bắt đầu ván khi đủ người.'}</p>
                    {room && <p className="bnb-game-instruction"><Crown size={15} aria-hidden="true" /> Chủ phòng: {isHost ? 'Bạn' : displayName(room.hostId)}</p>}
                    {room && <div className="bnb-game-meter" aria-label={`${readyCount} trong ${capacity} người`}>{Array.from({ length: capacity }, (_, index) => <span key={index} data-ready={index < readyCount} />)}</div>}
                    {!room ? (
                      <button className="bnb-game-primary" disabled={disabled} onClick={() => void act({ action: 'create' })}><Plus size={17} /> Tạo phòng</button>
                    ) : !player ? (
                      <button className="bnb-game-primary" disabled={disabled} onClick={() => void act({ action: 'join' })}>Vào phòng</button>
                    ) : isHost ? (
                      <button className="bnb-game-primary" disabled={disabled || readyCount < minimum} onClick={() => void act({ action: 'start' })}>Bắt đầu ván</button>
                    ) : (
                      <p className="bnb-game-instruction">Chờ trưởng phòng bắt đầu khi đủ người.</p>
                    )}
                  </div>
                </div>
              )}

              {room && (
                <ul className="bnb-game-roster" aria-label={room.phase === 'lobby' ? 'Thành viên trong phòng chờ' : 'Người chơi và số lá còn lại'}>
                  {roster.map((seat) => {
                    const item = room.players.find((candidate) => candidate.id === seat.id);
                    const inTurn = room.turnId === seat.id;
                    return (
                      <li key={seat.id} data-ready={Boolean(item?.ready)} data-turn={inTurn} title={seat.full_name}>
                        <span className="bnb-game-avatar" style={{ backgroundColor: seat.avatar_color }}>{getInitials(seat.full_name)}</span>
                        <span className="bnb-game-person">
                          <strong>{seat.full_name}</strong>
                          <small>
                            {seat.id === room.hostId && <Crown size={12} aria-label="Trưởng phòng" />}
                            {room.phase === 'lobby' ? item?.ready ? 'Đã vào phòng' : 'Đang chờ' : inTurn ? 'Đang đánh' : `${item?.cardCount ?? 0} lá`}
                          </small>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {room && room.phase !== 'lobby' && (
                <>
                  {!player && room.phase === 'playing' && <p className="bnb-game-instruction">Bạn đang xem ván này. Bạn có thể vào phòng ở ván sau.</p>}
                  <div className="bnb-game-table">
                    <div className="bnb-game-turn" role="status">
                      {room.winnerId ? <><Crown size={17} /> {room.winnerId === memberId ? 'Bạn thắng ván này!' : `${displayName(room.winnerId)} thắng ván này!`}</>
                        : <>{room.direction === -1 ? '↶' : '↷'} {isTurn ? 'Tới lượt bạn' : `Lượt của ${displayName(room.turnId)}`}</>}
                    </div>
                    <div className="bnb-game-piles">
                      <button type="button" className="bnb-game-draw" disabled={disabled || !isTurn || Boolean(wildCard)} onClick={() => void act({ action: 'draw' })} aria-label="Rút một lá và qua lượt">
                        <span className="bnb-card bnb-card-back"><Flame /><span>Bài Bên Lửa</span></span>
                        <span>Rút bài · {room.deckCount} lá</span>
                      </button>
                      <div className="bnb-game-discard" aria-label={room.topCard ? `Lá trên bàn: ${cardLabel(room.topCard)}` : 'Lá trên bàn'}>
                        {room.topCard && <CardFace card={room.topCard} />}
                        {room.activeSuit && <span className={`bnb-suit-dot bnb-suit-${room.activeSuit}`}>{suits[room.activeSuit].name}</span>}
                      </div>
                    </div>
                    <p>{moveLabel()}</p>
                  </div>
                  {wildCard && (
                    <div className="bnb-color-picker">
                      <span>Chọn màu tiếp theo</span>
                      {suitOptions.map(([suit, { name, Icon }]) => (
                        <button key={suit} className={`bnb-suit-${suit}`} disabled={disabled} onClick={() => void act({ action: 'play', cardId: wildCard, suit })}>
                          <Icon size={16} aria-hidden="true" /> {name}
                        </button>
                      ))}
                      <button type="button" className="bnb-game-icon" aria-label="Hủy chọn màu" onClick={() => setWildId(null)}><X size={16} /></button>
                    </div>
                  )}
                  {room.hand.length > 0 && (
                    <div className="bnb-game-hand-zone">
                      <h3>Bài của bạn <span>{room.hand.length} lá</span></h3>
                      <div className="bnb-game-hand">
                        {room.hand.map((card) => (
                          <button
                            type="button"
                            key={card.id}
                            aria-label={cardLabel(card)}
                            aria-pressed={wildCard === card.id}
                            disabled={disabled || !isTurn || !room.playable.includes(card.id)}
                            onClick={() => play(card)}
                          ><CardFace card={card} /></button>
                        ))}
                      </div>
                    </div>
                  )}
                  {room.phase === 'finished' && <button className="bnb-game-primary bnb-game-next" disabled={disabled} onClick={() => void act({ action: 'create' })}><Plus size={16} /> Mở ván mới</button>}
                </>
              )}
              <footer className="bnb-game-footer">
                <details>
                  <summary><CircleHelp size={16} /> Cách chơi</summary>
                  <p>Đánh lá cùng màu, cùng số hoặc cùng ký hiệu với lá trên bàn. Lá Đổi màu chọn màu mới. Lá Chặn lượt bỏ qua người kế, lá Đảo chiều đổi chiều đánh và lá Rút hai buộc người kế rút hai lá rồi bỏ lượt. Rút bài sẽ qua lượt. Người hết bài đầu tiên thắng.</p>
                </details>
                {room?.phase === 'lobby' && player && !isHost && (
                  <button type="button" className="bnb-game-link" disabled={disabled} onClick={() => void act({ action: 'leave' })}>Rời phòng</button>
                )}
                {room && room.phase !== 'finished' && isHost && (confirmClose ? (
                  <div className="bnb-game-confirm">
                    <span>Đóng phòng cho cả nhóm?</span>
                    <button className="bnb-game-link" onClick={() => setConfirmClose(false)}>Giữ phòng</button>
                    <button className="bnb-game-link" disabled={disabled} onClick={() => void act({ action: 'close' })}><Check size={14} /> Đóng phòng</button>
                  </div>
                ) : (
                  <button type="button" className="bnb-game-link" disabled={disabled} onClick={() => setConfirmClose(true)}>Đóng phòng…</button>
                ))}
              </footer>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
