// Supabase Edge Function: campfire-auth
// Handles server-side Vietnamese name validation (NFC), optional PIN / Invitation Token upgrade,
// session issuance, session verification on refresh, and logout.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-campfire-session',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// In-memory sliding-window rate limiter per Edge isolate
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 10) {
    return false;
  }
  entry.count += 1;
  return true;
}

function normalizeVietnameseName(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input.normalize('NFC').trim().replace(/\s+/g, ' ');
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const requirePinGlobal = Deno.env.get('CAMPFIRE_REQUIRE_PIN') === 'true';

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Thiếu cấu hình máy chủ Supabase.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = await req.json().catch(() => ({}));
    const action = body?.action ?? 'login';
    const sessionHeader = req.headers.get('x-campfire-session') ?? body?.sessionToken ?? '';

    // 1. LOGOUT
    if (action === 'logout') {
      if (sessionHeader && typeof sessionHeader === 'string') {
        const tokenHash = await sha256Hex(sessionHeader);
        await admin.from('member_sessions').delete().eq('token_hash', tokenHash);
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // 2. VERIFY EXISTING SESSION ON PAGE REFRESH
    if (action === 'verify') {
      if (!sessionHeader || typeof sessionHeader !== 'string' || sessionHeader.length < 32) {
        return new Response(JSON.stringify({ authenticated: false }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tokenHash = await sha256Hex(sessionHeader);
      const nowIso = new Date().toISOString();

      const { data: sessionRow, error: sessionErr } = await admin
        .from('member_sessions')
        .select('id, member_id, expires_at')
        .eq('token_hash', tokenHash)
        .gt('expires_at', nowIso)
        .maybeSingle();

      if (sessionErr || !sessionRow) {
        return new Response(JSON.stringify({ authenticated: false }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await admin
        .from('member_sessions')
        .update({ last_seen_at: nowIso })
        .eq('id', sessionRow.id);

      const [{ data: seats }, { data: settings }] = await Promise.all([
        admin
          .from('members')
          .select('id, full_name, seat_index, avatar_color, avatar_config, status, created_at')
          .order('seat_index', { ascending: true }),
        admin
          .from('member_settings')
          .select('*')
          .eq('member_id', sessionRow.member_id)
          .maybeSingle(),
      ]);

      const member = (seats ?? []).find((m) => m.id === sessionRow.member_id) ?? null;
      if (!member) {
        return new Response(JSON.stringify({ authenticated: false }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          authenticated: true,
          sessionToken: sessionHeader,
          expiresAt: sessionRow.expires_at,
          member,
          seats: seats ?? [],
          settings,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 3. LOGIN WITH EXACT NFC VIETNAMESE FULL NAME (+ OPTIONAL PRODUCTION PIN / INVITE TOKEN)
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

    if (!checkLoginRateLimit(clientIp)) {
      return new Response(
        JSON.stringify({
          error: 'Bạn thử lại hơi nhanh rồi. Đợi một chút bên ngọn đồi rồi thử lại nhé.',
        }),
        { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const normalizedName = normalizeVietnameseName(body?.fullName);
    if (!normalizedName || normalizedName.length > 80) {
      return new Response(
        JSON.stringify({
          error: 'Hình như bạn đi lạc rồi. Bình nguyên này chỉ dành cho người nhà.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Exact match after NFC normalization (case & diacritic exact match in PostgreSQL)
    const { data: matchedMember, error: memberErr } = await admin
      .from('members')
      .select(
        'id, full_name, seat_index, avatar_color, avatar_config, status, pin_hash, invite_token_hash, created_at'
      )
      .eq('full_name', normalizedName)
      .maybeSingle();

    if (memberErr || !matchedMember || matchedMember.full_name.normalize('NFC') !== normalizedName) {
      return new Response(
        JSON.stringify({
          error: 'Hình như bạn đi lạc rồi. Bình nguyên này chỉ dành cho người nhà.',
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Optional production credential upgrade (member-specific PIN or private invitation token)
    const requiresCredential =
      requirePinGlobal || Boolean(matchedMember.pin_hash) || Boolean(matchedMember.invite_token_hash);

    if (requiresCredential) {
      const rawPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      const rawInvite = typeof body?.inviteToken === 'string' ? body.inviteToken.trim() : '';

      let credentialValid = false;
      if (rawPin && matchedMember.pin_hash) {
        const hashedPin = await sha256Hex(rawPin);
        credentialValid = hashedPin === matchedMember.pin_hash;
      }
      if (!credentialValid && rawInvite && matchedMember.invite_token_hash) {
        const hashedInvite = await sha256Hex(rawInvite);
        credentialValid = hashedInvite === matchedMember.invite_token_hash;
      }

      if (!credentialValid) {
        return new Response(
          JSON.stringify({
            error: 'Vui lòng nhập đúng mã PIN hoặc mã mời riêng của thành viên.',
            requiresPin: true,
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Issue validated server session
    const sessionToken = generateSecureToken();
    const tokenHash = await sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

    // Prune expired sessions opportunistically
    await admin.from('member_sessions').delete().lt('expires_at', new Date().toISOString());

    const { error: insertErr } = await admin.from('member_sessions').insert({
      member_id: matchedMember.id,
      token_hash: tokenHash,
      last_seen_at: new Date().toISOString(),
      expires_at: expiresAt,
    });

    if (insertErr) {
      throw insertErr;
    }

    const [{ data: seats }, { data: settings }] = await Promise.all([
      admin
        .from('members')
        .select('id, full_name, seat_index, avatar_color, avatar_config, status, created_at')
        .order('seat_index', { ascending: true }),
      admin
        .from('member_settings')
        .select('*')
        .eq('member_id', matchedMember.id)
        .maybeSingle(),
    ]);

    const { pin_hash: _p, invite_token_hash: _i, ...safeMember } = matchedMember;

    return new Response(
      JSON.stringify({
        authenticated: true,
        sessionToken,
        expiresAt,
        welcomeMessage: `Chào mừng ${safeMember.full_name} trở về bình nguyên!`,
        member: safeMember,
        seats: seats ?? [],
        settings,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (_err) {
    return new Response(
      JSON.stringify({ error: 'Không thể kết nối tới đống lửa lúc này. Vui lòng thử lại.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
