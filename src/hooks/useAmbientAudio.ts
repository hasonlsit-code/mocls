import { useEffect, useRef } from 'react';
import { campfireAudio } from '../services/audioEngine';
import { persistMemberSettingsApi } from '../services/chatService';
import { useAuthStore } from '../stores/useAuthStore';
import { useUIStore } from '../stores/useUIStore';

export function useAmbientAudioSync(): void {
  const ambientVolume = useUIStore((s) => s.ambientVolume);
  const musicVolume = useUIStore((s) => s.musicVolume);
  const isMuted = useUIStore((s) => s.isMuted);
  const timeOfDay = useUIStore((s) => s.timeOfDay);
  const weather = useUIStore((s) => s.weather);
  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const audioUnlocked = useUIStore((s) => s.audioUnlocked);

  const mode = useAuthStore((s) => s.mode);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const phase = useAuthStore((s) => s.phase);

  // Never autoplay sound before the user's first interaction
  useEffect(() => {
    if (audioUnlocked) return;

    const unlock = () => {
      void campfireAudio.unlockAndStart().then((running) => {
        if (running) useUIStore.getState().markAudioUnlocked();
      });
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('pointerup', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [audioUnlocked]);

  useEffect(() => {
    campfireAudio.setVolumes(ambientVolume, musicVolume, isMuted);
  }, [ambientVolume, musicVolume, isMuted, audioUnlocked]);

  useEffect(() => {
    campfireAudio.setEnvironment(timeOfDay, weather);
  }, [timeOfDay, weather]);

  // Debounced durable settings sync to backend once logged in
  const saveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== 'ready' || !sessionToken) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);

    saveTimerRef.current = window.setTimeout(() => {
      persistMemberSettingsApi({
        mode,
        sessionToken,
        patch: {
          ambientVolume,
          musicVolume,
          preferredTime: timeOfDay,
          preferredWeather: weather,
          preferredCamera: cameraPreset,
        },
      });
    }, 800);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [ambientVolume, musicVolume, timeOfDay, weather, cameraPreset, phase, mode, sessionToken]);
}
