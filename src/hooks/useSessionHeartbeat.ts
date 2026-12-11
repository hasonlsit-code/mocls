import { useEffect } from 'react';
import { SESSION_HEARTBEAT_MILLISECONDS } from '../config/sessionPolicy';
import { isSessionStillActive } from '../services/authService';
import { useAuthStore } from '../stores/useAuthStore';

export function useSessionHeartbeat() {
  const token = useAuthStore((state) => state.sessionToken);
  const mode = useAuthStore((state) => state.mode);
  useEffect(() => {
    if (!token || mode === 'static_demo') return;
    let disposed = false;
    let pending = false;

    async function pulse() {
      if (disposed || pending || mode === 'static_demo') return;
      pending = true;
      try {
        if (!await isSessionStillActive(token, mode) && !disposed) useAuthStore.getState().expireSession(token);
      } catch {
        // A failed network request is retried on the next pulse.
      } finally { pending = false; }
    }

    const timer = window.setInterval(pulse, SESSION_HEARTBEAT_MILLISECONDS);
    document.addEventListener('visibilitychange', pulse);
    window.addEventListener('online', pulse);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', pulse);
      window.removeEventListener('online', pulse);
    };
  }, [mode, token]);
}
