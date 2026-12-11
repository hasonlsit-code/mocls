import { useEffect } from 'react';
import { create } from 'zustand';
import type { ShootingStanding } from '../config/shooting';
import { loadShootingStandings } from '../services/shootingService';
import { useAuthStore } from '../stores/useAuthStore';

const refreshEvery = 22_000;
const useStandings = create<{ members: ShootingStanding[]; updatedAt: number }>(() => ({ members: [], updatedAt: 0 }));
let pendingToken: string | null = null;

export function showShootingStandings(members: ShootingStanding[]) {
  useStandings.setState({ members, updatedAt: Date.now() });
}

export function useShootingLeaderboard(enabled: boolean) {
  const token = useAuthStore((state) => state.sessionToken);
  const mode = useAuthStore((state) => state.mode);
  const members = useStandings((state) => state.members);
  useEffect(() => {
    if (!enabled || !token || mode === 'static_demo') return;
    async function refresh() {
      if (document.hidden || Date.now() - useStandings.getState().updatedAt < refreshEvery - 2000 || pendingToken === token) return;
      const before = useStandings.getState().updatedAt;
      pendingToken = token;
      try {
        const result = await loadShootingStandings(mode, token);
        if (useAuthStore.getState().sessionToken === token && useStandings.getState().updatedAt === before) showShootingStandings(result.members);
      } catch {
        // Keep the latest successful standings while the connection recovers.
      } finally {
        if (pendingToken === token) pendingToken = null;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, refreshEvery);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, mode, token]);
  return members;
}
