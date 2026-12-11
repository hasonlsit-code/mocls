import { useCampfireStore } from '../stores/useCampfireStore';
import type { BackendMode } from '../types';
import { readVoiceSignal, type VoiceSignal } from '../types/voice';
import { listenForLocalVoiceSignals } from './realtimeService';
import { createCampfireSupabaseClient } from './supabaseClient';

export async function getVoiceRoomSettings(mode: BackendMode, sessionToken: string, signal: AbortSignal) {
  if (mode !== 'supabase') return { topic: '', iceServers: [] as RTCIceServer[] };

  const response = await fetch('/api/campfire-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
    body: JSON.stringify({ action: 'voice' }),
    signal,
  });
  if (response.status === 401) throw new Error('Phiên đã hết hạn. Hãy đăng nhập lại để vào phòng thoại.');
  if (!response.ok) throw new Error('Chưa vào được phòng thoại. Hãy thử lại.');
  const settings = await response.json() as { topic: string; iceServers: RTCIceServer[] };
  if (!settings.topic || !Array.isArray(settings.iceServers)) throw new Error('Phòng thoại chưa sẵn sàng.');
  return settings;
}

export function connectVoiceSignaling({ mode, sessionToken, topic, onSignal, onStatus }: {
  mode: BackendMode;
  sessionToken: string;
  topic: string;
  onSignal: (signal: VoiceSignal) => void;
  onStatus: (connected: boolean) => void;
}) {
  const receive = (payload: unknown) => {
    const signal = readVoiceSignal(payload);
    if (signal) onSignal(signal);
  };

  if (mode === 'supabase') {
    const client = createCampfireSupabaseClient(sessionToken);
    if (!client) throw new Error('Phòng thoại chưa sẵn sàng.');
    const channel = client.channel(topic, { config: { broadcast: { self: false, ack: true } } });
    let closed = false;
    channel.on('broadcast', { event: 'voice_signal' }, ({ payload }) => receive(payload))
      .subscribe((status) => { if (!closed) onStatus(status === 'SUBSCRIBED'); });
    return {
      async send(signal: VoiceSignal) {
        return await channel.send({ type: 'broadcast', event: 'voice_signal', payload: signal }) === 'ok';
      },
      close() {
        closed = true;
        void client.removeChannel(channel).finally(() => client.realtime.disconnect());
      },
    };
  }

  if (mode === 'local_demo') {
    const stopSignals = listenForLocalVoiceSignals(onSignal);
    const stopStatus = useCampfireStore.subscribe((state, previous) => {
      if (state.isConnected !== previous.isConnected) onStatus(state.isConnected);
    });
    let closed = false;
    queueMicrotask(() => { if (!closed) onStatus(useCampfireStore.getState().isConnected); });
    return {
      async send(signal: VoiceSignal) {
        const response = await fetch('/api/local-campfire/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
          body: JSON.stringify(signal),
          keepalive: signal.type === 'leave',
        });
        return response.ok;
      },
      close() {
        closed = true;
        stopSignals();
        stopStatus();
      },
    };
  }

  if (typeof BroadcastChannel === 'undefined') throw new Error('Trình duyệt này chưa hỗ trợ phòng thoại.');
  const channel = new BroadcastChannel('binh-nguyen-static-demo-voice');
  let closed = false;
  channel.onmessage = (event) => receive(event.data);
  queueMicrotask(() => { if (!closed) onStatus(true); });
  return {
    async send(signal: VoiceSignal) {
      channel.postMessage(signal);
      return true;
    },
    close() {
      closed = true;
      channel.close();
    },
  };
}
