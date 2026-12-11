import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getMemberActivity } from '../../config/statuses';
import { getAvatarStyle, OUTFITS } from '../../config/avatarStyles';
import { STANDING_GESTURES, type StandingGesture } from '../../config/standingGestures';
import type { ActiveReaction, GraphicsQuality, Member } from '../../types';
import { LapActivityProp, SpoonProp, Tears } from './ActivityProps';
import { AvatarHair, AvatarHat, AvatarOutfitDetails, ShoeDetails, SleeveTrim } from './AvatarClothes';

interface StylizedChibiCharacterProps {
  member: Member;
  seatAngle: number;
  targetLookAngle: number | null;
  isSpeaking: boolean;
  isArriving: boolean;
  latestReaction: ActiveReaction | null;
  quality: GraphicsQuality;
  reducedMotion: boolean;
  standing?: boolean;
  moving?: boolean;
  airborne?: boolean;
  gesture?: StandingGesture;
}

export function StylizedChibiCharacter({
  member,
  seatAngle,
  targetLookAngle,
  isSpeaking,
  isArriving,
  latestReaction,
  quality,
  reducedMotion,
  standing = false,
  moving = false,
  airborne = false,
  gesture,
}: StylizedChibiCharacterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const saltMeshRef = useRef<THREE.InstancedMesh>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const stride = useRef(0);
  const gestureStart = useRef({ id: 0, time: 0 });

  const seedOffset = useMemo(() => member.seat_index * 1.73, [member.seat_index]);

  const style = getAvatarStyle(member.avatar_config);
  const clothes = OUTFITS[style.outfit];
  const original = style.outfit === 'original';
  const outfitColor = original ? member.avatar_color || clothes.base : clothes.base;
  const sleeveColor = original ? outfitColor : clothes.sleeve;
  const scarfColor = member.avatar_config?.scarfColor || '#EDE2CB';
  const accessory = member.avatar_config?.accessory || 'scarf';
  const skinColor = member.avatar_config?.skinColor || '#F2CEB3';
  const activity = standing ? 'chill' : getMemberActivity(member.status);
  const isCrying = activity === 'sad' || activity === 'heartbroken';

  // Stylized salt crystal particles for the signature 🧂 "Rắc muối" reaction
  const saltCount = 24;
  const saltSeeds = useMemo(
    () =>
      Array.from({ length: saltCount }, (_, i) => ({
        angle: (i / saltCount) * Math.PI * 2 + (i % 3) * 0.4,
        radius: 0.22 + (i % 5) * 0.08,
        speed: 0.9 + (i % 4) * 0.28,
        offset: (i / saltCount) * 0.85,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const arrivalScaleRef = useRef(isArriving && !reducedMotion ? 0.2 : 1);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime() + seedOffset;
    const motion = reducedMotion ? 0.15 : 1;
    const bite = reducedMotion ? 0.48 : THREE.MathUtils.smoothstep((Math.cos(t * 2.65) + 1) * 0.5, 0.33, 0.92);

    // Smooth spring-in arrival animation
    const targetScale = 1;
    arrivalScaleRef.current = THREE.MathUtils.lerp(
      arrivalScaleRef.current,
      targetScale,
      Math.min(1, delta * 6.5)
    );
    if (rootRef.current) {
      rootRef.current.scale.setScalar(arrivalScaleRef.current);
    }

    const activeReactionType = latestReaction?.reactionType ?? null;
    if (gesture && gestureStart.current.id !== gesture.id) {
      gestureStart.current = { id: gesture.id, time: t };
    }
    const elapsed = t - gestureStart.current.time;
    const phase = gesture ? elapsed * 1000 / STANDING_GESTURES[gesture.type].duration : 1;
    const gestureType = phase < 1 ? gesture?.type : undefined;
    const gestureWeight = Math.max(0, Math.min(phase * 8, (1 - phase) * 7, 1)) * (reducedMotion ? 0.6 : 1);
    const beat = (reducedMotion ? 0.17 : elapsed) * 11;
    const dip = Math.sin(Math.PI * (reducedMotion ? 0.5 : phase)) * gestureWeight;
    const dancing = gestureType === 'dance';
    const gait = standing && moving && !reducedMotion;
    if (gait) stride.current += delta * 12.5;
    const swing = gait ? Math.sin(stride.current) * 0.52 : 0;
    if (leftLegRef.current && rightLegRef.current) {
      const step = dancing ? Math.sin(beat) * 0.31 * gestureWeight : swing;
      const spread = dancing ? 0.13 * gestureWeight : 0;
      leftLegRef.current.rotation.x = THREE.MathUtils.damp(leftLegRef.current.rotation.x, airborne ? -0.37 : step, 16, delta);
      rightLegRef.current.rotation.x = THREE.MathUtils.damp(rightLegRef.current.rotation.x, airborne ? 0.22 : -step, 16, delta);
      leftLegRef.current.rotation.z = THREE.MathUtils.damp(leftLegRef.current.rotation.z, -spread, 16, delta);
      rightLegRef.current.rotation.z = THREE.MathUtils.damp(rightLegRef.current.rotation.z, spread, 16, delta);
    }

    // 1. Subtle breathing & reaction body motion
    if (torsoRef.current) {
      const breath = Math.sin(t * 2.1) * 0.022 * motion;
      let bounceY = 0;
      let tiltZ = Math.sin(t * 0.85) * 0.02 * motion;
      let leanX = 0;
      if (activity === 'working') leanX = 0.16;
      if (activity === 'listening') leanX = 0.13;
      if (activity === 'sleepy') tiltZ = -0.21;
      if (isCrying) {
        leanX = 0.18;
        bounceY = Math.abs(Math.sin(t * 4.5)) * 0.019 * motion;
      }

      if (activeReactionType === 'laugh' && !reducedMotion) {
        bounceY = Math.abs(Math.sin(t * 14)) * 0.055;
      } else if (activeReactionType === 'fire' && !reducedMotion) {
        bounceY = Math.abs(Math.sin(t * 10)) * 0.04;
      } else if (activeReactionType === 'clown' && !reducedMotion) {
        tiltZ = Math.sin(t * 8) * 0.14;
      } else if (activeReactionType === 'heart' && !reducedMotion) {
        tiltZ = Math.sin(t * 4.5) * 0.08;
      }

      if (gestureType === 'bow') {
        leanX = dip * 0.84;
        bounceY = -dip * 0.085;
      } else if (dancing) {
        tiltZ = Math.sin(beat) * 0.24 * gestureWeight;
        bounceY = Math.abs(Math.sin(beat)) * 0.085 * gestureWeight;
      }

      torsoRef.current.scale.set(1 - breath * 0.3, 1 + breath, 1 - breath * 0.3);
      const stepRise = gait ? Math.abs(swing) * 0.055 : 0;
      torsoRef.current.position.y = (standing ? 0.91 : 0.72) + bounceY + stepRise;
      torsoRef.current.rotation.x = THREE.MathUtils.damp(torsoRef.current.rotation.x, leanX, 7, delta);
      torsoRef.current.rotation.z = THREE.MathUtils.damp(torsoRef.current.rotation.z, tiltZ, 7, delta);
    }

    // 2. Head movement: glance toward active speaker or warm campfire gaze
    if (headRef.current) {
      let desiredYaw = Math.sin(t * 0.55) * 0.09 * motion;
      let desiredPitch = 0.04 + Math.sin(t * 0.8) * 0.03 * motion;
      let desiredRoll = 0;

      if (targetLookAngle !== null) {
        // Compute relative yaw toward the speaking friend (clamped to natural neck range)
        let diff = targetLookAngle - (seatAngle + Math.PI);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        desiredYaw = THREE.MathUtils.clamp(diff * 0.42, -0.48, 0.48);
      }

      if (activity === 'working') {
        desiredYaw = 0;
        desiredPitch = 0.31;
      } else if (activity === 'eating') {
        desiredYaw = -0.095;
        desiredPitch = 0.33 - bite * 0.23;
      } else if (isCrying) {
        desiredPitch = 0.36;
        desiredRoll = activity === 'heartbroken' ? -0.12 : 0.095;
      } else if (activity === 'listening') {
        desiredRoll = -0.21;
        desiredPitch = -0.045;
      } else if (activity === 'sleepy' || activeReactionType === 'sleepy') {
        desiredPitch = 0.28 + Math.sin(t * 2.2) * 0.08 * motion;
        desiredRoll = -0.31;
      } else if (activeReactionType === 'laugh' && !reducedMotion) {
        desiredPitch = -0.12 + Math.sin(t * 15) * 0.08;
      } else if (isSpeaking && !reducedMotion) {
        desiredPitch = Math.sin(t * 9) * 0.05;
      }
      if (gestureType === 'bow') desiredPitch += dip * 0.18;

      headRef.current.rotation.y = THREE.MathUtils.lerp(
        headRef.current.rotation.y,
        desiredYaw,
        Math.min(1, delta * 4.5)
      );
      headRef.current.rotation.x = THREE.MathUtils.lerp(
        headRef.current.rotation.x,
        desiredPitch,
        Math.min(1, delta * 5)
      );
      headRef.current.rotation.z = THREE.MathUtils.damp(headRef.current.rotation.z, desiredRoll, 6, delta);
    }

    // 3. Natural blinking
    const blinkCycle = (t * 0.75) % 4.2;
    const isBlinking =
      activity === 'sleepy' || activity === 'sad' || activeReactionType === 'sleepy' ||
      (blinkCycle > 3.98 && blinkCycle < 4.13);
    const eyeScaleY = isBlinking ? 0.12 : activeReactionType === 'laugh' ? 0.35 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, eyeScaleY, 0.45);
      rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, eyeScaleY, 0.45);
    }

    // 4. Speaking mouth animation when sending chat messages
    if (mouthRef.current) {
      const talkOpen = activity === 'eating'
        ? 0.75 + bite * 1.23
        : isCrying
          ? 0.8 + Math.abs(Math.sin(t * 5.5)) * 0.38 * motion
          :
        isSpeaking && !reducedMotion
          ? 0.9 + Math.abs(Math.sin(t * 16)) * 1.6
          : activeReactionType === 'laugh'
            ? 1.9
            : 0.75;
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, talkOpen, 0.35);
    }

    // 5. Expressive Arm Animations (idle warming hands, wave, clap, salt sprinkle)
    if (leftArmRef.current && rightArmRef.current) {
      let leftRotX = -0.58 + Math.sin(t * 1.6) * 0.04 * motion;
      let leftRotZ = 0.24;
      let rightRotX = -0.58 + Math.cos(t * 1.6) * 0.04 * motion;
      let rightRotZ = -0.24;

      if (standing) {
        leftRotX = -0.10 - swing * 0.85;
        rightRotX = -0.10 + swing * 0.85;
        leftRotZ = 0.12;
        rightRotZ = -0.12;
      }

      if (activity === 'working') {
        leftRotX = -1.15 + Math.sin(t * 16) * 0.135 * motion;
        rightRotX = -1.12 + Math.sin(t * 17 + 1.8) * 0.135 * motion;
        leftRotZ = 0.39;
        rightRotZ = -0.39;
      } else if (activity === 'eating') {
        leftRotX = -1.33;
        leftRotZ = 0.37;
        rightRotX = -1.10 - 1.22 * bite;
        rightRotZ = -0.49;
      } else if (activity === 'listening') {
        rightRotX = -2.48;
        rightRotZ = -0.16;
      } else if (isCrying) {
        leftRotX = -1.22;
        leftRotZ = 0.42;
        rightRotX = -1.5 - (0.42 + Math.sin(t * 2.8) * 0.4) * motion;
        rightRotZ = -0.45;
      } else if (activity === 'sleepy') {
        leftRotX = -0.94;
        leftRotZ = 0.38;
        rightRotX = -1.06;
        rightRotZ = -0.38;
      }

      if ((activeReactionType === 'wave' || isArriving) && !reducedMotion) {
        rightRotX = -2.35;
        rightRotZ = -0.45 + Math.sin(t * 11) * 0.34;
      } else if (activeReactionType === 'fire' && !reducedMotion) {
        // Clapping hands
        const clap = Math.abs(Math.sin(t * 13)) * 0.36;
        leftRotX = -1.05;
        rightRotX = -1.05;
        leftRotZ = -0.1 + clap;
        rightRotZ = 0.1 - clap;
      } else if (activeReactionType === 'salt' && !reducedMotion) {
        // Signature salt-bae sprinkling gesture!
        rightRotX = -1.65 + Math.sin(t * 14) * 0.12;
        rightRotZ = -0.18 + Math.cos(t * 14) * 0.16;
      } else if (activeReactionType === 'heart' && !reducedMotion) {
        leftRotX = -1.35;
        rightRotX = -1.35;
        leftRotZ = -0.18;
        rightRotZ = 0.18;
      }

      if (airborne) {
        leftRotX = -1.32;
        rightRotX = -1.12;
        leftRotZ = -0.39;
        rightRotZ = 0.44;
      } else if (gestureType === 'wave') {
        rightRotX = THREE.MathUtils.lerp(rightRotX, -2.65, gestureWeight);
        rightRotZ += (0.46 + Math.sin(beat * 1.55) * 0.28) * gestureWeight;
      } else if (dancing) {
        leftRotX -= (1.25 + Math.sin(beat) * 0.65) * gestureWeight;
        rightRotX -= (1.25 - Math.sin(beat) * 0.65) * gestureWeight;
        leftRotZ -= 0.72 * gestureWeight;
        rightRotZ += 0.72 * gestureWeight;
      } else if (gestureType === 'clap') {
        const close = (0.39 + Math.cos(beat * 1.4) * 0.31) * gestureWeight;
        leftRotX -= 1.4 * gestureWeight;
        rightRotX -= 1.4 * gestureWeight;
        leftRotZ += close;
        rightRotZ -= close;
      } else if (gestureType === 'bow') {
        leftRotX -= dip * 0.52;
        rightRotX -= dip * 0.52;
      }

      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, leftRotX, 0.22);
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, leftRotZ, 0.22);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, rightRotX, 0.22);
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, rightRotZ, 0.22);
    }

    // 6. Signature Salt Particles (🧂 Rắc muối)
    if (saltMeshRef.current) {
      const isSalting = activeReactionType === 'salt';
      for (let i = 0; i < saltCount; i += 1) {
        if (!isSalting) {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          saltMeshRef.current.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const s = saltSeeds[i];
        const p = reducedMotion ? s.offset : (s.offset + t * s.speed) % 1;
        const a = s.angle + t * 1.8;
        const r = s.radius * (0.45 + p * 0.9);
        dummy.position.set(
          Math.cos(a) * r,
          1.48 - p * 1.15,
          Math.sin(a) * r + 0.16
        );
        const crystalScale = (1 - p * 0.5) * 0.036;
        dummy.scale.setScalar(Math.max(0.005, crystalScale));
        dummy.rotation.set(t * 3 + i, t * 2, i);
        dummy.updateMatrix();
        saltMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      saltMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={rootRef}>
      {/* Sitting Hips & Cozy Autumn Trousers */}
      <mesh position={[0, standing ? 0.70 : 0.53, -0.02]} castShadow={quality !== 'low'}>
        <boxGeometry args={[0.38, 0.16, 0.32]} />
        <meshStandardMaterial color={clothes.pants} roughness={0.9} flatShading />
      </mesh>

      {/* Left & Right Sitting Thighs + Lower Legs + Boots */}
      {standing ? [leftLegRef, rightLegRef].map((leg, idx) => (
        <group key={idx} ref={leg} position={[idx === 0 ? -0.105 : 0.105, 0.70, 0]}>
          <mesh position={[0, -0.31, 0]} castShadow={quality === 'high'}>
            <capsuleGeometry args={[0.074, 0.49, 4, 8]} />
            <meshStandardMaterial color={clothes.pants} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.645, 0.035]}>
            <boxGeometry args={[0.15, 0.11, 0.23]} />
            <meshStandardMaterial color={clothes.shoe} roughness={0.88} flatShading />
          </mesh>
          <ShoeDetails outfit={style.outfit} at={[0, -0.645, 0.035]} />
        </group>
      )) : [-0.11, 0.11].map((lx, idx) => (
        <group key={idx} position={[lx, 0.51, 0.14]}>
          {/* Thigh extending forward on bench */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={quality === 'high'}>
            <capsuleGeometry args={[0.072, 0.18, 4, 8]} />
            <meshStandardMaterial color={clothes.pants} roughness={0.9} />
          </mesh>
          {/* Lower leg hanging down */}
          <mesh position={[0, -0.16, 0.13]}>
            <capsuleGeometry args={[0.064, 0.18, 4, 8]} />
            <meshStandardMaterial color={clothes.pants} roughness={0.9} />
          </mesh>
          {/* Cozy Rounded Autumn Boot */}
          <mesh position={[0, -0.31, 0.17]}>
            <boxGeometry args={[0.13, 0.1, 0.19]} />
            <meshStandardMaterial color={clothes.shoe} roughness={0.88} flatShading />
          </mesh>
          <ShoeDetails outfit={style.outfit} at={[0, -0.31, 0.17]} />
        </group>
      ))}

      {/* Upper Body & Cozy Autumn Outfit */}
      <group ref={torsoRef} position={[0, standing ? 0.91 : 0.72, 0]}>
        {/* Sweater Torso */}
        <mesh position={[0, 0.08, 0]} castShadow={quality !== 'low'} receiveShadow>
          <cylinderGeometry args={[original ? 0.17 : 0.185, original ? 0.22 : 0.225, 0.42, 10]} />
          <meshStandardMaterial color={outfitColor} roughness={0.86} flatShading />
        </mesh>

        {/* Configurable Cozy Scarf / Collar / Hoodie Trim */}
        <AvatarOutfitDetails outfit={style.outfit} standing={standing} />
        {original && (accessory === 'scarf' || accessory === 'hoodie') && (
          <group position={[0, 0.28, 0.01]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.155, 0.052, 7, 14]} />
              <meshStandardMaterial color={scarfColor} roughness={0.85} flatShading />
            </mesh>
            {accessory === 'scarf' && (
              <mesh position={[0.08, -0.11, 0.15]} rotation={[0.12, 0, -0.1]}>
                <boxGeometry args={[0.075, 0.2, 0.04]} />
                <meshStandardMaterial color={scarfColor} roughness={0.85} flatShading />
              </mesh>
            )}
          </group>
        )}

        {original && accessory === 'collar' && (
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.165, 0.175, 0.07, 10]} />
            <meshStandardMaterial color={scarfColor} roughness={0.85} flatShading />
          </mesh>
        )}

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.22, 0.22, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[original ? 0.058 : 0.067, 0.18, 4, 8]} />
            <meshStandardMaterial color={sleeveColor} roughness={0.86} />
          </mesh>
          <SleeveTrim outfit={style.outfit} />
          {/* Little chibi hand */}
          <mesh position={[0, -0.26, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.78} />
          </mesh>
          {activity === 'eating' && <SpoonProp />}
        </group>

        <LapActivityProp activity={activity} />

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.22, 0.22, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[original ? 0.058 : 0.067, 0.18, 4, 8]} />
            <meshStandardMaterial color={sleeveColor} roughness={0.86} />
          </mesh>
          <SleeveTrim outfit={style.outfit} />
          <mesh position={[0, -0.26, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.78} />
          </mesh>
        </group>

        {/* Chibi Head & Simple Expressive Facial Features */}
        <group ref={headRef} position={[0, 0.5, 0.01]}>
          {/* Rounded Head */}
          <mesh castShadow={quality !== 'low'}>
            <sphereGeometry args={[0.235, 16, 14]} />
            <meshStandardMaterial color={skinColor} roughness={0.76} />
          </mesh>

          {/* Ears */}
          {[-0.22, 0.22].map((ex, idx) => (
            <mesh key={idx} position={[ex, -0.01, 0]}>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshStandardMaterial color={skinColor} roughness={0.78} />
            </mesh>
          ))}

          {/* Eyes */}
          <mesh ref={leftEyeRef} position={[-0.082, 0.015, 0.215]}>
            <sphereGeometry args={[0.026, 8, 8]} />
            <meshBasicMaterial color="#1D1918" />
          </mesh>
          <mesh ref={rightEyeRef} position={[0.082, 0.015, 0.215]}>
            <sphereGeometry args={[0.026, 8, 8]} />
            <meshBasicMaterial color="#1D1918" />
          </mesh>

          {/* Warm Rosy Cheeks */}
          {[-0.125, 0.125].map((cx, idx) => (
            <mesh key={idx} position={[cx, -0.035, 0.198]}>
              <sphereGeometry args={[0.03, 8, 8]} />
              <meshBasicMaterial color="#E59584" transparent opacity={0.62} />
            </mesh>
          ))}
          {isCrying && <Tears reducedMotion={reducedMotion} offset={seedOffset} />}

          {/* Gentle Mouth */}
          <mesh ref={mouthRef} position={[0, -0.068, 0.22]}>
            <boxGeometry args={[0.048, 0.018, 0.018]} />
            <meshBasicMaterial color="#59352C" />
          </mesh>

          <AvatarHair style={style.hair} color={style.hairColor} underHat={style.hat !== 'none' && style.hat !== 'headphones'} />
          <AvatarHat hat={style.hat} color={original ? scarfColor : clothes.base} trim={original ? outfitColor : clothes.trim} />
        </group>
      </group>

      {/* Stylized Salt Particles (🧂 Rắc muối) */}
      <instancedMesh ref={saltMeshRef} args={[undefined, undefined, saltCount]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#FFFDF7" />
      </instancedMesh>
    </group>
  );
}
