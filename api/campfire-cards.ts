import { actOnCardRoom, type CardRoomStore } from '../server/campfireCardRoom.js';
import { GameError, type Room } from '../server/campfireCardRules.js';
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
      if (!admin) return reply({ error: 'Bàn bài chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);

      const store: CardRoomStore = {
        async read() {
          const { data, error } = await admin.from('campfire_card_room').select('state,revision,updated_at').eq('id', 1).single();
          if (error) throw error;
          return { room: data.state as Room | null, revision: Number(data.revision), updatedAt: Date.parse(data.updated_at) };
        },
        async write(revision, room) {
          const { data, error } = await admin.from('campfire_card_room')
            .update({ state: room, revision: revision + 1, updated_at: new Date().toISOString() })
            .eq('id', 1).eq('revision', revision).select('revision').maybeSingle();
          if (error) throw error;
          return data ? Number(data.revision) : null;
        },
        async ready(roomId, cutoff) {
          const { data, error } = await admin.from('campfire_card_presence').select('member_id')
            .eq('room_id', roomId).gt('last_seen_at', new Date(cutoff).toISOString());
          if (error) throw error;
          return new Set((data ?? []).map((row) => row.member_id as string));
        },
        async present(roomId, playerId) {
          const { error } = await admin.from('campfire_card_presence').upsert({
            room_id: roomId, member_id: playerId, last_seen_at: new Date().toISOString(),
          }, { onConflict: 'room_id,member_id' });
          if (error) throw error;
        },
      };
      return reply(await actOnCardRoom(store, memberId, await request.json().catch(() => null)));
    } catch (error) {
      if (error instanceof GameError) return reply({ error: error.message }, error.status);
      console.error('Campfire card request failed', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa thể kết nối với bàn bài. Hãy thử lại.' }, 503);
    }
  },
};
