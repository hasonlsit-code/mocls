import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LODGE, lodgeFurniture } from '../../config/lodge';
import { BICYCLE_PEDALS } from '../../config/mapRides';
import { workoutPhase } from '../../config/workout';
import { useWalkStore } from '../../stores/useWalkStore';

function useOccupied(id: string) {
  return useWalkStore((state) => (state.localPose?.floor === 9 && state.localPose.furniture === id) ||
    Object.values(state.peers).some(({ pose }) => pose.floor === 9 && pose.furniture === id));
}

function beltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#18191b';
    ctx.fillRect(0, 0, 32, 128);
    ctx.fillStyle = '#2a2c2f';
    for (let y = 0; y < 128; y += 8) ctx.fillRect(0, y, 32, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 3);
  return texture;
}

function Treadmill({ id }: { id: string }) {
  const spot = lodgeFurniture(9)[id];
  const running = useOccupied(id);
  const texture = useMemo(beltTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((_, delta) => {
    if (running) texture.offset.y = (texture.offset.y + delta * 2.6) % 1;
  });
  return <mesh position={[spot.x, 0.192, spot.z - 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[0.56, 1.62]} />
    <meshStandardMaterial map={texture} roughness={0.9} />
  </mesh>;
}

function ExerciseBike({ id }: { id: string }) {
  const spot = lodgeFurniture(9)[id];
  const riding = useOccupied(id);
  const cranks = useRef<THREE.Group>(null);
  const wheel = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!riding) return;
    const angle = workoutPhase.pedal(clock.getElapsedTime());
    if (cranks.current) {
      cranks.current.rotation.x = angle;
      for (const pedal of cranks.current.children) pedal.children[1].rotation.x = -angle;
    }
    if (wheel.current) wheel.current.rotation.x = angle * 2.4;
  });
  return <group position={[spot.x, 0, spot.z]}>
    <mesh ref={wheel} position={[0.075, 0.45, 0.43]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.23, 0.23, 0.04, 28]} />
      <meshStandardMaterial color="#9aa0a4" metalness={0.8} roughness={0.3} />
    </mesh>
    <group ref={cranks} position={[0, BICYCLE_PEDALS.y, 0.235]}>
      {[-1, 1].map((side, index) => <group key={side} rotation={[index * Math.PI, 0, 0]}>
        <mesh position={[side * 0.12, -BICYCLE_PEDALS.radius / 2, 0]}><boxGeometry args={[0.024, BICYCLE_PEDALS.radius, 0.022]} /><meshStandardMaterial color="#b9bdc0" metalness={0.7} roughness={0.3} /></mesh>
        <mesh position={[side * 0.16, -BICYCLE_PEDALS.radius, 0]}><boxGeometry args={[0.1, 0.022, 0.085]} /><meshStandardMaterial color="#1c1e20" /></mesh>
      </group>)}
    </group>
  </group>;
}

function BenchPress() {
  const spot = lodgeFurniture(9)['press-1'];
  const lifting = useOccupied('press-1');
  const bar = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!bar.current) return;
    const lift = workoutPhase.press(clock.getElapsedTime());
    const y = lifting ? 0.86 + lift * 0.3 : 1.11;
    const z = lifting ? -0.55 : -0.76;
    bar.current.position.y = THREE.MathUtils.damp(bar.current.position.y, y, lifting ? 30 : 6, delta);
    bar.current.position.z = THREE.MathUtils.damp(bar.current.position.z, z, 6, delta);
  });
  return <group position={[spot.x, 0, spot.z]}>
    <group ref={bar} position={[0, 1.11, -0.76]}>
      <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.014, 0.014, 1.55, 10]} /><meshStandardMaterial color="#d6d9db" metalness={0.9} roughness={0.25} /></mesh>
      {[-1, 1].map((side) => <group key={side}>
        <mesh position={[side * 0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.2, 0.2, 0.05, 24]} /><meshStandardMaterial color="#a8302a" roughness={0.6} /></mesh>
        <mesh position={[side * 0.66, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.15, 0.15, 0.045, 24]} /><meshStandardMaterial color="#25282b" roughness={0.6} /></mesh>
      </group>)}
    </group>
  </group>;
}

function PunchingBag() {
  const spot = lodgeFurniture(9)['punch-1'];
  const boxing = useOccupied('punch-1');
  const pivot = useRef<THREE.Group>(null);
  useFrame(({ clock }, delta) => {
    if (!pivot.current) return;
    const t = workoutPhase.punch(clock.getElapsedTime());
    const hit = boxing ? (Math.max(0, Math.sin(t)) ** 3 - Math.max(0, -Math.sin(t)) ** 3) * 0.05 + 0.05 : 0;
    pivot.current.rotation.x = THREE.MathUtils.damp(pivot.current.rotation.x, -hit, 9, delta);
    pivot.current.rotation.z = THREE.MathUtils.damp(pivot.current.rotation.z, boxing ? Math.sin(t * 0.5) * 0.03 : 0, 5, delta);
  });
  return <group ref={pivot} position={[spot.x, LODGE.floorHeight - 0.27, spot.z - 0.8]}>
    <mesh position={[0, -0.575, 0]}><cylinderGeometry args={[0.008, 0.008, 1.15, 6]} /><meshStandardMaterial color="#888" metalness={0.8} /></mesh>
    <mesh position={[0, -1.72, 0]}><cylinderGeometry args={[0.21, 0.22, 1.1, 24]} /><meshStandardMaterial color="#8b1e1a" roughness={0.55} /></mesh>
    <mesh position={[0, -1.17, 0]}><cylinderGeometry args={[0.215, 0.21, 0.06, 24]} /><meshStandardMaterial color="#1c1d1f" /></mesh>
    <mesh position={[0, -2.28, 0]}><cylinderGeometry args={[0.22, 0.215, 0.06, 24]} /><meshStandardMaterial color="#1c1d1f" /></mesh>
  </group>;
}

export function GymEquipment() {
  return <group name="Gym equipment">
    <Treadmill id="treadmill-1" />
    <Treadmill id="treadmill-2" />
    <ExerciseBike id="cycle-1" />
    <ExerciseBike id="cycle-2" />
    <BenchPress />
    <PunchingBag />
  </group>;
}
