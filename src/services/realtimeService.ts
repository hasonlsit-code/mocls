import type { RealtimeChannel } from '@supabase/supabase-js';
import { UI_STRINGS } from '../config/constants';
import { isWalkPose, type WalkPose } from '../config/world';
import type { BackendMode, ChatMessage, Member, PresenceRecord, ReactionType } from '../types';
import { readVoiceSignal, type VoiceSignal } from '../types/voice';
import type { SharedWorld } from '../config/environments';
import type { BoardMessage } from '../stores/useBoardStore';
import type { RallySyncMessage } from '../types/raceGame';
import { getSupabaseClient } from './supabaseClient';

export interface RealtimeCallbacks {
  onPresenceSync: (records: PresenceRecord[]) => void;
  onMessageNew: (message: ChatMessage) => void;
  onMessageDeleted: (payload: { id: string; deleted_at: string }) => void;
  onTypingUpdate: (payload: { memberId: string; isTyping: boolean }) => void;
  onReaction: (payload: { id: string; memberId: string; reactionType: ReactionType }) => void;
  onStatusChange: (payload: { memberId: string; status: string }) => void;
  onWalkPose: (memberId: string, pose: WalkPose | null) => void;
  onAvatarChanged: () => void;
  onBoard: (memberId: string, message: unknown) => void;
  onWorld: (memberId: string, world: unknown) => void;
  onRallySync: (memberId: string, message: unknown) => void;
  onConnectionState?: (connected: boolean) => void;
}

export interface CampfireRealtimeConnection {
  broadcastTyping: (isTyping: boolean) => void;
  broadcastReaction: (reactionType: ReactionType) => void;
  broadcastStatus: (status: string) => void;
  broadcastMessageFallback: (msg: ChatMessage) => void;
  broadcastWalkPose: (pose: WalkPose | null) => void;
  broadcastAvatarChanged: () => void;
  broadcastBoard: (message: BoardMessage) => void;
  broadcastWorld: (world: SharedWorld) => void;
  broadcastRallySync: (message: RallySyncMessage) => void;
  disconnect: () => void;
}

