import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight, POND } from '../../config/world';
import { isPierDeck } from '../../config/mapLandmarks';
import type { GraphicsQuality } from '../../types';

const FALL_HEIGHT = 3.52;
const FALL_BACK = -2.96;
const FALL_POOL = -1.88;
const FISH_COLORS = ['#eb8045', '#f0dca2', '#e04e40', '#ffb759', '#e3e3c3', '#d37c45', '#eea37a'];
const STONE_COLORS = ['#54626a', '#455661', '#68747b', '#595f62'];
const CLIFF = [
  { x: -1.68, z: -2.95, y: 0.78, scale: [0.89, 1.04, 0.76] },
  { x: -1.22, z: -3.22, y: 1.83, scale: [0.94, 1.20, 0.71] },
  { x: -0.67, z: -3.43, y: 2.66, scale: [0.83, 1.21, 0.61] },
  { x: 0.08, z: -3.61, y: 2.30, scale: [1.15, 1.48, 0.78] },
  { x: 1.03, z: -3.25, y: 1.66, scale: [1.01, 1.62, 0.76] },
  { x: 1.74, z: -2.78, y: 0.86, scale: [0.87, 1.12, 0.68] },
  { x: -0.36, z: -3.19, y: 3.37, scale: [0.60, 0.27, 0.49] },
  { x: 0.60, z: -3.36, y: 3.04, scale: [0.62, 0.51, 0.47] },
  { x: -1.92, z: -2.50, y: 0.29, scale: [0.65, 0.46, 0.56] },
  { x: 1.38, z: -2.49, y: 0.31, scale: [0.54, 0.60, 0.56] },
];

function fallDepth(progress: number) {
  return THREE.MathUtils.lerp(FALL_BACK, FALL_POOL, progress ** 1.65);
}

