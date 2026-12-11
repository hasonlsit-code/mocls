import { readSharedWorld } from '../src/config/environments.js';
import { findSessionMember, getAdminClient } from '../server/supabaseSession.js';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

type WorldRow = { time_of_day: string; weather: string; changed_by: string | null; updated_at: string };
const toWorld = (row: WorldRow | null) => row && readSharedWorld({
  timeOfDay: row.time_of_day, weather: row.weather, changedBy: row.changed_by, updatedAt: row.updated_at,
});

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'PATCH') return reply({ error: 'Phương thức không hợp lệ.' }, 405);
    const token = request.headers.get('x-campfire-session') ?? '';
    if (!/^[a-f0-9]{64}$/.test(token)) return reply({ error: 'Phiên đăng nhập không hợp lệ.' }, 401);
    try {
      const admin = getAdminClient();
      if (!admin) return reply({ error: 'Không gian chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      const world = () => admin.from('campfire_world');
      if (request.method === 'GET') {
        const { data, error } = await world().select('time_of_day, weather, changed_by, updated_at').eq('id', 'main').maybeSingle();
        if (error) throw error;
        return reply({ world: toWorld(data) });
      }
      const next = readSharedWorld({ ...(await request.json().catch(() => null)), updatedAt: new Date().toISOString() });
      if (!next) return reply({ error: 'Không gian không hợp lệ.' }, 400);
      const { data, error } = await world()
        .upsert({ id: 'main', time_of_day: next.timeOfDay, weather: next.weather, changed_by: memberId, updated_at: next.updatedAt }, { onConflict: 'id' })
        .select('time_of_day, weather, changed_by, updated_at').single();
      if (error) throw error;
      return reply({ world: toWorld(data) });
    } catch (error) {
      console.error('Campfire world unavailable', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa lưu được không gian chung.' }, 503);
    }
  },
};
