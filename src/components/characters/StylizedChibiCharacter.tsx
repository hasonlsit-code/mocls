import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ActiveReaction, GraphicsQuality, Member } from '../../types';

interface StylizedChibiCharacterProps {
  member: Member;
  seatAngle: number;
  targetLookAngle: number | null;
  isSpeaking: boolean;
  isArriving: boolean;
  latestReaction: ActiveReaction | null;
  quality: GraphicsQuality;
  reducedMotion: boolean;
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

  const seedOffset = useMemo(() => member.seat_index * 1.73, [member.seat_index]);

  const outfitColor = member.avatar_color || '#879A82';
  const hairColor = member.avatar_config?.hairColor || '#231F20';
  const scarfColor = member.avatar_config?.scarfColor || '#EDE2CB';
  const accessory = member.avatar_config?.accessory || 'scarf';
  const skinColor = member.avatar_config?.skinColor || '#F2CEB3';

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

    // 1. Subtle breathing & reaction body motion
    if (torsoRef.current) {
      const breath = Math.sin(t * 2.1) * 0.022 * motion;
      let bounceY = 0;
      let tiltZ = Math.sin(t * 0.85) * 0.02 * motion;

      if (activeReactionType === 'laugh' && !reducedMotion) {
        bounceY = Math.abs(Math.sin(t * 14)) * 0.055;
      } else if (activeReactionType === 'fire' && !reducedMotion) {
        bounceY = Math.abs(Math.sin(t * 10)) * 0.04;
      } else if (activeReactionType === 'clown' && !reducedMotion) {
        tiltZ = Math.sin(t * 8) * 0.14;
      } else if (activeReactionType === 'heart' && !reducedMotion) {
        tiltZ = Math.sin(t * 4.5) * 0.08;
      }

      torsoRef.current.scale.set(1 - breath * 0.3, 1 + breath, 1 - breath * 0.3);
      torsoRef.current.position.y = 0.72 + bounceY;
      torsoRef.current.rotation.z = tiltZ;
    }

    // 2. Head movement: glance toward active speaker or warm campfire gaze
    if (headRef.current) {
      let desiredYaw = Math.sin(t * 0.55) * 0.09 * motion;
      let desiredPitch = 0.04 + Math.sin(t * 0.8) * 0.03 * motion;

      if (targetLookAngle !== null) {
        // Compute relative yaw toward the speaking friend (clamped to natural neck range)
        let diff = targetLookAngle - (seatAngle + Math.PI);
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        desiredYaw = THREE.MathUtils.clamp(diff * 0.42, -0.48, 0.48);
      }

      if (activeReactionType === 'sleepy') {
        desiredPitch = 0.28 + Math.sin(t * 2.2) * 0.08 * motion;
      } else if (activeReactionType === 'laugh' && !reducedMotion) {
        desiredPitch = -0.12 + Math.sin(t * 15) * 0.08;
      } else if (isSpeaking && !reducedMotion) {
        desiredPitch = Math.sin(t * 9) * 0.05;
      }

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
    }

