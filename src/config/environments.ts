import type { EnvironmentPresetId } from '../types';

export interface EnvironmentPresetConfig {
  id: EnvironmentPresetId;
  label: string;
  description: string;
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
  celestialType: 'moon' | 'sunset_sun';
  celestialColor: string;
  celestialPosition: [number, number, number];
  directionalColor: string;
  directionalIntensity: number;
  starsOpacity: number;
  firefliesCount: number;
  rainCount: number;
  mistOpacity: number;
  campfireBoost: number;
}

export const ENVIRONMENT_PRESETS: Record<EnvironmentPresetId, EnvironmentPresetConfig> = {
  starry_night: {
    id: 'starry_night',
    label: 'Đêm đầy sao',
    description: 'Bầu trời sao tĩnh lặng, ánh trăng dịu và đom đóm lập lòe.',
    skyTopColor: '#0b1520',
    skyHorizonColor: '#1b2f3f',
    fogColor: '#142331',
    fogDensity: 0.021,
    groundColor: '#22352b',
    ambientColor: '#8ea8c3',
    ambientIntensity: 0.34,
    hemiSkyColor: '#9dbce0',
    hemiGroundColor: '#263c31',
    hemiIntensity: 0.72,
    celestialType: 'moon',
    celestialColor: '#f7ebd2',
    celestialPosition: [-16, 17, -34],
    directionalColor: '#b9d0f0',
    directionalIntensity: 1.05,
    starsOpacity: 0.95,
    firefliesCount: 54,
    rainCount: 0,
    mistOpacity: 0.08,
    campfireBoost: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'Hoàng hôn',
    description: 'Ánh chiều tà ấm áp nhuộm vàng sườn đồi và mái gỗ.',
    skyTopColor: '#252640',
    skyHorizonColor: '#c97a53',
    fogColor: '#3f3238',
    fogDensity: 0.017,
    groundColor: '#334631',
    ambientColor: '#f3b787',
    ambientIntensity: 0.58,
    hemiSkyColor: '#f6b885',
    hemiGroundColor: '#3b4a36',
    hemiIntensity: 0.95,
    celestialType: 'sunset_sun',
    celestialColor: '#ffb56b',
    celestialPosition: [-22, 6.5, -38],
    directionalColor: '#ffc288',
    directionalIntensity: 1.45,
    starsOpacity: 0.2,
    firefliesCount: 28,
    rainCount: 0,
    mistOpacity: 0.12,
    campfireBoost: 0.88,
  },
  rainy_night: {
    id: 'rainy_night',
    label: 'Đêm mưa',
    description: 'Mưa đêm rả rích bên hiên gỗ, lửa trại càng thêm ấm.',
    skyTopColor: '#091119',
    skyHorizonColor: '#15222e',
    fogColor: '#121e29',
    fogDensity: 0.03,
    groundColor: '#1b2b24',
    ambientColor: '#73899e',
    ambientIntensity: 0.28,
    hemiSkyColor: '#758fa8',
    hemiGroundColor: '#1b2b24',
    hemiIntensity: 0.58,
    celestialType: 'moon',
    celestialColor: '#cad8e8',
    celestialPosition: [-16, 17, -34],
    directionalColor: '#8aa4c2',
    directionalIntensity: 0.62,
    starsOpacity: 0.12,
    firefliesCount: 10,
    rainCount: 420,
    mistOpacity: 0.22,
    campfireBoost: 1.15,
  },
  early_mist: {
    id: 'early_mist',
    label: 'Sương sớm',
    description: 'Sương mờ bảng lảng trên đồng cỏ lúc bình minh chớm nở.',
    skyTopColor: '#1d313d',
    skyHorizonColor: '#6f8785',
    fogColor: '#364a4c',
    fogDensity: 0.034,
    groundColor: '#2d4438',
    ambientColor: '#b7cbc7',
    ambientIntensity: 0.52,
    hemiSkyColor: '#bfd4cf',
    hemiGroundColor: '#334a3d',
    hemiIntensity: 0.88,
    celestialType: 'moon',
    celestialColor: '#efe7d6',
    celestialPosition: [18, 12, -35],
    directionalColor: '#d2e2de',
    directionalIntensity: 0.88,
    starsOpacity: 0.18,
    firefliesCount: 22,
    rainCount: 0,
    mistOpacity: 0.36,
    campfireBoost: 0.95,
  },
};

export const ENVIRONMENT_PRESET_LIST: EnvironmentPresetConfig[] = [
  ENVIRONMENT_PRESETS.starry_night,
  ENVIRONMENT_PRESETS.sunset,
  ENVIRONMENT_PRESETS.rainy_night,
  ENVIRONMENT_PRESETS.early_mist,
];
