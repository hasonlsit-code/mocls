import { create } from 'zustand';
import { environmentPreferences } from '../config/environments';
import type {
  CameraPresetId,
  EnvironmentPresetId,
  GraphicsQuality,
  MemberSettings,
  TimeOfDayId,
  WeatherId,
} from '../types';

const LOCAL_PREFS_KEY = 'bnbm_local_prefs_v1';

interface LocalPrefs {
  ambientVolume: number;
  musicVolume: number;
  isMuted: boolean;
  timeOfDay: TimeOfDayId;
  weather: WeatherId;
  graphicsQuality: GraphicsQuality;
  reducedMotion: boolean;
}

function loadLocalPrefs(): LocalPrefs {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isMobile =
    typeof window !== 'undefined' && window.innerWidth < 768;

  const defaults: LocalPrefs = {
    ambientVolume: 0.65,
    musicVolume: 0.35,
    isMuted: false,
    timeOfDay: 'night',
    weather: 'clear',
    graphicsQuality: isMobile ? 'medium' : 'high',
    reducedMotion: Boolean(prefersReduced),
  };

  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalPrefs> & { environmentPreset?: EnvironmentPresetId };
    return {
      ambientVolume:
        typeof parsed.ambientVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.ambientVolume))
          : defaults.ambientVolume,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : defaults.musicVolume,
      isMuted: typeof parsed.isMuted === 'boolean' ? parsed.isMuted : defaults.isMuted,
      ...environmentPreferences(parsed.environmentPreset, parsed.timeOfDay, parsed.weather),
      graphicsQuality: parsed.graphicsQuality ?? defaults.graphicsQuality,
      reducedMotion:
        typeof parsed.reducedMotion === 'boolean'
          ? parsed.reducedMotion
          : defaults.reducedMotion,
    };
  } catch {
    return defaults;
  }
}

function saveLocalPrefs(prefs: LocalPrefs): void {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

interface UIState extends LocalPrefs {
  cameraPreset: CameraPresetId;
  cameraResetNonce: number;
  audioUnlocked: boolean;
  chillMode: boolean;
  isSettingsOpen: boolean;
  isAudioPopoverOpen: boolean;
  toastMessage: string | null;

  setTimeOfDay: (timeOfDay: TimeOfDayId) => void;
  setWeather: (weather: WeatherId) => void;
  setEnvironment: (timeOfDay: TimeOfDayId, weather: WeatherId) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  triggerCameraReset: () => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setReducedMotion: (reduced: boolean) => void;
  setAmbientVolume: (vol: number) => void;
  setMusicVolume: (vol: number) => void;
  toggleMute: () => void;
  markAudioUnlocked: () => void;
  setChillMode: (chill: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setAudioPopoverOpen: (open: boolean) => void;
  showToast: (msg: string | null) => void;
  hydrateFromServerSettings: (settings: MemberSettings) => void;
}

const initialPrefs = loadLocalPrefs();

export const useUIStore = create<UIState>((set, get) => {
  const persist = () => {
    const s = get();
    saveLocalPrefs({
      ambientVolume: s.ambientVolume,
      musicVolume: s.musicVolume,
      isMuted: s.isMuted,
      timeOfDay: s.timeOfDay,
      weather: s.weather,
      graphicsQuality: s.graphicsQuality,
      reducedMotion: s.reducedMotion,
    });
  };

  return {
    ...initialPrefs,
    cameraPreset: 'default',
    cameraResetNonce: 0,
    audioUnlocked: false,
    chillMode: false,
    isSettingsOpen: false,
    isAudioPopoverOpen: false,
    toastMessage: null,

    setTimeOfDay(timeOfDay) {
      set({ timeOfDay });
      persist();
    },

    setWeather(weather) {
      set({ weather });
      persist();
    },

    setEnvironment(timeOfDay, weather) {
      set({ timeOfDay, weather });
      persist();
    },

    setCameraPreset(preset) {
      set({ cameraPreset: preset });
    },

    triggerCameraReset() {
      set((s) => ({
        cameraPreset: 'default',
        cameraResetNonce: s.cameraResetNonce + 1,
      }));
    },

    setGraphicsQuality(quality) {
      set({ graphicsQuality: quality });
      persist();
    },

    setReducedMotion(reduced) {
      set({ reducedMotion: reduced });
      persist();
    },

    setAmbientVolume(vol) {
      const clamped = Math.max(0, Math.min(1, vol));
      set({ ambientVolume: clamped, isMuted: clamped === 0 && get().musicVolume === 0 });
      persist();
    },

    setMusicVolume(vol) {
      const clamped = Math.max(0, Math.min(1, vol));
      set({ musicVolume: clamped, isMuted: clamped === 0 && get().ambientVolume === 0 });
      persist();
    },

    toggleMute() {
      set((s) => ({ isMuted: !s.isMuted }));
      persist();
    },

    markAudioUnlocked() {
      if (!get().audioUnlocked) {
        set({ audioUnlocked: true });
      }
    },

    setChillMode(chill) {
      set({ chillMode: chill, isAudioPopoverOpen: false, isSettingsOpen: false });
    },

    setSettingsOpen(open) {
      set({ isSettingsOpen: open, isAudioPopoverOpen: false });
    },

    setAudioPopoverOpen(open) {
      set({ isAudioPopoverOpen: open });
    },

    showToast(msg) {
      set({ toastMessage: msg });
    },

    hydrateFromServerSettings(settings) {
      set({
        ambientVolume: Number(settings.ambient_volume ?? get().ambientVolume),
        musicVolume: Number(settings.music_volume ?? get().musicVolume),
        ...environmentPreferences(settings.preferred_environment, settings.preferred_time, settings.preferred_weather),
        cameraPreset: settings.preferred_camera ?? 'default',
      });
      persist();
    },
  };
});
