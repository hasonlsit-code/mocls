import { randomUUID } from 'node:crypto';
import { isRideKind, type RideKind } from '../src/config/mapRides.js';

const leaseMilliseconds = 25_000;

interface Lease {
  kind: RideKind;
  memberId: string;
  id: string;
  expiresAt: number;
}

export interface RideStore {
  claim(lease: Lease, now: number): Promise<boolean>;
  renew(lease: Lease, now: number): Promise<boolean>;
  release(lease: Lease): Promise<void>;
}

export class RideError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function actOnRide(store: RideStore, memberId: string, input: unknown) {
  if (!input || typeof input !== 'object') throw new RideError('Thiếu thao tác.', 400);
  const { action, kind, leaseId } = input as Record<string, unknown>;
  if (!isRideKind(kind)) throw new RideError('Chỗ này không có trên bản đồ.', 400);
  if (action !== 'claim' && ((action !== 'release' && action !== 'renew') || typeof leaseId !== 'string' ||
      !/^[a-f0-9-]{36}$/.test(leaseId))) throw new RideError('Thao tác không hợp lệ.', 400);

  const now = Date.now();
  const lease: Lease = { kind, memberId, id: action === 'claim' ? randomUUID() : leaseId as string, expiresAt: now + leaseMilliseconds };
  if (action === 'release') {
    await store.release(lease);
    return { ok: true };
  }
  if (action === 'claim' && !await store.claim(lease, now)) throw new RideError('Đang có người sử dụng. Bạn đợi một chút nhé.', 409);
  if (action === 'renew' && !await store.renew(lease, now)) throw new RideError('Lượt sử dụng đã kết thúc.', 409);
  return { leaseId: lease.id, duration: leaseMilliseconds };
}

export function createLocalRideStore(): RideStore {
  const active = new Map<RideKind, Lease>();
  const matches = (existing: Lease | undefined, next: Lease) => existing?.id === next.id && existing.memberId === next.memberId;
  return {
    async claim(lease, now) {
      const existing = active.get(lease.kind);
      if (existing && existing.expiresAt > now) return false;
      active.set(lease.kind, lease);
      return true;
    },
    async renew(lease, now) {
      const existing = active.get(lease.kind);
      if (!existing || existing.expiresAt <= now || !matches(existing, lease)) return false;
      active.set(lease.kind, lease);
      return true;
    },
    async release(lease) {
      if (matches(active.get(lease.kind), lease)) active.delete(lease.kind);
    },
  };
}
