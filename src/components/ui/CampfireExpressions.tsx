import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpFromLine, Hand, Music2, PersonStanding, RotateCcw, SmilePlus, Sparkles } from 'lucide-react';
import { REACTION_LIST } from '../../config/reactions';
import { STANDING_GESTURES, type StandingAction } from '../../config/standingGestures';
import { performStandingAction, useWalkStore } from '../../stores/useWalkStore';
import { useChatStore } from '../../stores/useChatStore';
import type { ReactionType } from '../../types';
import './campfireExpressions.css';

const standingButtons = [
  { type: 'jump', label: 'Nhảy', Icon: ArrowUpFromLine },
  { type: 'wave', label: STANDING_GESTURES.wave.label, Icon: Hand },
  { type: 'dance', label: STANDING_GESTURES.dance.label, Icon: Music2 },
  { type: 'clap', label: STANDING_GESTURES.clap.label, Icon: Sparkles },
  { type: 'bow', label: STANDING_GESTURES.bow.label, Icon: PersonStanding },
] satisfies Array<{ type: StandingAction; label: string; Icon: typeof Hand }>;

export function CampfireExpressions({ onReaction, onResetCamera }: {
  onReaction: (type: ReactionType) => Promise<void>;
  onResetCamera: () => void;
}) {
  const standing = useWalkStore((state) => state.localPose !== null && !state.localPose.furniture);
  const furniture = useWalkStore((state) => state.localPose?.furniture);
  const riding = useWalkStore((state) => Boolean(state.localPose?.ride || state.localPose?.lift));
  const moving = useWalkStore((state) => state.localPose?.moving ?? false);
  const airborne = useWalkStore((state) => (state.localPose?.height ?? 0) > 0);
  const gesture = useWalkStore((state) => state.localPose?.gesture?.type);
  const chatOpen = useChatStore((state) => state.isOpen);
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const drawerId = useId();

  useEffect(() => { if (standing) setOpen(false); }, [standing]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [open]);

  if (riding) return null;
  if (standing) return <div className="standing-actions" data-chat-open={chatOpen || undefined} role="group" aria-label="Động tác khi đứng">
    {standingButtons.map(({ type, label, Icon }) => <button
      key={type}
      type="button"
      className="standing-action"
      data-active={type === 'jump' ? airborne || undefined : gesture === type || undefined}
      aria-label={label}
      title={type === 'jump' ? 'Nhảy (Space)' : label}
      disabled={airborne || (type !== 'jump' && moving)}
      onClick={(event) => {
        if (event.detail > 0) event.currentTarget.blur();
        performStandingAction(type);
      }}
    ><Icon size={18} strokeWidth={1.85} aria-hidden="true" /><span>{label}</span></button>)}
  </div>;

  return <div ref={wrapper} className="seated-expressions" data-chat-open={chatOpen || undefined} onKeyDown={(event) => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <button
      ref={toggle}
      type="button"
      className="hearth-pill seated-expression-toggle"
      aria-expanded={open}
      aria-controls={open ? drawerId : undefined}
      onClick={() => setOpen(!open)}
    ><SmilePlus size={17} aria-hidden="true" /> Biểu cảm</button>
    {open && <div className="hearth-panel seated-expression-picker" role="group" aria-label="Biểu cảm khi ngồi" id={drawerId}>
      {REACTION_LIST.map(({ type, label, emoji }) => <button type="button" key={type} title={label} aria-label={label} onClick={() => {
        void onReaction(type);
        setOpen(false);
        toggle.current?.focus();
      }}><span aria-hidden="true">{emoji}</span></button>)}
    </div>}
    {!furniture && <button
      type="button"
      className="hearth-pill seated-camera-reset"
      title="Đặt lại góc nhìn mặc định"
      aria-label="Đặt lại góc nhìn mặc định"
      onClick={onResetCamera}
    ><RotateCcw size={16} aria-hidden="true" /></button>}
  </div>;
}
