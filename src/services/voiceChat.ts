import type { BackendMode } from '../types';
import type { VoiceSignal } from '../types/voice';
import { connectVoiceSignaling, getVoiceRoomSettings } from './voiceSignaling';

export interface VoiceChatState {
  status: 'connecting' | 'ready' | 'reconnecting' | 'error';
  connectedPeers: number;
  peerMemberIds: string[];
  speakingMemberIds: string[];
  microphone: 'off' | 'requesting' | 'on';
  playbackBlocked: boolean;
  error: string;
}

interface VoicePeer {
  id: string;
  memberId: string;
  callId: string;
  connection: RTCPeerConnection;
  sender?: RTCRtpSender;
  audio?: HTMLAudioElement;
  playbackBlocked: boolean;
  expiresAt: number;
  analyser?: AnalyserNode;
  sourceNode?: MediaStreamAudioSourceNode;
  data?: Uint8Array;
}

const announceInterval = 4000;
const initialConnectionTimeout = 18_000;

async function describe(connection: RTCPeerConnection, description: RTCSessionDescriptionInit) {
  await connection.setLocalDescription(description);
  if (connection.iceGatheringState !== 'complete') {
    await new Promise<void>((resolve) => {
      const finish = () => {
        window.clearTimeout(timer);
        connection.removeEventListener('icegatheringstatechange', onGather);
        resolve();
      };
      const onGather = () => { if (connection.iceGatheringState === 'complete') finish(); };
      const timer = window.setTimeout(finish, 4500);
      connection.addEventListener('icegatheringstatechange', onGather);
    });
  }
  return connection.localDescription?.sdp;
}

function microphoneError(error: unknown) {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError': return 'Bạn hãy cho phép trang web sử dụng mic rồi thử lại.';
    case 'NotFoundError': return 'Không tìm thấy mic. Hãy kiểm tra thiết bị của bạn.';
    case 'NotReadableError': return 'Không mở được mic. Hãy kiểm tra thiết bị hoặc ứng dụng đang dùng mic.';
    default: return 'Chưa bật được mic. Hãy thử lại.';
  }
}

