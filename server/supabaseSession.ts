import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

export function getAdminClient() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export function hashSessionToken(token: string) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export async function findSessionMember(admin: SupabaseClient, token: string) {
  const tokenHash = hashSessionToken(token);
  const { data, error } = await admin.from('member_sessions')
    .select('member_id').eq('token_hash', tokenHash).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw error;
  return data?.member_id as string | undefined;
}
