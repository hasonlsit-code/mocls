import { create } from 'zustand';
import {
  discardStoredSession,
  loginWithFullName,
  logoutCurrentSession,
  verifyStoredSession,
} from '../services/authService';
import type { BackendMode, Member, MemberSettings } from '../types';
import { useUIStore } from './useUIStore';
import type { MemberAvatar } from '../services/avatarService';

export type AuthPhase = 'checking' | 'login' | 'entering' | 'ready';

interface AuthState {
  phase: AuthPhase;
  mode: BackendMode;
  sessionToken: string;
  currentMember: Member | null;
  seats: Member[];
  welcomeBanner: string | null;
  loginError: string | null;
  isSubmitting: boolean;

  initializeSession: () => Promise<void>;
  login: (fullName: string, birthDate: string) => Promise<boolean>;
  completeEntrance: () => void;
  skipEntrance: () => void;
  dismissWelcome: () => void;
  updateCurrentMemberStatusLocal: (status: string) => void;
  updateSeatMemberStatusLocal: (memberId: string, status: string) => void;
  applyMemberAvatars: (updates: MemberAvatar[]) => void;
  logout: () => Promise<void>;
  expireSession: (token: string) => void;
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

  async login(fullName, birthDate) {
    if (get().isSubmitting) return false;
    set({ isSubmitting: true, loginError: null });
    try {
      const result = await loginWithFullName(fullName, birthDate);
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
      set({
        isSubmitting: false,
        loginError:
          err instanceof Error ? err.message : 'Hình như bạn đi lạc rồi. Bình nguyên này chỉ dành cho người nhà.',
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

  applyMemberAvatars(updates) {
    if (!updates.length) return;
    const { currentMember, seats } = get();
    const configs = new Map(updates.map(({ id, avatar_config }) => [id, avatar_config]));
    const apply = (member: Member) => {
      const config = configs.get(member.id);
      if (!config?.styleUpdatedAt || config.styleUpdatedAt <= (member.avatar_config?.styleUpdatedAt ?? '')) return member;
      return { ...member, avatar_config: config };
    };
    const nextSeats = seats.map(apply);
    const nextMember = currentMember ? apply(currentMember) : null;
    if (nextMember !== currentMember || nextSeats.some((member, index) => member !== seats[index])) {
      set({ currentMember: nextMember, seats: nextSeats });
    }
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

  expireSession(token) {
    if (get().sessionToken !== token) return;
    discardStoredSession(token);
    set({ phase: 'login', sessionToken: '', currentMember: null, seats: [], welcomeBanner: null, loginError: 'Phiên này đã hết hạn. Bạn hãy vào lại nhé.' });
  },
}));
