import { actOnSpyRoom, SpyGameError, type SpyRoom } from '../server/campfireSpyRoom.js';
import { findSessionMember, getAdminClient } from '../server/supabaseSession.js';

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return reply({ error: 'Phương thức không hợp lệ.' }, 405);
    const token = request.headers.get('x-campfire-session') ?? '';
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);
    try {
      const admin = getAdminClient();
      if (!admin) return reply({ error: 'Bàn gián điệp chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      const body = await request.json().catch(() => null);
      return reply(await actOnSpyRoom({
        async read() {
          const { data, error } = await admin.from('campfire_spy_room').select('state,revision').eq('id', 1).single();
          if (error) throw error;
          return { room: data.state as SpyRoom | null, revision: Number(data.revision) };
        },
        async write(revision, room) {
          const { data, error } = await admin.from('campfire_spy_room').update({ state: room, revision: revision + 1 })
            .eq('id', 1).eq('revision', revision).select('revision').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
      }, memberId, body));
    } catch (error) {
      if (error instanceof SpyGameError) return reply({ error: error.message }, error.status);
      console.error('Campfire spy request failed', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa kết nối được bàn gián điệp. Hãy thử lại.' }, 503);
    }
  },
};
