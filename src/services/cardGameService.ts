import type { BackendMode } from '../types';
import type { CardGameAction, CardRoomSnapshot } from '../types/cardGame';

export class CardRoomRequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function requestCardRoom(
  mode: BackendMode,
  token: string,
  action: CardGameAction,
  snapshot?: CardRoomSnapshot | null
): Promise<CardRoomSnapshot> {
  const endpoint = mode === 'local_demo' ? '/api/local-campfire/cards' : '/api/campfire-cards';
  const result = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': token },
    body: JSON.stringify({ ...action, revision: snapshot?.revision, roomId: snapshot?.room?.id }),
  });
  const data = await result.json().catch(() => null);
  if (result.status === 401) throw new Error('Phiên đã hết hạn. Hãy đăng nhập lại để vào bàn.');
  if (!result.ok) throw new CardRoomRequestError(data?.error || 'Chưa tải được phòng bài. Hãy thử lại.', result.status);
  if (!data) throw new Error('Chưa tải được phòng bài. Hãy thử lại.');
  return data as CardRoomSnapshot;
}
