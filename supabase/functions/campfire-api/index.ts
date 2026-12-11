// Supabase Edge Function: campfire-api
// Server-validated endpoints for chat messages, soft-deletion, member status, settings, and reactions.
// Derives sender identity strictly from the validated member_sessions record.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-campfire-session',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

const VALID_REACTIONS = new Set(['wave', 'laugh', 'heart', 'salt', 'clown', 'sleepy', 'fire']);
const VALID_ENVIRONMENTS = new Set(['sunset', 'starry_night', 'rainy_night', 'early_mist']);
const VALID_CAMERAS = new Set(['default', 'panorama', 'campfire', 'my_seat']);

const actionBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxPerWindow: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = actionBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    actionBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxPerWindow) return false;
  entry.count += 1;
  return true;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const sessionToken = req.headers.get('x-campfire-session') ?? '';
    if (!sessionToken || sessionToken.length < 32) {
      return new Response(JSON.stringify({ error: 'Phiên đăng nhập không hợp lệ.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tokenHash = await sha256Hex(sessionToken);
    const nowIso = new Date().toISOString();
    const { data: session } = await admin
      .from('member_sessions')
      .select('id, member_id')
      .eq('token_hash', tokenHash)
      .gt('expires_at', nowIso)
      .maybeSingle();

    if (!session) {
      return new Response(JSON.stringify({ error: 'Phiên đăng nhập đã hết hạn.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const memberId = session.member_id as string;

    // Touch session heartbeat
    await admin.from('member_sessions').update({ last_seen_at: nowIso }).eq('id', session.id);

    const url = new URL(req.url);
    const resource = url.searchParams.get('resource') ?? 'messages';

    // GET MESSAGES (with optional `before` cursor for history pagination)
    if (req.method === 'GET' && resource === 'messages') {
      const before = url.searchParams.get('before');
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 40), 100);

      let query = admin
        .from('messages')
        .select('id, member_id, content, message_type, reply_to, created_at, deleted_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (before) {
        query = query.lt('created_at', before);
      }

      const { data, error } = await query;
      if (error) throw error;

      return new Response(JSON.stringify({ messages: (data ?? []).reverse() }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = req.method !== 'GET' ? await req.json().catch(() => ({})) : {};

    // SEND MESSAGE (sender identity strictly derived from validated server session)
    if (req.method === 'POST' && resource === 'messages') {
      if (!checkRateLimit(`msg:${memberId}`, 15, 10_000)) {
        return new Response(
          JSON.stringify({ error: 'Bạn gửi tin nhắn hơi nhanh, nghỉ tay chút nhé.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const content = sanitizeText(body?.content, 500);
      if (!content) {
        return new Response(JSON.stringify({ error: 'Nội dung tin nhắn không được để trống.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const messageType = body?.messageType === 'system' ? 'system' : 'text';
      const replyTo = typeof body?.replyTo === 'string' && body.replyTo ? body.replyTo : null;

      const { data: inserted, error } = await admin
        .from('messages')
        .insert({
          member_id: memberId,
          content,
          message_type: messageType,
          reply_to: replyTo,
        })
        .select('id, member_id, content, message_type, reply_to, created_at, deleted_at')
        .single();

      if (error) throw error;

      return new Response(JSON.stringify({ message: inserted }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // SOFT-DELETE OWN MESSAGE ONLY
    if (req.method === 'DELETE' && resource === 'messages') {
      const messageId = typeof body?.messageId === 'string' ? body.messageId : '';
      if (!messageId) {
        return new Response(JSON.stringify({ error: 'Thiếu mã tin nhắn.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: updated, error } = await admin
        .from('messages')
        .update({ deleted_at: nowIso })
        .eq('id', messageId)
        .eq('member_id', memberId)
        .select('id, member_id, deleted_at')
        .maybeSingle();

      if (error) throw error;
      if (!updated) {
        return new Response(
          JSON.stringify({ error: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ deleted: updated }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // UPDATE MEMBER STATUS
    if (req.method === 'PATCH' && resource === 'status') {
      if (!checkRateLimit(`status:${memberId}`, 10, 10_000)) {
        return new Response(JSON.stringify({ error: 'Đổi trạng thái hơi nhanh rồi.' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const status = sanitizeText(body?.status, 48) || 'Đang chill';
      const { data, error } = await admin
        .from('members')
        .update({ status })
        .eq('id', memberId)
        .select('id, status')
        .single();

      if (error) throw error;
      return new Response(JSON.stringify({ member: data }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // UPDATE DURABLE MEMBER SETTINGS
    if (req.method === 'PATCH' && resource === 'settings') {
      const patch: Record<string, unknown> = {
        member_id: memberId,
        updated_at: nowIso,
      };
      if (typeof body?.ambientVolume === 'number') {
        patch.ambient_volume = Math.max(0, Math.min(1, body.ambientVolume));
      }
      if (typeof body?.musicVolume === 'number') {
        patch.music_volume = Math.max(0, Math.min(1, body.musicVolume));
      }
      if (typeof body?.preferredEnvironment === 'string' && VALID_ENVIRONMENTS.has(body.preferredEnvironment)) {
        patch.preferred_environment = body.preferredEnvironment;
      }
      if (typeof body?.preferredCamera === 'string' && VALID_CAMERAS.has(body.preferredCamera)) {
        patch.preferred_camera = body.preferredCamera;
      }

      const { data, error } = await admin
        .from('member_settings')
        .upsert(patch, { onConflict: 'member_id' })
        .select('*')
        .single();

      if (error) throw error;
      return new Response(JSON.stringify({ settings: data }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // RECORD REACTION
    if (req.method === 'POST' && resource === 'reactions') {
      if (!checkRateLimit(`react:${memberId}`, 6, 8_000)) {
        return new Response(
          JSON.stringify({ error: 'Rắc cảm xúc từ từ thôi kẻo mặn quá!' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const reactionType = typeof body?.reactionType === 'string' ? body.reactionType : '';
      if (!VALID_REACTIONS.has(reactionType)) {
        return new Response(JSON.stringify({ error: 'Biểu cảm không hợp lệ.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data, error } = await admin
        .from('member_reactions')
        .insert({ member_id: memberId, reaction_type: reactionType })
        .select('id, member_id, reaction_type, created_at')
        .single();

      if (error) throw error;
      return new Response(JSON.stringify({ reaction: data }), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Endpoint không tồn tại.' }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (_err) {
    return new Response(JSON.stringify({ error: 'Lỗi máy chủ nội bộ.' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
