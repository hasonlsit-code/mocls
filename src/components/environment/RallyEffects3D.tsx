import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { raceGround, RACE_ORIGIN, RACE_SCALE } from '../../config/raceTrack';
import { navigatorSmoothCar, raceFeedback, useRaceStore } from '../../stores/useRaceStore';
import { useUIStore } from '../../stores/useUIStore';
import { walkFrame } from '../../stores/useWalkStore';

const PARTICLE_COUNT = 54;
const STREAK_COUNT = 28;
const MIST_COUNT = 22;

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mud: boolean;
}

export function RallyEffects3D() {
  const reducedMotion = useUIStore((s) => s.reducedMotion);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const flameL = useRef<THREE.Mesh>(null);
  const flameR = useRef<THREE.Mesh>(null);
  const streakGroup = useRef<THREE.Group>(null);
  const mistGroup = useRef<THREE.Group>(null);
  const headLightRef = useRef<THREE.SpotLight>(null);
  const headTarget = useMemo(() => new THREE.Object3D(), []);
  const beamL = useRef<THREE.Mesh>(null);
  const beamR = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const mudColor = useMemo(() => new THREE.Color('#4a2d15'), []);
  const dustColor = useMemo(() => new THREE.Color('#9a9280'), []);
  const particles = useRef<Particle[]>(
    Array.from({ length: PARTICLE_COUNT }, () => ({
      x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale: 0.2, mud: false,
    }))
  );
  const cursor = useRef(0);

  useEffect(() => {
    const light = headLightRef.current;
    if (light) light.target = headTarget;
  }, [headTarget]);

  const streakOffsets = useMemo(
    () =>
      Array.from({ length: STREAK_COUNT }, (_, i) => {
        const angle = (i / STREAK_COUNT) * Math.PI * 2 + (i % 3) * 0.14;
        const r = 2.4 + (i % 5) * 0.95;
        return { x: Math.cos(angle) * r, y: Math.sin(angle) * r * 0.55 + 1.4, phase: (i * 0.37) % 1 };
      }),
    []
  );

  const mistOffsets = useMemo(
    () =>
      Array.from({ length: MIST_COUNT }, (_, i) => ({
        x: ((i % 7) - 3) * 4.2 + (i % 2) * 1.4,
        y: 0.6 + (i % 4) * 1.15,
        phase: (i * 0.41) % 1,
        scale: 3.4 + (i % 3) * 2.1,
      })),
    []
  );

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const raceState = useRaceStore.getState();
    const isNav = raceState.role === 'navigator';
    const local = walkFrame.pose;
    const feedback = !isNav ? raceFeedback() : undefined;

    const carX = isNav ? navigatorSmoothCar.x : local?.x ?? 0;
    const carZ = isNav ? navigatorSmoothCar.z : local?.z ?? 0;
    const carY = isNav ? navigatorSmoothCar.y : (local?.race ? raceGround(carX, carZ) + (feedback?.fallY ?? 0) : 0);
    const yaw = isNav ? navigatorSmoothCar.yaw : local?.yaw ?? 0;
    const speed = isNav ? navigatorSmoothCar.speed : local?.ride?.kind === 'car' ? local.ride.speed : 0;
    const boosting = isNav ? navigatorSmoothCar.boosting : feedback?.boosting ?? false;
    const inMud = isNav ? navigatorSmoothCar.inMud : feedback?.inMud ?? false;
    const drifting = isNav ? Math.abs(navigatorSmoothCar.drift) > 0.16 : feedback?.drifting ?? false;
    const falling = isNav ? navigatorSmoothCar.falling : feedback?.falling ?? false;

    const baseY = carY;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

    // Active rally headlights cutting straight through the misty forest!
    if (headLightRef.current) {
      const hx = carX + sin * 2.15;
      const hz = carZ + cos * 2.15;
      headLightRef.current.position.set(hx, baseY + 0.92, hz);
      headTarget.position.set(carX + sin * 46, baseY + 0.15, carZ + cos * 46);
      headTarget.updateMatrixWorld();
    }
    for (const [ref, side] of [[beamL.current, -0.62], [beamR.current, 0.62]] as const) {
      if (!ref) continue;
      const bx = carX + side * cos + sin * 10.2;
      const bz = carZ - side * sin + cos * 10.2;
      ref.position.set(bx, baseY + 0.65, bz);
      ref.rotation.order = 'YXZ';
      ref.rotation.y = yaw;
      ref.rotation.x = Math.PI / 2 + 0.04;
    }

    if (reducedMotion) return;

    // Emit rear-wheel mud/dust plumes
    const emitRate = Math.abs(speed) > 10 && !falling ? (inMud ? 3 : drifting ? 2 : 1) : 0;
    for (let e = 0; e < emitRate; e += 1) {
      const p = particles.current[cursor.current % PARTICLE_COUNT];
      cursor.current += 1;
      const side = (cursor.current % 2 === 0 ? 1 : -1) * 0.85;
      p.x = carX + side * cos - 2.0 * sin + (Math.random() - 0.5) * 0.3;
      p.z = carZ - side * sin - 2.0 * cos + (Math.random() - 0.5) * 0.3;
      p.y = baseY + 0.3 + Math.random() * 0.25;
      p.vx = -sin * speed * 0.18 + (Math.random() - 0.5) * 3.5;
      p.vz = -cos * speed * 0.18 + (Math.random() - 0.5) * 3.5;
      p.vy = (inMud ? 3.8 : 2.1) + Math.random() * 2.5;
      p.life = 0;
      p.maxLife = inMud ? 0.68 : 0.5;
      p.scale = inMud ? 0.42 + Math.random() * 0.3 : drifting ? 0.38 : 0.22;
      p.mud = inMud || (drifting && Math.random() < 0.35);
    }

    const inst = meshRef.current;
    if (inst) {
      for (let i = 0; i < PARTICLE_COUNT; i += 1) {
        const p = particles.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          dummy.position.set(0, -999, 0);
          dummy.scale.setScalar(0.001);
        } else {
          p.vy -= (p.mud ? 9.5 : 2.5) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const k = p.life / p.maxLife;
          dummy.position.set(p.x, p.y, p.z);
          dummy.scale.setScalar(p.scale * (1 + k * (p.mud ? 0.4 : 1.6)));
          inst.setColorAt(i, p.mud ? mudColor : dustColor);
        }
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }

    // Twin Nitro Exhaust Flames behind the car
    const flameLen = boosting ? 1.8 + Math.random() * 1.4 : 0;
    for (const [ref, side] of [[flameL.current, -0.36], [flameR.current, 0.36]] as const) {
      if (!ref) continue;
      ref.visible = boosting;
      if (!boosting) continue;
      const fx = carX + side * cos - 2.45 * sin;
      const fz = carZ - side * sin - 2.45 * cos;
      ref.position.set(fx, baseY + 0.42, fz);
      ref.rotation.set(-Math.PI / 2, yaw, 0);
      ref.scale.set(1, flameLen, 1);
    }

    // 3D high-speed wind & drizzle streaks flying toward windshield
    const group = streakGroup.current;
    if (group) {
      const kmh = Math.abs(speed) * 3.6;
      group.visible = kmh > 90 || boosting;
      if (group.visible) {
        group.position.set(camera.position.x, camera.position.y, camera.position.z);
        group.rotation.y = yaw;
        const speedNorm = Math.min(1, (kmh - 90) / 160) + (boosting ? 0.35 : 0);
        group.children.forEach((child, idx) => {
          const s = streakOffsets[idx];
          const zProg = (s.phase + performance.now() * 0.0026 * (1 + speedNorm)) % 1;
          child.position.set(s.x, s.y - 1.35, 22 - zProg * 28);
          child.scale.set(1, 1, 2.0 + speedNorm * 4.2);
        });
      }
    }

    // Swirling forest mist wisps rushing past car in the fog
    const mist = mistGroup.current;
    if (mist) {
      mist.position.set(carX, baseY, carZ);
      mist.rotation.y = yaw;
      const flow = performance.now() * (0.00018 + Math.min(0.0014, Math.abs(speed) * 0.000018));
      mist.children.forEach((child, idx) => {
        const m = mistOffsets[idx];
        const zp = (m.phase + flow) % 1;
        child.position.set(m.x, m.y, 46 - zp * 58);
      });
    }
  });

  return (
    <group name="Rally 3D FX">
      {/* Rally headlights slicing through dense mountain forest fog */}
      <primitive object={headTarget} />
      <spotLight
        ref={headLightRef}
        color="#fff0cc"
        intensity={180}
        distance={86}
        angle={0.48}
        penumbra={0.55}
        decay={1.25}
      />
      <mesh ref={beamL}>
        <coneGeometry args={[2.9, 17, 10, 1, true]} />
        <meshBasicMaterial color="#fff3cf" transparent opacity={0.07} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={beamR}>
        <coneGeometry args={[2.9, 17, 10, 1, true]} />
        <meshBasicMaterial color="#fff3cf" transparent opacity={0.07} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {!reducedMotion && (
        <>
          <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]} frustumCulled={false}>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial roughness={0.92} transparent opacity={0.82} />
          </instancedMesh>
          <mesh ref={flameL} visible={false}>
            <coneGeometry args={[0.16, 1, 7]} />
            <meshBasicMaterial color="#4deeff" toneMapped={false} transparent opacity={0.88} />
          </mesh>
          <mesh ref={flameR} visible={false}>
            <coneGeometry args={[0.16, 1, 7]} />
            <meshBasicMaterial color="#ffb84d" toneMapped={false} transparent opacity={0.88} />
          </mesh>
          <group ref={streakGroup} visible={false}>
            {streakOffsets.map((_, i) => (
              <mesh key={i}>
                <boxGeometry args={[0.022, 0.022, 1.3]} />
                <meshBasicMaterial color={i % 3 === 0 ? '#ffe3b3' : '#c8e5e0'} transparent opacity={0.38} />
              </mesh>
            ))}
          </group>
          <group ref={mistGroup}>
            {mistOffsets.map((m, i) => (
              <mesh key={i}>
                <planeGeometry args={[m.scale * 2.4, m.scale * 1.1]} />
                <meshBasicMaterial color="#7e9490" transparent opacity={0.11} depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
            ))}
          </group>
        </>
      )}

      {/* Low-lying drifting mist floating deep inside the chasms */}
      <mesh position={[RACE_ORIGIN.x, -10, RACE_ORIGIN.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[500 * RACE_SCALE, 400 * RACE_SCALE]} />
        <meshBasicMaterial color="#607572" transparent opacity={0.28} depthWrite={false} />
      </mesh>
    </group>
  );
}