function createFallGeometry() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new THREE.Color();
  const rows = 13;
  const columns = 7;
  for (let row = 0; row < rows; row += 1) {
    const progress = row / (rows - 1);
    const halfWidth = 0.48 + 0.28 * progress ** 1.7;
    for (let column = 0; column < columns; column += 1) {
      const u = column / (columns - 1) * 2 - 1;
      const edge = 1 - Math.abs(u);
      vertices.push(u * halfWidth + 0.075 * Math.sin(row * 0.53), FALL_HEIGHT * (1 - progress) + 0.015, fallDepth(progress) + edge * 0.07);
      tint.set('#2a7697').lerp(new THREE.Color('#b3e9ee'), 0.18 + edge * 0.56 + (column % 2) * 0.12);
      colors.push(tint.r, tint.g, tint.b);
      if (row === 0 || column === 0) continue;
      const vertex = row * columns + column;
      indices.push(vertex - columns - 1, vertex - 1, vertex, vertex - columns - 1, vertex, vertex - columns);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createTrailSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 208;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3f2a1c';
    ctx.fillRect(0, 0, 512, 208);
    ctx.strokeStyle = '#bc9360';
    ctx.lineWidth = 5;
    ctx.strokeRect(12, 12, 488, 184);
    ctx.fillStyle = '#f1d7ac';
    ctx.font = 'bold 49px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText('Hồ cá & thác nước', 256, 91);
    ctx.font = 'bold 70px Georgia';
    ctx.fillText('→', 256, 157);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function PondAndFalls({ quality, reducedMotion }: { quality: GraphicsQuality; reducedMotion: boolean }) {
  const fish = useRef<THREE.Group>(null);
  const streaks = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.Group>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const sign = useMemo(createTrailSign, []);
  const fallGeometry = useMemo(createFallGeometry, []);
  const low = quality === 'low';
  const streakCount = low ? 16 : 30;
  const bankCount = low ? 22 : 36;

  useEffect(() => () => { sign.dispose(); fallGeometry.dispose(); }, [sign, fallGeometry]);

  useEffect(() => {
    const mesh = rocks.current;
    if (!mesh) return;
    const tint = new THREE.Color();
    for (let i = 0; i < mesh.count; i += 1) {
      const cliff = CLIFF[i];
      if (cliff) {
        dummy.position.set(cliff.x, cliff.y, cliff.z);
        dummy.scale.set(cliff.scale[0], cliff.scale[1], cliff.scale[2]);
      } else {
        const shoreOpening = 0.405;
        const angle = Math.PI / 2 + shoreOpening + (i - CLIFF.length) / (bankCount - 1) * (Math.PI * 2 - shoreOpening * 2);
        const x = Math.cos(angle) * POND.radiusX * 1.02;
        const z = Math.sin(angle) * POND.radiusZ * 1.02;
        const size = 0.24 + (i * 13 % 9) * 0.036;
        dummy.position.set(x, getTerrainHeight(POND.x + x, POND.z + z) + 0.03, z);
        dummy.scale.set(size * 1.42, size * 0.71, size);
      }
      dummy.rotation.set(0.16 * (i % 4), i * 2.2, Math.sin(i) * 0.31);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(STONE_COLORS[i % STONE_COLORS.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [bankCount, dummy]);

  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime;
    fish.current?.children.forEach((koi, i) => {
      const angle = time * (0.39 + (i % 3) * 0.064) * (i % 2 === 0 ? 1 : -1) + i * 2.39;
      const radiusX = 1.25 + (i % 4) * 0.31;
      const radiusZ = 0.81 + (i % 4) * 0.27;
      const direction = i % 2 === 0 ? 1 : -1;
      koi.position.set(Math.cos(angle) * radiusX, -0.135 + Math.sin(time * 1.2 + i) * 0.023, Math.sin(angle) * radiusZ + 0.28);
      koi.rotation.y = Math.atan2(-Math.cos(angle) * radiusZ * direction, -Math.sin(angle) * radiusX * direction);
      koi.children[2].rotation.y = Math.sin(time * 8.2 + i) * 0.32;
    });

    const water = streaks.current;
    if (water) {
      for (let i = 0; i < water.count; i += 1) {
        const phase = (i * 0.618 + time * (0.65 + (i % 4) * 0.075)) % 1;
        const progress = 0.04 + phase ** 1.38 * 0.92;
        const x = ((i * 13 % 29) / 28 - 0.5) * (0.89 + 0.47 * progress);
        dummy.position.set(x, FALL_HEIGHT * (1 - progress), fallDepth(progress) + 0.13);
        dummy.rotation.set(-0.26 * progress, 0, Math.sin(i) * 0.075);
        dummy.scale.set(0.018 + (i % 3) * 0.012, 0.13 + progress * 0.38, 0.03);
        dummy.updateMatrix();
        water.setMatrixAt(i, dummy.matrix);
      }
      water.instanceMatrix.needsUpdate = true;
    }

    rings.current?.children.forEach((ring, i) => {
      const phase = (time * 0.47 + i / 4) % 1;
      const width = 0.37 + phase * 1.42;
      ring.scale.set(width, width * 0.55, 1);
      const material = (ring as THREE.Mesh).material as THREE.MeshBasicMaterial;
      material.opacity = (1 - phase) * 0.38;
    });
  });

  return (
    <>
      <group position={[POND.x, POND.waterY, POND.z]}>
        <mesh position={[0, -0.28, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[POND.radiusX * 0.93, POND.radiusZ * 0.93, 1]}>
          <circleGeometry args={[1, 40]} />
          <meshBasicMaterial color="#174052" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[POND.radiusX, POND.radiusZ, 1]} renderOrder={1}>
          <circleGeometry args={[1, 48]} />
          <meshBasicMaterial color="#328a99" transparent opacity={0.48} depthWrite={false} />
        </mesh>
        <instancedMesh key={bankCount} ref={rocks} args={[undefined, undefined, CLIFF.length + bankCount]} castShadow={!low} receiveShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#c9d0d0" roughness={0.92} flatShading />
        </instancedMesh>
        <mesh geometry={fallGeometry} renderOrder={2}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} transparent opacity={0.87} depthWrite={false} />
        </mesh>
        <instancedMesh key={streakCount} ref={streaks} args={[undefined, undefined, streakCount]} frustumCulled={false} renderOrder={3}>
          <sphereGeometry args={[1, 5, 4]} />
          <meshBasicMaterial color="#bdeff0" transparent opacity={0.44} depthWrite={false} />
        </instancedMesh>
        <group ref={rings} position={[0, 0.024, FALL_POOL + 0.24]}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
              <ringGeometry args={[0.93, 1, 34, 1]} />
              <meshBasicMaterial color="#c9f4ee" transparent depthWrite={false} />
            </mesh>
          ))}
        </group>
        <group ref={fish}>
          {FISH_COLORS.slice(0, low ? 4 : 7).map((color) => (
            <group key={color}>
              <mesh scale={[0.26, 0.075, 0.12]}>
                <sphereGeometry args={[1, 9, 6]} />
                <meshBasicMaterial color={color} />
              </mesh>
              <mesh position={[0.035, 0.052, 0.014]} scale={[0.095, 0.027, 0.079]}>
                <sphereGeometry args={[1, 7, 5]} />
                <meshBasicMaterial color="#ffe6ad" />
              </mesh>
              <group position={[-0.20, 0, 0]}>
                <mesh position={[-0.085, 0, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[0.37, 1, 1]}>
                  <coneGeometry args={[0.115, 0.19, 4]} />
                  <meshBasicMaterial color={color} />
                </mesh>
              </group>
            </group>
          ))}
        </group>
        {!low && <pointLight color="#8bdfe6" intensity={6} distance={8} position={[0, 1.85, -2.24]} />}

        {[-2.75, -2.05, 0.95, 1.7, 2.16, 2.85].map((x, i) => {
          const z = Math.sqrt(1 - (x / POND.radiusX) ** 2) * POND.radiusZ * (i % 3 === 0 ? -0.93 : 1.10);
          if (isPierDeck(POND.x + x, POND.z + z, 0.25)) return null;
          const ground = getTerrainHeight(POND.x + x, POND.z + z) - POND.waterY;
          return (
            <group key={x} position={[x, ground, z]} rotation={[0, i * 1.35, 0]}>
              {[-0.14, 0, 0.13].map((stem, index) => (
                <mesh key={stem} position={[stem, 0.25 + index * 0.055, 0]} rotation={[0.17, 0, stem * -2]}>
                  <coneGeometry args={[0.058, 0.52 + index * 0.11, 4]} />
                  <meshStandardMaterial color={index === 1 ? '#718451' : '#4e714b'} roughness={0.95} />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>

      {Array.from({ length: 11 }, (_, i) => {
        const x = 3.55 + i * 0.47;
        const z = 3.8 - x * 0.61 + Math.sin(i * 1.4) * 0.1;
        return (
          <mesh key={i} position={[x, getTerrainHeight(x, z) + 0.038, z]} rotation={[0, i * 1.27, 0]} scale={[0.33 + (i % 3) * 0.04, 0.10, 0.28 + (i % 2) * 0.07]} receiveShadow>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color={i % 2 ? '#89745c' : '#9b856c'} roughness={0.98} flatShading />
          </mesh>
        );
      })}
      <group position={[5.06, getTerrainHeight(5.06, 0.00), 0.00]} rotation={[0, -0.55, 0]}>
        <mesh position={[0, 0.57, 0]}>
          <boxGeometry args={[0.13, 1.14, 0.14]} />
          <meshStandardMaterial color="#5d412a" />
        </mesh>
        <mesh position={[0, 1.0, 0.035]}>
          <boxGeometry args={[1.49, 0.61, 0.12]} />
          <meshStandardMaterial color="#734f2f" />
        </mesh>
        <mesh position={[0, 1.0, 0.097]}>
          <planeGeometry args={[1.44, 0.585]} />
          <meshBasicMaterial map={sign} />
        </mesh>
      </group>
    </>
  );
}
