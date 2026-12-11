import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { ALL_SEAT_TRANSFORMS } from '../config/constants';
import { ENVIRONMENT_PRESETS } from '../config/environments';
import { Campfire } from '../components/campfire/Campfire';
import { MemberSeat } from '../components/characters/MemberSeat';
import { Landscape } from '../components/environment/Landscape';
import { SkyAndAtmosphere } from '../components/environment/SkyAndAtmosphere';
import { WoodenCabin } from '../components/environment/WoodenCabin';
import { CameraRig } from '../components/three/CameraRig';
import { PostProcessingEffects } from '../components/three/PostProcessingEffects';
import { useAuthStore } from '../stores/useAuthStore';
import { useCampfireStore } from '../stores/useCampfireStore';
import { useUIStore } from '../stores/useUIStore';

function SceneContents() {
  const phase = useAuthStore((s) => s.phase);
  const currentMember = useAuthStore((s) => s.currentMember);
  const seats = useAuthStore((s) => s.seats);

  const onlinePresence = useCampfireStore((s) => s.onlinePresence);
  const speechBubbles = useCampfireStore((s) => s.speechBubbles);
  const activeReactions = useCampfireStore((s) => s.activeReactions);
  const speakingUntil = useCampfireStore((s) => s.speakingUntil);
  const arrivalUntil = useCampfireStore((s) => s.arrivalUntil);
  const focusedMemberId = useCampfireStore((s) => s.focusedMemberId);
  const lastActiveSpeakerId = useCampfireStore((s) => s.lastActiveSpeakerId);
  const setFocusedMember = useCampfireStore((s) => s.setFocusedMember);

  const environmentPresetId = useUIStore((s) => s.environmentPreset);
  const quality = useUIStore((s) => s.graphicsQuality);
  const reducedMotion = useUIStore((s) => s.reducedMotion);

  const preset = ENVIRONMENT_PRESETS[environmentPresetId] ?? ENVIRONMENT_PRESETS.starry_night;
  const now = Date.now();

  const activeSpeakerSeatIndex =
    seats.find((s) => s.id === lastActiveSpeakerId)?.seat_index ?? null;

  const isAuthenticatedScene = phase === 'entering' || phase === 'ready';

  return (
    <>
      <color attach="background" args={[preset.fogColor]} />
      <fogExp2 attach="fog" args={[preset.fogColor, preset.fogDensity]} />

      {/* Atmospheric Environmental Lighting */}
      <ambientLight color={preset.ambientColor} intensity={preset.ambientIntensity} />
      <hemisphereLight
        args={[preset.hemiSkyColor, preset.hemiGroundColor, preset.hemiIntensity]}
      />
      <directionalLight
        position={preset.celestialPosition}
        color={preset.directionalColor}
        intensity={preset.directionalIntensity}
        castShadow={quality === 'high'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={5}
        shadow-camera-far={70}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />

      {/* Sky, Stars, Moon/Sun, Clouds, Fireflies & Rain */}
      <SkyAndAtmosphere
        preset={preset}
        quality={quality}
        reducedMotion={reducedMotion}
      />

      {/* Meadow Terrain, Winding Path, Pine Forest, Rocks, Wildflowers & Horizon Mountains */}
      <Landscape
        preset={preset}
        quality={quality}
        reducedMotion={reducedMotion}
      />

      {/* Wooden Cabin Landmark with "Bình Nguyên Bán Muối" Signboard */}
      <WoodenCabin quality={quality} reducedMotion={reducedMotion} />

      {/* Living Central Campfire */}
      <Campfire
        quality={quality}
        reducedMotion={reducedMotion}
        intensityBoost={preset.campfireBoost}
      />

      {/* Seven Permanent Member Seats */}
      {ALL_SEAT_TRANSFORMS.map((seatTransform) => {
        const seatMember =
          isAuthenticatedScene
            ? seats.find((m) => m.seat_index === seatTransform.seatIndex) ?? null
            : null;

        const isCurrentUser = Boolean(
          seatMember && currentMember && seatMember.id === currentMember.id
        );
        // Current authenticated member is always rendered in their own seat immediately upon entering
        const isOnline = Boolean(
          seatMember && (onlinePresence[seatMember.id] || isCurrentUser)
        );

        const bubble = seatMember ? speechBubbles[seatMember.id] ?? null : null;
        const memberReactions = seatMember
          ? activeReactions.filter((r) => r.memberId === seatMember.id)
          : [];
        const isSpeaking = Boolean(
          seatMember && (speakingUntil[seatMember.id] ?? 0) > now
        );
        const isArriving = Boolean(
          seatMember && (arrivalUntil[seatMember.id] ?? 0) > now
        );

        return (
          <MemberSeat
            key={seatTransform.seatIndex}
            seatTransform={seatTransform}
            member={seatMember}
            isCurrentUser={isCurrentUser}
            isOnline={isOnline}
            isFocused={Boolean(seatMember && focusedMemberId === seatMember.id)}
            showLabels={phase === 'ready'}
            speechBubble={bubble}
            memberReactions={memberReactions}
            isSpeaking={isSpeaking}
            isArriving={isArriving}
            activeSpeakerSeatIndex={activeSpeakerSeatIndex}
            quality={quality}
            reducedMotion={reducedMotion}
            onSelectMember={(m) => {
              setFocusedMember(focusedMemberId === m.id ? null : m.id);
            }}
          />
        );
      })}

      {/* Cinematic Camera Rig & Orbit Controls */}
      <CameraRig />

      {/* Cozy Bloom & Vignette Postprocessing */}
      <PostProcessingEffects quality={quality} />
    </>
  );
}

export function CampfireScene() {
  const quality = useUIStore((s) => s.graphicsQuality);
  const setFocusedMember = useCampfireStore((s) => s.setFocusedMember);

  const dpr: [number, number] =
    quality === 'low' ? [0.75, 1] : quality === 'medium' ? [1, 1.35] : [1, 1.75];

  return (
    <div className="fixed inset-0 w-full h-full select-none">
      <Canvas
        shadows={quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 44, near: 0.15, far: 180, position: [4.2, 6.2, 21.5] }}
        gl={{
          antialias: quality !== 'low',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onPointerMissed={() => {
          setFocusedMember(null);
        }}
      >
        <Suspense fallback={null}>
          <SceneContents />
        </Suspense>
      </Canvas>
    </div>
  );
}
