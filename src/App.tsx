import { lazy, Suspense, useEffect } from 'react';
import { LoginOverlay } from './components/auth/LoginOverlay';
import { ChatPanel } from './components/chat/ChatPanel';
import { WebGLFallback2D } from './components/three/WebGLFallback2D';
import { BottomControls } from './components/ui/BottomControls';
import { TopBar } from './components/ui/TopBar';
import { WelcomeAndToast } from './components/ui/WelcomeAndToast';
import { useAmbientAudioSync } from './hooks/useAmbientAudio';
import { useRealtimeCampfireEngine } from './hooks/useRealtimeCampfire';
import { useWebGLSupport } from './hooks/useWebGLSupport';
import { useAuthStore } from './stores/useAuthStore';
import { useUIStore } from './stores/useUIStore';

const CampfireScene = lazy(() =>
  import('./scenes/CampfireScene').then((m) => ({ default: m.CampfireScene }))
);

const SettingsModal = lazy(() =>
  import('./components/ui/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

export function App() {
  const phase = useAuthStore((s) => s.phase);
  const currentMember = useAuthStore((s) => s.currentMember);
  const initializeSession = useAuthStore((s) => s.initializeSession);

  const chillMode = useUIStore((s) => s.chillMode);
  const webglSupported = useWebGLSupport();

  // Restore valid member session on page load/refresh
  useEffect(() => {
    initializeSession();
  }, [initializeSession]);

  // Press Escape to exit "Chỉ muốn ngồi chill" mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && useUIStore.getState().chillMode) {
        useUIStore.getState().setChillMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Connect shared real-time presence, chat & reactions strictly after authentication
  useRealtimeCampfireEngine();

  // Synchronize ambient audio & music layers after user gesture
  useAmbientAudioSync();

  const showProtectedHud = phase === 'ready' && Boolean(currentMember) && !chillMode;

  return (
    <main className="relative w-full h-full overflow-hidden bg-midnight text-ivory">
      {/* Lazy-loaded Full-screen Interactive 3D Environment (or 2D Fallback if WebGL is unavailable) */}
      {webglSupported ? (
        <Suspense fallback={<div className="fixed inset-0 bg-midnight" />}>
          <CampfireScene />
        </Suspense>
      ) : (
        <WebGLFallback2D />
      )}

      {/* Pre-login & Entrance Cinematic Overlay */}
      <LoginOverlay />

      {/* Authenticated Minimalist Campfire HUD */}
      {showProtectedHud && (
        <>
          <TopBar />
          <BottomControls />
          <ChatPanel />
          <Suspense fallback={null}>
            <SettingsModal />
          </Suspense>
        </>
      )}

      {/* Welcome Toast & Chill Mode Restore Pill */}
      <WelcomeAndToast />
    </main>
  );
}
