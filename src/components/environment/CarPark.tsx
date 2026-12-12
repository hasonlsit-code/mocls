import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CAR_PARK, CAR_PARK_ROAD, GARAGE } from '../../config/mapRides';
import { RACE_ACCESS_ROAD } from '../../config/raceTrack';
import { getTerrainHeight } from '../../config/world';
import { useUIStore } from '../../stores/useUIStore';
import { interactWithGarage, useWalkStore } from '../../stores/useWalkStore';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';
import { RideSign } from './MapRides';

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
function buildRoad(points: typeof CAR_PARK_ROAD | typeof RACE_ACCESS_ROAD, halfWidth: number) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const steps = 78;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize().multiplyScalar(halfWidth);
    for (const sign of [-1, 1]) {
      const edge = point.x + side.x * sign;
      const x = points === CAR_PARK_ROAD ? Math.min(edge, minX + 0.02) : edge;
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

const steel = '#26373a';
const concrete = '#747874';
const amber = '#dca46a';
const facade = '#b5b8ac';
const ceiling = 3.95;
const centerX = (minX + maxX) / 2;
const wallSpan = (maxZ - minZ) / 2 - GARAGE.doorHalf;

function showroomGeometry() {
  const shell: ColoredPart[] = [];
  const lights: ColoredPart[] = [];
  const decals: ColoredPart[] = [];
  const beam = (size: Point3, at: Point3, color = steel) => shell.push(box(size, at, color));
  beam([maxX - minX + 0.42, 0.21, maxZ - minZ + 0.44], [centerX, ground + ceiling, (minZ + maxZ) / 2]);
  beam([0.5, 0.51, maxZ - minZ + 0.6], [minX, ground + 3.78, (minZ + maxZ) / 2]);
  beam([0.25, 0.28, maxZ - minZ], [maxX - 0.12, ground + 3.72, (minZ + maxZ) / 2]);
  beam([0.30, 0.42, GARAGE.doorHalf * 2 + 0.23], [GARAGE.doorX, ground + GARAGE.doorHeight + 0.18, aisleZ], '#4a5958');
  beam([0.33, 0.09, GARAGE.doorHalf * 2], [GARAGE.doorX, ground, aisleZ], '#9e9c8c');

  for (const sign of [-1, 1]) {
    const spanZ = aisleZ + sign * (GARAGE.doorHalf + wallSpan / 2);
    const sideZ = sign < 0 ? minZ + 0.12 : maxZ - 0.12;
    beam([0.26, 0.72, wallSpan], [GARAGE.doorX, ground + 0.36, spanZ], concrete);
    beam([0.26, 0.75, wallSpan], [GARAGE.doorX, ground + 3.52, spanZ], facade);
    beam([0.34, GARAGE.doorHeight + 0.15, 0.19], [GARAGE.doorX, ground + 1.58, aisleZ + sign * (GARAGE.doorHalf + 0.10)]);
    beam([maxX - minX, 0.67, 0.24], [centerX, ground + 0.335, sideZ], concrete);
    beam([maxX - minX + 0.22, 0.69, 0.36], [centerX, ground + 3.63, sideZ], facade);
    for (const x of [minX + 0.11, 14.7, 17.5, 20.3, maxX - 0.13]) {
      beam([0.16, 3.48, 0.24], [x, ground + 1.85, sideZ]);
    }
    beam([0.18, 3.45, 0.18], [maxX - 0.12, ground + 1.84, spanZ]);
    beam([0.15, 3.25, 0.13], [GARAGE.doorX, ground + 1.81, spanZ]);
    lights.push(box([maxX - minX - 0.75, 0.028, 0.13], [centerX, ground + 3.65, aisleZ + sign * 2.15], '#ece9df'));
    lights.push(box([maxX - minX - 1.35, 0.028, 0.07], [centerX, ground + 3.65, sign < 0 ? northZ : southZ], '#d9e7e2'));
  }
  beam([0.26, 3.68, maxZ - minZ], [maxX - 0.12, ground + 1.84, (minZ + maxZ) / 2], '#4c5c5c');
  beam([0.04, 0.06, maxZ - minZ - 0.48], [maxX - 0.265, ground + 1.55, (minZ + maxZ) / 2], amber);
  for (let z = minZ + 0.65; z < maxZ - 0.45; z += 0.58) {
    beam([0.085, 1.45, 0.09], [maxX - 0.26, ground + 0.77, z], '#5d6c69');
  }
  for (const [first, count, z] of [[13.4, 4, northZ], [14.7, 3, southZ]]) {
    for (let i = 0; i < count; i += 1) {
      const x = first + i * bay;
      decals.push(box([bay - 0.24, 0.012, 4.08], [x, ground + 0.012, z], '#4b5353'));
      for (const side of [-1, 1]) {
        decals.push(box([0.055, 0.012, 4.16], [x + side * (bay / 2 - 0.1), ground + 0.019, z], '#e4c193'));
        decals.push(box([bay - 0.2, 0.012, 0.055], [x, ground + 0.019, z + side * 2.05], '#e4c193'));
      }
    }
  }
  for (let x = minX + 0.58; x < maxX - 0.6; x += 1.14) {
    decals.push(box([0.49, 0.012, 0.078], [x, ground + 0.018, aisleZ], amber));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const mark = box([0.25, 0.012, 0.085], [minX + 0.25 + i * 0.25, ground + 0.018, aisleZ + side * 2.59], i % 2 ? steel : amber);
      decals.push(mark);
    }
  }
  return { shell: mergeColoredParts(shell), lights: mergeColoredParts(lights), decals: mergeColoredParts(decals) };
}

const slatCount = 24;
const slatHeight = GARAGE.doorHeight / slatCount;
const matrix = new THREE.Matrix4();
const slatColors = [new THREE.Color('#6b7e84'), new THREE.Color('#89999e')];

