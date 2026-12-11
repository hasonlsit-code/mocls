import { SEALED_STATIC_DEMO_SLOTS } from '../config/encryptedDemoVault';
import { UI_STRINGS } from '../config/constants';
import type { AuthLoginResponse, Member, MemberSettings } from '../types';
import { normalizeVietnameseFullName } from '../utils/nameValidation';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

const SESSION_STORAGE_KEY = 'bnbm_session_v1';
const STATIC_NAME_KEY = 'bnbm_static_unlock_v1';

interface StoredSessionMeta {
  token: string;
  mode: 'supabase' | 'local_demo' | 'static_demo';
}

function readStoredSession(): StoredSessionMeta | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionMeta>;
    if (typeof parsed.token === 'string' && parsed.token && parsed.mode) {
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
      sessionStorage.removeItem(STATIC_NAME_KEY);
      return;
    }
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota issues
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Cryptographically unlocks the static demo roster ONLY if the caller enters
 * one of the exact NFC Vietnamese full names (PBKDF2-SHA256 + AES-256-GCM).
 * Zero plaintext member names are stored in the bundle.
 */
async function tryUnlockSealedStaticVault(
  normalizedFullName: string
): Promise<{ memberId: string; seats: Member[] } | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(normalizedFullName),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  for (const slot of SEALED_STATIC_DEMO_SLOTS) {
    try {
      const salt = base64ToBytes(slot.salt);
      const iv = base64ToBytes(slot.iv);
      const cipherBytes = base64ToBytes(slot.data);

      const aesKey = await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: salt as BufferSource,
          iterations: 40000,
          hash: 'SHA-256',
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );

      const plainBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        aesKey,
        cipherBytes as BufferSource
      );
      const decoded = JSON.parse(new TextDecoder().decode(plainBuffer)) as {
        memberId: string;
        seats: Member[];
      };
      return decoded;
    } catch {
      // Slot authentication tag did not match this name; continue trying remaining slots
    }
  }

  return null;
}

async function isLocalDemoServerAvailable(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1800);
    const res = await fetch('/api/local-campfire/health', {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function loginWithFullName(params: {
  fullName: string;
  pin?: string;
  inviteToken?: string;
}): Promise<AuthLoginResponse> {
  const normalizedName = normalizeVietnameseFullName(params.fullName);

  if (!normalizedName) {
    throw new Error(UI_STRINGS.loginFailed);
  }

  // 1. SUPABASE PRODUCTION MODE (Server-side Edge Function validation)
  if (isSupabaseConfigured) {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Không thể khởi tạo kết nối Supabase.');
    }

    const { data, error } = await client.functions.invoke('campfire-auth', {
      body: {
        action: 'login',
        fullName: normalizedName,
        pin: params.pin,
        inviteToken: params.inviteToken,
      },
    });

    if (error || !data?.authenticated) {
      const errMsg =
        typeof data?.error === 'string' && data.error
          ? data.error
          : UI_STRINGS.loginFailed;
      const err = new Error(errMsg) as Error & { requiresPin?: boolean };
      if (data?.requiresPin) err.requiresPin = true;
      throw err;
    }

    writeStoredSession({ token: data.sessionToken, mode: 'supabase' });
    return {
      authenticated: true,
      mode: 'supabase',
      sessionToken: data.sessionToken,
      expiresAt: data.expiresAt,
      welcomeMessage: data.welcomeMessage ?? UI_STRINGS.welcomeTemplate(data.member.full_name),
      member: data.member,
      seats: data.seats,
      settings: data.settings ?? null,
    };
  }

  // 2. LOCAL DEMO SERVER MODE (Node.js server-side validation on Vite dev/preview server)
  if (await isLocalDemoServerAvailable()) {
    const res = await fetch('/api/local-campfire/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        fullName: normalizedName,
        pin: params.pin,
        inviteToken: params.inviteToken,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Partial<AuthLoginResponse> & {
      error?: string;
      requiresPin?: boolean;
    };

    if (!res.ok || !data.authenticated || !data.member || !data.sessionToken || !data.seats) {
      const err = new Error(data.error || UI_STRINGS.loginFailed) as Error & {
        requiresPin?: boolean;
      };
      if (data.requiresPin) err.requiresPin = true;
      throw err;
    }

    writeStoredSession({ token: data.sessionToken, mode: 'local_demo' });
    return {
      authenticated: true,
      mode: 'local_demo',
      sessionToken: data.sessionToken,
      expiresAt: data.expiresAt,
      welcomeMessage: data.welcomeMessage ?? UI_STRINGS.welcomeTemplate(data.member.full_name),
      member: data.member,
      seats: data.seats,
      settings: (data.settings as MemberSettings | undefined) ?? null,
    };
  }

  // 3. STATIC ENCRYPTED DEMO FALLBACK (Pure static hosting without backend)
  const unlocked = await tryUnlockSealedStaticVault(normalizedName);
  if (!unlocked) {
    throw new Error(UI_STRINGS.loginFailed);
  }

  const matched = unlocked.seats.find((s) => s.id === unlocked.memberId);
  if (!matched) {
    throw new Error(UI_STRINGS.loginFailed);
  }

  const staticToken = `static_${crypto.randomUUID().replace(/-/g, '')}`;
  writeStoredSession({ token: staticToken, mode: 'static_demo' });
  try {
    sessionStorage.setItem(STATIC_NAME_KEY, normalizedName);
  } catch {
    // ignore
  }

  return {
    authenticated: true,
    mode: 'static_demo',
    sessionToken: staticToken,
    welcomeMessage: UI_STRINGS.welcomeTemplate(matched.full_name),
    member: matched,
    seats: unlocked.seats,
    settings: null,
  };
}

export async function verifyStoredSession(): Promise<AuthLoginResponse | null> {
  const stored = readStoredSession();
  if (!stored) return null;

  if (stored.mode === 'supabase' && isSupabaseConfigured) {
    const client = getSupabaseClient(stored.token);
    if (!client) return null;

    const { data, error } = await client.functions.invoke('campfire-auth', {
      body: { action: 'verify', sessionToken: stored.token },
      headers: { 'x-campfire-session': stored.token },
    });

    if (error || !data?.authenticated || !data?.member) {
      writeStoredSession(null);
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

  if (stored.mode === 'static_demo') {
    const savedName = sessionStorage.getItem(STATIC_NAME_KEY);
    if (!savedName) {
      writeStoredSession(null);
      return null;
    }
    const unlocked = await tryUnlockSealedStaticVault(savedName);
    if (!unlocked) {
      writeStoredSession(null);
      return null;
    }
    const member = unlocked.seats.find((s) => s.id === unlocked.memberId);
    if (!member) return null;
    return {
      authenticated: true,
      mode: 'static_demo',
      sessionToken: stored.token,
      member,
      seats: unlocked.seats,
      settings: null,
    };
  }

  return null;
}

export async function logoutCurrentSession(
  token: string,
  mode: 'supabase' | 'local_demo' | 'static_demo'
): Promise<void> {
  writeStoredSession(null);

  try {
    if (mode === 'supabase' && isSupabaseConfigured && token) {
      const client = getSupabaseClient(token);
      await client?.functions.invoke('campfire-auth', {
        body: { action: 'logout', sessionToken: token },
        headers: { 'x-campfire-session': token },
      });
    } else if (mode === 'local_demo' && token) {
      await fetch('/api/local-campfire/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-campfire-session': token,
        },
        body: JSON.stringify({ action: 'logout', sessionToken: token }),
      });
    }
  } catch {
    // Session already cleared locally
  }
}
