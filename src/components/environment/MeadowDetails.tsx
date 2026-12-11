import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CHICKEN_COOP, getTerrainHeight, POND } from '../../config/world';
import { isPierDeck } from '../../config/mapLandmarks';
import type { GraphicsQuality, WeatherId } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';

const wood = ['#946745', '#83583e', '#9d7153'];

function board(size: Point3, at: Point3, color: string, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.BoxGeometry(...size), at, color, rotation };
}

function buildCoop(snow: boolean) {
  const parts: ColoredPart[] = [
    board([1.53, 0.09, 1.08], [0, 0.338, 0], '#55382b'),
    board([1.47, 0.08, 0.06], [0, 1.08, 0.535], '#a67b53'),
    board([0.42, 0.036, 0.94], [0.03, 0.17, 0.93], '#805a3a', [0.32, 0, 0]),
    board([0.27, 0.11, 0.43], [0.69, 0.4, 0.27], '#a07349'),
    board([0.4, 0.39, 0.032], [0.03, 0.56, 0.398], '#271e1a'),
  ];
  for (const side of [-1, 1]) {
    for (const z of [-0.42, 0.42]) {
      parts.push(board([0.11, 0.38, 0.11], [side * 0.64, 0.19, z], '#51362a'));
    }
    for (let row = 0; row < 6; row += 1) {
      const y = 0.42 + row * 0.11;
      parts.push(board([0.047, 0.105, 1.04], [side * 0.715, y, 0], wood[(row + 1) % wood.length]));
      if (side === 1) parts.push(board([1.44, 0.105, 0.044], [0, y, -0.507], wood[(row + 2) % wood.length]));
      const gap = row < 4 ? 0.26 : 0;
      if (gap) parts.push(board([0.46, 0.103, 0.044], [side * 0.485, y, 0.507], wood[row % wood.length]));
      if (!gap && side === 1) parts.push(board([1.44, 0.103, 0.044], [0, y, 0.507], wood[row % wood.length]));
    }
    parts.push(board([0.068, 0.51, 0.067], [side * 0.248, 0.62, 0.555], '#bb8e5e'));
    for (let row = 0; row < 6; row += 1) {
      const x = side * (0.15 + row * 0.138);
      const y = 1.48 - Math.abs(x) * 0.51;
      parts.push(board([0.173, 0.051, 1.273], [x, y, 0.011], row % 2 ? '#424f49' : '#4b5e54', [0, 0, -side * 0.47]));
      if (snow) parts.push(board([0.146, 0.044, 1.19], [x - side * 0.01, y + 0.039, 0.012], '#d8e7e8', [0, 0, -side * 0.47]));
    }
    for (let row = 0; row < 3; row += 1) {
      parts.push(board([0.91 - row * 0.28, 0.10, 0.041], [0, 1.095 + row * 0.106, side * 0.513], wood[row]));
    }
  }
  parts.push(board([0.14, 0.075, 1.32], [0, 1.451, 0.009], snow ? '#d8e7e8' : '#3a463e'));
  for (let i = 0; i < 5; i += 1) {
    parts.push(board([0.397, 0.018, 0.024], [0.03, 0.085 + i * 0.048, 1.281 - i * 0.151], '#b08353'));
  }
  // A short fence frames the coop while leaving the clearing and its path open.
  for (let i = 0; i < 7; i += 1) {
    const x = -1.65 + i * 0.37;
    parts.push(board([0.092, 0.55 + (i % 2) * 0.055, 0.094], [x, 0.26, -0.77], '#73543d'));
  }
  for (const y of [0.18, 0.43]) parts.push(board([2.28, 0.065, 0.065], [-0.54, y, -0.78], '#855d43'));
  return mergeColoredParts(parts);
}

const meadowBeds: Point3[] = [
  [-4.55, 0, 1.28], [-7.53, 0, 1.72], [-6.97, 0, 3.3], [-3.62, 0, 4.68],
  [-6.9, 0, -4.25], [4.8, 0, -3.97], [8.18, 0, 1.48], [3.47, 0, 5.92],
  [-8.25, 0, -5.91], [4.55, 0, 7.57], [12.42, 0, -0.97], [-4.66, 0, 7.1],
];

function buildMeadowBeds(count: number, autumn: boolean, snow: boolean) {
  const parts: ColoredPart[] = [];
  const greens = snow ? ['#42665b', '#659182', '#9bb5a2'] : autumn ? ['#495338', '#785c38', '#a67c45'] : ['#3c6545', '#57804f', '#739b5f'];
  for (let i = 0; i < count; i += 1) {
    const [x, , z] = meadowBeds[i];
    const y = getTerrainHeight(x, z) + (snow ? 0.16 : 0);
    for (let leaf = 0; leaf < 9; leaf += 1) {
      const theta = leaf * 2.399 + i * 0.85;
      const spread = 0.12 + (leaf % 3) * 0.059;
      parts.push({
        geometry: new THREE.SphereGeometry(1, 7, 5),
        at: [x + Math.sin(theta) * spread, y + 0.13 + (leaf % 4) * 0.036, z + Math.cos(theta) * spread],
        rotation: [Math.cos(theta) * 0.75, theta, -Math.sin(theta) * 0.55],
        scale: [0.045, 0.23 + (leaf % 4) * 0.051, 0.039],
        color: greens[leaf % greens.length],
      });
    }
    if (i % 3 === 2) continue;
    for (let cap = 0; cap < 3; cap += 1) {
      const px = x + 0.23 + cap * 0.142;
      const pz = z + Math.sin(cap + i) * 0.21;
      const py = getTerrainHeight(px, pz) + (snow ? 0.185 : 0);
      const height = [0.19, 0.285, 0.151][cap];
      const radius = [0.088, 0.123, 0.067][cap];
      parts.push({ geometry: new THREE.CylinderGeometry(0.024, 0.035, height, 8), at: [px, py + height / 2, pz], color: '#d9c2a2' });
      parts.push({ geometry: new THREE.SphereGeometry(radius, 12, 8), at: [px, py + height, pz], scale: [1, 0.51, 1], rotation: [0.08, 0, -0.14], color: ['#bc7452', '#ce8557', '#d1a26c'][(i + cap) % 3] });
      for (let dot = 0; dot < 3; dot += 1) {
        const phi = dot * 2.4 + i;
        parts.push({ geometry: new THREE.SphereGeometry(radius * 0.13, 6, 4), at: [px + Math.cos(phi) * radius * 0.49, py + height + radius * 0.448, pz + Math.sin(phi) * radius * 0.49], scale: [1, 0.42, 1], color: '#f3d8ac' });
      }
    }
  }
  return mergeColoredParts(parts);
}

