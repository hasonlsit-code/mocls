import { useEffect, useId, useRef, useState } from 'react';
import { AudioLines, LogOut, Mic, MicOff, Volume2 } from 'lucide-react';
import { joinVoiceChat, type VoiceChatState } from '../../services/voiceChat';
import { useAuthStore } from '../../stores/useAuthStore';

export function VoiceChat() {
  const [state, setState] = useState<VoiceChatState | null>(null);
  const [open, setOpen] = useState(false);
  const room = useRef<ReturnType<typeof joinVoiceChat> | null>(null);
  const control = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    const onPageHide = () => {
      room.current?.close();
      room.current = null;
      setState(null);
      setOpen(false);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      room.current?.close();
      room.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !control.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function join() {
    room.current?.close();
    room.current = null;
    if (!window.isSecureContext || !window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
      setState({
        status: 'error', connectedPeers: 0, microphone: 'off', playbackBlocked: false,
        error: 'Hãy mở trang qua HTTPS hoặc localhost trên trình duyệt hỗ trợ mic.',
      });
      return;
    }
    const { mode, sessionToken, currentMember, seats } = useAuthStore.getState();
    if (!currentMember || !sessionToken) return;
    room.current = joinVoiceChat({
      mode, sessionToken, memberId: currentMember.id,
      memberIds: new Set(seats.map((seat) => seat.id)), onChange: setState,
    });
  }

  function leave() {
    room.current?.close();
    room.current = null;
    setState(null);
    setOpen(false);
    button.current?.focus();
  }

  const micOn = state?.microphone === 'on';
  const requesting = state?.microphone === 'requesting';
  const buttonLabel = micOn ? 'Thoại · Mic đang bật' : state ? 'Thoại · Mic đang tắt' : 'Vào phòng thoại';
  const MicIcon = micOn ? Mic : MicOff;

  return (
    <div ref={control} className="relative" onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        button.current?.focus();
      }
    }}>
      <button
        ref={button}
        type="button"
        aria-label={buttonLabel}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={buttonLabel}
        onClick={() => {
          if (!state) join();
          setOpen(!open);
        }}
        className={`hearth-pill flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer ${micOn ? 'text-emerald-300' : 'text-ivory'}`}
      >
        {state ? <MicIcon className="h-3.5 w-3.5" aria-hidden="true" /> : <AudioLines className="h-3.5 w-3.5 text-campfire" aria-hidden="true" />}
        <span>Thoại</span>
      </button>

      {open && state && (
        <section id={panelId} aria-label="Phòng thoại" className="hearth-panel fixed inset-x-3 top-24 z-10 space-y-2 rounded-2xl p-3 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64">
          <p role="status" className="text-xs text-ivory/85">
            {state.status === 'connecting' && 'Đang vào phòng thoại…'}
            {state.status === 'reconnecting' && 'Đang kết nối lại…'}
            {state.status === 'ready' && (state.connectedPeers > 0
              ? `Đã kết nối với ${state.connectedPeers} người`
              : 'Đang chờ mọi người vào phòng thoại')}
          </p>
          {state.error && <p role="alert" className="text-xs text-red-300">{state.error}</p>}
          {state.playbackBlocked && (
            <button type="button" onClick={() => room.current?.resumePlayback()} className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg bg-ivory/10 px-2.5 text-xs text-ivory hover:bg-ivory/15">
              <Volume2 size={15} aria-hidden="true" /> Bật âm thanh thoại
            </button>
          )}
          <div className="flex flex-wrap gap-1.5">
            {state.status === 'error' ? (
              <button type="button" onClick={join} className="min-h-9 cursor-pointer rounded-lg bg-campfire/20 px-2.5 text-xs font-medium text-campfire hover:bg-campfire/30">Thử lại</button>
            ) : (
              <button
                type="button"
                disabled={requesting || (!micOn && state.status !== 'ready')}
                onClick={() => { void room.current?.toggleMicrophone(); }}
                className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-campfire/20 px-2.5 text-xs font-medium text-campfire hover:bg-campfire/30 disabled:cursor-default disabled:opacity-50"
              >
                <MicIcon size={15} aria-hidden="true" />
                {requesting ? 'Đang mở mic…' : micOn ? 'Tắt mic' : 'Bật mic'}
              </button>
            )}
            <button type="button" onClick={leave} className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-ivory/80 hover:bg-ivory/10">
              <LogOut size={14} aria-hidden="true" /> Rời phòng
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
