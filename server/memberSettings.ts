import { TIME_LABELS, WEATHER_LABELS } from '../src/config/environments.js';
import type { CameraPresetId, EnvironmentPresetId, MemberSettings, TimeOfDayId, WeatherId } from '../src/types/index.js';

const cameras = new Set<string>(['default', 'panorama', 'campfire', 'my_seat']);
const legacyEnvironments = new Set<string>(['sunset', 'starry_night', 'rainy_night', 'early_mist']);

export function settingsPatch(body: Record<string, unknown>): Partial<MemberSettings> {
  const patch: Partial<MemberSettings> = { updated_at: new Date().toISOString() };
  const { ambientVolume, musicVolume, preferredCamera, preferredEnvironment, preferredTime, preferredWeather } = body;
  if (typeof ambientVolume === 'number' && Number.isFinite(ambientVolume)) patch.ambient_volume = Math.max(0, Math.min(1, ambientVolume));
  if (typeof musicVolume === 'number' && Number.isFinite(musicVolume)) patch.music_volume = Math.max(0, Math.min(1, musicVolume));
  if (typeof preferredCamera === 'string' && cameras.has(preferredCamera)) patch.preferred_camera = preferredCamera as CameraPresetId;
  if (typeof preferredEnvironment === 'string' && legacyEnvironments.has(preferredEnvironment)) patch.preferred_environment = preferredEnvironment as EnvironmentPresetId;
  if (typeof preferredTime === 'string' && Object.hasOwn(TIME_LABELS, preferredTime)) patch.preferred_time = preferredTime as TimeOfDayId;
  if (typeof preferredWeather === 'string' && Object.hasOwn(WEATHER_LABELS, preferredWeather)) patch.preferred_weather = preferredWeather as WeatherId;
  return patch;
}
