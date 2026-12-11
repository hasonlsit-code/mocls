export const STANDING_GESTURES = {
  wave: { label: 'Vẫy tay', duration: 2100 },
  dance: { label: 'Nhảy múa', duration: 3200 },
  clap: { label: 'Vỗ tay', duration: 2200 },
  bow: { label: 'Cúi chào', duration: 1650 },
} as const;

export type StandingGestureType = keyof typeof STANDING_GESTURES;
export type StandingAction = 'jump' | StandingGestureType;
export interface StandingGesture { type: StandingGestureType; id: number }

export function isStandingGesture(value: unknown): value is StandingGesture {
  if (!value || typeof value !== 'object') return false;
  const { type, id } = value as Partial<StandingGesture>;
  return typeof type === 'string' && Object.hasOwn(STANDING_GESTURES, type) &&
    typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}
