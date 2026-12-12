import { randomUUID } from 'node:crypto';
import { CAR_IDS, getRidePosition, INITIAL_GARAGE, isRideId, MAP_RIDES, RIDE_IDS, type GarageState, type RideId, type RidePlacements, type RidePosition } from '../src/config/mapRides.js';
import { isVehiclePosition } from '../src/config/world.js';

const leaseMilliseconds = 25_000;

interface Lease {
  rideId: RideId;
  memberId: string;
  id: string;
  expiresAt: number;
}

export interface RideStore {
  list(now: number): Promise<RidePlacements>;
  garage(): Promise<GarageState>;
  changeGarage(open: boolean, reset: boolean): Promise<GarageState>;
  claim(lease: Lease, now: number): Promise<RidePosition | null>;
  renew(lease: Lease, now: number, position?: RidePosition): Promise<boolean>;
  release(lease: Lease, position?: RidePosition): Promise<boolean>;
}

export class RideError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export function savedRidePosition(rideId: RideId, value: unknown): RidePosition {
  return getRidePosition(rideId !== 'swing' && isVehiclePosition(rideId, value) ? value : MAP_RIDES[rideId]);
}

export async function actOnRide(store: RideStore, memberId: string, input: unknown) {
  if (!input || typeof input !== 'object') throw new RideError('Thiếu thao tác.', 400);
  const { action, kind, leaseId, position, open } = input as Record<string, unknown>;
  const now = Date.now();
  if (action === 'list') {
    const garage = await store.garage();
    return { garage, rides: await store.list(now) };
  }
  if (action === 'garage-door' || action === 'garage-reset') {
    if (action === 'garage-door' && typeof open !== 'boolean') throw new RideError('Trạng thái cửa chưa hợp lệ.', 400);
    const garage = await store.changeGarage(open === true, action === 'garage-reset');
    return { garage, rides: await store.list(now) };
  }
  if (!isRideId(kind)) throw new RideError('Chỗ này không có trên bản đồ.', 400);
  if (action !== 'claim' && ((action !== 'release' && action !== 'renew') || typeof leaseId !== 'string' ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(leaseId))) throw new RideError('Thao tác không hợp lệ.', 400);
  if (position !== undefined && (kind === 'swing' || !isVehiclePosition(kind, position))) throw new RideError('Vị trí xe không hợp lệ.', 400);

  const lease: Lease = { rideId: kind, memberId, id: action === 'claim' ? randomUUID() : leaseId as string, expiresAt: now + leaseMilliseconds };
  const placement = position === undefined ? undefined : getRidePosition(position as RidePosition);
  if (action === 'release') return { ok: await store.release(lease, placement) };
  if (action === 'claim') {
    const claimed = await store.claim(lease, now);
    if (!claimed) throw new RideError('Đang có người sử dụng. Bạn đợi một chút nhé.', 409);
    return { leaseId: lease.id, duration: leaseMilliseconds, position: claimed };
  }
  if (!await store.renew(lease, now, placement)) throw new RideError('Lượt sử dụng đã kết thúc.', 409);
  return { leaseId: lease.id, duration: leaseMilliseconds };
}

export function createLocalRideStore(clearRace: () => void): RideStore & { ownsCar(member: string, car: RideId, lease: string, now: number): Promise<boolean> } {
  const active = new Map<RideId, Lease>();
  const parked = new Map<RideId, RidePosition>();
  let garage = INITIAL_GARAGE;
  const matches = (existing: Lease | undefined, next: Lease) => existing?.id === next.id && existing.memberId === next.memberId;
  return {
    async garage() { return garage; },
    async changeGarage(open, reset) {
      garage = { open: reset || open, revision: garage.revision + 1, resetId: reset ? randomUUID() : garage.resetId };
      if (reset) {
        for (const car of CAR_IDS) { active.delete(car); parked.delete(car); }
        clearRace();
      }
      return garage;
    },
    async ownsCar(member, car, lease, now) {
      const existing = active.get(car);
      return !!existing && existing.memberId === member && existing.id === lease && existing.expiresAt > now;
    },
    async list(now) {
      return Object.fromEntries(RIDE_IDS.map((id) => [id, {
        position: savedRidePosition(id, parked.get(id)), occupied: (active.get(id)?.expiresAt ?? 0) > now,
      }]));
    },
    async claim(lease, now) {
      const existing = active.get(lease.rideId);
      if (existing && existing.expiresAt > now) return null;
      active.set(lease.rideId, lease);
      return savedRidePosition(lease.rideId, parked.get(lease.rideId));
    },
    async renew(lease, now, position) {
      const existing = active.get(lease.rideId);
      if (!existing || existing.expiresAt <= now || !matches(existing, lease)) return false;
      active.set(lease.rideId, lease);
      if (position) parked.set(lease.rideId, position);
      return true;
    },
    async release(lease, position) {
      if (!matches(active.get(lease.rideId), lease)) return false;
      active.delete(lease.rideId);
      if (position) parked.set(lease.rideId, position);
      return true;
    },
  };
}
