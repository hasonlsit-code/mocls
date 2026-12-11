import type { ShootingChallenge, ShootingShot, ShootingStanding } from '../config/shooting';
import type { BackendMode } from '../types';

export interface ShootingResult { score: number; record: number; improved: boolean; members: ShootingStanding[] }
type Action = { action: 'leaderboard' | 'start' } | { action: 'finish'; id: string; shots: ShootingShot[] };

async function request<T>(mode: BackendMode, token: string, data: Action): Promise<T> {
  if (mode === 'static_demo' || !token) throw new Error('Sân bắn cần kết nối phòng chung.');
  const response = await fetch(mode === 'supabase' ? '/api/campfire-shooting' : '/api/local-campfire/shooting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': token },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Chưa tải được dữ liệu sân bắn.');
  return result as T;
}

export const loadShootingStandings = (mode: BackendMode, token: string) => request<{ members: ShootingStanding[] }>(mode, token, { action: 'leaderboard' });
export const startShooting = (mode: BackendMode, token: string) => request<{ challenge: ShootingChallenge }>(mode, token, { action: 'start' });
export const finishShooting = (mode: BackendMode, token: string, id: string, shots: ShootingShot[]) => request<ShootingResult>(mode, token, { action: 'finish', id, shots });
