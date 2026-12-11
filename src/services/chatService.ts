import type {
  BackendMode,
  CameraPresetId,
  ChatMessage,
  EnvironmentPresetId,
  MemberSettings,
  ReactionType,
} from '../types';
import { sanitizeUserText } from '../utils/nameValidation';
import { getSupabaseClient } from './supabaseClient';

// Ephemeral in-memory buffer strictly for Static Demo Fallback when no server exists
let staticFallbackMessages: ChatMessage[] = [];

export async function fetchChatHistory(params: {
  mode: BackendMode;
  sessionToken: string;
  before?: string;
  limit?: number;
}): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const limit = params.limit ?? 40;

  if (params.mode === 'supabase') {
    const client = getSupabaseClient(params.sessionToken);
    if (!client) return { messages: [], hasMore: false };

    let query = client
      .from('messages')
      .select('id, member_id, content, message_type, reply_to, created_at, deleted_at')
      .order('created_at', { ascending: false })
      .limit(limit + 1);

    if (params.before) {
      query = query.lt('created_at', params.before);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error('Không thể tải lịch sử trò chuyện.');
    }

    const rows = (data ?? []) as ChatMessage[];
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    return { messages: sliced.reverse(), hasMore };
  }

  if (params.mode === 'local_demo') {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (params.before) qs.set('before', params.before);

    const res = await fetch(`/api/local-campfire/messages?${qs.toString()}`, {
      method: 'GET',
      headers: { 'x-campfire-session': params.sessionToken },
    });

    if (!res.ok) {
      throw new Error('Không thể tải lịch sử trò chuyện.');
    }

    const data = (await res.json()) as { messages: ChatMessage[]; hasMore: boolean };
    return {
      messages: data.messages ?? [],
      hasMore: Boolean(data.hasMore),
    };
  }

  return {
    messages: [...staticFallbackMessages].slice(-limit),
    hasMore: false,
  };
}

