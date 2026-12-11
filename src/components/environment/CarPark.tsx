import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CAR_PARK, CAR_PARK_ROAD } from '../../config/mapRides';
import { getTerrainHeight } from '../../config/world';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';
import { RideLantern, RideSign } from './MapRides';

const { minX, maxX, minZ, maxZ, ground, aisleZ, northZ, southZ, bay } = CAR_PARK;

function asphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3b3e41';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6000; i += 1) {
      const shade = 40 + Math.random() * 60;
      ctx.fillStyle = `rgba(${shade},${shade},${shade + 3},0.55)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 7);
  texture.anisotropy = 8;
  return texture;
}

/** Road ribbon draped over the meadow from the gate path to the car park aisle. */
function buildRoad() {
  const curve = new THREE.CatmullRomCurve3(CAR_PARK_ROAD.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const steps = 40;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize().multiplyScalar(1.55);
    for (const sign of [-1, 1]) {
      const x = point.x + side.x * sign;
      const z = point.z + side.z * sign;
      positions.push(x, getTerrainHeight(x, z) + 0.035, z);
      uvs.push(sign < 0 ? 0 : 1, t * 6);
    }
    if (i < steps) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildLot(snow: boolean) {
  const parts: ColoredPart[] = [];
  const paint = snow ? '#d9e2e6' : '#ecebe4';
  const y = ground;
  // Kerb around the lot, leaving the west entrance open.
  parts.push(box([maxX - minX + 0.3, 0.14, 0.15], [(minX + maxX) / 2, y + 0.05, minZ - 0.08], '#a39f96'));
  parts.push(box([maxX - minX + 0.3, 0.14, 0.15], [(minX + maxX) / 2, y + 0.05, maxZ + 0.08], '#a39f96'));
  parts.push(box([0.15, 0.14, maxZ - minZ], [maxX + 0.08, y + 0.05, (minZ + maxZ) / 2], '#a39f96'));
  for (const [from, to] of [[minZ, aisleZ - 2.0], [aisleZ + 2.0, maxZ]] as const) {
    parts.push(box([0.15, 0.14, to - from], [minX - 0.08, y + 0.05, (from + to) / 2], '#a39f96'));
  }
  // Bay lines, wheel stops and a dashed centre line along the aisle.
  const bays = (first: number, count: number, z: number, stopZ: number) => {
    for (let i = 0; i <= count; i += 1) parts.push(box([0.07, 0.012, 4.6], [first - bay / 2 + i * bay, y + 0.013, z], paint));
    for (let i = 0; i < count; i += 1) parts.push(box([1.1, 0.1, 0.16], [first + i * bay, y + 0.05, stopZ], '#c9c4b8'));
  };
  bays(13.4, 4, northZ, northZ - 2.0);
  bays(14.7, 3, southZ, southZ + 2.0);
  for (let x = minX + 0.6; x < maxX - 0.6; x += 1.2) parts.push(box([0.6, 0.012, 0.1], [x, y + 0.013, aisleZ], '#e2c25b'));
  // Arrow at the entrance.
  parts.push(box([0.9, 0.012, 0.12], [minX + 1.2, y + 0.013, aisleZ + 0.9], paint));
  parts.push({ ...box([0.4, 0.012, 0.1], [minX + 1.55, y + 0.013, aisleZ + 1.02], paint), rotation: [0, 0.6, 0] });
  parts.push({ ...box([0.4, 0.012, 0.1], [minX + 1.55, y + 0.013, aisleZ + 0.78], paint), rotation: [0, -0.6, 0] });
  // Carport over the north row: cantilevered steel frame with solar panels and LED strips underneath.
  for (let i = 0; i < 5; i += 1) {
    const x = 12.1 + i * bay;
    parts.push(box([0.16, 2.9, 0.16], [x, y + 1.45, 10.85], '#3a4045'));
    parts.push({ ...box([0.12, 0.16, 4.9], [x, y + 2.75, 13.1], '#3a4045'), rotation: [0.06, 0, 0] });
    parts.push(box([0.4, 0.12, 0.4], [x, y + 0.06, 10.85], '#8d8a84'));
  }
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      parts.push({ ...box([2.5, 0.05, 1.5], [13.4 + i * bay, y + 2.93 - j * 0.1, 11.6 + j * 1.55], j % 2 ? '#22324a' : '#1d2b42'), rotation: [0.06, 0, 0] });
    }
  }
  for (let i = 0; i < 6; i += 1) parts.push({ ...box([10.6, 0.02, 0.02], [17.3, y + 2.97 - i * 0.04, 11.0 + i * 0.75], '#8c97a6'), rotation: [0.06, 0, 0] });
  // Low hedges along the south and east edges.
  for (let x = minX + 0.6; x < maxX; x += 0.9) parts.push({ geometry: new THREE.IcosahedronGeometry(0.42, 1), at: [x, y + 0.3, maxZ + 0.75], color: snow ? '#c8d4cf' : x % 1.8 > 0.9 ? '#4e7a3c' : '#5a8744', scale: [1.2, 0.8, 1] });
  for (let z = minZ + 0.6; z < maxZ; z += 0.9) parts.push({ geometry: new THREE.IcosahedronGeometry(0.42, 1), at: [maxX + 0.8, y + 0.3, z], color: snow ? '#c8d4cf' : z % 1.8 > 0.9 ? '#4e7a3c' : '#5a8744', scale: [1, 0.8, 1.2] });
  return mergeColoredParts(parts);
}

function buildLightStrips() {
  const parts: ColoredPart[] = [];
  for (let i = 0; i < 4; i += 1) parts.push({ ...box([0.06, 0.02, 3.8], [13.4 + i * bay, ground + 2.62, 13.4], '#f3f7ff'), rotation: [0.06, 0, 0] });
  return mergeColoredParts(parts);
}

const lamps: Point3[] = [[11.75, ground, 20.3], [23.25, ground, 16.9], [11.75, ground, 24.7], [23.25, ground, 24.7]];

export function CarPark({ quality, snow }: { quality: GraphicsQuality; snow: boolean }) {
  const texture = useMemo(asphaltTexture, []);
  const road = useMemo(buildRoad, []);
  const lot = useMemo(() => buildLot(snow), [snow]);
  const strips = useMemo(buildLightStrips, []);
  useEffect(() => () => { texture.dispose(); road.dispose(); lot.dispose(); strips.dispose(); }, [texture, road, lot, strips]);
  return <group name="Anh Em car park">
    <mesh position={[(minX + maxX) / 2, ground + 0.01, (minZ + maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshStandardMaterial map={texture} color={snow ? '#b9c1c6' : '#ffffff'} roughness={0.92} />
    </mesh>
    <mesh geometry={road} receiveShadow>
      <meshStandardMaterial map={texture} color={snow ? '#b9c1c6' : '#f0f0f0'} roughness={0.92} />
    </mesh>
    <mesh geometry={lot} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.78} /></mesh>
    <mesh geometry={strips}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    {lamps.map((at) => <group key={at.join()} position={at}>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.045, 0.06, 3.2, 10]} /><meshStandardMaterial color="#2f3438" metalness={0.6} roughness={0.4} /></mesh>
      <RideLantern position={[0, 3.25, 0]} />
    </group>)}
    <group position={[minX - 0.4, ground, aisleZ - 2.4]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[-0.7, 0.9, 0]}><boxGeometry args={[0.1, 1.8, 0.1]} /><meshStandardMaterial color="#3a4045" /></mesh>
      <mesh position={[0.7, 0.9, 0]}><boxGeometry args={[0.1, 1.8, 0.1]} /><meshStandardMaterial color="#3a4045" /></mesh>
      <RideSign label="Bãi đỗ xe Anh Em" position={[0, 1.75, 0.06]} size={[1.9, 0.42]} />
    </group>
  </group>;
}