function buildPondPlants(high: boolean) {
  const parts: ColoredPart[] = [];
  const beds = high ? 11 : 7;
  for (let i = 0; i < beds; i += 1) {
    const a = i * Math.PI * 2 / beds + 0.18;
    const x = POND.x + Math.cos(a) * POND.radiusX * 0.974;
    const z = POND.z + Math.sin(a) * POND.radiusZ * 0.947;
    if (isPierDeck(x, z, 0.24)) continue;
    const ground = Math.max(POND.waterY - 0.19, getTerrainHeight(x, z));
    for (let j = 0; j < 5; j += 1) {
      const stemX = x + (j - 2) * 0.077;
      const stemZ = z + Math.sin(j + i) * 0.125;
      const length = 0.38 + (i * 7 + j * 3) % 6 * 0.073;
      parts.push({ geometry: new THREE.CylinderGeometry(0.016, 0.023, length, 6), at: [stemX, ground + length * 0.5, stemZ], rotation: [(j - 2) * 0.11, 0, 0.05], color: j % 2 ? '#77955b' : '#506e4e' });
      if (j % 2 === 0) parts.push({ geometry: new THREE.CapsuleGeometry(0.035, 0.1, 4, 7), at: [stemX - 0.02, ground + length, stemZ + Math.sin((j - 2) * 0.11) * length / 2], rotation: [(j - 2) * 0.11, 0, 0.05], color: '#7d5840' });
    }
  }
  const pads = high ? 12 : 8;
  for (let i = 0; i < pads; i += 1) {
    const a = i * 2.399;
    const x = POND.x + Math.cos(a) * (0.55 + i % 4 * 0.51);
    const z = POND.z + 0.51 + Math.sin(a) * (0.47 + i % 4 * 0.39);
    if (isPierDeck(x, z, 0.14)) continue;
    const y = POND.waterY + 0.023 + i % 3 * 0.003;
    parts.push({ geometry: new THREE.CircleGeometry(0.16 + i % 4 * 0.053, 18, 0.21, Math.PI * 1.85), at: [x, y, z], rotation: [-Math.PI / 2, 0, i * 1.12], scale: [1, 0.87, 1], color: i % 2 ? '#577f56' : '#74945d' });
    if (i % 3 !== 0) continue;
    for (let petal = 0; petal < 6; petal += 1) {
      const theta = petal * Math.PI / 3;
      parts.push({ geometry: new THREE.SphereGeometry(1, 8, 6), at: [x + Math.sin(theta) * 0.056, y + 0.047, z + Math.cos(theta) * 0.056], scale: [0.035, 0.026, 0.084], rotation: [0, theta, 0], color: petal % 2 ? '#f0b6aa' : '#f2dcc5' });
    }
    parts.push({ geometry: new THREE.SphereGeometry(0.034, 8, 6), at: [x, y + 0.072, z], color: '#e8b146' });
  }
  return mergeColoredParts(parts);
}

export function MeadowDetails({ quality, weather }: { quality: GraphicsQuality; weather: WeatherId }) {
  const snow = weather === 'snow';
  const autumn = weather === 'autumn';
  const coop = useMemo(() => buildCoop(snow), [snow]);
  const beds = useMemo(() => buildMeadowBeds(quality === 'high' ? meadowBeds.length : quality === 'medium' ? 8 : 5, autumn, snow), [quality, autumn, snow]);
  const pond = useMemo(() => buildPondPlants(quality === 'high'), [quality]);
  useEffect(() => () => coop.dispose(), [coop]);
  useEffect(() => () => beds.dispose(), [beds]);
  useEffect(() => () => pond.dispose(), [pond]);
  const { x, z, yaw } = CHICKEN_COOP;

  return <>
    <group position={[x, getTerrainHeight(x, z) + (snow ? 0.16 : 0), z]} rotation={[0, yaw, 0]}>
      <mesh name="Woodland chicken coop" geometry={coop} castShadow={quality === 'high'} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.89} />
      </mesh>
      <mesh position={[0.597, 1.172, 0.52]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial color="#ffe8b9" emissive="#e2974c" emissiveIntensity={0.78} />
      </mesh>
    </group>
    <mesh name="Fern and mushroom clusters" geometry={beds} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
    <mesh name="Pond reeds and water lilies" geometry={pond} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.76} side={THREE.DoubleSide} />
    </mesh>
  </>;
}
