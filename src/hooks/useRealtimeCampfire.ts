import { useCallback, useEffect, useRef } from 'react';
import {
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
import type { ReactionType } from '../types';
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
      return;
    }

    let cancelled = false;

    // 1. Load initial persistent chat history
    useChatStore.getState().setLoadingHistory(true);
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

    // 2. Connect real-time presence, broadcast & messages stream
    const conn = connectCampfireRealtime({
      mode,
      sessionToken,
      currentMember,
      seats: seatsRef.current,
      callbacks: {
        onConnectionState(connected) {
          useCampfireStore.getState().setConnected(connected);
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
      },
    });

    sharedConnection = conn;

    // 3. Periodic cleanup timer for 6s speech bubbles, reactions & stale typing states
    const cleanupInterval = window.setInterval(() => {
      useCampfireStore.getState().pruneExpiredEffects();
      useChatStore.getState().pruneTypingMembers();
    }, 500);

    return () => {
      cancelled = true;
      window.clearInterval(cleanupInterval);
      conn.disconnect();
      if (sharedConnection === conn) {
        sharedConnection = null;
      }
    };
  }, [phase === 'entering' || phase === 'ready', mode, sessionToken, currentMember?.id]);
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
