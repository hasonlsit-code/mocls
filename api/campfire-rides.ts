import { actOnRide, RideError } from '../server/campfireRides.js';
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
      if (!admin) return reply({ error: 'Chỗ chơi chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      return reply(await actOnRide({
        async claim(lease, now) {
          const { data, error } = await admin.from('campfire_ride_leases')
            .update({ member_id: memberId, lease_id: lease.id, expires_at: new Date(lease.expiresAt).toISOString() })
            .eq('id', lease.kind).or(`expires_at.is.null,expires_at.lte.${new Date(now).toISOString()}`).select('id').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
        async renew(lease, now) {
          const { data, error } = await admin.from('campfire_ride_leases').update({ expires_at: new Date(lease.expiresAt).toISOString() })
            .eq('id', lease.kind).eq('member_id', memberId).eq('lease_id', lease.id)
            .gt('expires_at', new Date(now).toISOString()).select('id').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
        async release(lease) {
          const { error } = await admin.from('campfire_ride_leases').update({ member_id: null, lease_id: null, expires_at: null })
            .eq('id', lease.kind).eq('member_id', memberId).eq('lease_id', lease.id);
          if (error) throw error;
        },
      }, memberId, await request.json().catch(() => null)));
    } catch (error) {
      if (error instanceof RideError) return reply({ error: error.message }, error.status);
      console.error('Campfire ride request failed', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa kết nối được. Hãy thử lại.' }, 503);
    }
  },
};
