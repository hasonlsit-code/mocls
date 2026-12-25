import { useCallback, useEffect, useRef } from 'react';
import { receiveBoardMessage, setBoardSender } from '../stores/useBoardStore';
import { receiveRallySync, setRallySyncSender } from '../stores/useRaceStore';
import { loadSharedWorld, receiveSharedWorld, setWorldSender } from '../services/worldService';
import { fetchMemberAvatars, saveMemberAvatar } from '../services/avatarService';
import type { AvatarStyle } from '../config/avatarStyles';
import {
  fetchChatChanges,
  fetchChatHistory,
  postChatMessage,
  postReactionApi,
  softDeleteOwnMessage,
  updateMemberStatusApi,
} from '../services/chatService';
import {
  connectCampfireRealtime,
  type CampfireRealtimeConnection,
} from '../services/realtimeService';
import { useAuthStore } from '../stores/useAuthStore';
import { useCampfireStore } from '../stores/useCampfireStore';
import { useChatStore } from '../stores/useChatStore';
import { useUIStore } from '../stores/useUIStore';
import { returnToSeat, useWalkStore } from '../stores/useWalkStore';
import type { ChatMessage, ReactionType } from '../types';
import { SlidingRateLimiter } from '../utils/nameValidation';

const reactionLimiter = new SlidingRateLimiter(5, 7000);
let sharedConnection: CampfireRealtimeConnection | null = null;

/**
 * Mounts once at the root App level when authenticated (`entering` or `ready`),
 * keeping the real-time connection, chat history, 3D speech bubbles, reactions,
 * and presence synchronized.
 */
