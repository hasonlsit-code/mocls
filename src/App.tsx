import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LoginOverlay } from './components/auth/LoginOverlay';
import { ChatPanel } from './components/chat/ChatPanel';
import { WebGLFallback2D } from './components/three/WebGLFallback2D';
import { BottomControls } from './components/ui/BottomControls';
import { TopBar } from './components/ui/TopBar';
import { WelcomeAndToast } from './components/ui/WelcomeAndToast';
import { WalkControls } from './components/ui/WalkControls';
import { HouseEntryOverlay } from './components/ui/HouseEntryOverlay';
import { GarageControls } from './components/ui/GarageControls';
import { RaceDialog, RaceHud } from './components/game/RaceGame';
import { interactWithRace, watchRace } from './stores/useRaceStore';
import { ShortcutGuide } from './components/ui/ShortcutGuide';
import { MeadowMap } from './components/ui/MeadowMap';
import { TacticsBoardPanel } from './components/board/TacticsBoardPanel';
import { useSessionHeartbeat } from './hooks/useSessionHeartbeat';
import { useAmbientAudioSync } from './hooks/useAmbientAudio';
import { useVehicleAudio } from './hooks/useVehicleAudio';
import { useRealtimeCampfireEngine } from './hooks/useRealtimeCampfire';
import { useWebGLSupport } from './hooks/useWebGLSupport';
import { useAuthStore } from './stores/useAuthStore';
import { useUIStore } from './stores/useUIStore';
import { useChatStore } from './stores/useChatStore';
import type { LodgeFloor } from './config/lodge';
import { chooseLodgeFloor, interactWithGarage, interactWithLodge, interactWithRide, releaseRideOnPageHide, returnToSeat, selectCampfireMember, soundCarHorn, spawnStanding, standUp, useWalkStore, walkFrame, watchRidePlacements } from './stores/useWalkStore';
import { SHOOTING_RANGE, BULLETIN_BOARD } from './config/world';
import { getSeatTransform } from './config/constants';
import type { BulletinTab } from './types/bulletin';

const CampfireScene = lazy(() =>
  import('./scenes/CampfireScene').then((m) => ({ default: m.CampfireScene }))
);

