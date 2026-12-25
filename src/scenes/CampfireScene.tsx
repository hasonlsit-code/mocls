import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ALL_SEAT_TRANSFORMS } from '../config/constants';
import { composeEnvironment } from '../config/environments';
import { Campfire } from '../components/campfire/Campfire';
import { MemberSeat } from '../components/characters/MemberSeat';
import { WalkingMember } from '../components/characters/WalkingMember';
import { CabinBulletinBoard } from '../components/environment/CabinBulletinBoard';
import { ShootingRange } from '../components/environment/ShootingRange';
import { ClearingDetails } from '../components/environment/ClearingDetails';
import { CampfireLandmarks } from '../components/environment/CampfireLandmarks';
import { MapRoads } from '../components/environment/MapRoads';
import { RideLandmarks } from '../components/environment/MapRides';
import { RaceCourse, RaceEntrance } from '../components/environment/RaceCourse';
import { RallyEffects3D } from '../components/environment/RallyEffects3D';
import { useRaceStore } from '../stores/useRaceStore';
import { isLodgeExterior } from '../config/lodge';
import { LodgeBuilding } from '../components/environment/LodgeBuilding';
import { VillaDistrict } from '../components/environment/VillaDistrict';
import { Landscape } from '../components/environment/Landscape';
import { MeadowDetails } from '../components/environment/MeadowDetails';
import { MeadowWildlife } from '../components/environment/MeadowWildlife';
import { PondAndFalls } from '../components/environment/PondAndFalls';
import { SkyAndAtmosphere } from '../components/environment/SkyAndAtmosphere';
import { WoodenCabin } from '../components/environment/WoodenCabin';
import { CameraRig } from '../components/three/CameraRig';
import { PostProcessingEffects } from '../components/three/PostProcessingEffects';
import { useAuthStore } from '../stores/useAuthStore';
import { useCampfireStore } from '../stores/useCampfireStore';
import { useUIStore } from '../stores/useUIStore';
import { returnToSeat, selectCampfireMember, useWalkStore } from '../stores/useWalkStore';
import type { GraphicsQuality, Member } from '../types';
import type { BulletinTab } from '../types/bulletin';

function LocalWalker({ member, coDriverMember, quality, reducedMotion, firstPerson }: { member: Member; coDriverMember?: Member | null; quality: GraphicsQuality; reducedMotion: boolean; firstPerson: boolean }) {
  const pose = useWalkStore((state) => state.localPose);
  if (!pose || (pose.race && pose.raceRole === 'navigator')) return null;
  return <WalkingMember member={member} coDriverMember={coDriverMember} pose={pose} quality={quality} reducedMotion={reducedMotion} reaction={null} bubble={null} speaking={false} local firstPerson={firstPerson} onSelect={() => selectCampfireMember(member.id)} />;
}

