import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, type Group, type Mesh } from 'three';
import type { MemberActivity } from '../../config/statuses';

type Vector3 = [number, number, number];

function Box({ position, size, color }: { position: Vector3; size: Vector3; color: string }) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.73} />
    </mesh>
  );
}

export function LapActivityProp({ activity }: { activity: MemberActivity }) {
  if (activity === 'working') {
    return (
      <group position={[0, 0.105, 0.265]}>
        <Box position={[0, 0, 0]} size={[0.43, 0.033, 0.28]} color="#8797a0" />
        {[-0.075, -0.035, 0.005, 0.045].map((row) => (
          <Box key={row} position={[0, 0.018, row]} size={[0.34, 0.008, 0.023]} color="#263541" />
        ))}
        <group position={[0, 0.015, 0.12]} rotation={[-0.24, 0, 0]}>
          <Box position={[0, 0.135, 0]} size={[0.43, 0.27, 0.027]} color="#527d89" />
          <mesh position={[0, 0.133, -0.015]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.38, 0.226]} />
            <meshStandardMaterial color="#427f90" emissive="#569ab4" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0, 0.14, 0.015]} rotation={[0, 0, Math.PI / 4]}>
            <planeGeometry args={[0.064, 0.064]} />
            <meshStandardMaterial color="#c2eee1" emissive="#77c4ac" emissiveIntensity={0.45} />
          </mesh>
        </group>
      </group>
    );
  }
  if (activity === 'eating') {
    return (
      <group position={[-0.105, 0.157, 0.245]}>
        <mesh>
          <cylinderGeometry args={[0.151, 0.083, 0.113, 14, 1, true]} />
          <meshStandardMaterial color="#e48c49" side={DoubleSide} roughness={0.59} />
        </mesh>
        <mesh position={[0, 0.058, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.15, 0.012, 7, 16]} />
          <meshStandardMaterial color="#ffe4b7" roughness={0.52} />
        </mesh>
        <mesh position={[0, 0.034, 0]} scale={[1, 0.43, 1]}>
          <sphereGeometry args={[0.127, 12, 8]} />
          <meshStandardMaterial color="#fff5d8" roughness={0.8} />
        </mesh>
        {[-0.043, 0.027].map((x) => (
          <Box key={x} position={[x, 0.078, 0.023]} size={[0.025, 0.02, 0.033]} color="#69a267" />
        ))}
      </group>
    );
  }
  if (activity === 'heartbroken') {
    return (
      <group position={[-0.085, 0.16, 0.23]} rotation={[-0.45, -0.13, 0.2]}>
        <Box position={[0, 0, 0]} size={[0.205, 0.24, 0.025]} color="#f4d6a0" />
        <Box position={[0, 0.024, 0.017]} size={[0.158, 0.142, 0.012]} color="#563f49" />
        <Box position={[-0.037, 0.01, 0.025]} size={[0.05, 0.066, 0.014]} color="#ed8295" />
        <Box position={[0.037, 0.033, 0.025]} size={[0.05, 0.066, 0.014]} color="#ed8295" />
      </group>
    );
  }
  if (activity === 'sleepy') {
    return (
      <mesh position={[0.138, 0.265, 0.105]} rotation={[0.18, 0, -0.37]} scale={[1, 0.72, 0.54]}>
        <sphereGeometry args={[0.201, 12, 9]} />
        <meshStandardMaterial color="#8984a9" roughness={0.95} />
      </mesh>
    );
  }
  return null;
}

export function SpoonProp() {
  return (
    <group position={[0, -0.275, -0.012]} rotation={[0.58, 0, 0.08]}>
      <Box position={[0, -0.054, 0]} size={[0.018, 0.13, 0.019]} color="#e4c6a1" />
      <mesh position={[0, -0.137, 0]} scale={[0.68, 1, 0.24]}>
        <sphereGeometry args={[0.037, 8, 6]} />
        <meshStandardMaterial color="#eee1ca" metalness={0.45} roughness={0.42} />
      </mesh>
    </group>
  );
}

export function Tears({ reducedMotion, offset }: { reducedMotion: boolean; offset: number }) {
  const drops = useRef<Group>(null);
  useFrame(({ clock }) => {
    drops.current?.children.forEach((child, index) => {
      const elapsed = clock.getElapsedTime() + offset;
      const progress = reducedMotion ? 0.28 : (elapsed * 0.9 + index * 0.49) % 1;
      child.position.y = -0.015 - progress * 0.22;
      child.position.z = 0.232 - progress * 0.02;
      (child as Mesh).scale.set(0.74, 1 + progress * 1.15, 0.62);
    });
  });
  return (
    <group ref={drops}>
      {[-0.087, 0.087].map((x) => (
        <mesh key={x} position={[x, -0.067, 0.23]}>
          <sphereGeometry args={[0.031, 8, 7]} />
          <meshStandardMaterial color="#8fe0ff" emissive="#52a9ec" emissiveIntensity={0.8} roughness={0.28} />
        </mesh>
      ))}
    </group>
  );
}

export function AwayCup() {
  return (
    <group position={[0.14, 0.64, 0.04]}>
      <mesh>
        <cylinderGeometry args={[0.108, 0.09, 0.27, 10]} />
        <meshStandardMaterial color="#956950" roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.138, 0]}>
        <cylinderGeometry args={[0.117, 0.112, 0.036, 10]} />
        <meshStandardMaterial color="#adb6ae" metalness={0.3} roughness={0.48} />
      </mesh>
      <mesh position={[0.108, 0, 0]}>
        <torusGeometry args={[0.074, 0.015, 5, 10]} />
        <meshStandardMaterial color="#c99a72" roughness={0.68} />
      </mesh>
    </group>
  );
}
