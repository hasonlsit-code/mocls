import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { parseAvatarStyle } from '../src/config/avatarStyles.js';
import type { AvatarConfig } from '../src/types';

const headers = { 'Cache-Control': 'private, no-store' };
const avatarColumns = 'id, avatar_config';

function json(body: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(body, { status, headers: { ...headers, ...extraHeaders } });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'PATCH') {
      return json({ error: 'Phương thức không được hỗ trợ.' }, 405, { Allow: 'GET, PATCH' });
    }

    const token = request.headers.get('x-campfire-session') ?? '';
    if (token.length < 32 || token.length > 256) {
      return json({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);
    }

    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) return json({ error: 'Tủ đồ chưa sẵn sàng.' }, 503);

    try {
      const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex');
      const { data: session, error: sessionError } = await admin.from('member_sessions')
        .select('member_id').eq('token_hash', tokenHash).gt('expires_at', new Date().toISOString()).maybeSingle();
      if (sessionError) throw sessionError;
      if (!session) return json({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);

      if (request.method === 'GET') {
        const { data, error } = await admin.from('members').select(avatarColumns).order('seat_index');
        if (error) throw error;
        return json({ members: data });
      }

      const body = await request.json().catch(() => null) as { style?: unknown } | null;
      const style = parseAvatarStyle(body?.style);
      if (!style) return json({ error: 'Phong cách nhân vật không hợp lệ.' }, 400);

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data: member, error: readError } = await admin.from('members')
          .select('avatar_config').eq('id', session.member_id).single();
        if (readError) throw readError;
        const previous: AvatarConfig = member.avatar_config;
        const previousTime = Date.parse(previous.styleUpdatedAt ?? '') || 0;
        const avatar_config = { ...previous, style, styleUpdatedAt: new Date(Math.max(Date.now(), previousTime + 1)).toISOString() };
        const { data, error } = await admin.from('members').update({ avatar_config })
          .eq('id', session.member_id).eq('avatar_config', JSON.stringify(previous))
          .select(avatarColumns).maybeSingle();
        if (error) throw error;
        if (data) return json({ member: data });
      }
      return json({ error: 'Phong cách vừa được cập nhật ở thiết bị khác. Bạn thử lại nhé.' }, 409);
    } catch {
      return json({ error: 'Tủ đồ chưa sẵn sàng. Bạn thử lại sau nhé.' }, 503);
    }
  },
};
