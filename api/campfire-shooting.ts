import { shootingAction, ShootingError } from '../server/shootingRound.js';
import { findSessionMember, getAdminClient } from '../server/supabaseSession.js';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return reply({ error: 'Phương thức không hợp lệ.' }, 405);
    const token = request.headers.get('x-campfire-session') ?? '';
    if (!/^[a-f\d]{64}$/.test(token)) return reply({ error: 'Bạn cần đăng nhập để vào sân bắn.' }, 401);
    try {
      const admin = getAdminClient();
      if (!admin) return reply({ error: 'Sân bắn chưa sẵn sàng.' }, 503);
      const memberId = await findSessionMember(admin, token);
      if (!memberId) return reply({ error: 'Phiên đăng nhập đã hết hạn.' }, 401);
      return reply(await shootingAction({
        async standings() {
          const [players, scores] = await Promise.all([
            admin.from('members').select('id,full_name'),
            admin.from('campfire_shooting_scores').select('member_id,best_score,best_at'),
          ]);
          if (players.error) throw players.error;
          if (scores.error) throw scores.error;
          const records = new Map(scores.data.map((item) => [item.member_id, item]));
          return players.data.map((player) => ({
            id: player.id, name: player.full_name, score: records.get(player.id)?.best_score ?? 0, bestAt: records.get(player.id)?.best_at ?? null,
          }));
        },
        async start(id, seed, startsAt) {
          const { error } = await admin.from('campfire_shooting_scores').upsert({
            member_id: memberId, challenge_id: id, challenge_seed: seed, started_at: new Date(startsAt).toISOString(),
          }, { onConflict: 'member_id' });
          if (error) throw error;
        },
        async personal() {
          const { data, error } = await admin.from('campfire_shooting_scores')
            .select('challenge_id,challenge_seed,started_at,best_score,best_at,last_round,last_score,last_improved').eq('member_id', memberId).maybeSingle();
          if (error) throw error;
          return data && { id: data.challenge_id, seed: data.challenge_seed, startsAt: data.started_at ? Date.parse(data.started_at) : null, score: data.best_score, bestAt: data.best_at,
            last: data.last_round ? { id: data.last_round, score: data.last_score, improved: data.last_improved } : undefined };
        },
        async finish(id, score, result) {
          const { data, error } = await admin.from('campfire_shooting_scores').update({
            challenge_id: null, challenge_seed: null, started_at: null, best_score: score.score, best_at: score.bestAt,
            last_round: result.id, last_score: result.score, last_improved: result.improved,
          }).eq('member_id', memberId).eq('challenge_id', id).select('member_id').maybeSingle();
          if (error) throw error;
          return Boolean(data);
        },
      }, await request.json().catch(() => null)));
    } catch (error) {
      if (error instanceof ShootingError) return reply({ error: error.message }, error.status);
      console.error('Campfire shooting unavailable', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Chưa kết nối được với sân bắn. Bạn thử lại nhé.' }, 503);
    }
  },
};
