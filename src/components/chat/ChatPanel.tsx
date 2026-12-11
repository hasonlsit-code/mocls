import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronDown,
  CornerUpLeft,
  History,
  Loader2,
  MessageCircle,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { UI_STRINGS } from '../../config/constants';
import { useCampfireActions } from '../../hooks/useRealtimeCampfire';
import { useAuthStore } from '../../stores/useAuthStore';
import { useChatStore } from '../../stores/useChatStore';
import { formatVietnameseTime } from '../../utils/formatTime';

const QUICK_CHAT_EMOJIS = ['😊', '😂', '🥹', '❤️', '🧂', '🔥', '🌙', '🫂'];

export function ChatPanel() {
  const currentMember = useAuthStore((s) => s.currentMember);
  const seats = useAuthStore((s) => s.seats);

  const messages = useChatStore((s) => s.messages);
  const hasMore = useChatStore((s) => s.hasMore);
  const isLoadingHistory = useChatStore((s) => s.isLoadingHistory);
  const isSending = useChatStore((s) => s.isSending);
  const isOpen = useChatStore((s) => s.isOpen);
  const isAtBottom = useChatStore((s) => s.isAtBottom);
  const unreadCount = useChatStore((s) => s.unreadCount);
  const replyingTo = useChatStore((s) => s.replyingTo);
  const typingMembers = useChatStore((s) => s.typingMembers);
  const chatError = useChatStore((s) => s.chatError);

  const setOpen = useChatStore((s) => s.setOpen);
  const setIsAtBottom = useChatStore((s) => s.setIsAtBottom);
  const clearUnread = useChatStore((s) => s.clearUnread);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);

  const { sendMessage, loadMoreHistory, deleteOwnMessage, notifyTyping } =
    useCampfireActions();

  const [draft, setDraft] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const typingStopTimerRef = useRef<number | null>(null);
  const isTypingActiveRef = useRef(false);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof seats)[number]>();
    for (const s of seats) map.set(s.id, s);
    return map;
  }, [seats]);

  const messageById = useMemo(() => {
    const map = new Map<string, (typeof messages)[number]>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const typingNames = useMemo(() => {
    const ids = Object.keys(typingMembers).filter((id) => id !== currentMember?.id);
    return ids
      .map((id) => memberById.get(id)?.full_name)
      .filter((name): name is string => Boolean(name));
  }, [typingMembers, currentMember?.id, memberById]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setIsAtBottom(true);
    clearUnread();
  };

  // Auto-scroll when new messages arrive if already near bottom
  useEffect(() => {
    if (!isOpen) return;
    if (isAtBottom) {
      scrollToBottom('smooth');
    }
  }, [messages.length, isOpen]);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    };
  }, []);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 48;
    if (nearBottom !== isAtBottom) {
      setIsAtBottom(nearBottom);
    }
  };

  const handleDraftChange = (nextValue: string) => {
    setDraft(nextValue);

    const hasText = nextValue.trim().length > 0;
    if (hasText && !isTypingActiveRef.current) {
      isTypingActiveRef.current = true;
      notifyTyping(true);
    }
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    if (hasText) {
      typingStopTimerRef.current = window.setTimeout(() => {
        isTypingActiveRef.current = false;
        notifyTyping(false);
      }, 2600);
    } else if (isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      notifyTyping(false);
    }
  };

  const submitChat = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    const replyId = replyingTo?.id ?? null;
    setDraft('');
    isTypingActiveRef.current = false;
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);

    const ok = await sendMessage(trimmed, replyId);
    if (ok) {
      setShowEmojiPicker(false);
      window.setTimeout(() => scrollToBottom('smooth'), 40);
    } else {
      setDraft(trimmed);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitChat();
    }
  };

  return (
    <div className="fixed z-20 right-3 bottom-3 sm:right-5 sm:bottom-5 pointer-events-auto">
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.button
            key="chat-collapsed-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            onClick={() => setOpen(true)}
            className="hearth-pill rounded-full px-4 py-2.5 flex items-center gap-2.5 shadow-hearth cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-campfire" />
            <span className="text-xs font-medium text-ivory">{UI_STRINGS.chatTitle}</span>
            {unreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-campfire text-midnight-deep text-[11px] font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </motion.button>
        ) : (
          <motion.section
            key="chat-expanded-panel"
            aria-label={UI_STRINGS.chatTitle}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="hearth-panel rounded-3xl w-[calc(100vw-24px)] sm:w-[355px] h-[52vh] sm:h-[430px] max-h-[540px] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-ivory/10 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-campfire" />
                <h2 className="font-display text-lg font-semibold text-ivory tracking-wide">
                  {UI_STRINGS.chatTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Thu gọn khung trò chuyện"
                aria-label="Thu gọn khung trò chuyện"
                className="p-1.5 rounded-full hover:bg-ivory/10 text-ivory/70 hover:text-ivory transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            {/* Messages Scroll Area */}
            <div
              ref={listRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 campfire-scroll"
            >
              {hasMore && (
                <div className="flex justify-center pb-1">
                  <button
                    type="button"
                    onClick={loadMoreHistory}
                    disabled={isLoadingHistory}
                    className="px-3 py-1 rounded-full bg-ivory/10 hover:bg-ivory/15 text-[11px] text-ivory/80 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isLoadingHistory ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <History className="w-3 h-3 text-campfire" />
                    )}
                    <span>Tải chuyện cũ hơn</span>
                  </button>
                </div>
              )}

              {messages.length === 0 && !isLoadingHistory && (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                  <p className="font-display italic text-base text-ivory/75 leading-relaxed">
                    “{UI_STRINGS.chatEmptyState}”
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                if (msg.message_type === 'system') {
                  return (
                    <div key={msg.id} className="flex justify-center py-0.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-ivory/5 border border-ivory/10 text-[11px] text-ivory/65 italic">
                        {msg.content}
                      </span>
                    </div>
                  );
                }

                const sender = memberById.get(msg.member_id);
                const isMine = msg.member_id === currentMember?.id;
                const repliedMsg = msg.reply_to ? messageById.get(msg.reply_to) : undefined;
                const repliedSender = repliedMsg
                  ? memberById.get(repliedMsg.member_id)?.full_name ?? 'Người nhà'
                  : null;
                const isDeleted = Boolean(msg.deleted_at);

                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    {/* Sender Name & Timestamp */}
                    <div className="flex items-center gap-1.5 px-1 mb-0.5">
                      {!isMine && (
                        <>
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: sender?.avatar_color || '#879A82' }}
                          />
                          <span className="text-[11px] font-medium text-ivory/85">
                            {sender?.full_name ?? 'Người nhà'}
                          </span>
                        </>
                      )}
                      <span className="text-[10px] text-ivory/45">
                        {formatVietnameseTime(msg.created_at)}
                      </span>
                    </div>

                    {/* Message Bubble + Hover Actions */}
                    <div
                      className={`relative max-w-[85%] flex items-center gap-1.5 ${
                        isMine ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div
                        className={`rounded-2xl px-3 py-2 text-xs leading-relaxed break-words ${
                          isDeleted
                            ? 'bg-ivory/5 border border-ivory/10 text-ivory/45 italic'
                            : isMine
                              ? 'bg-campfire/20 border border-campfire/35 text-ivory'
                              : 'bg-forest/55 border border-ivory/12 text-ivory'
                        }`}
                      >
                        {/* Quoted Reply Preview */}
                        {!isDeleted && repliedMsg && (
                          <div className="mb-1.5 pl-2 border-l-2 border-campfire/60 text-[11px] text-ivory/70 line-clamp-2">
                            <span className="font-medium text-campfire/90">
                              {repliedSender}:{' '}
                            </span>
                            <span>
                              {repliedMsg.deleted_at
                                ? 'Tin nhắn đã thu hồi'
                                : repliedMsg.content}
                            </span>
                          </div>
                        )}

                        <span>
                          {isDeleted ? 'Tin nhắn đã thu hồi bên đống lửa.' : msg.content}
                        </span>
                      </div>

                      {/* Reply & Own-Delete Controls */}
                      {!isDeleted && (
                        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => setReplyingTo(msg)}
                            title="Trả lời"
                            aria-label="Trả lời tin nhắn"
                            className="p-1 rounded-full hover:bg-ivory/10 text-ivory/60 hover:text-ivory cursor-pointer"
                          >
                            <CornerUpLeft className="w-3.5 h-3.5" />
                          </button>
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => deleteOwnMessage(msg.id)}
                              title="Thu hồi tin nhắn của bạn"
                              aria-label="Thu hồi tin nhắn"
                              className="p-1 rounded-full hover:bg-red-500/20 text-ivory/55 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Unread / Jump-to-bottom banner when scrolled up */}
            {!isAtBottom && unreadCount > 0 && (
              <div className="px-3 pb-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => scrollToBottom('smooth')}
                  className="px-3 py-1 rounded-full bg-campfire text-midnight-deep text-[11px] font-semibold shadow-ember cursor-pointer"
                >
                  {unreadCount} tin nhắn mới ↓
                </button>
              </div>
            )}

            {/* Typing Indicator */}
            {typingNames.length > 0 && (
              <div className="px-4 py-1 text-[11px] text-campfire-glow italic truncate shrink-0">
                {typingNames.length === 1
                  ? UI_STRINGS.typingSingle(typingNames[0])
                  : UI_STRINGS.typingMultiple(typingNames)}
              </div>
            )}

            {/* Error Notice */}
            {chatError && (
              <div className="px-4 py-1 text-[11px] text-red-300 truncate shrink-0">
                {chatError}
              </div>
            )}

            {/* Active Reply Banner */}
            {replyingTo && (
              <div className="mx-3 mb-1 px-3 py-1.5 rounded-xl bg-ivory/10 border border-ivory/15 flex items-center justify-between gap-2 text-[11px] shrink-0">
                <div className="truncate">
                  <span className="text-campfire font-medium">
                    Đang trả lời {memberById.get(replyingTo.member_id)?.full_name ?? 'người nhà'}:{' '}
                  </span>
                  <span className="text-ivory/75">{replyingTo.content}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-ivory/60 hover:text-ivory p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Quick Emoji Strip */}
            {showEmojiPicker && (
              <div className="mx-3 mb-1.5 px-2.5 py-1.5 rounded-2xl bg-midnight-deep/85 border border-ivory/15 flex items-center justify-between shrink-0">
                {QUICK_CHAT_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleDraftChange(`${draft}${em}`)}
                    className="text-base hover:scale-125 transition-transform px-1 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {/* Composer Input */}
            <form
              onSubmit={submitChat}
              className="p-2.5 border-t border-ivory/10 flex items-end gap-1.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                title="Chèn biểu cảm"
                aria-label="Chèn biểu cảm"
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  showEmojiPicker
                    ? 'bg-campfire/20 text-campfire'
                    : 'text-ivory/65 hover:text-ivory hover:bg-ivory/10'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <textarea
                rows={1}
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={UI_STRINGS.chatPlaceholder}
                maxLength={500}
                className="flex-1 max-h-20 resize-none rounded-xl bg-midnight-deep/70 border border-ivory/15 px-3 py-2 text-xs text-ivory placeholder:text-ivory/40 focus:outline-none focus:border-campfire/60 campfire-scroll"
              />

              <button
                type="submit"
                disabled={!draft.trim() || isSending}
                title="Gửi tin nhắn"
                aria-label="Gửi tin nhắn"
                className="p-2 rounded-xl bg-campfire hover:bg-campfire-glow disabled:opacity-40 text-midnight-deep transition-all cursor-pointer shrink-0"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
