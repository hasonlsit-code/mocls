import { actOnRace, RaceError, type RaceState } from '../server/campfireRace.js';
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
      if (!admin) return reply({ error: 'Trường đua chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      const body = await request.json().catch(() => null);
      return reply(await actOnRace({
        async read() {
          const { data, error } = await admin.from('campfire_race').select('state, revision').eq('id', 1).single();
          if (error) throw error;
          return { state: data.state as RaceState, revision: Number(data.revision) };
        },
        async write(revision, state) {
          const { data, error } = await admin.from('campfire_race').update({ state, revision: revision + 1 })
            .eq('id', 1).eq('revision', revision).select('revision').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
        async ownsCar(member, car, lease, now) {
          const { data, error } = await admin.from('campfire_ride_leases').select('id').eq('id', car)
            .eq('member_id', member).eq('lease_id', lease).gt('expires_at', new Date(now).toISOString()).maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
      }, memberId, body));
    } catch (error) {
      if (error instanceof RaceError) return reply({ error: error.message }, error.status);
      console.error('Campfire race request failed', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa kết nối được trường đua. Hãy thử lại.' }, 503);
    }
  },
};
