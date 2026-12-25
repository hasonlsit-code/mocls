import { Headphones, Mic, MicOff, Radio, Volume2 } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { joinSharedVoice, resumeSharedVoicePlayback, setVoiceScope, toggleSharedMic, useVoiceStore } from '../../stores/useVoiceStore';

export function RallyVoiceBar({ partnerId, compact = false }: { partnerId?: string | null; compact?: boolean }) {
  const voice = useVoiceStore((s) => s.voice);
  const scope = useVoiceStore((s) => s.scope);
  const seats = useAuthStore((s) => s.seats);
  const selfId = useAuthStore((s) => s.currentMember?.id);

  const micOn = voice?.microphone === 'on';
  const requesting = voice?.microphone === 'requesting';
  const partnerSpeaking = Boolean(partnerId && voice?.speakingMemberIds.includes(partnerId));
  const selfSpeaking = Boolean(selfId && voice?.speakingMemberIds.includes(selfId));
  const partnerConnected = Boolean(partnerId && voice?.peerMemberIds.includes(partnerId));
  const partnerName = partnerId ? seats.find((m) => m.id === partnerId)?.full_name?.split(' ').slice(-2).join(' ') ?? 'Đồng đội' : null;
  const MicIcon = micOn ? Mic : MicOff;

  return (
    <div className={`rally-voice-bar${compact ? ' is-compact' : ''}`} data-speaking={partnerSpeaking || undefined} role="region" aria-label="Bộ đàm trực tiếp">
      <button
        type="button"
        className={`rally-voice-mic${micOn ? ' is-on' : ''}${selfSpeaking ? ' is-speaking' : ''}`}
        disabled={requesting}
        onClick={() => {
          if (!voice || voice.status === 'error') joinSharedVoice();
          else toggleSharedMic();
        }}
        title="Bật/tắt mic bộ đàm (M)"
        aria-label={micOn ? 'Tắt mic bộ đàm' : 'Bật mic bộ đàm'}
      >
        <MicIcon size={15} aria-hidden="true" />
        <span>{!voice ? 'Vào bộ đàm' : voice.status === 'error' ? 'Thử lại' : requesting ? 'Đang mở…' : micOn ? 'Mic bật' : 'Bật mic'}</span>
        {!compact && <kbd>M</kbd>}
      </button>

      {partnerId && (
        <span className={`rally-voice-partner${partnerSpeaking ? ' is-speaking' : ''}${partnerConnected ? ' is-online' : ''}`}>
          <span className="rally-voice-dot" aria-hidden="true" />
          <span>{partnerSpeaking ? `${partnerName} đang nói` : partnerConnected ? `${partnerName}` : `Chờ thoại ${partnerName}`}</span>
        </span>
      )}

      {partnerId && voice && (
        <button
          type="button"
          className="rally-voice-scope"
          onClick={() => setVoiceScope(scope === 'car' ? 'all' : 'car')}
          title={scope === 'car' ? 'Đang nghe riêng xe mình — bấm để nghe cả phòng đua' : 'Đang nghe cả phòng đua — bấm để chuyển bộ đàm riêng xe mình'}
        >
          {scope === 'car' ? <Headphones size={13} aria-hidden="true" /> : <Radio size={13} aria-hidden="true" />}
          <span>{scope === 'car' ? 'Xe mình' : 'Cả đua'}</span>
        </button>
      )}

      {voice?.playbackBlocked && (
        <button type="button" className="rally-voice-resume" onClick={resumeSharedVoicePlayback}>
          <Volume2 size={14} aria-hidden="true" /> Bật loa
        </button>
      )}
    </div>
  );
}
