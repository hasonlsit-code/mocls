import { create } from 'zustand';
import { REACTION_BY_TYPE } from '../config/reactions';
import type {
  ActiveReaction,
  ActiveSpeechBubble,
  PresenceRecord,
  ReactionType,
} from '../types';
import { truncateForSpeechBubble } from '../utils/nameValidation';

interface CampfireState {
  isConnected: boolean;
  onlinePresence: Record<string, PresenceRecord>;
  speechBubbles: Record<string, ActiveSpeechBubble>;
  activeReactions: ActiveReaction[];
  speakingUntil: Record<string, number>;
  arrivalUntil: Record<string, number>;
  focusedMemberId: string | null;
  lastActiveSpeakerId: string | null;

  setConnected: (connected: boolean) => void;
  setPresenceList: (records: PresenceRecord[]) => void;
  triggerSpeechBubble: (memberId: string, fullMessage: string) => void;
  triggerReactionVisual: (payload: {
    id: string;
    memberId: string;
    reactionType: ReactionType;
  }) => void;
  setFocusedMember: (memberId: string | null) => void;
  pruneExpiredEffects: () => void;
  resetCampfireState: () => void;
}

export const useCampfireStore = create<CampfireState>((set, get) => ({
  isConnected: false,
  onlinePresence: {},
  speechBubbles: {},
  activeReactions: [],
  speakingUntil: {},
  arrivalUntil: {},
  focusedMemberId: null,
  lastActiveSpeakerId: null,

  setConnected(connected) {
    set({ isConnected: connected });
  },

  setPresenceList(records) {
    const prev = get().onlinePresence;
    const nextMap: Record<string, PresenceRecord> = {};
    const nextArrivals = { ...get().arrivalUntil };
    const now = Date.now();

    for (const r of records) {
      nextMap[r.memberId] = r;
      if (!prev[r.memberId]) {
        nextArrivals[r.memberId] = now + 2600;
      }
    }

    set({
      onlinePresence: nextMap,
      arrivalUntil: nextArrivals,
    });
  },

  triggerSpeechBubble(memberId, fullMessage) {
    const now = Date.now();
    const previewText = truncateForSpeechBubble(fullMessage, 68);
    if (!previewText) return;

    set((state) => ({
      speechBubbles: {
        ...state.speechBubbles,
        [memberId]: {
          id: `${memberId}_${now}`,
          memberId,
          previewText,
          expiresAt: now + 6200,
        },
      },
      speakingUntil: {
        ...state.speakingUntil,
        [memberId]: now + 2800,
      },
      lastActiveSpeakerId: memberId,
    }));
  },

  triggerReactionVisual({ id, memberId, reactionType }) {
    const def = REACTION_BY_TYPE[reactionType];
    if (!def) return;
    const now = Date.now();

    set((state) => {
      if (state.activeReactions.some((r) => r.id === id)) {
        return state;
      }
      const next: ActiveReaction = {
        id,
        memberId,
        reactionType,
        emoji: def.emoji,
        label: def.label,
        createdAt: now,
        expiresAt: now + 3800,
      };
      return {
        activeReactions: [...state.activeReactions.slice(-18), next],
        lastActiveSpeakerId: memberId,
      };
    });
  },

  setFocusedMember(memberId) {
    set({ focusedMemberId: memberId });
  },

  pruneExpiredEffects() {
    const now = Date.now();
    const state = get();

    let bubblesChanged = false;
    const nextBubbles: Record<string, ActiveSpeechBubble> = {};
    for (const [memberId, bubble] of Object.entries(state.speechBubbles)) {
      if (bubble.expiresAt > now) {
        nextBubbles[memberId] = bubble;
      } else {
        bubblesChanged = true;
      }
    }

    const nextReactions = state.activeReactions.filter((r) => r.expiresAt > now);
    const reactionsChanged = nextReactions.length !== state.activeReactions.length;

    if (bubblesChanged || reactionsChanged) {
      set({
        speechBubbles: bubblesChanged ? nextBubbles : state.speechBubbles,
        activeReactions: reactionsChanged ? nextReactions : state.activeReactions,
      });
    }
  },

  resetCampfireState() {
    set({
      isConnected: false,
      onlinePresence: {},
      speechBubbles: {},
      activeReactions: [],
      speakingUntil: {},
      arrivalUntil: {},
      focusedMemberId: null,
      lastActiveSpeakerId: null,
    });
  },
}));
