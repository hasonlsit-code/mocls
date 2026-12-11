import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { lodgeFloorY, LODGE, LODGE_FLOORS, LODGE_LIFT, LODGE_ROOMS, type LodgeFloor } from '../../config/lodge';
import { useWalkStore } from '../../stores/useWalkStore';
import type { GraphicsQuality } from '../../types';
import type { Point3 } from '../../utils/coloredGeometry';
import { Bicycle } from './MapRides';
import { buildLodgeRoom, buildLodgeShell } from './LodgeModels';

const building = buildLodgeShell();
const roomNames = ['Lodge kitchen', 'Lodge library', 'Lodge arcade', 'Lodge streaming studio', 'Lodge gym', 'Lodge coding room', 'Lodge cycling workshop', 'Lodge penthouse'];

function LodgeSign({ text, position, width, height, accent = '#d7a86d' }: { text: string; position: Point3; width: number; height: number; accent?: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 576;
    canvas.height = 130;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#233c3a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.strokeRect(10, 10, 556, 110);
      ctx.fillStyle = '#f4e3ca';
      ctx.font = 'bold 63px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 288, 68, 526);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [accent, text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position}>
    <planeGeometry args={[width, height]} />
    <meshBasicMaterial map={texture} />
  </mesh>;
}

function LodgeLamp({ position }: { position: Point3 }) {
  return <group position={position}>
    <mesh position={[0, 0.18, 0]}><cylinderGeometry args={[0.11, 0.17, 0.089, 6]} /><meshStandardMaterial color="#715741" /></mesh>
    <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.112, 0.096, 0.22, 6]} /><meshStandardMaterial color="#ffd59d" emissive="#ffbe70" emissiveIntensity={1.54} /></mesh>
    <mesh position={[0, -0.105, 0]}><cylinderGeometry args={[0.135, 0.10, 0.045, 6]} /><meshStandardMaterial color="#715741" /></mesh>
  </group>;
}

function LodgeElevator({ floor }: { floor: LodgeFloor }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const open = useWalkStore((state) => state.lodgeLift?.from === floor && state.lodgeLift.to === undefined);
  const localDoor = LODGE_LIFT.width / 4 - 0.03;
  useFrame((_, delta) => {
    const travel = open ? 0.63 : 0;
    if (left.current) left.current.position.x = THREE.MathUtils.damp(left.current.position.x, -localDoor - travel, 12, delta);
    if (right.current) right.current.position.x = THREE.MathUtils.damp(right.current.position.x, localDoor + travel, 12, delta);
  });
  return <group name="Lodge elevator cabin" position={[LODGE_LIFT.x, 0, LODGE_LIFT.doorZ]}>
    {[left, right].map((ref, index) => <group key={index} ref={ref} position={[index ? localDoor : -localDoor, 0, -0.041]}>
      <mesh position={[0, 1.25, 0]}><boxGeometry args={[1.145, 2.45, 0.085]} /><meshStandardMaterial color="#797364" roughness={0.65} metalness={0.25} /></mesh>
      <mesh position={[0, 1.25, 0.05]}><boxGeometry args={[0.91, 2.22, 0.022]} /><meshStandardMaterial color="#a48d73" roughness={0.52} metalness={0.24} /></mesh>
      <mesh position={[0, 1.26, 0.066]}><boxGeometry args={[0.035, 2.26, 0.024]} /><meshStandardMaterial color="#dcb276" roughness={0.42} metalness={0.41} /></mesh>
    </group>)}
    <LodgeSign text={`${floor}`} position={[0, 2.73, 0.136]} width={0.43} height={0.21} />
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
    <LodgeElevator floor={floor} />
    {floor === 7 && <>
      <group position={[-5.48, 0.12, -0.42]} rotation={[0, 0.17, 0]}><Bicycle quality={quality} id="bike-2" /></group>
      <group position={[-4.99, 0.12, 1.29]} rotation={[0, -0.15, 0]}><Bicycle quality={quality} id="bike-5" /></group>
    </>}
    {occupied && <>
      <pointLight position={[0, 2.39, -1.85]} color="#ffe4c3" intensity={14} distance={11} />
      <pointLight position={[3.45, 2.38, 0.36]} color="#ffe2bc" intensity={17} distance={8.5} />
      <pointLight position={[-3.95, 2.39, 1.28]} color={floor === 3 || floor === 4 || floor === 6 ? room.accent : '#ffe4bd'} intensity={20} distance={8} />
      <pointLight position={[LODGE_LIFT.x, 2.34, LODGE_LIFT.cabinZ]} color="#e8dec6" intensity={7} distance={4.6} />
    </>}
  </group>;
}

export function LodgeBuilding({ floor, quality, night }: { floor?: LodgeFloor; quality: GraphicsQuality; night: boolean }) {
  return <group name="Eight-story lodge" position={[LODGE.x, LODGE.base, LODGE.z]} rotation={[0, LODGE.yaw, 0]}>
    <mesh geometry={building.shell} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.82} /></mesh>
    <mesh geometry={building.porch} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
    {LODGE_FLOORS.map((level, index) => <mesh key={level} name={`Lodge floor ${level} facade`} geometry={building.windows[index]}>
      <meshStandardMaterial vertexColors color={floor === level ? '#a9c4cb' : night ? '#c8ad89' : '#99b8c1'}
        transparent opacity={floor === level ? 0.19 : 0.77} depthWrite={false} roughness={0.36} metalness={0.12}
        emissive={floor === level ? '#000000' : night ? LODGE_ROOMS[level].accent : '#375960'} emissiveIntensity={night ? 0.49 : 0.16} />
    </mesh>)}
    <LodgeSign text={LODGE.name} position={[0, 2.985, 6.244]} width={3.73} height={0.57} />
    <LodgeLamp position={[-1.47, 2.32, 5.57]} />
    <LodgeLamp position={[1.47, 2.32, 5.57]} />
    <pointLight position={[0, 2.23, 5.73]} color="#ffca8b" intensity={night ? 29 : 6} distance={7.5} />
    <LodgeInterior key={floor ?? 1} floor={floor ?? 1} quality={quality} occupied={floor !== undefined} />
  </group>;
}
