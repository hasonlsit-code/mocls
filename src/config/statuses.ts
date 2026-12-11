const activities = {
  chill: { label: 'Đang chill', icon: '🔥' },
  working: { label: 'Đang làm việc', icon: '💻' },
  listening: { label: 'Đang hóng chuyện', icon: '👂' },
  eating: { label: 'Đang ăn', icon: '🍚' },
  sad: { label: 'Đang buồn', icon: '😢' },
  heartbroken: { label: 'Đang thất tình', icon: '💔' },
  sleepy: { label: 'Đang buồn ngủ', icon: '💤' },
  away: { label: 'Đang AFK', icon: '☕' },
} as const;

export type MemberActivity = keyof typeof activities;
export const MEMBER_STATUS_PRESETS = Object.values(activities);
const activityByLabel = new Map<string, MemberActivity>(
  Object.entries(activities).map(([activity, { label }]) => [label, activity as MemberActivity])
);

export function getMemberActivity(status?: string): MemberActivity {
  return activityByLabel.get(status?.normalize('NFC').trim() ?? '') ?? 'chill';
}

export function getMemberActivityIcon(status?: string): string {
  return activities[getMemberActivity(status)].icon;
}
