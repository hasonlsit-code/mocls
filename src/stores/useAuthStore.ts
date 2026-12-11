import { create } from 'zustand';
import {
  loginWithFullName,
  logoutCurrentSession,
  verifyStoredSession,
} from '../services/authService';
import type { BackendMode, Member, MemberSettings } from '../types';
import { useUIStore } from './useUIStore';

export type AuthPhase = 'checking' | 'login' | 'entering' | 'ready';

interface AuthState {
  phase: AuthPhase;
  mode: BackendMode;
  sessionToken: string;
  currentMember: Member | null;
  seats: Member[];
  welcomeBanner: string | null;
  loginError: string | null;
  requiresPin: boolean;
  isSubmitting: boolean;

  initializeSession: () => Promise<void>;
  login: (params: { fullName: string; pin?: string; inviteToken?: string }) => Promise<boolean>;
  completeEntrance: () => void;
  skipEntrance: () => void;
  dismissWelcome: () => void;
  updateCurrentMemberStatusLocal: (status: string) => void;
  updateSeatMemberStatusLocal: (memberId: string, status: string) => void;
  logout: () => Promise<void>;
}

function applyServerSettings(settings?: MemberSettings | null) {
  if (!settings) return;
  useUIStore.getState().hydrateFromServerSettings(settings);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  phase: 'checking',
  mode: 'local_demo',
  sessionToken: '',
  currentMember: null,
  seats: [],
  welcomeBanner: null,
  loginError: null,
  requiresPin: import.meta.env.VITE_REQUIRE_MEMBER_PIN === 'true',
  isSubmitting: false,

  async initializeSession() {
    set({ phase: 'checking', loginError: null });
    const verified = await verifyStoredSession();
    if (!verified) {
      set({
        phase: 'login',
        currentMember: null,
        sessionToken: '',
        seats: [],
      });
      return;
    }

    applyServerSettings(verified.settings);
    set({
      phase: 'ready',
      mode: verified.mode,
      sessionToken: verified.sessionToken,
      currentMember: verified.member,
      seats: verified.seats,
      welcomeBanner: null,
      loginError: null,
    });
  },

  async login({ fullName, pin, inviteToken }) {
    set({ isSubmitting: true, loginError: null });
    try {
      const result = await loginWithFullName({ fullName, pin, inviteToken });
      applyServerSettings(result.settings);

      const reduced = useUIStore.getState().reducedMotion;
      set({
        isSubmitting: false,
        mode: result.mode,
        sessionToken: result.sessionToken,
        currentMember: result.member,
        seats: result.seats,
        welcomeBanner: result.welcomeMessage ?? null,
        loginError: null,
        phase: reduced ? 'ready' : 'entering',
      });
      return true;
    } catch (err) {
      const typedErr = err as Error & { requiresPin?: boolean };
      set({
        isSubmitting: false,
        loginError:
          typedErr.message ||
          'Hình như bạn đi lạc rồi. Bình nguyên này chỉ dành cho người nhà.',
        requiresPin: Boolean(typedErr.requiresPin || get().requiresPin),
      });
      return false;
    }
  },

  completeEntrance() {
    if (get().phase === 'entering') {
      set({ phase: 'ready' });
    }
  },

  skipEntrance() {
    if (get().phase === 'entering') {
      set({ phase: 'ready' });
    }
  },

  dismissWelcome() {
    set({ welcomeBanner: null });
  },

  updateCurrentMemberStatusLocal(status: string) {
    const curr = get().currentMember;
    if (!curr) return;
    set({
      currentMember: { ...curr, status },
      seats: get().seats.map((s) => (s.id === curr.id ? { ...s, status } : s)),
    });
  },

  updateSeatMemberStatusLocal(memberId: string, status: string) {
    const curr = get().currentMember;
    set({
      currentMember: curr && curr.id === memberId ? { ...curr, status } : curr,
      seats: get().seats.map((s) => (s.id === memberId ? { ...s, status } : s)),
    });
  },

  async logout() {
    const { sessionToken, mode } = get();
    await logoutCurrentSession(sessionToken, mode);
    set({
      phase: 'login',
      sessionToken: '',
      currentMember: null,
      seats: [],
      welcomeBanner: null,
      loginError: null,
    });
  },
}));
