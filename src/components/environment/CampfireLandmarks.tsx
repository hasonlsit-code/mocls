import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { EnvironmentPresetConfig } from '../../config/environments';
import { isPierDeck, LANDMARKS, LANDMARK_PATHS, LANDMARK_SIGNS, POND_PIER } from '../../config/mapLandmarks';
import { canWalkAt, getTerrainHeight, pavilionFloorHeight, pierHeight } from '../../config/world';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box, gateModel, millModel, pavilionModel, pierModel, sailsModel, teaModel } from './LandmarkModels';

const trailColors = ['#756953', '#87775e', '#716857', '#958066', '#797a66'];

function trailModel(snow: boolean) {
  const parts: ColoredPart[] = [];
  let stone = 0;
  for (const route of LANDMARK_PATHS) {
    const curve = new THREE.CatmullRomCurve3(route.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const count = Math.ceil(curve.getLength() / 0.56);
    for (let i = 0; i <= count; i += 1) {
      const progress = i / count;
      const { x, z } = curve.getPointAt(progress);
      if (!canWalkAt(x, z) || isPierDeck(x, z)) continue;
      const direction = curve.getTangentAt(progress);
      const height = getTerrainHeight(x, z) + (snow ? 0.16 : 0.025);
      const width = 0.43 + stone % 4 * 0.073;
      parts.push({ geometry: new THREE.CylinderGeometry(0.52, 0.61, 1, 7), at: [x, height, z], scale: [width, 0.067, 0.40], rotation: [0, Math.atan2(direction.x, direction.z) + (stone % 3 - 1) * 0.15, 0], color: snow ? '#b9b9aa' : trailColors[stone % trailColors.length] });
      stone += 1;
    }
  }
  return mergeColoredParts(parts);
}

function carving(text: string, direction?: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = ctx.createLinearGradient(0, 0, 0, canvas.height);
    base.addColorStop(0, '#6c4931');
    base.addColorStop(1, '#483125');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#a7794e';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.strokeStyle = '#4a3125';
    ctx.lineWidth = 1.5;
    for (let row = 22; row < 132; row += 16) {
      ctx.beginPath();
      ctx.moveTo(13, row);
      ctx.bezierCurveTo(210, row - 8, 415, row + 12, 627, row + 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f7dfb5';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = direction ? 'bold 46px Georgia, serif' : 'bold 67px Georgia, serif';
    const x = direction ? canvas.width / 2 - direction * 31 : canvas.width / 2;
    ctx.fillText(text, x, canvas.height / 2 + 2, direction ? 466 : 552);
    if (direction) {
      ctx.font = 'bold 68px Georgia, serif';
      ctx.fillText(direction > 0 ? '→' : '←', direction > 0 ? 566 : 74, 69);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function CarvedSign({ text, at, width, height, direction, back = false }: { text: string; at: Point3; width: number; height: number; direction?: number; back?: boolean }) {
  const texture = useMemo(() => carving(text, direction), [text, direction]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={at} rotation={[0, back ? Math.PI : 0, 0]}>
    <planeGeometry args={[width, height]} />
    <meshStandardMaterial map={texture} roughness={0.86} emissive="#67462d" emissiveIntensity={0.16} />
  </mesh>;
}

function Lantern({ at, size, glow }: { at: Point3; size: number; glow: number }) {
  return <group position={at} scale={size}>
    <mesh position={[0, 0.02, 0]}>
      <cylinderGeometry args={[0.098, 0.114, 0.23, 7]} />
      <meshStandardMaterial color="#ffe7aa" emissive="#ffac54" emissiveIntensity={glow} roughness={0.53} />
    </mesh>
    <mesh position={[0, 0.158, 0]}>
      <coneGeometry args={[0.141, 0.107, 7]} />
      <meshStandardMaterial color="#514638" roughness={0.81} />
    </mesh>
    <mesh position={[0, -0.115, 0]}>
      <cylinderGeometry args={[0.126, 0.106, 0.051, 7]} />
      <meshStandardMaterial color="#544031" roughness={0.84} />
    </mesh>
  </group>;
}

function location(landmark: { x: number; z: number }, snow: boolean): Point3 {
  return [landmark.x, getTerrainHeight(landmark.x, landmark.z) + (snow ? 0.16 : 0), landmark.z];
}

export function CampfireLandmarks({ preset, quality, reducedMotion }: {
  preset: EnvironmentPresetConfig; quality: GraphicsQuality; reducedMotion: boolean;
}) {
  const snow = preset.snowDepth > 0;
  const cast = quality === 'high';
  const glow = preset.celestialType === 'moon' ? 1.55 : 0.73;
  const sails = useRef<THREE.Group>(null);
  const structures = useMemo(() => ({ gate: gateModel(snow), tea: teaModel(snow), mill: millModel(snow), pavilion: pavilionModel(snow), trail: trailModel(snow) }), [snow]);
  const sailsGeometry = useMemo(sailsModel, []);
  const pier = useMemo(pierModel, []);
  const signpost = useMemo(() => mergeColoredParts([
    box([0.11, 1.36, 0.11], [0, 0.66, 0], '#684936'),
    box([1.48, 0.32, 0.09], [0, 1.15, 0.045], '#4e382c'),
  ]), []);
  useEffect(() => () => Object.values(structures).forEach((geometry) => geometry.dispose()), [structures]);
  useEffect(() => () => { sailsGeometry.dispose(); pier.dispose(); signpost.dispose(); }, [sailsGeometry, pier, signpost]);

  useFrame((_, delta) => {
    if (sails.current && !reducedMotion) {
      sails.current.rotation.z -= Math.min(delta, 0.1) * (0.32 + Math.min(preset.wind, 2.4) * 0.16);
    }
  });

  return <group name="Bình Nguyên landmarks">
    <mesh name="Branching stone paths" geometry={structures.trail} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.94} />
    </mesh>
    {LANDMARK_SIGNS.map((sign) => <group key={sign.text} position={location(sign, snow)} rotation={[0, sign.yaw, 0]}>
      <mesh geometry={signpost} receiveShadow><meshStandardMaterial vertexColors roughness={0.88} /></mesh>
      <CarvedSign text={sign.text} direction={sign.direction} at={[0, 1.15, 0.093]} width={1.42} height={0.27} />
    </group>)}

    <group name="Bình Nguyên entrance gate" position={location(LANDMARKS.gate, snow)} rotation={[0, LANDMARKS.gate.yaw, 0]}>
      <mesh geometry={structures.gate} castShadow={cast} receiveShadow><meshStandardMaterial vertexColors roughness={0.87} /></mesh>
      <CarvedSign text="Bình Nguyên" at={[0, 2.48, 0.224]} width={2.05} height={0.374} />
      <CarvedSign text="Bình Nguyên" at={[0, 2.48, 0.12]} width={2.05} height={0.374} back />
      {[-1, 1].map((side) => <Lantern key={side} at={[side * 1.03, 1.99, 0.08]} size={0.81} glow={glow} />)}
    </group>

    <group name="Meadow tea stall" position={location(LANDMARKS.tea, snow)} rotation={[0, LANDMARKS.tea.yaw, 0]}>
      <mesh geometry={structures.tea} castShadow={cast} receiveShadow><meshStandardMaterial vertexColors roughness={0.82} /></mesh>
      <CarvedSign text="Quầy trà" at={[0, 2.12, 0.855]} width={0.93} height={0.23} />
      <Lantern at={[-0.87, 1.63, 0.53]} size={0.75} glow={glow} />
    </group>

    <group name="Cedar ridge windmill" position={location(LANDMARKS.mill, snow)} rotation={[0, LANDMARKS.mill.yaw, 0]}>
      <mesh geometry={structures.mill} castShadow={cast} receiveShadow><meshStandardMaterial vertexColors roughness={0.88} /></mesh>
      <mesh position={[0.37, 2.39, 0.808]}>
        <planeGeometry args={[0.19, 0.26]} />
        <meshStandardMaterial color="#ffd597" emissive="#eb9f49" emissiveIntensity={glow * 0.75} />
      </mesh>
      <group ref={sails} name="Turning windmill sails" position={[0, 3.45, 1.07]} rotation={[0, 0, 0.31]}>
        <mesh geometry={sailsGeometry} castShadow={cast}><meshStandardMaterial vertexColors roughness={0.84} /></mesh>
      </group>
    </group>

    <group name="Waterfall pavilion" position={[LANDMARKS.pavilion.x, pavilionFloorHeight - 0.0645, LANDMARKS.pavilion.z]} rotation={[0, LANDMARKS.pavilion.yaw, 0]}>
      <mesh geometry={structures.pavilion} castShadow={cast} receiveShadow><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
      {[-1, 1].map((side) => <Lantern key={side} at={[side * 0.83, 1.92, 0.99]} size={0.91} glow={glow} />)}
    </group>

    <group name="Walkable pond pier">
      <mesh geometry={pier} castShadow={cast} receiveShadow><meshStandardMaterial vertexColors roughness={0.86} /></mesh>
      {[-1, 1].map((side) => <Lantern key={side} at={[POND_PIER.x + side * (POND_PIER.halfLanding - 0.064), pierHeight(POND_PIER.length) + 0.80, POND_PIER.shoreZ - POND_PIER.length + 0.06]} size={0.65} glow={glow} />)}
    </group>
  </group>;
}
