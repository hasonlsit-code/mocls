import type { ReactionType } from '../types';

export interface ReactionDefinition {
  type: ReactionType;
  emoji: string;
  label: string;
}

export const REACTION_LIST: readonly ReactionDefinition[] = [
  { type: 'wave', emoji: '👋', label: 'Chào anh em' },
  { type: 'laugh', emoji: '😂', label: 'Cười' },
  { type: 'heart', emoji: '❤️', label: 'Yêu thương' },
  { type: 'salt', emoji: '🧂', label: 'Rắc muối' },
  { type: 'clown', emoji: '🤡', label: 'Báo thủ' },
  { type: 'sleepy', emoji: '😴', label: 'Buồn ngủ' },
  { type: 'fire', emoji: '🔥', label: 'Quá cháy' },
] as const;

export const REACTION_BY_TYPE: Record<ReactionType, ReactionDefinition> = {
  wave: REACTION_LIST[0],
  laugh: REACTION_LIST[1],
  heart: REACTION_LIST[2],
  salt: REACTION_LIST[3],
  clown: REACTION_LIST[4],
  sleepy: REACTION_LIST[5],
  fire: REACTION_LIST[6],
};