const SettingsModal = lazy(() =>
  import('./components/ui/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const CardGame = lazy(() => import('./components/game/CardGame').then((m) => ({ default: m.CardGame })));
const SpyGame = lazy(() => import('./components/game/SpyGame').then((m) => ({ default: m.SpyGame })));
const Wardrobe = lazy(() => import('./components/wardrobe/Wardrobe').then((m) => ({ default: m.Wardrobe })));
const Bulletin = lazy(() => import('./components/bulletin/Bulletin').then((m) => ({ default: m.Bulletin })));
const ShootingGame = lazy(() => import('./components/shooting/ShootingGame').then((m) => ({ default: m.ShootingGame })));

export function App() {
  const phase = useAuthStore((s) => s.phase);
  const mode = useAuthStore((s) => s.mode);
  const currentMember = useAuthStore((s) => s.currentMember);
  const initializeSession = useAuthStore((s) => s.initializeSession);
  const sessionToken = useAuthStore((s) => s.sessionToken);

  const chillMode = useUIStore((s) => s.chillMode);
  const racing = useWalkStore((state) => Boolean(state.localPose?.race));
  const webglSupported = useWebGLSupport();
  const [cardsOpen, setCardsOpen] = useState(false);
  const [spyOpen, setSpyOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [bulletinTab, setBulletinTab] = useState<BulletinTab | null>(null);
  const [shootingOpen, setShootingOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const arrivedToken = useRef('');

  // Restore valid member session on page load/refresh
  useEffect(() => {
    initializeSession();
  }, [initializeSession]);

  useEffect(() => {
    if (phase === 'entering' && !webglSupported) useAuthStore.getState().completeEntrance();
  }, [phase, webglSupported]);

  useSessionHeartbeat();
  useEffect(() => {
    window.addEventListener('pagehide', releaseRideOnPageHide);
    return () => window.removeEventListener('pagehide', releaseRideOnPageHide);
  }, []);
  useEffect(() => {
    if (phase === 'ready' && webglSupported) return watchRidePlacements(mode, sessionToken);
  }, [mode, phase, sessionToken, webglSupported]);
  useEffect(() => {
    if (phase === 'ready' && webglSupported && sessionToken && mode !== 'static_demo') return watchRace();
  }, [mode, phase, sessionToken, webglSupported]);
  useEffect(() => {
    if (!sessionToken) {
      arrivedToken.current = '';
      setCardsOpen(false);
      setSpyOpen(false);
      setWardrobeOpen(false);
      setBulletinTab(null);
      setShootingOpen(false);
      setGuideOpen(false);
      setMapOpen(false);
      return;
    }
    if (phase === 'ready' && currentMember && webglSupported && arrivedToken.current !== sessionToken) {
      arrivedToken.current = sessionToken;
      spawnStanding(currentMember.id);
    }
  }, [sessionToken, phase, currentMember, webglSupported]);

  function openShooting() {
    const member = useAuthStore.getState().currentMember;
    if (!member) return;
    if (webglSupported) {
      const [x, , z] = getSeatTransform(member.seat_index).position;
      const position = walkFrame.pose ?? { x, z };
      if (Math.hypot(position.x - SHOOTING_RANGE.x, position.z - SHOOTING_RANGE.z) > SHOOTING_RANGE.openDistance) {
        useUIStore.getState().showToast('Tiến lại gần bảng điểm ở sân bắn súng để chơi.');
        return;
      }
    }
    setShootingOpen(true);
  }

  // Press Escape to exit "Chỉ muốn ngồi chill" mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ui = useUIStore.getState();
      if (e.key === 'Escape' && ui.chillMode) { ui.setChillMode(false); return; }
      const auth = useAuthStore.getState();
      if (auth.phase !== 'ready' || !auth.currentMember || e.repeat || e.altKey || e.ctrlKey || e.metaKey || ui.chillMode || ui.isSettingsOpen || useWalkStore.getState().houseEntry ||
        document.activeElement?.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;
      if (e.code === 'KeyB' && soundCarHorn()) { e.preventDefault(); return; }
      if (walkFrame.pose?.race && e.code !== 'KeyE') return;

      // 1–9 pick those floors, 0 is floor 10 and minus is the roof terrace.
      const liftKey = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1] ?? (e.code === 'Minus' || e.code === 'NumpadSubtract' ? '-' : null);
      if (liftKey && walkFrame.pose?.lift) {
        e.preventDefault();
        chooseLodgeFloor((liftKey === '-' ? 11 : liftKey === '0' ? 10 : Number(liftKey)) as LodgeFloor);
        return;
      }

      switch (e.code) {
        case 'KeyQ': if (webglSupported) standUp(); break;
        case 'KeyG': setCardsOpen(true); break;
        case 'KeyI': setSpyOpen(true); break;
        case 'KeyT': setWardrobeOpen(true); break;
        case 'KeyC': useChatStore.getState().toggleOpen(); break;
        case 'KeyH': setGuideOpen(true); break;
        case 'KeyM': setMapOpen(true); break;
        case 'KeyE': {
          const pose = walkFrame.pose;
          if (!pose) return;
          if (interactWithRace() || interactWithGarage() || interactWithLodge() || interactWithRide()) break;
          const member = auth.currentMember;
          const [x, , z] = getSeatTransform(member.seat_index).position;
          if (Math.hypot(pose.x - x, pose.z - z) <= 1.85) {
            returnToSeat();
            selectCampfireMember(member.id);
          } else if (Math.hypot(pose.x - BULLETIN_BOARD.x, pose.z - BULLETIN_BOARD.z) <= 2.8) {
            setBulletinTab('news');
          } else if (Math.hypot(pose.x - SHOOTING_RANGE.x, pose.z - SHOOTING_RANGE.z) <= SHOOTING_RANGE.openDistance) {
            setShootingOpen(true);
          } else ui.showToast('Tiến lại gần chỗ muốn tương tác.');
          break;
        }
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [webglSupported]);

  // Connect shared real-time presence, chat & reactions strictly after authentication
  useRealtimeCampfireEngine();

  // Synchronize ambient audio & music layers after user gesture
  useAmbientAudioSync();
  useVehicleAudio();

  const showProtectedHud = phase === 'ready' && Boolean(currentMember) && !chillMode;

  return (
    <main className="relative w-full h-full overflow-hidden bg-midnight text-ivory">
      {/* Lazy-loaded Full-screen Interactive 3D Environment (or 2D Fallback if WebGL is unavailable) */}
      {webglSupported ? (
        <Suspense fallback={<div className="fixed inset-0 bg-midnight" />}>
          <CampfireScene paused={wardrobeOpen || bulletinTab !== null || cardsOpen || spyOpen || shootingOpen || guideOpen || mapOpen} onOpenBulletin={setBulletinTab} onOpenShooting={openShooting} />
        </Suspense>
      ) : (
        <WebGLFallback2D />
      )}

      {webglSupported && phase === 'ready' && <HouseEntryOverlay />}

      {/* Pre-login & Entrance Cinematic Overlay */}
      <LoginOverlay />

      {/* Authenticated Minimalist Campfire HUD */}
      {showProtectedHud && (
        <>
          <div hidden={racing}>
          <TopBar onOpenCards={() => setCardsOpen(true)} onOpenSpy={() => setSpyOpen(true)} onOpenWardrobe={() => setWardrobeOpen(true)} onOpenGuide={() => setGuideOpen(true)} onOpenMap={() => setMapOpen(true)} onOpenShooting={webglSupported ? undefined : openShooting} onOpenBulletin={webglSupported ? undefined : () => setBulletinTab('news')} />
          <BottomControls />
          <ChatPanel />
          </div>
          {webglSupported && <><WalkControls /><GarageControls /></>}
          {webglSupported && <><RaceHud /><RaceDialog /></>}
          {webglSupported && <TacticsBoardPanel />}
          <Suspense fallback={null}>
            <SettingsModal />
            {cardsOpen && <CardGame onClose={() => setCardsOpen(false)} />}
            {spyOpen && <SpyGame onClose={() => setSpyOpen(false)} />}
            {wardrobeOpen && <Wardrobe webgl={webglSupported} onClose={() => setWardrobeOpen(false)} />}
            {bulletinTab && <Bulletin initialTab={bulletinTab} onClose={() => setBulletinTab(null)} />}
            {shootingOpen && <ShootingGame onClose={() => setShootingOpen(false)} />}
          </Suspense>
          {guideOpen && <ShortcutGuide onClose={() => setGuideOpen(false)} />}
          {mapOpen && <MeadowMap onClose={() => setMapOpen(false)} />}
        </>
      )}

      {/* Welcome Toast & Chill Mode Restore Pill */}
      <WelcomeAndToast />
    </main>
  );
}
