import { createHmac, randomBytes } from 'node:crypto';
import { DUPLICATE_SESSION_MESSAGE, SESSION_IDLE_MILLISECONDS } from '../src/config/sessionPolicy.js';
import { findSessionMember, getAdminClient, hashSessionToken } from '../server/supabaseSession.js';
import { campfireMemberName, matchesMemberBirthDate, readMemberBirthDates } from '../server/memberBirthDates.js';

const columns = 'id,full_name,seat_index,avatar_color,avatar_config,status,created_at';
const loginFailed = 'Bạn kiểm tra lại họ tên và ngày sinh nhé.';
const rounds = new Map<string, { count: number; ends: number }>();

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function canTryLogin(request: Request) {
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  if (rounds.size > 400) for (const [key, entry] of rounds) if (entry.ends < now) rounds.delete(key);
  const entry = rounds.get(ip);
  if (!entry || entry.ends < now) { rounds.set(ip, { count: 1, ends: now + 60_000 }); return true; }
  entry.count += 1;
  return entry.count <= 12;
}

function voiceRoom(memberId: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? '';
  // Keep voice discovery off the public campfire topic. Only validated sessions receive this topic.
  const topic = `campfire-voice-${createHmac('sha256', key).update('campfire-voice-room-v1').digest('hex')}`;
  const urls = process.env.CAMPFIRE_TURN_URLS?.split(',').map((url) => url.trim()).filter(Boolean);
  const secret = process.env.CAMPFIRE_TURN_SECRET;
  const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (urls?.length && secret) {
    const username = `${Math.floor(Date.now() / 1000) + 24 * 60 * 60}:${memberId}`;
    iceServers.push({ urls, username, credential: createHmac('sha1', secret).update(username).digest('base64') });
  }
  return { topic, iceServers };
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return reply({ error: 'Phương thức không hợp lệ.' }, 405);
    try {
      const admin = getAdminClient();
      if (!admin) return reply({ error: 'Dịch vụ đăng nhập chưa sẵn sàng.' }, 503);
      const body = await request.json().catch(() => null) as { action?: string; fullName?: unknown; birthDate?: unknown } | null;
      const action = body?.action;
      const now = new Date().toISOString();
      if (action === 'login') {
        if (!canTryLogin(request)) return reply({ error: 'Bạn thử lại hơi nhanh rồi. Vui lòng chờ một phút.' }, 429);
        const name = campfireMemberName(body?.fullName);
        if (!name || name.length > 80) return reply({ error: loginFailed }, 403);
        const dates = readMemberBirthDates(process.env.CAMPFIRE_MEMBER_BIRTH_DATES);
        if (!dates.size) return reply({ error: 'Dịch vụ đăng nhập chưa sẵn sàng.' }, 503);
        if (!matchesMemberBirthDate(dates, name, body?.birthDate)) return reply({ error: loginFailed }, 403);
        const { data: seats, error } = await admin.from('members').select(columns).order('seat_index');
        if (error) throw error;
        const matches = (seats ?? []).filter((seat) => campfireMemberName(seat.full_name) === name);
        if (matches.length !== 1) return reply({ error: loginFailed }, 403);
        const member = matches[0];
        const sessionToken = randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60_000).toISOString();
        const row = { member_id: member.id, token_hash: hashSessionToken(sessionToken), last_seen_at: now, expires_at: expiresAt, exclusive_slot: true };

        const { error: insertError } = await admin.from('member_sessions').insert(row);
        if (insertError?.code === '23505') {
          const cutoff = new Date(Date.now() - SESSION_IDLE_MILLISECONDS).toISOString();
          const { data: claimed, error: claimError } = await admin.from('member_sessions').update(row)
            .eq('member_id', member.id).eq('exclusive_slot', true).or(`last_seen_at.lt.${cutoff},expires_at.lte.${now}`)
            .select('member_id').maybeSingle();
          if (claimError) throw claimError;
          if (!claimed) return reply({ error: DUPLICATE_SESSION_MESSAGE }, 409);
        } else if (insertError) throw insertError;

        const { data: settings } = await admin.from('member_settings').select('*').eq('member_id', member.id).maybeSingle();
        return reply({ authenticated: true, sessionToken, expiresAt, member, seats, settings });
      }

      if (action !== 'verify' && action !== 'heartbeat' && action !== 'logout' && action !== 'voice') {
        return reply({ error: 'Thao tác không hợp lệ.' }, 400);
      }
      const token = request.headers.get('x-campfire-session') ?? '';
      if (!/^[a-f0-9]{64}$/.test(token)) return reply({ authenticated: false }, 401);
      if (action === 'voice') {
        const memberId = await findSessionMember(admin, token);
        return memberId ? reply(voiceRoom(memberId)) : reply({ authenticated: false }, 401);
      }
      const hash = hashSessionToken(token);
      if (action === 'logout') {
        const { error } = await admin.from('member_sessions').delete().eq('token_hash', hash);
        if (error) throw error;
        return reply({ ok: true });
      }

      const { data: session, error } = await admin.from('member_sessions').update({ last_seen_at: now })
        .eq('token_hash', hash).eq('exclusive_slot', true).gt('expires_at', now).select('member_id,expires_at').maybeSingle();
      if (error) throw error;
      if (!session) return reply({ authenticated: false }, 401);
      if (action === 'heartbeat') return reply({ ok: true });

      const [roster, preferences] = await Promise.all([
        admin.from('members').select(columns).order('seat_index'),
        admin.from('member_settings').select('*').eq('member_id', session.member_id).maybeSingle(),
      ]);
      if (roster.error) throw roster.error;
      const member = roster.data?.find((seat) => seat.id === session.member_id);
      if (!member) return reply({ authenticated: false }, 401);
      return reply({ authenticated: true, sessionToken: token, expiresAt: session.expires_at, member, seats: roster.data, settings: preferences.data });
    } catch (error) {
      console.error('Campfire auth unavailable', error && typeof error === 'object' && 'code' in error ? error.code : 'unknown');
      return reply({ error: 'Dịch vụ đăng nhập chưa sẵn sàng. Vui lòng thử lại.' }, 503);
    }
  },
};
