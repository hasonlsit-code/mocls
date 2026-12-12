import type { GarageState, RideId, RidePlacements, RidePosition } from '../config/mapRides';
import type { BackendMode } from '../types';

export class RideRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

interface RideResponse {
  leaseId?: string;
  duration?: number;
  position?: RidePosition;
  rides?: RidePlacements;
  garage?: GarageState;
  ok?: boolean;
}

export async function requestRide(mode: BackendMode, token: string, action: 'list' | 'claim' | 'renew' | 'release', kind?: RideId, leaseId?: string, position?: RidePosition) {
  return rideRequest(mode, token, { action, kind, leaseId, position });
}

export function requestGarage(mode: BackendMode, token: string, action: 'garage-door' | 'garage-reset', open?: boolean) {
  return rideRequest(mode, token, { action, open });
}

async function rideRequest(mode: BackendMode, token: string, input: { action: string } & Record<string, unknown>) {
  const endpoint = mode === 'local_demo' ? '/api/local-campfire/rides' : '/api/campfire-rides';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-campfire-session': token },
    body: JSON.stringify(input),
    keepalive: input.action === 'release',
    signal: AbortSignal.timeout(6500),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new RideRequestError(data?.error ?? 'Chưa kết nối được. Hãy thử lại.', response.status);
  return data as RideResponse;
}
