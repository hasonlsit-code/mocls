import { UI_STRINGS } from '../config/constants';
import type { AuthLoginResponse, BackendMode } from '../types';
import { normalizeVietnameseFullName } from '../utils/nameValidation';
import { isSupabaseConfigured } from './supabaseClient';

const SESSION_STORAGE_KEY = 'bnbm_session_v1';

function sessionRequest(mode: 'supabase' | 'local_demo', action: string, token?: string, credentials?: { fullName: string; birthDate: string }) {
  return fetch(mode === 'supabase' ? '/api/campfire-auth' : '/api/local-campfire/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'x-campfire-session': token } : {}) },
    body: JSON.stringify({ action, ...credentials }),
    signal: AbortSignal.timeout(10_000),
  });
}

interface StoredSessionMeta {
  token: string;
  mode: 'supabase' | 'local_demo';
}

function readStoredSession(): StoredSessionMeta | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionMeta>;
    if (typeof parsed.token === 'string' && parsed.token && (parsed.mode === 'supabase' || parsed.mode === 'local_demo')) {
      return { token: parsed.token, mode: parsed.mode };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(meta: StoredSessionMeta | null): void {
  try {
    if (!meta) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota issues
  }
}

export async function loginWithFullName(fullName: string, birthDate: string): Promise<AuthLoginResponse> {
  const normalizedName = normalizeVietnameseFullName(fullName);
  if (!normalizedName) throw new Error(UI_STRINGS.loginFailed);

  const mode = isSupabaseConfigured ? 'supabase' : 'local_demo';
  const response = await sessionRequest(mode, 'login', undefined, { fullName: normalizedName, birthDate });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.authenticated || !data.sessionToken || !data.member || !data.seats) {
    throw new Error(data?.error || (response.status === 404 || !data
      ? 'Dịch vụ đăng nhập chưa sẵn sàng. Bạn thử lại nhé.'
      : UI_STRINGS.loginFailed));
  }

  writeStoredSession({ token: data.sessionToken, mode });
  return {
    authenticated: true,
    mode,
    sessionToken: data.sessionToken,
    expiresAt: data.expiresAt,
    welcomeMessage: data.welcomeMessage ?? UI_STRINGS.welcomeTemplate(data.member.full_name),
    member: data.member,
    seats: data.seats,
    settings: data.settings ?? null,
  };
}

export async function verifyStoredSession(): Promise<AuthLoginResponse | null> {
  const stored = readStoredSession();
  if (!stored) return null;

  if (stored.mode === 'supabase' && isSupabaseConfigured) {
    const response = await sessionRequest('supabase', 'verify', stored.token).catch(() => null);
    const data = await response?.json().catch(() => null);
    if (!response?.ok || !data?.authenticated || !data.member) {
      if (response?.status === 401) discardStoredSession(stored.token);
      return null;
    }

    return {
      authenticated: true,
      mode: 'supabase',
      sessionToken: stored.token,
      expiresAt: data.expiresAt,
      member: data.member,
      seats: data.seats ?? [],
      settings: data.settings ?? null,
    };
  }

  if (stored.mode === 'local_demo') {
    try {
      const res = await fetch('/api/local-campfire/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-campfire-session': stored.token,
        },
        body: JSON.stringify({ action: 'verify', sessionToken: stored.token }),
      });

      if (!res.ok) {
        writeStoredSession(null);
        return null;
      }

      const data = (await res.json()) as AuthLoginResponse;
      if (!data.authenticated || !data.member) {
        writeStoredSession(null);
        return null;
      }

      return {
        ...data,
        mode: 'local_demo',
        sessionToken: stored.token,
      };
    } catch {
      return null;
    }
  }

  return null;
}

export async function logoutCurrentSession(
  token: string,
  mode: 'supabase' | 'local_demo' | 'static_demo'
): Promise<void> {
  discardStoredSession(token);

  try {
    if (mode !== 'static_demo' && token) await sessionRequest(mode, 'logout', token);
  } catch {
    // Session already cleared locally
  }
}

export function discardStoredSession(token: string) {
  if (readStoredSession()?.token === token) writeStoredSession(null);
}

export async function isSessionStillActive(token: string, mode: Exclude<BackendMode, 'static_demo'>) {
  const response = await sessionRequest(mode, 'heartbeat', token);
  return response.status !== 401;
}
