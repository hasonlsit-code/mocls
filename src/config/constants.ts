import type { SeatTransform } from '../types';

export const APP_BRAND = {
  name: 'Bình Nguyên Bán Muối',
  englishSubtitle: 'Our Little Campfire',
  tagline: 'Một nơi để trở về.',
  secondaryTagline: 'Dù ngoài kia có chuyện gì, ở đây vẫn có chỗ dành cho bạn.',
  closingQuote: 'Bảy con người. Một đống lửa. Vô vàn câu chuyện.',
} as const;

export const UI_STRINGS = {
  loginPrompt: 'Bạn là ai giữa bình nguyên này?',
  loginPlaceholder: 'Nhập họ và tên đầy đủ có dấu',
  loginSubmit: 'Về nhà thôi',
  loginFailed: 'Hình như bạn đi lạc rồi. Bình nguyên này chỉ dành cho người nhà.',
  welcomeTemplate: (fullName: string) => `Chào mừng ${fullName} trở về bình nguyên!`,
  logoutLabel: 'Tạm rời bình nguyên',
  chillModeLabel: 'Chỉ muốn ngồi chill',
  seatOnlineTooltip: 'Đang ngồi bên đống lửa',
  seatOfflineTooltip: 'Chưa về nhà',
  emptySeatWaiting: (fullName: string) => `Chỗ này vẫn đang đợi ${fullName}.`,
  onlineCounter: (count: number) => `${count}/7 người đang bên đống lửa`,
  memberJoined: (fullName: string) => `${fullName} vừa trở về bình nguyên.`,
  memberLeft: (fullName: string) => `${fullName} đã tạm rời đống lửa.`,
  chatTitle: 'Chuyện bên đống lửa',
  chatPlaceholder: 'Nói gì đó cho thêm mặn...',
  chatEmptyState: 'Đống lửa đã cháy rồi, chỉ còn thiếu câu chuyện của bạn.',
  typingSingle: (fullName: string) => `${fullName} đang thêm muối...`,
  typingMultiple: (names: string[]) => `${names.join(', ')} đang thêm muối...`,
} as const;

export const COLOR_PALETTE = {
  midnightBlue: '#142331',
  forestGreen: '#263C31',
  warmWood: '#79593F',
  campfireOrange: '#F6A34B',
  warmIvory: '#EDE2CB',
  mutedSage: '#879A82',
} as const;

export const SEAT_RADIUS = 2.85;

/**
 * Computes the deterministic position and inward-facing rotation for each of the
 * 7 permanent wooden seats arranged in a balanced circle around the campfire (0,0,0),
 * leaving a natural stone pathway opening toward the cabin porch (-Z).
 */
export function getSeatTransform(seatIndex: number): SeatTransform {
  const clamped = Math.max(1, Math.min(7, seatIndex));
  // Divide circle into 8 equal arcs; slot 0 (Math.PI, -Z) is the porch walkway, slots 1..7 are the 7 seats
  const angle = Math.PI + ((Math.PI * 2) / 8) * clamped;
  const x = SEAT_RADIUS * Math.sin(angle);
  const z = SEAT_RADIUS * Math.cos(angle);
  // Face directly toward the campfire at (0, 0, 0)
  const rotationY = Math.atan2(-x, -z);

  return {
    seatIndex: clamped,
    position: [x, 0, z],
    rotationY,
    angle,
  };
}

export const ALL_SEAT_TRANSFORMS: readonly SeatTransform[] = [1, 2, 3, 4, 5, 6, 7].map(
  getSeatTransform
);