    // 3. Natural blinking
    const blinkCycle = (t * 0.75) % 4.2;
    const isBlinking =
      activeReactionType === 'sleepy' ||
      (blinkCycle > 3.98 && blinkCycle < 4.13);
    const eyeScaleY = isBlinking ? 0.12 : activeReactionType === 'laugh' ? 0.35 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = THREE.MathUtils.lerp(leftEyeRef.current.scale.y, eyeScaleY, 0.45);
      rightEyeRef.current.scale.y = THREE.MathUtils.lerp(rightEyeRef.current.scale.y, eyeScaleY, 0.45);
    }

    // 4. Speaking mouth animation when sending chat messages
    if (mouthRef.current) {
      const talkOpen =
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
      <mesh position={[0, 0.53, -0.02]} castShadow={quality !== 'low'}>
        <boxGeometry args={[0.38, 0.16, 0.32]} />
        <meshStandardMaterial color="#2E3036" roughness={0.9} flatShading />
      </mesh>

      {/* Left & Right Sitting Thighs + Lower Legs + Boots */}
      {[-0.11, 0.11].map((lx, idx) => (
        <group key={idx} position={[lx, 0.51, 0.14]}>
          {/* Thigh extending forward on bench */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow={quality === 'high'}>
            <capsuleGeometry args={[0.072, 0.18, 4, 8]} />
            <meshStandardMaterial color="#2E3036" roughness={0.9} />
          </mesh>
          {/* Lower leg hanging down */}
          <mesh position={[0, -0.16, 0.13]}>
            <capsuleGeometry args={[0.064, 0.18, 4, 8]} />
            <meshStandardMaterial color="#2E3036" roughness={0.9} />
          </mesh>
          {/* Cozy Rounded Autumn Boot */}
          <mesh position={[0, -0.31, 0.17]}>
            <boxGeometry args={[0.13, 0.1, 0.19]} />
            <meshStandardMaterial color="#4B3425" roughness={0.88} flatShading />
          </mesh>
        </group>
      ))}

      {/* Upper Body & Cozy Autumn Outfit */}
      <group ref={torsoRef} position={[0, 0.72, 0]}>
        {/* Sweater Torso */}
        <mesh position={[0, 0.08, 0]} castShadow={quality !== 'low'} receiveShadow>
          <cylinderGeometry args={[0.17, 0.22, 0.42, 10]} />
          <meshStandardMaterial color={outfitColor} roughness={0.86} flatShading />
        </mesh>

        {/* Configurable Cozy Scarf / Collar / Hoodie Trim */}
        {(accessory === 'scarf' || accessory === 'hoodie') && (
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

        {accessory === 'collar' && (
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.165, 0.175, 0.07, 10]} />
            <meshStandardMaterial color={scarfColor} roughness={0.85} flatShading />
          </mesh>
        )}

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.22, 0.22, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[0.058, 0.18, 4, 8]} />
            <meshStandardMaterial color={outfitColor} roughness={0.86} />
          </mesh>
          {/* Little chibi hand */}
          <mesh position={[0, -0.26, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.78} />
          </mesh>
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.22, 0.22, 0]}>
          <mesh position={[0, -0.13, 0]}>
            <capsuleGeometry args={[0.058, 0.18, 4, 8]} />
            <meshStandardMaterial color={outfitColor} roughness={0.86} />
          </mesh>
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

          {/* Gentle Mouth */}
          <mesh ref={mouthRef} position={[0, -0.068, 0.22]}>
            <boxGeometry args={[0.048, 0.018, 0.018]} />
            <meshBasicMaterial color="#59352C" />
          </mesh>

          {/* Stylized Low-Poly Hair Cap */}
          <mesh position={[0, 0.06, -0.02]}>
            <sphereGeometry args={[0.246, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={hairColor} roughness={0.88} flatShading />
          </mesh>
          {/* Front Bangs Tufts */}
          <mesh position={[-0.07, 0.13, 0.19]} rotation={[0.25, 0, 0.25]}>
            <dodecahedronGeometry args={[0.078, 0]} />
            <meshStandardMaterial color={hairColor} roughness={0.88} flatShading />
          </mesh>
          <mesh position={[0.06, 0.14, 0.185]} rotation={[0.25, 0, -0.2]}>
            <dodecahedronGeometry args={[0.072, 0]} />
            <meshStandardMaterial color={hairColor} roughness={0.88} flatShading />
          </mesh>

          {/* Optional Cozy Knit Beanie */}
          {accessory === 'beanie' && (
            <group position={[0, 0.12, -0.02]} rotation={[-0.14, 0, 0]}>
              <mesh>
                <sphereGeometry args={[0.254, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
                <meshStandardMaterial color={scarfColor} roughness={0.9} flatShading />
              </mesh>
              <mesh position={[0, 0.25, 0]}>
                <dodecahedronGeometry args={[0.058, 0]} />
                <meshStandardMaterial color={scarfColor} roughness={0.9} flatShading />
              </mesh>
            </group>
          )}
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