export function joinVoiceChat({ mode, sessionToken, memberId, memberIds, onChange }: {
  mode: BackendMode;
  sessionToken: string;
  memberId: string;
  memberIds: ReadonlySet<string>;
  onChange: (state: VoiceChatState) => void;
}) {
  const from = window.crypto.randomUUID();
  const hello: VoiceSignal = { type: 'hello', from, memberId };
  const abort = new AbortController();
  const peers = new Map<string, VoicePeer>();
  let signaling: ReturnType<typeof connectVoiceSignaling> | undefined;
  let iceServers: RTCIceServer[] = [];
  let microphone: MediaStreamTrack | null = null;
  let microphoneState: VoiceChatState['microphone'] = 'off';
  let status: VoiceChatState['status'] = 'connecting';
  let error = '';
  let allowedMembers: ReadonlySet<string> | null = null;

  // Optional speaking-activity detection via AudioContext Analysers (never routed to speakers).
  let meterCtx: AudioContext | null = null;
  let localAnalyser: AnalyserNode | undefined;
  let localSource: MediaStreamAudioSourceNode | undefined;
  let localData: Uint8Array | undefined;
  let lastSpeakingKey = '';

  function ensureMeterContext(): AudioContext | null {
    if (meterCtx) {
      if (meterCtx.state === 'suspended') void meterCtx.resume().catch(() => {});
      return meterCtx;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      meterCtx = new Ctx();
      return meterCtx;
    } catch {
      return null;
    }
  }

  function attachAnalyser(stream: MediaStream): { analyser: AnalyserNode; sourceNode: MediaStreamAudioSourceNode; data: Uint8Array } | null {
    const ctx = ensureMeterContext();
    if (!ctx) return null;
    try {
      const sourceNode = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      sourceNode.connect(analyser);
      return { analyser, sourceNode, data: new Uint8Array(analyser.frequencyBinCount) };
    } catch {
      return null;
    }
  }

  function measureRms(analyser?: AnalyserNode, data?: Uint8Array): number {
    if (!analyser || !data || meterCtx?.state !== 'running') return 0;
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / data.length);
  }

  function collectSpeakingIds(): string[] {
    const speaking: string[] = [];
    if (microphone && measureRms(localAnalyser, localData) > 0.045) speaking.push(memberId);
    for (const peer of peers.values()) {
      if (allowedMembers && !allowedMembers.has(peer.memberId)) continue;
      if (measureRms(peer.analyser, peer.data) > 0.038 && !speaking.includes(peer.memberId)) {
        speaking.push(peer.memberId);
      }
    }
    return speaking;
  }

  function applyAudioFilter(peer: VoicePeer) {
    if (!peer.audio) return;
    peer.audio.muted = Boolean(allowedMembers && !allowedMembers.has(peer.memberId));
  }

  function update() {
    if (abort.signal.aborted) return;
    const activePeers = Array.from(peers.values());
    const connected = activePeers.filter(({ connection }) => connection.connectionState === 'connected');
    const speakingMemberIds = collectSpeakingIds();
    lastSpeakingKey = speakingMemberIds.join(',');
    onChange({
      status,
      microphone: microphoneState,
      connectedPeers: connected.length,
      peerMemberIds: Array.from(new Set(connected.map((peer) => peer.memberId))),
      speakingMemberIds,
      playbackBlocked: activePeers.some((peer) => peer.playbackBlocked),
      error,
    });
  }

  function removePeer(peer: VoicePeer) {
    if (peers.get(peer.id) !== peer) return;
    peers.delete(peer.id);
    peer.connection.close();
    peer.audio?.pause();
    if (peer.audio) peer.audio.srcObject = null;
    peer.sourceNode?.disconnect();
    peer.analyser?.disconnect();
    update();
  }

  function play(peer: VoicePeer) {
    if (!peer.audio) return;
    applyAudioFilter(peer);
    void peer.audio.play().then(() => {
      if (peers.get(peer.id) !== peer || !peer.playbackBlocked) return;
      peer.playbackBlocked = false;
      update();
    }).catch((err: unknown) => {
      if (peers.get(peer.id) !== peer || !(err instanceof DOMException) || err.name !== 'NotAllowedError') return;
      peer.playbackBlocked = true;
      update();
    });
  }

  function createPeer(id: string, peerMemberId: string, callId: string) {
    const connection = new RTCPeerConnection({ iceServers });
    const peer: VoicePeer = { id, memberId: peerMemberId, callId, connection, playbackBlocked: false, expiresAt: Date.now() + initialConnectionTimeout };
    peers.set(id, peer);
    connection.ontrack = ({ track }) => {
      if (track.kind !== 'audio' || peers.get(id) !== peer) return;
      const stream = new MediaStream([track]);
      const audio = peer.audio ?? new Audio();
      peer.audio = audio;
      audio.srcObject = stream;
      applyAudioFilter(peer);
      peer.sourceNode?.disconnect();
      peer.analyser?.disconnect();
      const meter = attachAnalyser(stream);
      if (meter) {
        peer.analyser = meter.analyser;
        peer.sourceNode = meter.sourceNode;
        peer.data = meter.data;
      }
      play(peer);
    };
    connection.onconnectionstatechange = () => {
      if (peers.get(id) !== peer) return;
      if (connection.connectionState === 'failed' || connection.connectionState === 'closed') {
        removePeer(peer);
        return;
      }
      if (connection.connectionState === 'connected') peer.expiresAt = Infinity;
      if (connection.connectionState === 'disconnected') peer.expiresAt = Date.now() + 8000;
      update();
    };
    return peer;
  }

  function send(signal: VoiceSignal) {
    return signaling?.send(signal).catch(() => false);
  }

  async function sendDescription(peer: VoicePeer, type: 'offer' | 'answer', description: RTCSessionDescriptionInit) {
    const sdp = await describe(peer.connection, description);
    if (peers.get(peer.id) !== peer) return;
    const sent = sdp && await send({ type, from, memberId, to: peer.id, callId: peer.callId, sdp });
    if (!sent) removePeer(peer);
  }

  async function receive(signal: VoiceSignal) {
    if (abort.signal.aborted || signal.from === from || signal.memberId === memberId || !memberIds.has(signal.memberId)) return;
    if ('to' in signal && signal.to !== from) return;
    let peer = peers.get(signal.from);
    try {
      if (signal.type === 'leave') {
        if (peer) removePeer(peer);
      } else if (signal.type === 'hello' && !peer) {
        if (from > signal.from) {
          void send(hello);
          return;
        }
        peer = createPeer(signal.from, signal.memberId, window.crypto.randomUUID());
        peer.sender = peer.connection.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        await peer.sender.replaceTrack(microphone);
        await sendDescription(peer, 'offer', await peer.connection.createOffer());
      } else if (signal.type === 'offer' && signal.from < from && peer?.callId !== signal.callId) {
        if (peer) removePeer(peer);
        peer = createPeer(signal.from, signal.memberId, signal.callId);
        await peer.connection.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        const audio = peer.connection.getTransceivers().find((item) => item.receiver.track.kind === 'audio');
        if (!audio) throw new Error('Missing voice audio transceiver');
        audio.direction = 'sendrecv';
        peer.sender = audio.sender;
        await peer.sender.replaceTrack(microphone);
        await sendDescription(peer, 'answer', await peer.connection.createAnswer());
      } else if (signal.type === 'answer' && peer?.callId === signal.callId && peer.connection.signalingState === 'have-local-offer') {
        await peer.connection.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
      }
    } catch {
      if (peer) removePeer(peer);
    }
  }

  function setMicrophone(track: MediaStreamTrack | null) {
    microphone?.stop();
    microphone = track;
    localSource?.disconnect();
    localAnalyser?.disconnect();
    localSource = undefined;
    localAnalyser = undefined;
    localData = undefined;
    if (track) {
      const meter = attachAnalyser(new MediaStream([track]));
      if (meter) {
        localSource = meter.sourceNode;
        localAnalyser = meter.analyser;
        localData = meter.data;
      }
    }
    microphoneState = track ? 'on' : 'off';
    for (const peer of peers.values()) {
      void peer.sender?.replaceTrack(track).catch(() => removePeer(peer));
    }
    update();
  }

  const pulse = window.setInterval(() => {
    const now = Date.now();
    for (const peer of peers.values()) if (peer.expiresAt <= now) removePeer(peer);
    if (status === 'ready') void send(hello);
  }, announceInterval);

  const meterTimer = window.setInterval(() => {
    if (abort.signal.aborted) return;
    if (!microphone && peers.size === 0) return;
    const key = collectSpeakingIds().join(',');
    if (key !== lastSpeakingKey) update();
  }, 130);

  update();
  void getVoiceRoomSettings(mode, sessionToken, abort.signal).then((settings) => {
    if (abort.signal.aborted) return;
    iceServers = settings.iceServers;
    signaling = connectVoiceSignaling({
      mode, sessionToken, topic: settings.topic, onSignal: (signal) => { void receive(signal); },
      onStatus(connected) {
        status = connected ? 'ready' : 'reconnecting';
        if (connected) void send(hello);
        update();
      },
    });
  }).catch((err: unknown) => {
    if (abort.signal.aborted) return;
    status = 'error';
    error = err instanceof Error ? err.message : 'Chưa vào được phòng thoại.';
    update();
  });

  return {
    async toggleMicrophone() {
      if (abort.signal.aborted || microphoneState === 'requesting') return;
      error = '';
      if (microphone) {
        setMicrophone(null);
        return;
      }
      if (status !== 'ready') return;
      microphoneState = 'requesting';
      update();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const track = stream.getAudioTracks()[0];
        if (!track) throw new Error('Missing microphone track');
        if (abort.signal.aborted) {
          track.stop();
          return;
        }
        track.onended = () => {
          if (microphone !== track) return;
          error = 'Mic đã ngắt kết nối.';
          setMicrophone(null);
        };
        setMicrophone(track);
      } catch (err) {
        microphoneState = 'off';
        error = microphoneError(err);
        update();
      }
    },
    setAllowedMembers(ids: ReadonlySet<string> | null) {
      allowedMembers = ids;
      for (const peer of peers.values()) applyAudioFilter(peer);
      update();
    },
    resumePlayback() {
      if (meterCtx?.state === 'suspended') void meterCtx.resume().catch(() => {});
      for (const peer of peers.values()) play(peer);
    },
    close() {
      if (abort.signal.aborted) return;
      abort.abort();
      window.clearInterval(pulse);
      window.clearInterval(meterTimer);
      microphone?.stop();
      localSource?.disconnect();
      localAnalyser?.disconnect();
      for (const peer of peers.values()) removePeer(peer);
      if (meterCtx) void meterCtx.close().catch(() => {});
      meterCtx = null;
      if (status === 'ready') void send({ type: 'leave', from, memberId });
      signaling?.close();
    },
  };
}
