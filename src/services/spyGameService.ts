import type { BackendMode } from '../types';
import type { SpyAction, SpySnapshot } from '../types/spyGame';

export async function requestSpyRoom(mode: BackendMode, token: string, action: SpyAction, roomId?: string, signal?: AbortSignal) {
  const response = await fetch(mode === 'local_demo' ? '/api/local-campfire/spy' : '/api/campfire-spy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': token },
    body: JSON.stringify({ ...action, roomId }),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401) throw new Error('Phiên đã hết hạn. Hãy đăng nhập lại để chơi.');
  if (!response.ok || !data) throw new Error(data?.error || 'Chưa kết nối được bàn gián điệp. Hãy thử lại.');
  return data as SpySnapshot;
}
