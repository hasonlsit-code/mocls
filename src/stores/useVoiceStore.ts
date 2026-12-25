import { create } from 'zustand';
import { joinVoiceChat, type VoiceChatState } from '../services/voiceChat';
import { useAuthStore } from '../stores/useAuthStore';

export type VoiceScope = 'all' | 'car';

interface VoiceStoreState {
  voice: VoiceChatState | null;
  scope: VoiceScope;
  carPartnerId: string | null;
}

export const useVoiceStore = create<VoiceStoreState>(() => ({
  voice: null,
  scope: 'all',
  carPartnerId: null,
}));

let room: ReturnType<typeof joinVoiceChat> | null = null;
let activeToken = '';

function syncFilter() {
  if (!room) return;
  const { scope, carPartnerId } = useVoiceStore.getState();
  room.setAllowedMembers(scope === 'car' && carPartnerId ? new Set([carPartnerId]) : null);
}

export function joinSharedVoice() {
  const { mode, sessionToken, currentMember, seats } = useAuthStore.getState();
  if (!currentMember || !sessionToken) return;
  if (room && activeToken === sessionToken) return;
  room?.close();
  room = null;
  activeToken = sessionToken;

  if (!window.isSecureContext || !window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
    useVoiceStore.setState({
      voice: {
        status: 'error',
        connectedPeers: 0,
        peerMemberIds: [],
        speakingMemberIds: [],
        microphone: 'off',
        playbackBlocked: false,
        error: 'Hãy mở trang qua HTTPS hoặc localhost trên trình duyệt hỗ trợ mic.',
      },
    });
    return;
  }

  room = joinVoiceChat({
    mode,
    sessionToken,
    memberId: currentMember.id,
    memberIds: new Set(seats.map((seat) => seat.id)),
    onChange(next) {
      if (activeToken !== sessionToken) return;
      useVoiceStore.setState({ voice: next });
    },
  });
  syncFilter();
}

export function leaveSharedVoice() {
  room?.close();
  room = null;
  activeToken = '';
  useVoiceStore.setState({ voice: null, scope: 'all' });
}

export function toggleSharedMic() {
  if (!room) {
    joinSharedVoice();
    return;
  }
  void room.toggleMicrophone();
}

export function resumeSharedVoicePlayback() {
  room?.resumePlayback();
}

export function setVoiceScope(scope: VoiceScope) {
  useVoiceStore.setState({ scope });
  syncFilter();
}

export function setVoiceCarPartner(partnerId: string | null, preferCarScope = false) {
  const nextScope: VoiceScope = partnerId ? (preferCarScope ? 'car' : useVoiceStore.getState().scope) : 'all';
  useVoiceStore.setState({ carPartnerId: partnerId, scope: nextScope });
  syncFilter();
}

export function isRemoteSpeaking(): boolean {
  const self = useAuthStore.getState().currentMember?.id;
  const speaking = useVoiceStore.getState().voice?.speakingMemberIds;
  return Boolean(speaking && speaking.some((id) => id !== self));
}
