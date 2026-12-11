import type { AvatarStyle } from '../config/avatarStyles';

export type BackendMode = 'supabase' | 'local_demo' | 'static_demo';

export type EnvironmentPresetId = 'sunset' | 'starry_night' | 'rainy_night' | 'early_mist';
export type TimeOfDayId = 'morning' | 'noon' | 'sunset' | 'night';
export type WeatherId = 'clear' | 'drizzle' | 'storm' | 'snow' | 'autumn';

export type CameraPresetId = 'default' | 'panorama' | 'campfire' | 'my_seat';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type ReactionType =
  | 'wave'
  | 'laugh'
  | 'heart'
  | 'salt'
  | 'clown'
  | 'sleepy'
  | 'fire';

export interface AvatarConfig {
  hairStyle?: 'parted' | 'fluffy' | 'textured' | 'wavy' | 'short' | 'neat' | 'messy' | string;
  hairColor?: string;
  scarfColor?: string;
  accessory?: 'scarf' | 'hoodie' | 'beanie' | 'collar' | 'none' | string;
  skinColor?: string;
  style?: AvatarStyle;
  styleUpdatedAt?: string;
}

export interface Member {
  id: string;
  full_name: string;
  seat_index: number;
  avatar_color: string;
  avatar_config: AvatarConfig;
  status: string;
  created_at: string;
}

export interface MemberSettings {
  member_id: string;
  ambient_volume: number;
  music_volume: number;
  preferred_environment: EnvironmentPresetId;
  preferred_time?: TimeOfDayId | null;
  preferred_weather?: WeatherId | null;
  preferred_camera: CameraPresetId;
  updated_at: string;
}

export interface PresenceRecord {
  memberId: string;
  status: string;
  joinedAt: string;
}

export interface ChatMessage {
  id: string;
  member_id: string;
  content: string;
  message_type: 'text' | 'system';
  reply_to: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface ActiveSpeechBubble {
  id: string;
  memberId: string;
  previewText: string;
  expiresAt: number;
}

export interface ActiveReaction {
  id: string;
  memberId: string;
  reactionType: ReactionType;
  emoji: string;
  label: string;
  createdAt: number;
  expiresAt: number;
}

export interface SeatTransform {
  seatIndex: number;
  position: [number, number, number];
  rotationY: number;
  angle: number;
}

export interface AuthLoginResponse {
  authenticated: boolean;
  mode: BackendMode;
  sessionToken: string;
  expiresAt?: string;
  welcomeMessage?: string;
  member: Member;
  seats: Member[];
  settings?: MemberSettings | null;
}
