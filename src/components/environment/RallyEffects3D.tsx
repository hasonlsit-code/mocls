import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RACE_ORIGIN, RACE_SCALE } from '../../config/raceTrack';
import { navigatorSmoothCar, raceFeedback, useRaceStore } from '../../stores/useRaceStore';
import { useUIStore } from '../../stores/useUIStore';
import { walkFrame } from '../../stores/useWalkStore';

const PARTICLE_COUNT = 54;
const STREAK_COUNT = 26;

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
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const mudColor = useMemo(() => new THREE.Color('#5a391e'), []);
  const dustColor = useMemo(() => new THREE.Color('#c7baa2'), []);
  const particles = useRef<Particle[]>(
    Array.from({ length: PARTICLE_COUNT }, () => ({
      x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale: 0.2, mud: false,
    }))
  );
  const cursor = useRef(0);

  const streakOffsets = useMemo(
    () =>
      Array.from({ length: STREAK_COUNT }, (_, i) => {
        const angle = (i / STREAK_COUNT) * Math.PI * 2 + (i % 3) * 0.14;
        const r = 2.6 + (i % 5) * 1.1;
        return { x: Math.cos(angle) * r, y: Math.sin(angle) * r * 0.55 + 1.5, phase: (i * 0.37) % 1 };
      }),
    []
  );

  useFrame(({ camera }, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    const raceState = useRaceStore.getState();
    const isNav = raceState.role === 'navigator';
    const local = walkFrame.pose;
    const feedback = !isNav ? raceFeedback() : undefined;

    const carX = isNav ? navigatorSmoothCar.x : local?.x ?? 0;
    const carZ = isNav ? navigatorSmoothCar.z : local?.z ?? 0;
    const carY = isNav ? navigatorSmoothCar.y : (local?.race ? (camera.position.y - 2.4) : 0);
    const yaw = isNav ? navigatorSmoothCar.yaw : local?.yaw ?? 0;
    const speed = isNav ? navigatorSmoothCar.speed : local?.ride?.kind === 'car' ? local.ride.speed : 0;
    const boosting = isNav ? navigatorSmoothCar.boosting : feedback?.boosting ?? false;
    const inMud = isNav ? navigatorSmoothCar.inMud : feedback?.inMud ?? false;
    const drifting = isNav ? Math.abs(navigatorSmoothCar.drift) > 0.16 : feedback?.drifting ?? false;
    const falling = isNav ? navigatorSmoothCar.falling : feedback?.falling ?? false;

    const baseY = isNav ? navigatorSmoothCar.y : Math.max(0, carY);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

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

    // 3D high-speed wind streaks flying past the camera
    const group = streakGroup.current;
    if (group) {
      const kmh = Math.abs(speed) * 3.6;
      group.visible = kmh > 115 || boosting;
      if (group.visible) {
        group.position.set(camera.position.x, camera.position.y, camera.position.z);
        group.rotation.y = yaw;
        const speedNorm = Math.min(1, (kmh - 115) / 140) + (boosting ? 0.35 : 0);
        group.children.forEach((child, idx) => {
          const s = streakOffsets[idx];
          const zProg = ((s.phase + performance.now() * 0.0022 * (1 + speedNorm)) % 1);
          child.position.set(s.x, s.y - 1.4, 24 - zProg * 36);
          child.scale.set(1, 1, 2.2 + speedNorm * 4.5);
        });
      }
    }
  });

  if (reducedMotion) return null;

  return (
    <group name="Rally 3D FX">
      <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]} frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.9} transparent opacity={0.78} />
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
            <boxGeometry args={[0.025, 0.025, 1.4]} />
            <meshBasicMaterial color={i % 3 === 0 ? '#ffd7a0' : '#d6fff7'} transparent opacity={0.45} />
          </mesh>
        ))}
      </group>
      {/* Low-lying drifting mist floating deep inside the chasms */}
      <mesh position={[RACE_ORIGIN.x, -8, RACE_ORIGIN.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[460 * RACE_SCALE, 360 * RACE_SCALE]} />
        <meshBasicMaterial color="#b9d0cf" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}
