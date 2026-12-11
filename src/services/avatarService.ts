import { parseAvatarStyle, type AvatarStyle } from '../config/avatarStyles';
import type { AvatarConfig, BackendMode, Member } from '../types';

export type MemberAvatar = Pick<Member, 'id' | 'avatar_config'>;
type AvatarSession = { mode: BackendMode; sessionToken: string };

const LOCAL_KEY = 'bnbm_wardrobe_v1';
const SAVE_ERROR = 'Chưa lưu được phong cách. Bạn thử lại nhé.';

function readBrowserAvatars(): MemberAvatar[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter(isMemberAvatar) : [];
  } catch {
    return [];
  }
}

export function isMemberAvatar(entry: unknown): entry is MemberAvatar {
  if (!entry || typeof entry !== 'object') return false;
  const { id, avatar_config } = entry as Partial<MemberAvatar>;
  return typeof id === 'string' && Boolean(parseAvatarStyle(avatar_config?.style)) &&
    typeof avatar_config?.styleUpdatedAt === 'string' && Number.isFinite(Date.parse(avatar_config.styleUpdatedAt));
}

async function requestAvatar<T>({ mode, sessionToken }: AvatarSession, style?: AvatarStyle): Promise<T> {
  const endpoint = mode === 'supabase' ? '/api/campfire-avatar' : '/api/local-campfire/avatar';
  const response = await fetch(endpoint, {
    method: style ? 'PATCH' : 'GET',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': sessionToken },
    ...(style && { body: JSON.stringify({ style }) }),
  });
  if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn.');
  if (!response.ok) throw new Error(SAVE_ERROR);
  return await response.json() as T;
}

export async function fetchMemberAvatars(session: AvatarSession): Promise<MemberAvatar[]> {
  if (session.mode === 'static_demo') return readBrowserAvatars();
  const result = await requestAvatar<{ members: unknown[] }>(session);
  return Array.isArray(result.members) ? result.members.filter(isMemberAvatar) : [];
}

export async function saveMemberAvatar(session: AvatarSession, member: Member, style: AvatarStyle): Promise<MemberAvatar> {
  if (session.mode === 'static_demo') {
    const avatar_config: AvatarConfig = { ...member.avatar_config, style, styleUpdatedAt: new Date().toISOString() };
    const updated = { id: member.id, avatar_config };
    const all = readBrowserAvatars().filter((entry) => entry.id !== member.id);
    localStorage.setItem(LOCAL_KEY, JSON.stringify([...all, updated]));
    return updated;
  }

  const result = await requestAvatar<{ member: unknown }>(session, style);
  if (!isMemberAvatar(result.member) || result.member.id !== member.id) throw new Error(SAVE_ERROR);
  return result.member;
}
