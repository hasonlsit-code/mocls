const voiceIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type VoiceSender = { from: string; memberId: string };

export type VoiceSignal = VoiceSender & (
  | { type: 'hello' | 'leave' }
  | { type: 'offer' | 'answer'; to: string; callId: string; sdp: string }
);

function isVoiceId(value: unknown): value is string {
  return typeof value === 'string' && voiceIdPattern.test(value);
}

export function readVoiceSignal(value: unknown): VoiceSignal | null {
  if (!value || typeof value !== 'object') return null;
  const { type, from, memberId, to, callId, sdp } = value as Record<string, unknown>;
  if (!isVoiceId(from) || !isVoiceId(memberId)) return null;
  if (type === 'hello' || type === 'leave') return { type, from, memberId };
  if ((type === 'offer' || type === 'answer') && isVoiceId(to) && isVoiceId(callId) &&
    typeof sdp === 'string' && sdp.length > 0 && sdp.length <= 16_384) {
    return { type, from, memberId, to, callId, sdp };
  }
  return null;
}
