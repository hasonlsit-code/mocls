import { create } from 'zustand';
import type { ChatMessage } from '../types';

interface ChatState {
  messages: ChatMessage[];
  hasMore: boolean;
  isLoadingHistory: boolean;
  isSending: boolean;
  isOpen: boolean;
  isAtBottom: boolean;
  unreadCount: number;
  replyingTo: ChatMessage | null;
  typingMembers: Record<string, number>;
  chatError: string | null;

  setInitialMessages: (messages: ChatMessage[], hasMore: boolean) => void;
  prependOlderMessages: (older: ChatMessage[], hasMore: boolean) => void;
  appendRealtimeMessage: (msg: ChatMessage, currentMemberId?: string) => void;
  markMessageSoftDeleted: (messageId: string, deletedAt: string) => void;
  setLoadingHistory: (loading: boolean) => void;
  setSending: (sending: boolean) => void;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setIsAtBottom: (atBottom: boolean) => void;
  clearUnread: () => void;
  setReplyingTo: (msg: ChatMessage | null) => void;
  setTypingState: (memberId: string, isTyping: boolean) => void;
  pruneTypingMembers: () => void;
  setChatError: (err: string | null) => void;
  resetChatState: () => void;
}

const isDesktopViewport = () =>
  typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  hasMore: false,
  isLoadingHistory: false,
  isSending: false,
  isOpen: isDesktopViewport(),
  isAtBottom: true,
  unreadCount: 0,
  replyingTo: null,
  typingMembers: {},
  chatError: null,

  setInitialMessages(messages, hasMore) {
    set({ messages, hasMore, unreadCount: 0 });
  },

  prependOlderMessages(older, hasMore) {
    const existingIds = new Set(get().messages.map((m) => m.id));
    const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
    set({
      messages: [...uniqueOlder, ...get().messages],
      hasMore,
    });
  },

  appendRealtimeMessage(msg, currentMemberId) {
    const state = get();
    if (state.messages.some((m) => m.id === msg.id)) {
      return;
    }

    const isFromOther = msg.member_id !== currentMemberId && msg.message_type === 'text';
    const shouldIncrementUnread = isFromOther && (!state.isOpen || !state.isAtBottom);

    const nextTyping = { ...state.typingMembers };
    delete nextTyping[msg.member_id];

    set({
      messages: [...state.messages, msg],
      typingMembers: nextTyping,
      unreadCount: shouldIncrementUnread ? state.unreadCount + 1 : state.unreadCount,
    });
  },

  markMessageSoftDeleted(messageId, deletedAt) {
    set((state) => ({
      messages: state.messages.map((m) =>
        m.id === messageId ? { ...m, deleted_at: deletedAt } : m
      ),
      replyingTo:
        state.replyingTo?.id === messageId ? null : state.replyingTo,
    }));
  },

  setLoadingHistory(loading) {
    set({ isLoadingHistory: loading });
  },

  setSending(sending) {
    set({ isSending: sending });
  },

  setOpen(open) {
    set({
      isOpen: open,
      unreadCount: open ? 0 : get().unreadCount,
    });
  },

  toggleOpen() {
    const next = !get().isOpen;
    set({
      isOpen: next,
      unreadCount: next ? 0 : get().unreadCount,
    });
  },

  setIsAtBottom(atBottom) {
    set({
      isAtBottom: atBottom,
      unreadCount: atBottom && get().isOpen ? 0 : get().unreadCount,
    });
  },

  clearUnread() {
    set({ unreadCount: 0 });
  },

  setReplyingTo(msg) {
    set({ replyingTo: msg });
  },

  setTypingState(memberId, isTyping) {
    set((state) => {
      const next = { ...state.typingMembers };
      if (isTyping) {
        next[memberId] = Date.now() + 4500;
      } else {
        delete next[memberId];
      }
      return { typingMembers: next };
    });
  },

  pruneTypingMembers() {
    const now = Date.now();
    const curr = get().typingMembers;
    let changed = false;
    const next: Record<string, number> = {};
    for (const [id, exp] of Object.entries(curr)) {
      if (exp > now) {
        next[id] = exp;
      } else {
        changed = true;
      }
    }
    if (changed) {
      set({ typingMembers: next });
    }
  },

  setChatError(err) {
    set({ chatError: err });
  },

  resetChatState() {
    set({
      messages: [],
      hasMore: false,
      isLoadingHistory: false,
      isSending: false,
      unreadCount: 0,
      replyingTo: null,
      typingMembers: {},
      chatError: null,
    });
  },
}));