function RollerDoor() {
  const slats = useRef<THREE.InstancedMesh>(null);
  const opened = useRef<number | null>(null);
  const garage = useWalkStore((state) => state.garage.open);
  const reduced = useUIStore((state) => state.reducedMotion);
  useFrame((_, delta) => {
    const mesh = slats.current;
    if (!mesh) return;
    const goal = Number(garage);
    if (opened.current === goal) return;
    const previous = opened.current ?? 0;
    opened.current = reduced ? goal : THREE.MathUtils.clamp(previous + Math.sign(goal - previous) * delta * 1.52, 0, 1);
    const travel = opened.current * GARAGE.doorHeight;
    mesh.count = Math.max(0, Math.ceil((GARAGE.doorHeight - travel) / slatHeight));
    for (let i = 0; i < mesh.count; i += 1) {
      const bottom = i * slatHeight + travel;
      const height = Math.min(slatHeight - 0.008, GARAGE.doorHeight - bottom);
      mesh.setMatrixAt(i, matrix.makeScale(1, height, 1).setPosition(GARAGE.doorX, ground + bottom + height / 2, aisleZ));
      mesh.setColorAt(i, slatColors[Number(i % 4 === 0)]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <instancedMesh name="Showroom roller shutter" ref={slats} args={[undefined, undefined, slatCount]} frustumCulled={false}>
    <boxGeometry args={[0.11, 1, GARAGE.doorHalf * 2 - 0.025]} />
    <meshStandardMaterial metalness={0.48} roughness={0.38} />
  </instancedMesh>;
}

export function CarPark({ quality, snow }: { quality: GraphicsQuality; snow: boolean }) {
  const texture = useMemo(asphaltTexture, []);
  const road = useMemo(() => buildRoad(CAR_PARK_ROAD, 1.55), []);
  const raceRoad = useMemo(() => buildRoad(RACE_ACCESS_ROAD, 2.15), []);
  const models = useMemo(showroomGeometry, []);
  const open = useWalkStore((state) => state.garage.open);
  useEffect(() => () => { texture.dispose(); road.dispose(); raceRoad.dispose(); Object.values(models).forEach((geometry) => geometry.dispose()); }, [texture, road, raceRoad, models]);
  return <group name="Anh Em Auto showroom">
    <mesh position={[centerX, ground + 0.004, (minZ + maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      <meshStandardMaterial color="#707b7a" roughness={0.39} metalness={0.16} />
    </mesh>
    {[road, raceRoad].map((geometry) => <mesh key={geometry.id} geometry={geometry} receiveShadow>
      <meshStandardMaterial side={THREE.DoubleSide} map={texture} color={snow ? '#c3c8c9' : '#f0f0f0'} roughness={0.92} />
    </mesh>)}
    <mesh geometry={models.shell} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.69} /></mesh>
    <mesh geometry={models.decals}><meshStandardMaterial vertexColors roughness={0.6} /></mesh>
    <mesh geometry={models.lights}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    {[-1, 1].map((side) => <group key={side}>
      <mesh position={[centerX, ground + 1.96, side < 0 ? minZ + 0.12 : maxZ - 0.12]}>
        <boxGeometry args={[maxX - minX - 0.36, 2.57, 0.047]} />
        <meshPhysicalMaterial color="#537980" transparent opacity={0.24} depthWrite={false} metalness={0.25} roughness={0.19} />
      </mesh>
      <mesh position={[GARAGE.doorX, ground + 1.96, aisleZ + side * (GARAGE.doorHalf + wallSpan / 2)]}>
        <boxGeometry args={[0.047, 2.57, wallSpan]} />
        <meshPhysicalMaterial color="#537980" transparent opacity={0.28} depthWrite={false} roughness={0.21} />
      </mesh>
    </group>)}
    <group position={[maxX - 0.285, ground + 2.16, aisleZ]} rotation={[0, -Math.PI / 2, 0]}>
      <RideSign label="Anh Em Auto" position={[0, 0, 0.01]} size={[2.77, 0.5]} palette="garage" />
    </group>
    <pointLight position={[centerX - 2.6, ground + 3.38, aisleZ]} color="#ffe3bd" intensity={42} distance={11} />
    <pointLight position={[centerX + 3.1, ground + 3.4, aisleZ]} color="#c1e5ff" intensity={38} distance={10} />
    <RollerDoor />
    <group position={[minX - 0.29, ground + 3.79, aisleZ]} rotation={[0, -Math.PI / 2, 0]}>
      <RideSign label="Anh Em Auto" position={[0, 0, 0]} size={[3.17, 0.49]} palette="garage" />
    </group>
    <group position={[GARAGE.panelX + 0.28, ground, GARAGE.panelZ]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[0, 1.18, 0.02]} onClick={(event) => { if (interactWithGarage()) event.stopPropagation(); }}>
        <boxGeometry args={[0.38, 0.52, 0.14]} /><meshStandardMaterial color="#253638" />
      </mesh>
      <mesh position={[0, 1.24, 0.095]}><circleGeometry args={[0.069, 18]} /><meshBasicMaterial color={open ? '#95e0b5' : '#f3b677'} /></mesh>
    </group>
    <group position={[12.9, getTerrainHeight(12.9, 9.2), 9.2]} rotation={[0, -Math.PI / 6, 0]}>
      <mesh position={[0, 0.64, 0]}><boxGeometry args={[0.1, 1.27, 0.1]} /><meshStandardMaterial color={steel} /></mesh>
      <RideSign label="Đèo Mây →" position={[0, 1.44, 0.06]} size={[1.71, 0.39]} palette="garage" />
    </group>
  </group>;
}
