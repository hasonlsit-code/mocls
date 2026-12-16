import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types';
import { createSoftDiscTexture } from '../../utils/softDiscTexture';
import { MEADOW_WIND_DIRECTION, meadowGust } from '../../config/environments';

interface CampfireProps {
  quality: GraphicsQuality;
  reducedMotion: boolean;
  intensityBoost?: number;
  wind: number;
}

function flameGeometry(radius: number, height: number, seed: number, palette: [string, string, string]) {
  const profile = [
    [0, 0], [0.58, 0.035], [0.94, 0.16], [1, 0.29],
    [0.82, 0.47], [0.59, 0.64], [0.32, 0.81], [0.12, 0.93], [0, 1],
  ].map(([width, y]) => new THREE.Vector2(width * radius, (y - 0.5) * height));
  const geometry = new THREE.LatheGeometry(profile, 14);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const base = new THREE.Color(palette[0]);
  const center = new THREE.Color(palette[1]);
  const tip = new THREE.Color(palette[2]);
  const color = new THREE.Color();
  for (let index = 0; index < positions.count; index += 1) {
    const y = positions.getY(index);
    const progress = THREE.MathUtils.clamp(y / height + 0.5, 0, 1);
    const bend = radius * progress * progress;
    positions.setXYZ(
      index,
      positions.getX(index) + Math.sin(progress * 5 + seed) * bend * 0.68,
      y,
      positions.getZ(index) + Math.cos(progress * 4 + seed) * bend * 0.4
    );
    if (progress < 0.42) color.lerpColors(base, center, progress / 0.42);
    else color.lerpColors(center, tip, (progress - 0.42) / 0.58);
    color.toArray(colors, index * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

export function Campfire({
  quality,
  reducedMotion,
  intensityBoost = 1,
  wind,
}: CampfireProps) {
  const outerFlameRef = useRef<THREE.Mesh>(null);
  const midFlameRef = useRef<THREE.Mesh>(null);
  const coreFlameRef = useRef<THREE.Mesh>(null);
  const sideFlameARef = useRef<THREE.Mesh>(null);
  const sideFlameBRef = useRef<THREE.Mesh>(null);
  const mainLightRef = useRef<THREE.PointLight>(null);
  const bounceLightRef = useRef<THREE.PointLight>(null);
  const emberBedMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const flameShapes = useMemo(() => ({
    outer: flameGeometry(0.39, 1.26, 0.8, ['#f34912', '#ff8429', '#e84510']),
    mid: flameGeometry(0.295, 1.03, 2.6, ['#ff821e', '#ffc04a', '#ff7224']),
    core: flameGeometry(0.18, 0.66, 4.4, ['#ffad36', '#fff3bc', '#ffbd53']),
    left: flameGeometry(0.16, 0.71, 0.4, ['#ff6718', '#ffae38', '#f65515']),
    right: flameGeometry(0.15, 0.63, 3.1, ['#ed5616', '#ff9c35', '#ed4b11']),
  }), []);
  const emberSprite = useMemo(() => createSoftDiscTexture(32, 2), []);
  useEffect(() => () => {
    Object.values(flameShapes).forEach((geometry) => geometry.dispose());
    emberSprite.dispose();
  }, [flameShapes, emberSprite]);

  const sparksRef = useRef<THREE.Points>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);

  const sparkCount = quality === 'low' ? 18 : quality === 'medium' ? 32 : 48;
  const smokeCount = quality === 'low' ? 6 : 12;

  // Stone ring geometry positions
  const stones = useMemo(() => {
    const list: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rot: [number, number, number];
      color: string;
    }> = [];
    const count = 14;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const radius = 0.88 + ((i * 7) % 3) * 0.03;
      const sx = 0.2 + ((i * 3) % 4) * 0.025;
      const sy = 0.15 + ((i * 5) % 3) * 0.025;
      const sz = 0.19 + ((i * 2) % 3) * 0.02;
      list.push({
        pos: [Math.sin(a) * radius, sy * 0.55, Math.cos(a) * radius],
        scale: [sx, sy, sz],
        rot: [i * 0.4, a, i * 0.25],
        color: i % 2 === 0 ? '#6e655c' : '#59524b',
      });
    }
    return list;
  }, []);

  // Crossed firewood logs
  const logs = useMemo(
    () => [
      { pos: [0, 0.14, 0] as [number, number, number], rot: [0.18, 0.35, Math.PI * 0.46] as [number, number, number], len: 1.28 },
      { pos: [0, 0.16, 0] as [number, number, number], rot: [-0.15, 1.4, Math.PI * 0.45] as [number, number, number], len: 1.24 },
      { pos: [0.05, 0.2, -0.04] as [number, number, number], rot: [0.22, 2.45, Math.PI * 0.42] as [number, number, number], len: 1.18 },
      { pos: [-0.06, 0.22, 0.05] as [number, number, number], rot: [-0.24, -0.65, Math.PI * 0.38] as [number, number, number], len: 1.12 },
    ],
    []
  );

  // Rising sparks particle data
  const sparkData = useMemo(() => {
    const positions = new Float32Array(sparkCount * 3);
    const phases = new Float32Array(sparkCount);
    const speeds = new Float32Array(sparkCount);
    const radii = new Float32Array(sparkCount);

    for (let i = 0; i < sparkCount; i += 1) {
      phases[i] = Math.random();
      speeds[i] = 0.28 + Math.random() * 0.42;
      radii[i] = 0.08 + Math.random() * 0.38;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radii[i];
      positions[i * 3 + 1] = 0.3 + phases[i] * 2.8;
      positions[i * 3 + 2] = Math.sin(angle) * radii[i];
    }
    return { positions, phases, speeds, radii };
  }, [sparkCount]);

  // Subtle smoke puff seeds
  const smokeSeeds = useMemo(
    () =>
      Array.from({ length: smokeCount }, (_, idx) => ({
        offset: idx / smokeCount,
        speed: 0.14 + (idx % 4) * 0.025,
        driftX: ((idx % 3) - 1) * 0.28,
        driftZ: (((idx + 1) % 3) - 1) * 0.22,
      })),
    [smokeCount]
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const motionScale = reducedMotion ? 0.18 : 1;

    // Multi-frequency organic campfire flicker
    const flicker =
      (Math.sin(t * 7.3) * 0.09 +
        Math.sin(t * 13.1 + 1.2) * 0.05 +
        Math.cos(t * 19.7) * 0.03) *
      motionScale;

    const [windX, windZ] = MEADOW_WIND_DIRECTION;
    const breeze = wind * (0.55 + meadowGust(reducedMotion ? 0 : t, wind));
    const swayX = (Math.sin(t * 3.1) * 0.07 - windX * breeze * 0.052) * motionScale;
    const swayZ = (Math.cos(t * 2.6 + 0.8) * 0.06 + windZ * breeze * 0.052) * motionScale;

    if (outerFlameRef.current) {
      outerFlameRef.current.scale.set(1 - flicker * 0.35, 1 + flicker * 1.35, 1 - flicker * 0.35);
      outerFlameRef.current.rotation.z = swayX;
      outerFlameRef.current.rotation.x = swayZ;
    }

    if (midFlameRef.current) {
      const f2 = Math.sin(t * 9.4 + 0.7) * 0.11 * motionScale;
      midFlameRef.current.scale.set(1 - f2 * 0.3, 1 + f2 * 1.4, 1 - f2 * 0.3);
      midFlameRef.current.rotation.z = swayX * 0.78;
      midFlameRef.current.rotation.x = swayZ * 0.9;
    }

    if (coreFlameRef.current) {
      const f3 = Math.cos(t * 11.8) * 0.1 * motionScale;
      coreFlameRef.current.scale.set(1 + f3 * 0.2, 1 + f3 * 1.1, 1 + f3 * 0.2);
    }

    if (sideFlameARef.current) {
      const fa = Math.sin(t * 8.5 + 2.1) * 0.16 * motionScale;
      sideFlameARef.current.scale.y = 0.95 + fa;
      sideFlameARef.current.rotation.z = 0.22 + swayX;
    }

    if (sideFlameBRef.current) {
      const fb = Math.cos(t * 9.2 + 1.4) * 0.15 * motionScale;
      sideFlameBRef.current.scale.y = 0.92 + fb;
      sideFlameBRef.current.rotation.z = -0.2 + swayX;
    }

    if (mainLightRef.current) {
      mainLightRef.current.intensity = (32 + flicker * 42) * intensityBoost;
      mainLightRef.current.position.x = swayX * 0.45;
      mainLightRef.current.position.z = swayZ * 0.45;
    }

    if (bounceLightRef.current) {
      bounceLightRef.current.intensity = (11 + flicker * 14) * intensityBoost;
    }

    if (emberBedMatRef.current) {
      emberBedMatRef.current.emissiveIntensity = 1.4 + flicker * 2.2;
    }

    // Animate rising sparks
    if (sparksRef.current && !reducedMotion) {
      const posAttr = sparksRef.current.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < sparkCount; i += 1) {
        sparkData.phases[i] += delta * sparkData.speeds[i];
        if (sparkData.phases[i] > 1) {
          sparkData.phases[i] -= 1;
        }
        const p = sparkData.phases[i];
        const spiralAngle = t * 1.8 + i * 1.7 + p * 4.2;
        const r = sparkData.radii[i] * (0.4 + p * 1.35);
        const drift = p ** 1.6 * breeze * 1.05;
        arr[i * 3] = Math.cos(spiralAngle) * r + drift * windX;
        arr[i * 3 + 1] = 0.28 + p * 3.1;
        arr[i * 3 + 2] = Math.sin(spiralAngle) * r + drift * windZ;
      }
      posAttr.needsUpdate = true;
    }

    // Animate subtle rising smoke wisps
    if (smokeMeshRef.current) {
      const driftTime = reducedMotion ? 0 : t;
      for (let i = 0; i < smokeCount; i += 1) {
        const seed = smokeSeeds[i];
        const progress = reducedMotion
          ? seed.offset
          : (seed.offset + t * seed.speed) % 1;
        const y = 1.45 + progress * 3.2;
        const spread = 0.14 + progress * 0.55;
        const scale = (0.16 + progress * 0.42) * (1 - progress * 0.45);
        const drift = progress ** 1.5 * breeze * 1.7;
        dummy.position.set(
          Math.sin(driftTime * 0.7 + i) * spread + seed.driftX * progress + drift * windX,
          y,
          Math.cos(driftTime * 0.6 + i) * spread + seed.driftZ * progress + drift * windZ
        );
        dummy.scale.setScalar(Math.max(0.01, scale));
        dummy.rotation.set(driftTime * 0.2 + i, driftTime * 0.3, 0);
        dummy.updateMatrix();
        smokeMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      smokeMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Warm dynamic campfire point lights */}
      <pointLight
        ref={mainLightRef}
        position={[0, 1.35, 0]}
        color="#F6A34B"
        intensity={32}
        distance={18}
        decay={1.75}
        castShadow={quality !== 'low'}
        shadow-mapSize-width={quality === 'high' ? 1024 : 512}
        shadow-mapSize-height={quality === 'high' ? 1024 : 512}
        shadow-bias={-0.0015}
      />
      <pointLight
        ref={bounceLightRef}
        position={[0, 0.42, 0]}
        color="#FF7A2F"
        intensity={11}
        distance={7.5}
        decay={2}
      />

      {/* Charred earth & glowing ember bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <circleGeometry args={[0.92, 24]} />
        <meshStandardMaterial color="#231915" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <circleGeometry args={[0.56, 18]} />
        <meshStandardMaterial
          ref={emberBedMatRef}
          color="#5c1f0c"
          emissive="#ff5917"
          emissiveIntensity={1.5}
          roughness={0.85}
        />
      </mesh>

      {/* Glowing coal chunks */}
      {[
        [0.18, 0.08, 0.14],
        [-0.2, 0.07, 0.1],
        [0.05, 0.08, -0.22],
        [-0.12, 0.07, -0.15],
        [0.24, 0.06, -0.08],
      ].map(([cx, cy, cz], idx) => (
        <mesh key={idx} position={[cx, cy, cz]}>
          <dodecahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial
            color="#3b160e"
            emissive="#ff6b1a"
            emissiveIntensity={2.1}
            flatShading
          />
        </mesh>
      ))}

      {/* Circular stone boundary */}
      {stones.map((stone, idx) => (
        <mesh
          key={idx}
          position={stone.pos}
          rotation={stone.rot}
          scale={stone.scale}
          castShadow={quality === 'high'}
          receiveShadow
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={stone.color} roughness={0.92} flatShading />
        </mesh>
      ))}

      {/* Crossed firewood logs */}
      {logs.map((log, idx) => (
        <mesh
          key={idx}
          position={log.pos}
          rotation={log.rot}
          castShadow={quality !== 'low'}
          receiveShadow
        >
          <cylinderGeometry args={[0.085, 0.1, log.len, 7]} />
          <meshStandardMaterial color="#5c3d28" roughness={0.9} flatShading />
        </mesh>
      ))}

      {/* Multi-layered stylized animated flames */}
      <group position={[0, 0.27, 0]}>
        <mesh ref={outerFlameRef} position={[0, 0.52, 0]}>
          <primitive object={flameShapes.outer} attach="geometry" />
          <meshBasicMaterial vertexColors transparent opacity={0.52} depthWrite={false} />
        </mesh>

        <mesh ref={midFlameRef} position={[0.03, 0.45, 0.02]}>
          <primitive object={flameShapes.mid} attach="geometry" />
          <meshBasicMaterial vertexColors transparent opacity={0.67} depthWrite={false} />
        </mesh>

        <mesh ref={coreFlameRef} position={[0, 0.32, 0]}>
          <primitive object={flameShapes.core} attach="geometry" />
          <meshBasicMaterial vertexColors />
        </mesh>

        <mesh ref={sideFlameARef} position={[0.2, 0.32, 0.1]} rotation={[0.1, 0.3, 0.22]}>
          <primitive object={flameShapes.left} attach="geometry" />
          <meshBasicMaterial vertexColors transparent opacity={0.84} depthWrite={false} />
        </mesh>

        <mesh ref={sideFlameBRef} position={[-0.19, 0.3, -0.09]} rotation={[-0.12, -0.4, -0.2]}>
          <primitive object={flameShapes.right} attach="geometry" />
          <meshBasicMaterial vertexColors transparent opacity={0.83} depthWrite={false} />
        </mesh>
      </group>

      {/* Rising sparks & glowing embers */}
      <points ref={sparksRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={sparkCount}
            array={sparkData.positions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          color="#FFD27D"
          size={0.115}
          map={emberSprite}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Subtle warm rising smoke puffs */}
      <instancedMesh ref={smokeMeshRef} args={[undefined, undefined, smokeCount]}>
        <dodecahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial
          color="#9aa3ad"
          transparent
          opacity={0.13}
          roughness={1}
          depthWrite={false}
          flatShading
        />
      </instancedMesh>
    </group>
  );
}
