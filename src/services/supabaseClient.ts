import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? import.meta.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  ''
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('xxxxxxxxxxxx')
);

let cachedClient: SupabaseClient | null = null;
let cachedToken = '';

export function createCampfireSupabaseClient(sessionToken: string): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    return null;
  }

  const headers: Record<string, string> = {};
  if (sessionToken) {
    headers['x-campfire-session'] = sessionToken;
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers,
    },
    realtime: {
      params: {
        eventsPerSecond: 15,
      },
    },
  });
}

export function getSupabaseClient(sessionToken = ''): SupabaseClient | null {
  if (cachedClient && cachedToken === sessionToken) return cachedClient;
  cachedToken = sessionToken;
  cachedClient = createCampfireSupabaseClient(sessionToken);
  return cachedClient;
}
