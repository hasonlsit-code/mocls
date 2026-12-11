import { settingsPatch } from '../server/memberSettings.js';
import { findSessionMember, getAdminClient } from '../server/supabaseSession.js';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'PATCH') return reply({ error: 'Phương thức không hợp lệ.' }, 405);
    const token = request.headers.get('x-campfire-session') ?? '';
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ error: 'Thiết lập không hợp lệ.' }, 400);
    try {
      const admin = getAdminClient();
      if (!admin) return reply({ error: 'Thiết lập chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      const { data, error } = await admin.from('member_settings')
        .upsert({ ...settingsPatch(body), member_id: memberId }, { onConflict: 'member_id' })
        .select('*').single();
      if (error) throw error;
      return reply({ settings: data });
    } catch (error) {
      console.error('Campfire settings unavailable', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa lưu được thiết lập.' }, 503);
    }
  },
};
