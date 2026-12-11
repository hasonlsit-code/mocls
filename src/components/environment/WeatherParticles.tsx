import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { EnvironmentPresetConfig } from '../../config/environments';
import { withinLodge } from '../../config/lodge';
import type { GraphicsQuality } from '../../types';

const leafColors = ['#efad50', '#d16f42', '#f1cf82', '#aa6545', '#d8a465'].map((color) => new THREE.Color(color));
const spread = 30;
const wrap = THREE.MathUtils.euclideanModulo;

function seeds(count: number) {
  return Array.from({ length: count }, (_, index) => {
    function random(offset: number) {
      const value = Math.sin((index + 1) * 45.723 + offset * 78.233) * 43758.5453;
      return value - Math.floor(value);
    }
    return { x: random(1) * spread, z: random(2) * spread, y: random(3), phase: random(4) * Math.PI * 2, variation: random(5) };
  });
}

function Rain({ count, strong, reducedMotion }: { count: number; strong: boolean; reducedMotion: boolean }) {
  const drops = useMemo(() => seeds(count), [count]);
  const positions = useMemo(() => new Float32Array(count * 6), [count]);
  const attribute = useRef<THREE.BufferAttribute>(null);

  useFrame(({ camera, clock }) => {
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    const height = 14;
    const fallSpeed = strong ? 13 : 7.4;
    const windSpeed = strong ? 7.5 + Math.sin(t * 1.2) * 0.8 : 0.7;
    const drift = strong ? t * 7.5 - Math.cos(t * 1.2) * 0.67 : t * 0.7;
    const length = strong ? 0.43 : 0.25;
    drops.forEach(({ x, y, z, variation }, index) => {
      const offset = index * 6;
      const dx = camera.position.x;
      const dz = camera.position.z;
      const fromX = dx - spread / 2 + wrap(x + drift - dx, spread);
      const fromZ = dz - spread / 2 + wrap(z + drift * 0.24 - dz, spread);
      const fromY = withinLodge(fromX, fromZ, 0.07) ? -40 : -1 + wrap(y * height - t * fallSpeed * (0.8 + variation * 0.4), height);
      positions[offset] = fromX;
      positions[offset + 1] = fromY;
      positions[offset + 2] = fromZ;
      positions[offset + 3] = fromX - length * windSpeed / fallSpeed;
      positions[offset + 4] = fromY + length;
      positions[offset + 5] = fromZ - length * windSpeed * 0.24 / fallSpeed;
    });
    if (attribute.current) attribute.current.needsUpdate = true;
  });

  return (
    <lineSegments name={strong ? 'Storm rain' : 'Light rain'} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute ref={attribute} attach="attributes-position" args={[positions, 3]} usage={THREE.DynamicDrawUsage} />
      </bufferGeometry>
      <lineBasicMaterial color={strong ? '#adc6df' : '#bcd5e9'} transparent opacity={strong ? 0.48 : 0.36} depthWrite={false} />
    </lineSegments>
  );
}

function FloatingParticles({ count, snow, strong, reducedMotion }: { count: number; snow: boolean; strong: boolean; reducedMotion: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const particles = useMemo(() => seeds(count), [count]);
  const shape = useMemo(() => new THREE.Object3D(), []);
  const painted = useRef<THREE.InstancedMesh | null>(null);

  useFrame(({ camera, clock }) => {
    const instances = mesh.current;
    if (!instances) return;
    const t = reducedMotion ? 0 : clock.getElapsedTime();
    const fallDistance = snow ? 15 : strong ? 8.8 : 5.9;
    const drift = strong ? t * 7.2 - Math.cos(t * 1.1) * 1.1 : t * (snow ? 0.42 : 1.28);
    const viewingX = camera.position.x;
    const viewingZ = camera.position.z;
    const paint = !snow && painted.current !== instances;

    particles.forEach(({ x, y, z, phase, variation }, index) => {
      const arc = phase + t * (strong ? 3.1 : 1.1);
      const speed = snow ? 1.05 + variation * 0.62 : 0.38 + variation * 0.41;
      const swirl = strong ? 2.1 : 0.65;
      shape.position.set(
        viewingX - spread / 2 + wrap(x + drift + Math.cos(arc) * swirl - viewingX, spread),
        wrap(y * fallDistance - t * speed, fallDistance) - 0.55 + Math.sin(arc) * swirl * 0.45,
        viewingZ - spread / 2 + wrap(z + drift * 0.3 + Math.sin(arc) * swirl - viewingZ, spread),
      );
      if (withinLodge(shape.position.x, shape.position.z)) shape.position.y = -40;
      shape.rotation.set(arc * 0.7, phase + t * (strong ? 5.1 : 1.3), arc);
      const size = snow ? 0.020 + variation * 0.034 : 0.043 + variation * 0.057;
      shape.scale.set(size * (snow ? 1 : 0.66), size, size * (snow ? 1 : 0.15));
      shape.updateMatrix();
      instances.setMatrixAt(index, shape.matrix);
      if (paint) instances.setColorAt(index, leafColors[index % leafColors.length]);
    });
    instances.instanceMatrix.needsUpdate = true;
    if (paint && instances.instanceColor) instances.instanceColor.needsUpdate = true;
    painted.current = instances;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} name={snow ? 'Snowflakes' : strong ? 'Storm leaves' : 'Autumn leaves'} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={snow ? '#f0f8ff' : '#ffffff'} />
    </instancedMesh>
  );
}

export function WeatherParticles({ preset, quality, reducedMotion }: { preset: EnvironmentPresetConfig; quality: GraphicsQuality; reducedMotion: boolean }) {
  const density = (quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1) * (reducedMotion ? 0.48 : 1);
  const storm = preset.weather === 'storm';

  return (
    <>
      {preset.rainCount > 0 && <Rain count={Math.ceil(preset.rainCount * density)} strong={storm} reducedMotion={reducedMotion} />}
      {preset.leafCount > 0 && <FloatingParticles key="leaves" count={Math.ceil(preset.leafCount * density)} snow={false} strong={storm} reducedMotion={reducedMotion} />}
      {preset.snowDepth > 0 && <FloatingParticles key="snow" count={Math.ceil(465 * density)} snow strong={false} reducedMotion={reducedMotion} />}
    </>
  );
}
