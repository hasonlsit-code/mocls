import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { lodgeFloorY, LODGE, LODGE_ENTRY, LODGE_ENTRY_TRAVEL, LODGE_ROOF_Y, LODGE_ROOM_FLOORS, LODGE_ROOMS, LODGE_TOP_FLOOR, type LodgeFloor } from '../../config/lodge';
import { lodgeEntrance } from '../../stores/useWalkStore';
import { mergeColoredParts } from '../../utils/coloredGeometry';
import type { GraphicsQuality } from '../../types';
import type { Point3 } from '../../utils/coloredGeometry';
import { GymEquipment } from './GymEquipment';
import { Bicycle } from './MapRides';
import { LodgeElevator } from './LodgeElevator';
import { buildLodgeRoom, buildLodgeRooftop, buildLodgeShell, buildRoofLiftDoors } from './LodgeModels';
import { MeetingBoard } from './MeetingBoard';
import { applyWind } from './windMaterial';
import { box } from './LandmarkModels';

const building = buildLodgeShell();
const rooftop = buildLodgeRooftop();
const roofDoors = buildRoofLiftDoors();
const rooftopFoliage = applyWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), { amplitude: 0.05, height: 40, flutter: 0.025, speed: 1.4 });
const roomNames = ['Lodge kitchen', 'Lodge library', 'Lodge arcade', 'Lodge streaming studio', 'Lodge sports room', 'Lodge coding room',
  'Lodge cycling workshop', 'Lodge penthouse', 'Lodge gym', 'Lodge meeting room'];