export async function postChatMessage(params: {
  mode: BackendMode;
  sessionToken: string;
  memberId: string;
  content: string;
  replyTo?: string | null;
  messageType?: 'text' | 'system';
}): Promise<ChatMessage> {
  const cleanContent = sanitizeUserText(params.content, 500);
  if (!cleanContent) {
    throw new Error('Nội dung tin nhắn không được để trống.');
  }

  if (params.mode === 'supabase') {
    const client = getSupabaseClient(params.sessionToken);
    if (!client) throw new Error('Chưa kết nối Supabase.');

    const { data, error } = await client.functions.invoke('campfire-api?resource=messages', {
      method: 'POST',
      headers: { 'x-campfire-session': params.sessionToken },
      body: {
        content: cleanContent,
        replyTo: params.replyTo ?? null,
        messageType: params.messageType ?? 'text',
      },
    });

    if (error || !data?.message) {
      throw new Error(data?.error || 'Không gửi được tin nhắn lúc này.');
    }
    return data.message as ChatMessage;
  }

  if (params.mode === 'local_demo') {
    const res = await fetch('/api/local-campfire/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-campfire-session': params.sessionToken,
      },
      body: JSON.stringify({
        content: cleanContent,
        replyTo: params.replyTo ?? null,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      message?: ChatMessage;
      error?: string;
    };
    if (!res.ok || !data.message) {
      throw new Error(data.error || 'Không gửi được tin nhắn.');
    }
    return data.message;
  }

  const msg: ChatMessage = {
    id: crypto.randomUUID(),
    member_id: params.memberId,
    content: cleanContent,
    message_type: params.messageType ?? 'text',
    reply_to: params.replyTo ?? null,
    created_at: new Date().toISOString(),
    deleted_at: null,
  };
  staticFallbackMessages.push(msg);
  return msg;
}

export async function softDeleteOwnMessage(params: {
  mode: BackendMode;
  sessionToken: string;
  memberId: string;
  messageId: string;
}): Promise<string> {
  if (params.mode === 'supabase') {
    const client = getSupabaseClient(params.sessionToken);
    if (!client) throw new Error('Chưa kết nối Supabase.');

    const { data, error } = await client.functions.invoke('campfire-api?resource=messages', {
      method: 'DELETE',
      headers: { 'x-campfire-session': params.sessionToken },
      body: { messageId: params.messageId },
    });

    if (error || !data?.deleted) {
      throw new Error(data?.error || 'Không thể thu hồi tin nhắn.');
    }
    return data.deleted.deleted_at as string;
  }

  if (params.mode === 'local_demo') {
    const res = await fetch('/api/local-campfire/messages', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'x-campfire-session': params.sessionToken,
      },
      body: JSON.stringify({ messageId: params.messageId }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      deleted?: { deleted_at: string };
      error?: string;
    };
    if (!res.ok || !data.deleted) {
      throw new Error(data.error || 'Không thể thu hồi tin nhắn.');
    }
    return data.deleted.deleted_at;
  }

  const nowIso = new Date().toISOString();
  staticFallbackMessages = staticFallbackMessages.map((m) =>
    m.id === params.messageId && m.member_id === params.memberId
      ? { ...m, deleted_at: nowIso }
      : m
  );
  return nowIso;
}

export async function updateMemberStatusApi(params: {
  mode: BackendMode;
  sessionToken: string;
  status: string;
}): Promise<string> {
  const clean = sanitizeUserText(params.status, 48) || 'Đang chill';

  if (params.mode === 'supabase') {
    const client = getSupabaseClient(params.sessionToken);
    if (client) {
      await client.functions.invoke('campfire-api?resource=status', {
        method: 'PATCH',
        headers: { 'x-campfire-session': params.sessionToken },
        body: { status: clean },
      });
    }
    return clean;
  }

  if (params.mode === 'local_demo') {
    const res = await fetch('/api/local-campfire/status', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-campfire-session': params.sessionToken,
      },
      body: JSON.stringify({ status: clean }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Không đổi được trạng thái.');
    }
  }

  return clean;
}

export async function persistMemberSettingsApi(params: {
  mode: BackendMode;
  sessionToken: string;
  patch: {
    ambientVolume?: number;
    musicVolume?: number;
    preferredEnvironment?: EnvironmentPresetId;
    preferredCamera?: CameraPresetId;
  };
}): Promise<MemberSettings | null> {
  try {
    if (params.mode === 'supabase') {
      const client = getSupabaseClient(params.sessionToken);
      if (!client) return null;
      const { data } = await client.functions.invoke('campfire-api?resource=settings', {
        method: 'PATCH',
        headers: { 'x-campfire-session': params.sessionToken },
        body: params.patch,
      });
      return (data?.settings as MemberSettings) ?? null;
    }

    if (params.mode === 'local_demo') {
      const res = await fetch('/api/local-campfire/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-campfire-session': params.sessionToken,
        },
        body: JSON.stringify(params.patch),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { settings?: MemberSettings };
      return data.settings ?? null;
    }
  } catch {
    // Non-critical persistence error
  }
  return null;
}

export async function postReactionApi(params: {
  mode: BackendMode;
  sessionToken: string;
  reactionType: ReactionType;
}): Promise<void> {
  if (params.mode === 'supabase') {
    const client = getSupabaseClient(params.sessionToken);
    if (!client) return;
    await client.functions.invoke('campfire-api?resource=reactions', {
      method: 'POST',
      headers: { 'x-campfire-session': params.sessionToken },
      body: { reactionType: params.reactionType },
    });
    return;
  }

  if (params.mode === 'local_demo') {
    const res = await fetch('/api/local-campfire/reactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-campfire-session': params.sessionToken,
      },
      body: JSON.stringify({ reactionType: params.reactionType }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (data.error) throw new Error(data.error);
    }
  }
}

export async function postTypingIndicatorApi(params: {
  mode: BackendMode;
  sessionToken: string;
  isTyping: boolean;
}): Promise<void> {
  if (params.mode === 'local_demo') {
    try {
      await fetch('/api/local-campfire/typing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-campfire-session': params.sessionToken,
        },
        body: JSON.stringify({ isTyping: params.isTyping }),
      });
    } catch {
      // Ignore transient typing network failure
    }
  }
}