export function useRealtimeCampfireEngine(): void {
  const phase = useAuthStore((s) => s.phase);
  const mode = useAuthStore((s) => s.mode);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const currentMember = useAuthStore((s) => s.currentMember);
  const seats = useAuthStore((s) => s.seats);

  const seatsRef = useRef(seats);
  seatsRef.current = seats;

  useEffect(() => {
    const isAuthenticated = (phase === 'entering' || phase === 'ready') && Boolean(currentMember && sessionToken);
    if (!isAuthenticated || !currentMember) {
      sharedConnection?.disconnect();
      sharedConnection = null;
      useCampfireStore.getState().resetCampfireState();
      useChatStore.getState().resetChatState();
      returnToSeat();
      useWalkStore.setState({ peers: {} });
      return;
    }

    let cancelled = false;
    let avatarTimer: number | undefined;
    const syncAvatars = () => {
      window.clearTimeout(avatarTimer);
      avatarTimer = window.setTimeout(async () => {
        try {
          const updates = await fetchMemberAvatars({ mode, sessionToken });
          if (!cancelled) useAuthStore.getState().applyMemberAvatars(updates);
        } catch {
          // Another change or a reconnect can retry the avatar refresh.
        }
      }, 110);
    };

    // Supabase chat reads use the same authenticated session as writes.
    let syncedAt: string | undefined;
    let syncTimer: number | undefined;
    let historyFloor: string | undefined;
    async function syncChat() {
      const loadingInitialHistory = !syncedAt;
      try {
        if (!syncedAt) {
          const initial = await fetchChatHistory({ mode, sessionToken, limit: 40 });
          if (cancelled) return;
          syncedAt = initial.syncedAt;
          historyFloor = initial.hasMore ? initial.messages[0]?.created_at : undefined;
          const store = useChatStore.getState();
          const initialIds = new Set(initial.messages.map((message) => message.id));
          const arrivedDuringLoad = store.messages.filter((message) => !initialIds.has(message.id));
          store.setInitialMessages([...initial.messages, ...arrivedDuringLoad], initial.hasMore);
          return;
        }

        const changes: ChatMessage[] = [];
        let until: string | undefined;
        let cursor: string | undefined;
        do {
          const page = await fetchChatChanges({ sessionToken, after: syncedAt, until, cursor });
          if (cancelled) return;
          changes.push(...page.messages);
          until = page.syncedAt;
          cursor = page.nextCursor ?? undefined;
        } while (cursor);

        const store = useChatStore.getState();
        const existing = new Map(store.messages.map((message) => [message.id, message]));
        for (const message of changes.sort((a, b) => a.created_at.localeCompare(b.created_at))) {
          const previous = existing.get(message.id);
          if (previous) {
            if (message.deleted_at && message.deleted_at !== previous.deleted_at) {
              store.markMessageSoftDeleted(message.id, message.deleted_at);
            }
          } else if (!historyFloor || message.created_at >= historyFloor) {
            store.appendRealtimeMessage(message, currentMember?.id);
            if (!message.deleted_at && message.message_type === 'text' && message.member_id !== currentMember?.id) {
              useCampfireStore.getState().triggerSpeechBubble(message.member_id, message.content);
            }
          }
        }
        syncedAt = until;
      } catch {
        // Keep the last successful checkpoint and retry after connection failures.
      } finally {
        if (!cancelled) {
          if (loadingInitialHistory) useChatStore.getState().setLoadingHistory(false);
          syncTimer = window.setTimeout(syncChat, 3000);
        }
      }
    }

    useChatStore.getState().setLoadingHistory(true);
    if (mode === 'supabase') {
      void syncChat();
    } else {
      fetchChatHistory({ mode, sessionToken, limit: 40 })
        .then(({ messages, hasMore }) => {
          if (!cancelled) {
            useChatStore.getState().setInitialMessages(messages, hasMore);
          }
        })
        .catch(() => {
          // Keep empty list on transient error
        })
        .finally(() => {
          if (!cancelled) {
            useChatStore.getState().setLoadingHistory(false);
          }
        });
    }

    // 2. Connect real-time presence, broadcast & messages stream
    const conn = connectCampfireRealtime({
      mode,
      sessionToken,
      currentMember,
      seats: seatsRef.current,
      callbacks: {
        onConnectionState(connected) {
          useCampfireStore.getState().setConnected(connected);
          if (connected) {
            syncAvatars();
            void loadSharedWorld();
          }
        },
        onPresenceSync(records) {
          useCampfireStore.getState().setPresenceList(records);
          for (const rec of records) {
            if (rec.status) {
              useAuthStore.getState().updateSeatMemberStatusLocal(rec.memberId, rec.status);
            }
          }
        },
        onMessageNew(message) {
          useChatStore.getState().appendRealtimeMessage(message, currentMember.id);
          if (message.message_type === 'text' && !message.deleted_at) {
            useCampfireStore.getState().triggerSpeechBubble(message.member_id, message.content);
          }
        },
        onMessageDeleted({ id, deleted_at }) {
          useChatStore.getState().markMessageSoftDeleted(id, deleted_at);
        },
        onTypingUpdate({ memberId, isTyping }) {
          if (memberId !== currentMember.id) {
            useChatStore.getState().setTypingState(memberId, isTyping);
          }
        },
        onReaction({ id, memberId, reactionType }) {
          useCampfireStore.getState().triggerReactionVisual({ id, memberId, reactionType });
        },
        onStatusChange({ memberId, status }) {
          useAuthStore.getState().updateSeatMemberStatusLocal(memberId, status);
        },
        onWalkPose(memberId, pose) {
          useWalkStore.getState().setPeer(memberId, pose);
        },
        onAvatarChanged: syncAvatars,
        onBoard: receiveBoardMessage,
        onWorld: receiveSharedWorld,
        onRallySync: receiveRallySync,
      },
    });

    sharedConnection = conn;
    setBoardSender((message) => conn.broadcastBoard(message));
    setWorldSender((world) => conn.broadcastWorld(world));
    setRallySyncSender((message) => conn.broadcastRallySync(message));
    let lastWalkSent = 0;
    const stopWatchingWalk = useWalkStore.subscribe(({ localPose }, previous) => {
      if (localPose === previous.localPose) return;
      conn.broadcastWalkPose(localPose);
      lastWalkSent = Date.now();
    });

    // 3. Periodic cleanup timer for 6s speech bubbles, reactions & stale typing states
    const cleanupInterval = window.setInterval(() => {
      useCampfireStore.getState().pruneExpiredEffects();
      useChatStore.getState().pruneTypingMembers();
      const walk = useWalkStore.getState();
      walk.prunePeers();
      if (walk.localPose && Date.now() - lastWalkSent > 2000) {
        conn.broadcastWalkPose(walk.localPose);
        lastWalkSent = Date.now();
      }
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(syncTimer);
      window.clearTimeout(avatarTimer);
      window.clearInterval(cleanupInterval);
      stopWatchingWalk();
      setBoardSender(null);
      setWorldSender(null);
      setRallySyncSender(null);
      conn.disconnect();
      if (sharedConnection === conn) {
        sharedConnection = null;
      }
    };
  }, [phase === 'entering' || phase === 'ready', mode, sessionToken, currentMember?.id]);
}

export async function saveMyAvatarStyle(style: AvatarStyle): Promise<void> {
  const { currentMember, mode, sessionToken } = useAuthStore.getState();
  if (!currentMember || !sessionToken) throw new Error('Phiên đăng nhập đã hết hạn.');
  const updated = await saveMemberAvatar({ mode, sessionToken }, currentMember, style);
  if (useAuthStore.getState().sessionToken !== sessionToken) return;
  useAuthStore.getState().applyMemberAvatars([updated]);
  sharedConnection?.broadcastAvatarChanged();
}

/**
 * Exposes strongly-typed actions for chat, reactions, status, and typing indicators.
 */
export function useCampfireActions() {
  const mode = useAuthStore((s) => s.mode);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const currentMember = useAuthStore((s) => s.currentMember);

  const sendMessage = useCallback(
    async (content: string, replyTo?: string | null): Promise<boolean> => {
      if (!currentMember || !sessionToken) return false;
      const chatStore = useChatStore.getState();
      chatStore.setSending(true);
      chatStore.setChatError(null);

      try {
        const created = await postChatMessage({
          mode,
          sessionToken,
          memberId: currentMember.id,
          content,
          replyTo,
        });
        chatStore.appendRealtimeMessage(created, currentMember.id);
        chatStore.setReplyingTo(null);
        useCampfireStore.getState().triggerSpeechBubble(currentMember.id, created.content);
        sharedConnection?.broadcastMessageFallback(created);
        sharedConnection?.broadcastTyping(false);
        return true;
      } catch (err) {
        chatStore.setChatError((err as Error).message || 'Không gửi được tin nhắn.');
        return false;
      } finally {
        chatStore.setSending(false);
      }
    },
    [mode, sessionToken, currentMember]
  );

  const loadMoreHistory = useCallback(async () => {
    if (!sessionToken) return;
    const chatStore = useChatStore.getState();
    if (chatStore.isLoadingHistory || !chatStore.hasMore) return;
    const oldest = chatStore.messages[0]?.created_at;
    if (!oldest) return;

    chatStore.setLoadingHistory(true);
    try {
      const { messages, hasMore } = await fetchChatHistory({
        mode,
        sessionToken,
        before: oldest,
        limit: 40,
      });
      chatStore.prependOlderMessages(messages, hasMore);
    } catch {
      // ignore
    } finally {
      chatStore.setLoadingHistory(false);
    }
  }, [mode, sessionToken]);

  const deleteOwnMessage = useCallback(
    async (messageId: string) => {
      if (!currentMember || !sessionToken) return;
      try {
        const deletedAt = await softDeleteOwnMessage({
          mode,
          sessionToken,
          memberId: currentMember.id,
          messageId,
        });
        useChatStore.getState().markMessageSoftDeleted(messageId, deletedAt);
      } catch (err) {
        useUIStore.getState().showToast((err as Error).message || 'Không thu hồi được tin nhắn.');
      }
    },
    [mode, sessionToken, currentMember]
  );

  const triggerReaction = useCallback(
    async (reactionType: ReactionType) => {
      if (!currentMember || !sessionToken) return;
      if (!reactionLimiter.canProceed()) {
        useUIStore.getState().showToast('Rắc cảm xúc từ từ thôi kẻo mặn quá!');
        return;
      }

      const localId = crypto.randomUUID();
      useCampfireStore.getState().triggerReactionVisual({
        id: localId,
        memberId: currentMember.id,
        reactionType,
      });

      sharedConnection?.broadcastReaction(reactionType);
      try {
        await postReactionApi({ mode, sessionToken, reactionType });
      } catch (err) {
        useUIStore.getState().showToast((err as Error).message);
      }
    },
    [mode, sessionToken, currentMember]
  );

  const changeStatus = useCallback(
    async (nextStatus: string) => {
      if (!currentMember || !sessionToken) return;
      try {
        const saved = await updateMemberStatusApi({
          mode,
          sessionToken,
          status: nextStatus,
        });
        useAuthStore.getState().updateCurrentMemberStatusLocal(saved);
        sharedConnection?.broadcastStatus(saved);
      } catch (err) {
        useUIStore.getState().showToast((err as Error).message || 'Không đổi được trạng thái.');
      }
    },
    [mode, sessionToken, currentMember]
  );

  const notifyTyping = useCallback((isTyping: boolean) => {
    sharedConnection?.broadcastTyping(isTyping);
  }, []);

  return {
    sendMessage,
    loadMoreHistory,
    deleteOwnMessage,
    triggerReaction,
    changeStatus,
    notifyTyping,
  };
}
