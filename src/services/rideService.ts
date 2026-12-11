import type { RideKind } from '../config/mapRides';
import type { BackendMode } from '../types';

export class RideRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function requestRide(mode: BackendMode, token: string, kind: RideKind, action: 'claim' | 'renew' | 'release', leaseId?: string) {
  const endpoint = mode === 'local_demo' ? '/api/local-campfire/rides' : '/api/campfire-rides';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': token },
    body: JSON.stringify({ action, kind, leaseId }),
    keepalive: action === 'release',
    signal: AbortSignal.timeout(6500),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new RideRequestError(data?.error ?? 'Chưa kết nối được. Hãy thử lại.', response.status);
  return data as { leaseId?: string; duration?: number };
}