const TAB_ID =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2)}`;

const localVoiceListeners = new Set<(signal: VoiceSignal) => void>();

export function listenForLocalVoiceSignals(listener: (signal: VoiceSignal) => void) {
  localVoiceListeners.add(listener);
  return () => { localVoiceListeners.delete(listener); };
}

export function connectCampfireRealtime(params: {
  mode: BackendMode;
  sessionToken: string;
  currentMember: Member;
  seats: Member[];
  callbacks: RealtimeCallbacks;
}): CampfireRealtimeConnection {
  const { mode, sessionToken, currentMember, seats, callbacks } = params;
  const receiveWalkPose = (payload: { memberId?: unknown; pose?: unknown } | null) => {
    const memberId = payload?.memberId;
    const pose = payload?.pose;
    if (typeof memberId !== 'string' || memberId === currentMember.id || !seats.some((seat) => seat.id === memberId)) return;
    if (pose === null || isWalkPose(pose)) callbacks.onWalkPose(memberId, pose);
  };
  const receiveBoard = (payload: { memberId?: unknown; message?: unknown } | null) => {
    const memberId = payload?.memberId;
    if (typeof memberId !== 'string' || memberId === currentMember.id || !seats.some((seat) => seat.id === memberId)) return;
    callbacks.onBoard(memberId, payload?.message);
  };
  const receiveWorld = (payload: { memberId?: unknown; world?: unknown } | null) => {
    const memberId = payload?.memberId;
    if (typeof memberId !== 'string' || memberId === currentMember.id || !seats.some((seat) => seat.id === memberId)) return;
    callbacks.onWorld(memberId, payload?.world);
  };
  const receiveRallySync = (payload: { memberId?: unknown; message?: unknown } | null) => {
    const memberId = payload?.memberId;
    if (typeof memberId !== 'string' || memberId === currentMember.id || !seats.some((seat) => seat.id === memberId)) return;
    callbacks.onRallySync(memberId, payload?.message);
  };

  // ==========================================================================
  // 1. SUPABASE PRESENCE AND BROADCAST
  // ==========================================================================
  if (mode === 'supabase') {
    const client = getSupabaseClient(sessionToken);
    if (!client) {
      return {
        broadcastTyping: () => {},
        broadcastReaction: () => {},
        broadcastStatus: () => {},
        broadcastMessageFallback: () => {},
        broadcastWalkPose: () => {},
        broadcastAvatarChanged: () => {},
        broadcastBoard: () => {},
        broadcastWorld: () => {},
        broadcastRallySync: () => {},
        disconnect: () => {},
      };
    }

    const knownOnlineIds = new Set<string>();
    const leaveGraceTimers = new Map<string, number>();
    let initialSyncDone = false;
    let subscribed = false;

    // Using member.id as presence key naturally deduplicates multiple browser tabs per member
    const channel: RealtimeChannel = client.channel('binh-nguyen-ban-muoi-room', {
      config: {
        presence: { key: currentMember.id },
        broadcast: { self: false },
      },
    });

    const emitLocalSystemMsg = (memberId: string, text: string) => {
      callbacks.onMessageNew({
        id: `sys_${memberId}_${Date.now()}`,
        member_id: memberId,
        content: text,
        message_type: 'system',
        reply_to: null,
        created_at: new Date().toISOString(),
        deleted_at: null,
      });
    };

    const syncSupabasePresence = () => {
      const state = channel.presenceState<{
        memberId: string;
        status: string;
        joinedAt: string;
      }>();

      const nextRecords: PresenceRecord[] = [];
      const currentIds = new Set<string>();

      for (const [memberKey, metas] of Object.entries(state)) {
        if (!metas || metas.length === 0) continue;
        currentIds.add(memberKey);

        const pendingTimer = leaveGraceTimers.get(memberKey);
        if (pendingTimer) {
          window.clearTimeout(pendingTimer);
          leaveGraceTimers.delete(memberKey);
        }

        const latest = metas[metas.length - 1];
        nextRecords.push({
          memberId: memberKey,
          status: latest.status ?? 'Đang chill',
          joinedAt: latest.joinedAt ?? new Date().toISOString(),
        });

        if (initialSyncDone && !knownOnlineIds.has(memberKey)) {
          knownOnlineIds.add(memberKey);
          const seatMember = seats.find((s) => s.id === memberKey);
          if (seatMember) {
            emitLocalSystemMsg(memberKey, UI_STRINGS.memberJoined(seatMember.full_name));
          }
        }
      }

      // Grace period before marking a member offline on transient network hiccups
      for (const prevId of Array.from(knownOnlineIds)) {
        if (!currentIds.has(prevId) && !leaveGraceTimers.has(prevId)) {
          const timer = window.setTimeout(() => {
            leaveGraceTimers.delete(prevId);
            knownOnlineIds.delete(prevId);
            const seatMember = seats.find((s) => s.id === prevId);
            if (seatMember) {
              emitLocalSystemMsg(prevId, UI_STRINGS.memberLeft(seatMember.full_name));
            }
            syncSupabasePresence();
          }, 3500);
          leaveGraceTimers.set(prevId, timer);
        }
      }

      if (!initialSyncDone) {
        for (const id of currentIds) knownOnlineIds.add(id);
        initialSyncDone = true;
      }

      // Keep grace-period members visible while timer runs
      for (const graceId of leaveGraceTimers.keys()) {
        if (!nextRecords.some((r) => r.memberId === graceId)) {
          const seatMember = seats.find((s) => s.id === graceId);
          nextRecords.push({
            memberId: graceId,
            status: seatMember?.status ?? 'Đang chill',
            joinedAt: new Date().toISOString(),
          });
        }
      }

      callbacks.onPresenceSync(nextRecords);
    };

    channel
      .on('presence', { event: 'sync' }, syncSupabasePresence)
      .on('broadcast', { event: 'walk_pose' }, ({ payload }) => receiveWalkPose(payload))
      .on('broadcast', { event: 'board' }, ({ payload }) => receiveBoard(payload))
      .on('broadcast', { event: 'world' }, ({ payload }) => receiveWorld(payload))
      .on('broadcast', { event: 'rally_sync' }, ({ payload }) => receiveRallySync(payload))
      .on('broadcast', { event: 'avatar_changed' }, ({ payload }) => {
        if (seats.some((member) => member.id === payload?.memberId)) callbacks.onAvatarChanged();
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.memberId) {
          callbacks.onTypingUpdate({
            memberId: String(payload.memberId),
            isTyping: Boolean(payload.isTyping),
          });
        }
      })
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        if (payload?.memberId && payload?.reactionType) {
          callbacks.onReaction({
            id: String(payload.id ?? crypto.randomUUID()),
            memberId: String(payload.memberId),
            reactionType: payload.reactionType as ReactionType,
          });
        }
      })
      .on('broadcast', { event: 'status' }, ({ payload }) => {
        if (payload?.memberId && typeof payload?.status === 'string') {
          callbacks.onStatusChange({
            memberId: String(payload.memberId),
            status: payload.status,
          });
        }
      })
      .subscribe(async (status) => {
        subscribed = status === 'SUBSCRIBED';
        if (status === 'SUBSCRIBED') {
          callbacks.onConnectionState?.(true);
          await channel.track({
            memberId: currentMember.id,
            tabId: TAB_ID,
            status: currentMember.status,
            joinedAt: new Date().toISOString(),
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          callbacks.onConnectionState?.(false);
        }
      });

    return {
      broadcastTyping(isTyping: boolean) {
        channel.send({
          type: 'broadcast',
          event: 'typing',
          payload: { memberId: currentMember.id, isTyping },
        });
      },
      broadcastReaction(reactionType: ReactionType) {
        channel.send({
          type: 'broadcast',
          event: 'reaction',
          payload: {
            id: crypto.randomUUID(),
            memberId: currentMember.id,
            reactionType,
          },
        });
      },
      broadcastStatus(status: string) {
        channel.send({
          type: 'broadcast',
          event: 'status',
          payload: { memberId: currentMember.id, status },
        });
        channel.track({
          memberId: currentMember.id,
          tabId: TAB_ID,
          status,
          joinedAt: new Date().toISOString(),
        });
      },
      broadcastMessageFallback() {},
      broadcastWalkPose(pose) {
        if (!subscribed) return;
        void channel.send({ type: 'broadcast', event: 'walk_pose', payload: { memberId: currentMember.id, pose } });
      },
      broadcastAvatarChanged() {
        if (!subscribed) return;
        void channel.send({ type: 'broadcast', event: 'avatar_changed', payload: { memberId: currentMember.id } });
      },
      broadcastBoard(message) {
        void channel.send({ type: 'broadcast', event: 'board', payload: { memberId: currentMember.id, message } });
      },
      broadcastWorld(world) {
        void channel.send({ type: 'broadcast', event: 'world', payload: { memberId: currentMember.id, world } });
      },
      broadcastRallySync(message) {
        if (!subscribed) return;
        void channel.send({ type: 'broadcast', event: 'rally_sync', payload: { memberId: currentMember.id, message } });
      },
      disconnect() {
        subscribed = false;
        for (const timer of leaveGraceTimers.values()) {
          window.clearTimeout(timer);
        }
        leaveGraceTimers.clear();
        channel.untrack();
        client.removeChannel(channel);
      },
    };
  }

  // ==========================================================================
  // 2. LOCAL DEMO SERVER REALTIME (SSE stream across tabs & browsers)
  // ==========================================================================
  if (mode === 'local_demo') {
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let closedByUser = false;

    const connectSse = () => {
      if (closedByUser) return;
      const qs = new URLSearchParams({
        token: sessionToken,
        tabId: TAB_ID,
      });
      es = new EventSource(`/api/local-campfire/events?${qs.toString()}`);

      es.onopen = () => {
        callbacks.onConnectionState?.(true);
      };

      es.addEventListener('presence_sync', (ev) => {
        try {
          const list = JSON.parse((ev as MessageEvent).data) as PresenceRecord[];
          callbacks.onPresenceSync(list);
        } catch {
          // ignore malformed payload
        }
      });

      es.addEventListener('message_new', (ev) => {
        try {
          const msg = JSON.parse((ev as MessageEvent).data) as ChatMessage;
          callbacks.onMessageNew(msg);
        } catch {
          // ignore
        }
      });

      es.addEventListener('message_deleted', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            id: string;
            deleted_at: string;
          };
          callbacks.onMessageDeleted(payload);
        } catch {
          // ignore
        }
      });

      es.addEventListener('typing_update', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            memberId: string;
            isTyping: boolean;
          };
          callbacks.onTypingUpdate(payload);
        } catch {
          // ignore
        }
      });

      es.addEventListener('walk_pose', (ev) => {
        try {
          receiveWalkPose(JSON.parse((ev as MessageEvent).data));
        } catch {
          // Ignore malformed payloads.
        }
      });
      es.addEventListener('avatar_changed', callbacks.onAvatarChanged);
      es.addEventListener('board', (ev) => {
        try {
          receiveBoard(JSON.parse((ev as MessageEvent).data));
        } catch {
          // Ignore malformed payloads.
        }
      });
      es.addEventListener('world', (ev) => {
        try {
          receiveWorld(JSON.parse((ev as MessageEvent).data));
        } catch {
          // Ignore malformed payloads.
        }
      });
      es.addEventListener('rally_sync', (ev) => {
        try {
          receiveRallySync(JSON.parse((ev as MessageEvent).data));
        } catch {
          // Ignore malformed payloads.
        }
      });

      es.addEventListener('voice_signal', (ev) => {
        if (!localVoiceListeners.size) return;
        try {
          const signal = readVoiceSignal(JSON.parse((ev as MessageEvent).data));
          if (signal) for (const listener of localVoiceListeners) listener(signal);
        } catch {
          // Ignore malformed payloads.
        }
      });

      es.addEventListener('reaction_new', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            id: string;
            member_id: string;
            reaction_type: ReactionType;
          };
          callbacks.onReaction({
            id: payload.id,
            memberId: payload.member_id,
            reactionType: payload.reaction_type,
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('status_update', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as {
            memberId: string;
            status: string;
          };
          callbacks.onStatusChange(payload);
        } catch {
          // ignore
        }
      });

      es.onerror = () => {
        callbacks.onConnectionState?.(false);
        es?.close();
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connectSse, 2000);
        }
      };
    };

    connectSse();

    return {
      broadcastTyping(isTyping: boolean) {
        fetch('/api/local-campfire/typing', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-campfire-session': sessionToken,
          },
          body: JSON.stringify({ isTyping }),
        }).catch(() => {});
      },
      broadcastReaction() {
        // Handled by POST /api/local-campfire/reactions which broadcasts reaction_new
      },
      broadcastStatus() {
        // Handled by PATCH /api/local-campfire/status which broadcasts status_update
      },
      broadcastMessageFallback() {
        // Handled by POST /api/local-campfire/messages which broadcasts message_new
      },
      broadcastWalkPose(pose) {
        if (es?.readyState !== EventSource.OPEN) return;
        void fetch('/api/local-campfire/walk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
          body: JSON.stringify({ pose }),
        }).catch(() => {});
      },
      broadcastAvatarChanged() {},
      broadcastBoard(message) {
        if (es?.readyState !== EventSource.OPEN) return;
        void fetch('/api/local-campfire/board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
          body: JSON.stringify({ message }),
        }).catch(() => {});
      },
      broadcastWorld() {
        // PATCH /api/local-campfire/world stores the space and broadcasts it.
      },
      broadcastRallySync(message) {
        if (es?.readyState !== EventSource.OPEN) return;
        void fetch('/api/local-campfire/rally-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
          body: JSON.stringify({ message }),
        }).catch(() => {});
      },
      disconnect() {
        closedByUser = true;
        if (reconnectTimer) window.clearTimeout(reconnectTimer);
        es?.close();
      },
    };
  }

  // ==========================================================================
  // 3. STATIC DEMO FALLBACK (BroadcastChannel across same-browser tabs)
  // ==========================================================================
  const bc =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel('binh-nguyen-static-demo')
      : null;

  const peerHeartbeats = new Map<string, { status: string; lastSeen: number; joinedAt: string }>();
  const joinedAt = new Date().toISOString();
  let selfStatus = currentMember.status;

  const publishStaticPresence = () => {
    const now = Date.now();
    peerHeartbeats.set(currentMember.id, {
      status: selfStatus,
      lastSeen: now,
      joinedAt,
    });
    for (const [id, info] of peerHeartbeats.entries()) {
      if (now - info.lastSeen > 6500) {
        peerHeartbeats.delete(id);
      }
    }
    callbacks.onPresenceSync(
      Array.from(peerHeartbeats.entries()).map(([memberId, info]) => ({
        memberId,
        status: info.status,
        joinedAt: info.joinedAt,
      }))
    );
  };

  if (bc) {
    bc.onmessage = (ev) => {
      const data = ev.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'heartbeat') {
        peerHeartbeats.set(data.memberId, {
          status: data.status,
          lastSeen: Date.now(),
          joinedAt: data.joinedAt,
        });
        publishStaticPresence();
      } else if (data.type === 'typing') {
        callbacks.onTypingUpdate({ memberId: data.memberId, isTyping: data.isTyping });
      } else if (data.type === 'reaction') {
        callbacks.onReaction(data.payload);
      } else if (data.type === 'status') {
        callbacks.onStatusChange(data.payload);
      } else if (data.type === 'message') {
        callbacks.onMessageNew(data.payload);
      } else if (data.type === 'walk_pose') {
        receiveWalkPose(data.payload);
      } else if (data.type === 'avatar_changed') {
        callbacks.onAvatarChanged();
      } else if (data.type === 'board') {
        receiveBoard(data.payload);
      } else if (data.type === 'world') {
        receiveWorld(data.payload);
      } else if (data.type === 'rally_sync') {
        receiveRallySync(data.payload);
      }
    };
  }

  publishStaticPresence();
  callbacks.onConnectionState?.(true);

  const hbInterval = window.setInterval(() => {
    bc?.postMessage({
      type: 'heartbeat',
      memberId: currentMember.id,
      status: selfStatus,
      joinedAt,
    });
    publishStaticPresence();
  }, 2200);

  return {
    broadcastTyping(isTyping: boolean) {
      bc?.postMessage({ type: 'typing', memberId: currentMember.id, isTyping });
    },
    broadcastReaction(reactionType: ReactionType) {
      bc?.postMessage({
        type: 'reaction',
        payload: { id: crypto.randomUUID(), memberId: currentMember.id, reactionType },
      });
    },
    broadcastStatus(status: string) {
      selfStatus = status;
      bc?.postMessage({ type: 'status', payload: { memberId: currentMember.id, status } });
      publishStaticPresence();
    },
    broadcastMessageFallback(msg: ChatMessage) {
      bc?.postMessage({ type: 'message', payload: msg });
    },
    broadcastWalkPose(pose) {
      bc?.postMessage({ type: 'walk_pose', payload: { memberId: currentMember.id, pose } });
    },
    broadcastAvatarChanged() {
      bc?.postMessage({ type: 'avatar_changed' });
    },
    broadcastBoard(message) {
      bc?.postMessage({ type: 'board', payload: { memberId: currentMember.id, message } });
    },
    broadcastWorld(world) {
      bc?.postMessage({ type: 'world', payload: { memberId: currentMember.id, world } });
    },
    broadcastRallySync(message) {
      bc?.postMessage({ type: 'rally_sync', payload: { memberId: currentMember.id, message } });
    },
    disconnect() {
      window.clearInterval(hbInterval);
      bc?.close();
    },
  };
}
