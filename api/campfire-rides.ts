import { actOnRide, RideError, savedRidePosition } from '../server/campfireRides.js';
import { findSessionMember, getAdminClient } from '../server/supabaseSession.js';
import { isRideId, type GarageState, type RidePlacements } from '../src/config/mapRides.js';

function garageState(row: { is_open: boolean; revision: number; reset_id: string | null }): GarageState {
  return { open: row.is_open, revision: Number(row.revision), resetId: row.reset_id };
}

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
      const rides = () => admin.from('campfire_ride_leases');
      return reply(await actOnRide({
        async garage() {
          const { data, error } = await admin.from('campfire_garage').select('is_open,revision,reset_id').eq('id', 1).single();
          if (error) throw error;
          return garageState(data);
        },
        async changeGarage(open, reset) {
          const { data, error } = await admin.rpc('campfire_garage_change', { p_open: open, p_reset: reset }).single<{
            is_open: boolean; revision: number; reset_id: string | null;
          }>();
          if (error) throw error;
          return garageState(data);
        },
        async list(now) {
          const { data, error } = await rides().select('id, expires_at, parked_pose');
          if (error) throw error;
          const placements: RidePlacements = {};
          for (const row of data ?? []) {
            if (isRideId(row.id)) placements[row.id] = {
              position: savedRidePosition(row.id, row.parked_pose), occupied: Date.parse(row.expires_at ?? '') > now,
            };
          }
          return placements;
        },
        async claim(lease, now) {
          const { data, error } = await rides()
            .update({ member_id: memberId, lease_id: lease.id, expires_at: new Date(lease.expiresAt).toISOString() })
            .eq('id', lease.rideId).or(`expires_at.is.null,expires_at.lte.${new Date(now).toISOString()}`).select('parked_pose').maybeSingle();
          if (error) throw error;
          if (data) return savedRidePosition(lease.rideId, data.parked_pose);
          // A car added after the database was last migrated has no row yet.
          const { data: row } = await rides().select('id').eq('id', lease.rideId).maybeSingle();
          if (!row) throw new RideError('Xe này chưa được mở trên máy chủ. Hãy thử lại sau.', 503);
          return null;
        },
        async renew(lease, now, position) {
          const { data, error } = await rides().update({ expires_at: new Date(lease.expiresAt).toISOString(), ...(position && { parked_pose: position }) })
            .eq('id', lease.rideId).eq('member_id', memberId).eq('lease_id', lease.id)
            .gt('expires_at', new Date(now).toISOString()).select('id').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
        async release(lease, position) {
          const { data, error } = await rides().update({ member_id: null, lease_id: null, expires_at: null, ...(position && { parked_pose: position }) })
            .eq('id', lease.rideId).eq('member_id', memberId).eq('lease_id', lease.id).select('id').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
      }, memberId, await request.json().catch(() => null)));
    } catch (error) {
      if (error instanceof RideError) return reply({ error: error.message }, error.status);
      console.error('Campfire ride request failed', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa kết nối được. Hãy thử lại.' }, 503);
    }
  },
};
