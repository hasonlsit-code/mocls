import type { TimeOfDayId, WeatherId } from '../types';

export const TIME_LABELS: Record<TimeOfDayId, string> = {
  morning: 'Sáng',
  noon: 'Trưa nắng',
  sunset: 'Chiều hoàng hôn',
  night: 'Tối đầy sao',
};

export const WEATHER_LABELS: Record<WeatherId, string> = {
  clear: 'Quang đãng',
  drizzle: 'Mưa nhỏ',
  storm: 'Bão lốc',
  snow: 'Tuyết rơi',
  autumn: 'Gió thu',
};

export function environmentPreferences(legacy: unknown, time: unknown, weather: unknown): { timeOfDay: TimeOfDayId; weather: WeatherId } {
  const oldTime = legacy === 'early_mist' ? 'morning' : legacy === 'sunset' ? 'sunset' : 'night';
  return {
    timeOfDay: typeof time === 'string' && Object.hasOwn(TIME_LABELS, time) ? time as TimeOfDayId : oldTime,
    weather: typeof weather === 'string' && Object.hasOwn(WEATHER_LABELS, weather) ? weather as WeatherId : legacy === 'rainy_night' ? 'drizzle' : 'clear',
  };
}

interface Daylight {
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  celestialType: 'moon' | 'sun';
  celestialColor: string;
  celestialPosition: [number, number, number];
  directionalColor: string;
  directionalIntensity: number;
  cloudsColor: string;
  starsOpacity: number;
  firefliesCount: number;
  mistOpacity: number;
  campfireBoost: number;
}

interface AtmosphericWeather {
  wind: number;
  rainCount: number;
  leafCount: number;
  snowDepth: number;
  cloudCover: number;
  celestialOpacity: number;
}

export type EnvironmentPresetConfig = Daylight & AtmosphericWeather & { weather: WeatherId };

export const MEADOW_WIND_DIRECTION = [0.88, 0.475] as const;

/** Irregular gust envelope shared by vegetation, rain, and the campfire. */
export function meadowGust(time: number, wind: number) {
  return (0.46 + 0.26 * Math.sin(time * 0.73) + 0.16 * Math.sin(time * 1.71 + 0.4) +
    0.12 * Math.sin(time * 0.27 + 2.3)) * Math.min(1, wind / 3.5);
}

const daylight: Record<TimeOfDayId, Daylight> = {
  morning: {
    skyTopColor: '#80acd9', skyHorizonColor: '#f5c2a2',
    fogColor: '#9caeb4', fogDensity: 0.018, groundColor: '#537653',
    ambientColor: '#ffecd5', ambientIntensity: 0.67,
    hemiSkyColor: '#dbeafa', hemiGroundColor: '#657a53', hemiIntensity: 1.1,
    celestialType: 'sun', celestialColor: '#fff1c6', celestialPosition: [18, 12, -35],
    directionalColor: '#ffdda9', directionalIntensity: 1.65, cloudsColor: '#ffddbf',
    starsOpacity: 0, firefliesCount: 0, mistOpacity: 0.17, campfireBoost: 0.75,
  },
  noon: {
    skyTopColor: '#4b98dd', skyHorizonColor: '#b7def1',
    fogColor: '#accfdc', fogDensity: 0.012, groundColor: '#54764b',
    ambientColor: '#f6f3e3', ambientIntensity: 0.74,
    hemiSkyColor: '#e0f0ff', hemiGroundColor: '#739065', hemiIntensity: 1.28,
    celestialType: 'sun', celestialColor: '#fffce1', celestialPosition: [-5, 42, -24],
    directionalColor: '#fff2d1', directionalIntensity: 2.35, cloudsColor: '#f7fcff',
    starsOpacity: 0, firefliesCount: 0, mistOpacity: 0, campfireBoost: 0.62,
  },
  sunset: {
    skyTopColor: '#494565', skyHorizonColor: '#ed9763',
    fogColor: '#8b6257', fogDensity: 0.017, groundColor: '#3c543a',
    ambientColor: '#f3b787', ambientIntensity: 0.58,
    hemiSkyColor: '#f6b885', hemiGroundColor: '#3b4a36', hemiIntensity: 0.95,
    celestialType: 'sun', celestialColor: '#ffb56b', celestialPosition: [-22, 6.5, -38],
    directionalColor: '#ffc288', directionalIntensity: 1.45, cloudsColor: '#ba838c',
    starsOpacity: 0.17, firefliesCount: 28, mistOpacity: 0.12, campfireBoost: 0.88,
  },
  night: {
    skyTopColor: '#0b1520', skyHorizonColor: '#1b2f3f',
    fogColor: '#142331', fogDensity: 0.021, groundColor: '#22352b',
    ambientColor: '#8ea8c3', ambientIntensity: 0.34,
    hemiSkyColor: '#9dbce0', hemiGroundColor: '#263c31', hemiIntensity: 0.72,
    celestialType: 'moon', celestialColor: '#f7ebd2', celestialPosition: [-16, 17, -34],
    directionalColor: '#b9d0f0', directionalIntensity: 1.05, cloudsColor: '#536e85',
    starsOpacity: 0.95, firefliesCount: 54, mistOpacity: 0.08, campfireBoost: 1,
  },
};