function SceneContents({ onOpenBulletin, onOpenShooting }: { onOpenBulletin: (tab: BulletinTab) => void; onOpenShooting: () => void }) {
  const phase = useAuthStore((s) => s.phase);
  const currentMember = useAuthStore((s) => s.currentMember);
  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const walking = useWalkStore((s) => s.localPose !== null);
  const riding = useWalkStore((s) => Boolean(s.localPose?.ride));
  const lodgeFloor = useWalkStore((s) => s.localPose?.floor);
  const villaLocation = useWalkStore((s) => s.localPose?.villa);
  const raceId = useWalkStore((s) => s.localPose?.race);
  const walkView = useWalkStore((s) => s.view);
  const peerWalkers = useWalkStore((s) => s.peers);
  const firstPerson = phase === 'ready' && Boolean(currentMember) && (walking ? walkView === 'first' : cameraPreset === 'my_seat');
  const panoramic = !walking && phase === 'ready' && cameraPreset === 'panorama';
  const camera = useThree((state) => state.camera);
  const { width, height } = useThree((state) => state.size);
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || !width || !height) return;
    const aspect = width / height;
    const baseFov = firstPerson || (walking && walkView === 'wide') ? 58 : walking ? 51 : panoramic ? 49 : 44;
    const halfAngle = THREE.MathUtils.degToRad(baseFov / 2);
    const portraitFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfAngle) * 0.88 / aspect));
    const fov = THREE.MathUtils.clamp(portraitFov, baseFov, 68);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, [camera, width, height, firstPerson, walking, walkView, panoramic]);

  const seats = useAuthStore((s) => s.seats);
  const raceTeams = useRaceStore((s) => s.view?.room?.teams);
  const localCoDriver = useMemo(() => {
    if (!raceId || !currentMember || !raceTeams) return null;
    const team = raceTeams.find((t) => t.driverId === currentMember.id);
    return team?.navigatorId ? seats.find((m) => m.id === team.navigatorId) ?? null : null;
  }, [raceId, currentMember, raceTeams, seats]);

  const onlinePresence = useCampfireStore((s) => s.onlinePresence);
  const speechBubbles = useCampfireStore((s) => s.speechBubbles);
  const activeReactions = useCampfireStore((s) => s.activeReactions);
  const speakingUntil = useCampfireStore((s) => s.speakingUntil);
  const arrivalUntil = useCampfireStore((s) => s.arrivalUntil);
  const focusedMemberId = useCampfireStore((s) => s.focusedMemberId);
  const lastActiveSpeakerId = useCampfireStore((s) => s.lastActiveSpeakerId);

  const timeOfDay = useUIStore((s) => s.timeOfDay);
  const weather = useUIStore((s) => s.weather);
  const quality = useUIStore((s) => s.graphicsQuality);
  const reducedMotion = useUIStore((s) => s.reducedMotion);

  const preset = useMemo(() => composeEnvironment(timeOfDay, weather), [timeOfDay, weather]);
  const now = Date.now();

  const activeSpeakerSeatIndex =
    seats.find((s) => s.id === lastActiveSpeakerId)?.seat_index ?? null;

  const isAuthenticatedScene = phase === 'entering' || phase === 'ready';

  return (
    <>
      <color attach="background" args={[raceId ? '#3d4e4b' : preset.fogColor]} />
      <fogExp2 attach="fog" args={raceId ? ['#3d4e4b', 0.0105] : [preset.fogColor, preset.fogDensity]} />

      {/* Atmospheric Environmental Lighting */}
      <ambientLight color={raceId ? '#6b807a' : preset.ambientColor} intensity={raceId ? 0.48 : preset.ambientIntensity + (quality === 'high' ? 0.055 : 0)} />
      <hemisphereLight
        args={raceId ? ['#8fa8a2', '#283329', 0.78] : [preset.hemiSkyColor, preset.hemiGroundColor, preset.hemiIntensity]}
      />
      <directionalLight
        position={raceId ? [45, 72, -30] : preset.celestialPosition}
        color={raceId ? '#c9d9cc' : preset.directionalColor}
        intensity={raceId ? 1.15 : preset.directionalIntensity}
        castShadow={quality === 'high' && !raceId}
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-normalBias={0.027}
        shadow-bias={-0.00018}
        shadow-camera-near={5}
        shadow-camera-far={70}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />

      {raceId ? <><RaceCourse /><RallyEffects3D /></> : <>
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
      <PondAndFalls quality={quality} reducedMotion={reducedMotion} />

      {/* Wooden Cabin Landmark with "Bình Nguyên Bán Muối" Signboard */}
      <WoodenCabin quality={quality} reducedMotion={reducedMotion} snowDepth={preset.snowDepth} />
      <CabinBulletinBoard quality={quality} active={phase === 'ready'} onOpen={onOpenBulletin} />
      <ShootingRange quality={quality} active={phase === 'ready'} onOpen={onOpenShooting} />
      <ClearingDetails quality={quality} />
      <CampfireLandmarks preset={preset} quality={quality} reducedMotion={reducedMotion} />
      <MapRoads snow={preset.snowDepth > 0} night={preset.celestialType === 'moon'} />
      <RideLandmarks quality={quality} />
      <RaceEntrance />
      <LodgeBuilding floor={lodgeFloor} quality={quality} night={preset.celestialType === 'moon'} />
      <VillaDistrict quality={quality} night={preset.celestialType === 'moon'} occupied={villaLocation?.seat} />
      <MeadowDetails quality={quality} weather={preset.weather} />
      <MeadowWildlife quality={quality} weather={preset.weather} reducedMotion={reducedMotion} />

      {/* Living Central Campfire */}
      <Campfire
        quality={quality}
        reducedMotion={reducedMotion}
        intensityBoost={preset.campfireBoost}
        wind={preset.wind}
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
        const walkingPose = seatMember && isOnline && !isCurrentUser ? peerWalkers[seatMember.id]?.pose : null;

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
            canSit={walking && !riding && isCurrentUser}
            hideAvatarInView={(isCurrentUser && (firstPerson || walking)) || Boolean(walkingPose)}
            isOnline={isOnline}
            isFocused={Boolean(seatMember && focusedMemberId === seatMember.id)}
            showLabels={phase === 'ready' && lodgeFloor === undefined && !villaLocation}
            speechBubble={bubble}
            memberReactions={memberReactions}
            isSpeaking={isSpeaking}
            isArriving={isArriving}
            activeSpeakerSeatIndex={activeSpeakerSeatIndex}
            quality={quality}
            reducedMotion={reducedMotion}
            onSelectMember={(m) => {
              if (walking && !riding && isCurrentUser) returnToSeat();
              selectCampfireMember(m.id);
            }}
          />
        );
      })}
      </>}

      {walking && (walkView !== 'first' || riding) && currentMember && <LocalWalker key={raceId ?? 'meadow'} member={currentMember} coDriverMember={localCoDriver} quality={quality} reducedMotion={reducedMotion} firstPerson={walkView === 'first'} />}

      {isAuthenticatedScene && seats.map((member) => {
        const peer = peerWalkers[member.id];
        if (!peer || peer.pose.race !== raceId || !onlinePresence[member.id] || member.id === currentMember?.id) return null;
        // Hide standalone Navigator avatars during a race (they sit inside their team's car!).
        if (raceId && peer.pose.raceRole === 'navigator') return null;
        const peerCoDriver = raceId && raceTeams
          ? (() => {
              const team = raceTeams.find((t) => t.driverId === member.id);
              return team?.navigatorId ? seats.find((m) => m.id === team.navigatorId) ?? null : null;
            })()
          : null;
        // Rooms only show the people inside them; anyone outdoors, on a balcony or on the roof can be seen from everywhere.
        const { floor: peerFloor, villa: peerVilla, x: peerX, z: peerZ } = peer.pose;
        if (peerVilla && (peerVilla.seat !== villaLocation?.seat ||
          (peerVilla.level !== villaLocation.level && peerVilla.level !== 'stair' && villaLocation.level !== 'stair'))) return null;
        const outside = peerFloor === undefined || isLodgeExterior(peerX, peerZ, peerFloor);
        if (peerFloor !== lodgeFloor && !outside) return null;
        return (
          <WalkingMember
            key={`${member.id}-${raceId ?? 'meadow'}`}
            member={member}
            coDriverMember={peerCoDriver}
            hideCoDriver={Boolean(raceId && walkView === 'first' && peerCoDriver && peerCoDriver.id === currentMember?.id)}
            pose={peer.pose}
            reducedMotion={reducedMotion}
            quality={quality}
            reaction={activeReactions.filter((reaction) => reaction.memberId === member.id).at(-1) ?? null}
            bubble={speechBubbles[member.id] ?? null}
            speaking={(speakingUntil[member.id] ?? 0) > now}
            onSelect={() => selectCampfireMember(member.id)}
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

const RESOLUTION_LIMITS: Record<GraphicsQuality, [number, number]> = {
  low: [0.65, 0.95], medium: [0.75, 1.2], high: [0.85, 1.55],
};

function AdaptiveResolution({ quality, paused }: { quality: GraphicsQuality; paused: boolean }) {
  const setDpr = useThree((state) => state.setDpr);
  const [minimum, limit] = RESOLUTION_LIMITS[quality];
  const maximum = Math.max(minimum, Math.min(limit, window.devicePixelRatio || 1));
  const sample = useRef({ elapsed: 0, frames: 0, fastWindows: 0, dpr: maximum });
  useEffect(() => {
    sample.current = { elapsed: 0, frames: 0, fastWindows: 0, dpr: maximum };
    setDpr(maximum);
  }, [maximum, setDpr]);
  useEffect(() => {
    sample.current.elapsed = 0;
    sample.current.frames = 0;
    sample.current.fastWindows = 0;
  }, [paused]);

  useFrame((_, delta) => {
    if (paused || document.hidden || delta <= 0) return;
    const stats = sample.current;
    stats.elapsed += Math.min(delta, 0.25);
    stats.frames += 1;
    if (stats.elapsed < 1.8) return;
    const fps = stats.frames / stats.elapsed;
    stats.elapsed = 0;
    stats.frames = 0;
    stats.fastWindows = fps >= 55 ? stats.fastWindows + 1 : 0;
    const next = fps < 43 ? Math.max(minimum, stats.dpr - 0.12)
      : stats.fastWindows >= 3 ? Math.min(maximum, stats.dpr + 0.075) : stats.dpr;
    if (next !== stats.dpr) {
      setDpr(next);
      stats.dpr = next;
      stats.fastWindows = 0;
    }
  });
  return null;
}

export function CampfireScene({ paused = false, onOpenBulletin, onOpenShooting }: { paused?: boolean; onOpenBulletin: (tab: BulletinTab) => void; onOpenShooting: () => void }) {
  const quality = useUIStore((s) => s.graphicsQuality);
  const setFocusedMember = useCampfireStore((s) => s.setFocusedMember);

  const dpr = RESOLUTION_LIMITS[quality];

  return (
    <div className="fixed inset-0 w-full h-full select-none touch-none">
      <Canvas
        frameloop={paused ? 'demand' : 'always'}
        shadows={quality === 'high'}
        dpr={dpr}
        camera={{ fov: 44, near: 0.15, far: 180, position: [4.2, 6.2, 21.5] }}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onPointerMissed={() => {
          setFocusedMember(null);
        }}
      >
        <AdaptiveResolution quality={quality} paused={paused} />
        <Suspense fallback={null}>
          <SceneContents onOpenBulletin={onOpenBulletin} onOpenShooting={onOpenShooting} />
        </Suspense>
      </Canvas>
    </div>
  );
}
