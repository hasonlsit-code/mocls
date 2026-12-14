import { type RefObject, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getMemberActivity } from '../../config/statuses';
import { getAvatarStyle, OUTFITS } from '../../config/avatarStyles';
import { STANDING_GESTURES, type StandingGesture } from '../../config/standingGestures';
import { workoutPhase, type WorkoutPose } from '../../config/workout';
import { BICYCLE_PEDALS } from '../../config/mapRides';
import type { ActiveReaction, GraphicsQuality, Member } from '../../types';
import { LapActivityProp, SpoonProp, Tears } from './ActivityProps';
import { AvatarHair, AvatarHat, AvatarOutfitDetails, SleeveTrim } from './AvatarClothes';
import { AvatarBoot, AvatarLimb, Sweater } from './AvatarRig';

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
  running?: boolean;
  airborne?: boolean;
  gesture?: StandingGesture;
  driving?: boolean;
  pedalAngle?: RefObject<number>;
  reclining?: boolean;
  workout?: WorkoutPose;
}

function bicycleLeg(angle: number) {
  const thigh = 0.338;
  const shin = 0.304;
  const down = BICYCLE_PEDALS.riderY + 0.549 - (BICYCLE_PEDALS.y - Math.cos(angle) * BICYCLE_PEDALS.radius + 0.071);
  const forward = BICYCLE_PEDALS.z - Math.sin(angle) * BICYCLE_PEDALS.radius - 0.047 - (BICYCLE_PEDALS.riderZ + 0.008);
  const reach = Math.min(thigh + shin - 0.002, Math.hypot(down, forward));
  const hip = -Math.atan2(forward, down) - Math.acos((thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach));
  const knee = Math.PI - Math.acos((thigh * thigh + shin * shin - reach * reach) / (2 * thigh * shin));
  return { hip, knee };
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
  running = false,
  airborne = false,
  gesture,
  driving = false,
  pedalAngle,
  reclining = false,
  workout,
}: StylizedChibiCharacterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Bone>(null);
  const rightElbowRef = useRef<THREE.Bone>(null);
  const leftEyeRef = useRef<THREE.Group>(null);
  const rightEyeRef = useRef<THREE.Group>(null);
  const mouthRef = useRef<THREE.Mesh>(null);
  const saltMeshRef = useRef<THREE.InstancedMesh>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Bone>(null);
  const rightKneeRef = useRef<THREE.Bone>(null);
  const leftBootRef = useRef<THREE.Group>(null);
  const rightBootRef = useRef<THREE.Group>(null);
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
  const activity = standing || driving || pedalAngle ? 'chill' : getMemberActivity(member.status);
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

  useLayoutEffect(() => {
    if (standing) return;
    for (const upper of [leftLegRef, rightLegRef]) if (upper.current) upper.current.rotation.x = -1.35;
    for (const knee of [leftKneeRef, rightKneeRef]) if (knee.current) knee.current.rotation.x = 1.35;
  }, [standing]);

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
    const gait = standing && moving && !reducedMotion && !reclining;
    if (gait) stride.current += delta * (running ? 19.5 : 14.5);
    const swing = gait ? Math.sin(stride.current) * (running ? 0.72 : 0.52) : 0;
    const step = dancing ? Math.sin(beat) * 0.31 * gestureWeight : swing;
    const spread = dancing ? 0.12 * gestureWeight : 0;
    const legs = [
      { upper: leftLegRef.current, knee: leftKneeRef.current, boot: leftBootRef.current, step, spread: -spread, tuck: -0.44 },
      { upper: rightLegRef.current, knee: rightKneeRef.current, boot: rightBootRef.current, step: -step, spread, tuck: -0.17 },
    ];
    for (const [index, leg] of legs.entries()) {
      if (!leg.upper || !leg.knee || !leg.boot) continue;
      const pedal = pedalAngle ? bicycleLeg((pedalAngle.current ?? 0) + Math.PI * index) : null;
      const thighPitch = pedal?.hip ?? (!standing ? -1.35 : airborne ? leg.tuck : leg.step);
      const kneePitch = pedal?.knee ?? (!standing ? 1.35 : airborne ? 0.74 + leg.tuck * -0.32 : 0.045 + Math.max(-leg.step, 0) * 0.75);
      leg.upper.rotation.x = THREE.MathUtils.damp(leg.upper.rotation.x, thighPitch, 18, delta);
      leg.upper.rotation.z = THREE.MathUtils.damp(leg.upper.rotation.z, pedal ? (index === 0 ? -0.11 : 0.11) : leg.spread, 16, delta);
      leg.knee.rotation.x = THREE.MathUtils.damp(leg.knee.rotation.x, kneePitch, 19, delta);
      leg.boot.rotation.x = -(leg.upper.rotation.x + leg.knee.rotation.x) * (airborne ? 0.52 : 1);
      leg.boot.rotation.z = -leg.upper.rotation.z;
    }

    // 1. Subtle breathing & reaction body motion
    if (torsoRef.current) {
      const breath = Math.sin(t * 2.1) * 0.022 * motion;
      let bounceY = 0;
      let tiltZ = Math.sin(t * 0.85) * 0.02 * motion;
      let leanX = pedalAngle ? 0.17 : gait && running ? 0.2 : 0;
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
      torsoRef.current.position.y = (standing ? 0.762 : 0.572) + bounceY + stepRise;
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
      mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, talkOpen * 0.39, 0.35);
    }

    // 5. Expressive Arm Animations (idle warming hands, wave, clap, salt sprinkle)
    if (leftArmRef.current && rightArmRef.current) {
      let leftRotX = -0.58 + Math.sin(t * 1.6) * 0.04 * motion;
      let leftRotZ = 0.24;
      let rightRotX = -0.58 + Math.cos(t * 1.6) * 0.04 * motion;
      let rightRotZ = -0.24;
      let leftBend = -0.30;
      let rightBend = -0.30;

      if (standing) {
        leftRotX = -0.10 - swing * 0.85;
        rightRotX = -0.10 + swing * 0.85;
        leftRotZ = -0.13;
        rightRotZ = 0.13;
        leftBend = -0.16 - Math.max(swing, 0) * 0.45;
        rightBend = -0.16 - Math.max(-swing, 0) * 0.45;
      }

      if (activity === 'working') {
        leftRotX = -0.93 + Math.sin(t * 16) * 0.135 * motion;
        rightRotX = -0.92 + Math.sin(t * 17 + 1.8) * 0.135 * motion;
        leftRotZ = 0.39;
        rightRotZ = -0.39;
      } else if (activity === 'eating') {
        leftRotX = -1.33;
        leftRotZ = 0.37;
        leftBend = -0.24;
        rightRotX = -0.99 - 0.62 * bite;
        rightBend = -0.18 - 0.74 * bite;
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
        rightRotX = -1.93;
        rightRotZ = -0.45 + Math.sin(t * 11) * 0.34;
        rightBend = -0.56;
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

      const now = clock.getElapsedTime();
      if (workout === 'press') {
        // Lying on the bench: arms straight up at the top, elbows deep at the chest.
        const lift = reducedMotion ? 0.6 : workoutPhase.press(now);
        leftRotX = rightRotX = THREE.MathUtils.lerp(-1.05, -1.55, lift);
        leftBend = rightBend = THREE.MathUtils.lerp(-1.55, -0.08, lift);
        leftRotZ = -0.32;
        rightRotZ = 0.32;
      } else if (workout === 'punch') {
        const beat = workoutPhase.punch(now);
        const jab = reducedMotion ? 0 : Math.max(0, Math.sin(beat)) ** 3;
        const cross = reducedMotion ? 0 : Math.max(0, -Math.sin(beat)) ** 3;
        leftRotX = THREE.MathUtils.lerp(-1.15, -1.6, jab);
        leftBend = THREE.MathUtils.lerp(-1.85, -0.12, jab);
        rightRotX = THREE.MathUtils.lerp(-1.15, -1.6, cross);
        rightBend = THREE.MathUtils.lerp(-1.85, -0.12, cross);
        leftRotZ = 0.12;
        rightRotZ = -0.12;
      } else if (workout === 'draw') {
        rightRotX = -1.5 + Math.sin(now * 2.6) * 0.18 * motion;
        rightRotZ = -0.05 + Math.sin(now * 1.9) * 0.22 * motion;
        rightBend = -0.3;
        leftRotX = -0.15;
        leftRotZ = -0.12;
        leftBend = -0.2;
      } else if (reclining) {
        leftRotX = rightRotX = -0.06;
        leftRotZ = -0.12;
        rightRotZ = 0.12;
        leftBend = rightBend = -0.08;
      } else if (pedalAngle) {
        leftRotX = rightRotX = -1.24;
        leftRotZ = -0.10;
        rightRotZ = 0.10;
        leftBend = rightBend = -0.23;
      } else if (driving) {
        leftRotX = -1.02;
        rightRotX = -1.02;
        leftRotZ = 0.22;
        rightRotZ = -0.22;
        leftBend = rightBend = -0.34;
      } else if (airborne) {
        leftRotX = -1.32;
        rightRotX = -1.12;
        leftRotZ = -0.39;
        rightRotZ = 0.44;
        leftBend = rightBend = -0.61;
      } else if (gestureType === 'wave') {
        rightRotX = THREE.MathUtils.lerp(rightRotX, -1.82, gestureWeight);
        rightRotZ += (0.46 + Math.sin(beat * 1.55) * 0.18) * gestureWeight;
        rightBend -= (0.66 + Math.sin(beat * 1.55) * 0.24) * gestureWeight;
      } else if (dancing) {
        leftRotX -= (1.25 + Math.sin(beat) * 0.65) * gestureWeight;
        rightRotX -= (1.25 - Math.sin(beat) * 0.65) * gestureWeight;
        leftRotZ -= 0.72 * gestureWeight;
        rightRotZ += 0.72 * gestureWeight;
        leftBend -= (0.48 + Math.cos(beat) * 0.26) * gestureWeight;
        rightBend -= (0.48 - Math.cos(beat) * 0.26) * gestureWeight;
      } else if (gestureType === 'clap') {
        const close = (0.39 + Math.cos(beat * 1.4) * 0.31) * gestureWeight;
        leftRotX -= 1.12 * gestureWeight;
        rightRotX -= 1.12 * gestureWeight;
        leftRotZ += close;
        rightRotZ -= close;
        leftBend -= 0.47 * gestureWeight;
        rightBend -= 0.47 * gestureWeight;
      } else if (gestureType === 'bow') {
        leftRotX -= dip * 0.52;
        rightRotX -= dip * 0.52;
      }

      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, leftRotX, 0.22);
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, leftRotZ, 0.22);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, rightRotX, 0.22);
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, rightRotZ, 0.22);
      if (leftElbowRef.current) leftElbowRef.current.rotation.x = THREE.MathUtils.damp(leftElbowRef.current.rotation.x, leftBend, 15, delta);
      if (rightElbowRef.current) rightElbowRef.current.rotation.x = THREE.MathUtils.damp(rightElbowRef.current.rotation.x, rightBend, 15, delta);
    }

    // 6. Signature Salt Particles (🧂 Rắc muối)
    if (saltMeshRef.current) {
      const isSalting = activeReactionType === 'salt';
      saltMeshRef.current.visible = isSalting;
      if (!isSalting) return;
      for (let i = 0; i < saltCount; i += 1) {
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
      <mesh position={[0, standing ? 0.704 : 0.545, -0.022]} scale={[0.194, 0.123, 0.157]} castShadow={quality !== 'low'}>
        <sphereGeometry args={[1, quality === 'high' ? 24 : 14, 12]} />
        <meshStandardMaterial color={clothes.pants} roughness={0.86} />
      </mesh>

      <AvatarLimb kind="leg" at={[-0.104, standing ? 0.725 : 0.549, 0.008]} upper={leftLegRef} hinge={leftKneeRef} tip={leftBootRef} color={clothes.pants} quality={quality}>
        <AvatarBoot color={clothes.shoe} outfit={style.outfit} />
      </AvatarLimb>
      <AvatarLimb kind="leg" at={[0.104, standing ? 0.725 : 0.549, 0.008]} upper={rightLegRef} hinge={rightKneeRef} tip={rightBootRef} color={clothes.pants} quality={quality}>
        <AvatarBoot color={clothes.shoe} outfit={style.outfit} />
      </AvatarLimb>

      <group ref={torsoRef} position={[0, standing ? 0.762 : 0.572, 0]}>
        <group position={[0, 0.148, 0]}>
          <Sweater color={outfitColor} quality={quality} />
          <mesh position={[0, 0.298, 0.014]} scale={[0.102, 0.114, 0.1]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color={skinColor} roughness={0.67} />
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

          <AvatarLimb kind="arm" at={[-0.197, 0.207, 0.004]} upper={leftArmRef} hinge={leftElbowRef} color={sleeveColor} quality={quality}>
            <SleeveTrim outfit={style.outfit} />
            <mesh position={[0.002, -0.019, 0.002]} scale={[0.052, 0.064, 0.049]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={skinColor} roughness={0.69} />
            </mesh>
            {activity === 'eating' && <SpoonProp />}
          </AvatarLimb>

          <LapActivityProp activity={activity} />

          <AvatarLimb kind="arm" at={[0.197, 0.207, 0.004]} upper={rightArmRef} hinge={rightElbowRef} color={sleeveColor} quality={quality}>
            <SleeveTrim outfit={style.outfit} />
            <mesh position={[-0.002, -0.019, 0.002]} scale={[0.052, 0.064, 0.049]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={skinColor} roughness={0.69} />
            </mesh>
          </AvatarLimb>

          {/* Chibi Head & Simple Expressive Facial Features */}
          <group ref={headRef} position={[0, 0.5, 0.01]}>
            {/* Rounded Head */}
            <mesh castShadow={quality !== 'low'}>
              <sphereGeometry args={[0.235, quality === 'high' ? 32 : 20, quality === 'high' ? 24 : 15]} />
              <meshStandardMaterial color={skinColor} roughness={0.67} />
            </mesh>

            {/* Ears */}
            {[-0.22, 0.22].map((ex, idx) => (
              <mesh key={idx} position={[ex, -0.01, 0]}>
                <sphereGeometry args={[0.045, 8, 8]} />
                <meshStandardMaterial color={skinColor} roughness={0.78} />
              </mesh>
            ))}

            {[-1, 1].map((side) => <group key={side}>
              <mesh position={[side * 0.084, 0.058, 0.217]} rotation={[0, side * 0.11, side * 0.15]} scale={[0.035, 0.008, 0.014]}>
                <sphereGeometry args={[1, 10, 6]} />
                <meshStandardMaterial color={style.hairColor} roughness={0.91} />
              </mesh>
              <group ref={side < 0 ? leftEyeRef : rightEyeRef} position={[side * 0.082, 0.015, 0.217]}>
                <mesh scale={[0.024, 0.03, 0.015]}>
                  <sphereGeometry args={[1, 12, 9]} />
                  <meshStandardMaterial color="#26212b" roughness={0.34} />
                </mesh>
                <mesh position={[-0.007, 0.008, 0.014]}>
                  <sphereGeometry args={[0.0065, 7, 5]} />
                  <meshBasicMaterial color="#f8ede5" />
                </mesh>
              </group>
            </group>)}

            {/* Warm Rosy Cheeks */}
            {[-0.125, 0.125].map((cx, idx) => (
              <mesh key={idx} position={[cx, -0.035, 0.198]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshBasicMaterial color="#E59584" transparent opacity={0.62} />
              </mesh>
            ))}
            {isCrying && <Tears reducedMotion={reducedMotion} offset={seedOffset} />}

            {/* Gentle Mouth */}
            <mesh ref={mouthRef} position={[0, -0.067, 0.221]} scale={[1, 0.29, 0.32]}>
              <sphereGeometry args={[0.028, 12, 8]} />
              <meshStandardMaterial color="#65403c" roughness={0.85} />
            </mesh>

            <AvatarHair style={style.hair} color={style.hairColor} underHat={style.hat !== 'none' && style.hat !== 'headphones'} detailed={quality === 'high'} />
            <AvatarHat hat={style.hat} color={original ? scarfColor : clothes.base} trim={original ? outfitColor : clothes.trim} />
          </group>
        </group>
      </group>

      {/* Stylized Salt Particles (🧂 Rắc muối) */}
      <instancedMesh ref={saltMeshRef} args={[undefined, undefined, saltCount]} visible={false} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#FFFDF7" />
      </instancedMesh>
    </group>
  );
}