const air: Record<WeatherId, AtmosphericWeather & { shade: number; haze: number; tint: string; tintAmount: number }> = {
  clear: { wind: 1, rainCount: 0, leafCount: 0, snowDepth: 0, cloudCover: 0.28, celestialOpacity: 1, shade: 1, haze: 0, tint: '#ffffff', tintAmount: 0 },
  drizzle: { wind: 1.3, rainCount: 250, leafCount: 0, snowDepth: 0, cloudCover: 0.57, celestialOpacity: 0.45, shade: 0.72, haze: 0.008, tint: '#64798d', tintAmount: 0.32 },
  storm: { wind: 4.2, rainCount: 740, leafCount: 370, snowDepth: 0, cloudCover: 0.91, celestialOpacity: 0.10, shade: 0.44, haze: 0.017, tint: '#344657', tintAmount: 0.67 },
  snow: { wind: 0.8, rainCount: 0, leafCount: 0, snowDepth: 0.22, cloudCover: 0.52, celestialOpacity: 0.62, shade: 0.81, haze: 0.012, tint: '#9fb9cc', tintAmount: 0.30 },
  autumn: { wind: 1.15, rainCount: 0, leafCount: 96, snowDepth: 0, cloudCover: 0.33, celestialOpacity: 0.94, shade: 0.97, haze: 0.003, tint: '#79948f', tintAmount: 0.15 },
};

function tintColor(base: string, tint: string, amount: number) {
  return '#' + [1, 3, 5].map((offset) => {
    const initial = parseInt(base.slice(offset, offset + 2), 16);
    const target = parseInt(tint.slice(offset, offset + 2), 16);
    return Math.round(initial + (target - initial) * amount).toString(16).padStart(2, '0');
  }).join('');
}

export function composeEnvironment(time: TimeOfDayId, weather: WeatherId): EnvironmentPresetConfig {
  const day = daylight[time];
  const { shade, haze, tint, tintAmount, ...effects } = air[weather];
  const blend = (color: string) => tintColor(color, tint, time === 'night' ? tintAmount * 0.48 : tintAmount);
  return {
    ...day,
    ...effects,
    weather,
    skyTopColor: blend(day.skyTopColor),
    skyHorizonColor: blend(day.skyHorizonColor),
    fogColor: blend(day.fogColor),
    cloudsColor: blend(day.cloudsColor),
    fogDensity: day.fogDensity + haze,
    groundColor: weather === 'autumn' ? tintColor(day.groundColor, '#887347', 0.38) : day.groundColor,
    directionalColor: blend(day.directionalColor),
    directionalIntensity: day.directionalIntensity * shade,
    ambientIntensity: day.ambientIntensity * (0.68 + shade * 0.32),
    starsOpacity: day.starsOpacity * effects.celestialOpacity,
    firefliesCount: Math.round(day.firefliesCount * Math.pow(shade, 2)),
  };
}

/** The time and weather everyone at the campfire shares. */
export interface SharedWorld {
  timeOfDay: TimeOfDayId;
  weather: WeatherId;
  changedBy: string | null;
  updatedAt: string;
}

export function readSharedWorld(value: unknown): SharedWorld | null {
  if (!value || typeof value !== 'object') return null;
  const { timeOfDay, weather, changedBy, updatedAt } = value as Record<string, unknown>;
  if (typeof timeOfDay !== 'string' || !Object.hasOwn(TIME_LABELS, timeOfDay)) return null;
  if (typeof weather !== 'string' || !Object.hasOwn(WEATHER_LABELS, weather)) return null;
  if (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) return null;
  return {
    timeOfDay: timeOfDay as TimeOfDayId,
    weather: weather as WeatherId,
    changedBy: typeof changedBy === 'string' ? changedBy : null,
    updatedAt,
  };
}