function LodgeSign({ text, position, width, height, accent = '#d7a86d', glow = false }: {
  text: string; position: Point3; width: number; height: number; accent?: string; glow?: boolean;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 576 * (glow ? 2 : 1);
    canvas.height = 130 * (glow ? 2 : 1);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const scale = glow ? 2 : 1;
      ctx.scale(scale, scale);
      ctx.fillStyle = glow ? '#1c2423' : '#233c3a';
      ctx.fillRect(0, 0, 576, 130);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(10, 10, 556, 110);
      if (glow) {
        ctx.shadowColor = '#ffcf8a';
        ctx.shadowBlur = 18;
      }
      ctx.fillStyle = glow ? '#fff1d6' : '#f4e3ca';
      ctx.font = `bold ${glow ? 70 : 63}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 288, 68, 526);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, [accent, glow, text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position}>
    <planeGeometry args={[width, height]} />
    <meshBasicMaterial map={texture} toneMapped={!glow} />
  </mesh>;
}

const leafWidth = LODGE_ENTRY.width / 2 - 0.04;
const doorFrame = mergeColoredParts([
  ...[-1, 1].flatMap((side) => [
    box([0.055, 2.41, 0.07], [side * leafWidth / 2, 1.225, 0], '#4c4137'),
    box([leafWidth, 0.061, 0.07], [0, 1.225 + side * 1.18, 0], '#64513e'),
    box([0.039, 0.31, 0.04], [-0.18, 1.13, side * 0.061], '#c09b6e'),
  ]),
  box([leafWidth, 0.046, 0.06], [0, 0.88, 0], '#64513e'),
]);
const doorPane = new THREE.BoxGeometry(leafWidth, 2.35, 0.022).translate(0, 1.22, 0);

function LodgeEntryDoors() {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = lodgeEntrance.progress;
    const offset = leafWidth / 2 + 0.017 + LODGE_ENTRY_TRAVEL * p * p * (3 - 2 * p);
    if (left.current) left.current.position.x = -offset;
    if (right.current) right.current.position.x = offset;
  });
  return <group name="Anh Em Home automatic sliding doors" position={[0, 0, LODGE_ENTRY.z + 0.19]}>
    <mesh position={[0, 2.47, 0]}><boxGeometry args={[4.9, 0.095, 0.12]} /><meshStandardMaterial color="#423b35" /></mesh>
    <mesh position={[0, 2.41, 0.08]}><boxGeometry args={[0.21, 0.065, 0.07]} /><meshStandardMaterial color="#81c7a8" emissive="#57b88d" emissiveIntensity={0.7} /></mesh>
    {[-1, 1].map((side) => <group key={side} ref={side < 0 ? left : right} position={[side * (leafWidth / 2 + 0.017), 0, 0]} scale={[side, 1, 1]} dispose={null}>
      <mesh geometry={doorFrame}><meshStandardMaterial vertexColors metalness={0.5} roughness={0.42} /></mesh>
      <mesh geometry={doorPane}><meshStandardMaterial color="#80a9a5" transparent opacity={0.43} roughness={0.2} metalness={0.25} depthWrite={false} /></mesh>
    </group>)}
  </group>;
}

function LodgeLamp({ position }: { position: Point3 }) {
  return <group position={position}>
    <mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.11, 0.17, 0.089, 6]} /><meshStandardMaterial color="#715741" /></mesh>
    <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.112, 0.096, 0.22, 6]} /><meshStandardMaterial color="#ffd59d" emissive="#ffbe70" emissiveIntensity={1.54} /></mesh>
    <mesh position={[0, -0.105, 0]}><cylinderGeometry args={[0.135, 0.10, 0.045, 6]} /><meshStandardMaterial color="#715741" /></mesh>
  </group>;
}

function LodgeInterior({ floor, quality, occupied }: { floor: LodgeFloor; quality: GraphicsQuality; occupied: boolean }) {
  const room = LODGE_ROOMS[floor];
  const geometry = useMemo(() => buildLodgeRoom(floor), [floor]);
  useEffect(() => () => {
    geometry.furniture.dispose();
    geometry.glow.dispose();
  }, [geometry]);

  return <group name={roomNames[floor - 1]} position={[0, lodgeFloorY(floor) - LODGE.base, 0]}>
    <mesh geometry={geometry.furniture} receiveShadow castShadow={quality === 'high'}><meshStandardMaterial vertexColors roughness={0.79} /></mesh>
    <mesh geometry={geometry.glow}><meshBasicMaterial vertexColors /></mesh>
    <LodgeSign text={room.name} accent={room.accent} position={[0, 2.67, -4.42]} width={3.05} height={0.47} />
    {floor === 7 && <>
      <group position={[-5.48, 0.12, -0.42]} rotation={[0, 0.17, 0]}><Bicycle quality={quality} id="bike-2" /></group>
      <group position={[-4.99, 0.12, 1.29]} rotation={[0, -0.15, 0]}><Bicycle quality={quality} id="bike-5" /></group>
    </>}
    {floor === 9 && <GymEquipment />}
    {floor === 10 && <MeetingBoard />}
    {occupied && <>
      <pointLight position={[0, 2.39, -1.85]} color="#ffe4c3" intensity={14} distance={11} />
      <pointLight position={[3.45, 2.38, 0.36]} color={floor === 9 ? '#eef4ff' : '#ffe2bc'} intensity={17} distance={8.5} />
      <pointLight position={[-3.95, 2.39, 1.28]} color={floor === 3 || floor === 4 || floor === 6 ? room.accent : '#ffe4bd'} intensity={20} distance={8} />
    </>}
  </group>;
}

export function LodgeBuilding({ floor, quality, night }: { floor?: LodgeFloor; quality: GraphicsQuality; night: boolean }) {
  const onRoof = floor === LODGE_TOP_FLOOR;
  return <group name="Anh Em Home" position={[LODGE.x, LODGE.base, LODGE.z]} rotation={[0, LODGE.yaw, 0]}>
    <mesh geometry={building.shell} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.82} /></mesh>
    <mesh geometry={building.porch} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
    <mesh geometry={building.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    <mesh name="Balcony and roof glass" geometry={building.railGlass}>
      <meshPhysicalMaterial vertexColors transparent opacity={0.28} roughness={0.06} metalness={0.1} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    {LODGE_ROOM_FLOORS.map((level, index) => <mesh key={level} name={`Lodge floor ${level} facade`} geometry={building.windows[index]}>
      <meshStandardMaterial vertexColors color={floor === level ? '#a9c4cb' : night ? '#c8ad89' : '#99b8c1'}
        transparent opacity={floor === level ? 0.19 : 0.77} depthWrite={false} roughness={0.36} metalness={0.12}
        emissive={floor === level ? '#000000' : night ? LODGE_ROOMS[level].accent : '#375960'} emissiveIntensity={night ? 0.49 : 0.16} />
    </mesh>)}
    <LodgeSign text={LODGE.name} position={[0, 2.93, 6.33]} width={3.2} height={0.46} />
    <LodgeSign text={LODGE.name.toUpperCase()} position={[0, LODGE_ROOF_Y - 0.42, LODGE.halfDepth + 0.115]} width={5.4} height={0.62} accent="#e0b36f" glow />
    <LodgeEntryDoors />
    <LodgeLamp position={[-1.47, 2.32, 5.57]} />
    <LodgeLamp position={[1.47, 2.32, 5.57]} />
    <pointLight position={[0, 2.23, 5.73]} color="#ffca8b" intensity={night ? 29 : 6} distance={7.5} />

    <group name="Roof terrace">
      <mesh geometry={rooftop.furniture} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.8} /></mesh>
      <mesh geometry={rooftop.foliage} material={rooftopFoliage} castShadow={quality === 'high'} />
      <mesh geometry={rooftop.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      {!onRoof && <mesh geometry={roofDoors}><meshStandardMaterial vertexColors metalness={0.8} roughness={0.35} /></mesh>}
      {onRoof && <>
        <pointLight position={[3.5, LODGE_ROOF_Y + 2.3, -3.0]} color="#ffd9a0" intensity={night ? 16 : 4} distance={7} />
        <pointLight position={[0, LODGE_ROOF_Y + 2.2, 2.0]} color="#ffe6c0" intensity={night ? 12 : 3} distance={8} />
      </>}
    </group>

    {!onRoof && <LodgeInterior key={floor ?? 1} floor={floor ?? 1} quality={quality} occupied={floor !== undefined} />}
    {/* The car lives outside the keyed room so its doors keep their state when it arrives at another floor. */}
    {floor !== undefined && <group position={[0, lodgeFloorY(floor) - LODGE.base, 0]}><LodgeElevator floor={floor} /></group>}
  </group>;
}
