import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAP_RIDES, SWING } from '../../config/mapRides';
import { getWalkingHeight } from '../../config/world';
import { useWalkStore, walkFrame } from '../../stores/useWalkStore';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

const wood = '#886049';
const timber = '#644735';
const boards = ['#987052', '#aa7a53', '#986749'];
const paint = '#2c7975';
const deepPaint = '#205453';
const bronze = '#c5945a';
const brass = '#d9b77e';
const iron = '#313937';
const lanternColor = '#ffd397';

function round(radius: number, height: number, at: Point3, color: string, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.CylinderGeometry(radius, radius, height, 14), at, color, rotation };
}

function rounded(size: Point3, at: Point3, color: string, edge = 0.045, rotation?: Point3): ColoredPart {
  return { geometry: new RoundedBoxGeometry(...size, 2, edge), at, color, rotation };
}

function beam(from: Point3, to: Point3, thickness: number, color: string): ColoredPart {
  const delta = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = new THREE.BoxGeometry(thickness, delta.length(), thickness);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
  return { geometry, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color };
}

function roadsterBody() {
  const parts: ColoredPart[] = [
    rounded([1.17, 0.25, 2.24], [0, 0.415, 0], deepPaint, 0.08),
    rounded([1.06, 0.40, 0.91], [0, 0.633, 0.681], paint, 0.115),
    rounded([0.92, 0.34, 0.60], [0, 0.57, -0.834], paint, 0.08),
    rounded([0.81, 0.075, 1.04], [0, 0.346, -0.19], '#524c46'),
    rounded([0.54, 0.18, 0.050], [0, 0.646, 1.137], '#272a28', 0.026),
    rounded([1.23, 0.089, 0.12], [0, 0.365, 1.178], bronze),
    rounded([1.21, 0.088, 0.13], [0, 0.369, -1.152], bronze),
    rounded([0.99, 0.038, 0.69], [0, 0.837, 0.61], '#4a9086'),
    rounded([0.023, 0.021, 0.69], [0, 0.856, 0.61], brass, 0.008),
    rounded([0.91, 0.079, 0.084], [0, 0.865, 0.218], bronze),
    rounded([0.92, 0.050, 0.048], [0, 1.222, 0.159], iron),
    rounded([0.22, 0.095, 0.029], [0, 0.505, -1.149], '#e9d3a4', 0.009),
  ];
  for (const side of [-1, 1]) {
    parts.push(rounded([0.174, 0.37, 0.92], [side * 0.477, 0.58, -0.214], paint, 0.065));
    parts.push(rounded([0.134, 0.065, 0.89], [side * 0.586, 0.351, -0.147], iron));
    parts.push(rounded([0.042, 0.035, 0.83], [side * 0.566, 0.677, -0.217], brass, 0.018));
    parts.push(rounded([0.094, 0.034, 0.12], [side * 0.572, 0.722, -0.307], bronze));
    parts.push(beam([side * 0.443, 0.881, 0.229], [side * 0.44, 1.224, 0.159], 0.049, iron));
    parts.push(rounded([0.34, 0.10, 0.34], [side * 0.225, 0.681, -0.245], '#be8559', 0.055));
    parts.push(rounded([0.33, 0.33, 0.087], [side * 0.225, 0.821, -0.406], '#c28e68', 0.043, [-0.16, 0, 0]));
    parts.push(round(0.133, 0.115, [side * 0.462, 0.704, 1.092], bronze, [Math.PI / 2, 0, 0]));
    for (const front of [-0.79, 0.80]) {
      for (let segment = 0; segment <= 6; segment += 1) {
        const a = 0.24 + segment * 0.445;
        parts.push(rounded([0.23, 0.063, 0.158], [side * 0.623, 0.291 + Math.sin(a) * 0.328, front + Math.cos(a) * 0.328], paint, 0.023, [Math.PI / 2 - a, 0, 0]));
      }
    }
  }
  for (let slat = -4; slat <= 4; slat += 1) parts.push(box([0.018, 0.15, 0.018], [slat * 0.052, 0.644, 1.165], brass));
  parts.push({ geometry: new THREE.TorusGeometry(0.117, 0.016, 6, 18), at: [0.225, 0.989, 0.157], color: '#44392e', rotation: [0.48, 0, 0] });
  parts.push(beam([0.225, 0.925, 0.249], [0.225, 0.989, 0.157], 0.038, bronze));
  return mergeColoredParts(parts);
}

function roadsterWheel() {
  const parts: ColoredPart[] = [
    { geometry: new THREE.TorusGeometry(0.205, 0.08, 10, 26), at: [0, 0, 0], color: '#282827', scale: [1, 1, 1.18], rotation: [0, Math.PI / 2, 0] },
    round(0.171, 0.132, [0, 0, 0], '#a67c52', [0, 0, Math.PI / 2]),
  ];
  for (const side of [-1, 1]) {
    parts.push({ geometry: new THREE.TorusGeometry(0.144, 0.018, 7, 20), at: [side * 0.073, 0, 0], color: '#d4b98a', rotation: [0, Math.PI / 2, 0] });
    parts.push(round(0.064, 0.044, [side * 0.073, 0, 0], '#795d45', [0, 0, Math.PI / 2]));
    for (let i = 0; i < 6; i += 1) {
      const angle = i * Math.PI / 3;
      parts.push(beam([side * 0.078, Math.cos(angle) * 0.047, Math.sin(angle) * 0.047], [side * 0.078, Math.cos(angle) * 0.133, Math.sin(angle) * 0.133], 0.025, '#edcb90'));
    }
  }
  return mergeColoredParts(parts);
}

function buildSwingSeat() {
  const parts: ColoredPart[] = [];
  for (const side of [-1, 1]) {
    const x = side * 0.56;
    parts.push(beam([x, SWING.line + 0.02, 0], [x, 0.14, 0.192], 0.024, '#bf9b71'));
    parts.push(beam([x, SWING.line + 0.02, 0], [x, 0.25, -0.246], 0.024, '#bf9b71'));
    parts.push(rounded([0.076, 0.088, 0.47], [x, 0.138, -0.014], wood, 0.025));
    parts.push(beam([x, 0.067, 0.14], [x, 0.14, 0.18], 0.052, timber));
    parts.push(beam([x, -0.001, -0.22], [x, 0.44, -0.264], 0.075, timber));
  }
  for (let row = 0; row < 5; row += 1) parts.push(rounded([1.19, 0.07, 0.104], [0, 0.015, (row - 2) * 0.105], boards[row % 3], 0.025));
  for (let row = 0; row < 4; row += 1) parts.push(rounded([1.13, 0.090, 0.073], [0, 0.129 + row * 0.093, -0.252 - row * 0.014], boards[(row + 1) % 3], 0.024));
  parts.push(rounded([0.96, 0.057, 0.39], [0, 0.075, 0.018], '#949e77', 0.023));
  return mergeColoredParts(parts);
}

function buildSwingFrame() {
  const parts: ColoredPart[] = [];
  for (const side of [-1, 1]) {
    const x = side * 1.22;
    for (const front of [-0.72, 0.72]) {
      parts.push(box([0.29, 0.15, 0.27], [x, 0.065, front], '#777366'));
      parts.push(beam([x, 0.075, front], [x, SWING.hinge + 0.09, 0], 0.165, timber));
    }
    parts.push(beam([x, 0.86, -0.49], [x, 0.86, 0.49], 0.108, wood));
    parts.push(beam([x, 1.94, 0.175], [side * 0.94, SWING.hinge + 0.06, 0], 0.105, wood));
  }
  parts.push(rounded([2.96, 0.22, 0.203], [0, SWING.hinge + 0.12, 0], wood, 0.035));
  parts.push(rounded([2.76, 0.053, 0.253], [0, SWING.hinge + 0.243, 0], '#a87b50', 0.029));
  for (const x of [-0.56, 0.56]) parts.push(round(0.053, 0.07, [x, SWING.hinge + 0.046, 0], iron));
  return mergeColoredParts(parts);
}

function buildGarage(snow: boolean) {
  const parts: ColoredPart[] = [];
  for (const x of [-1.43, 1.43]) {
    for (const z of [-2.64, -0.52]) {
      parts.push(box([0.285, 0.15, 0.267], [x, 0.07, z], '#72695a'));
      parts.push(box([0.182, 2.74, 0.182], [x, 1.43, z], timber));
    }
    parts.push(beam([x, 2.14, -0.52], [x, 2.63, -0.95], 0.096, wood));
  }
  for (let i = 0; i < 13; i += 1) {
    const x = (i - 6) * 0.222;
    parts.push(box([0.215, 0.62, 0.063], [x, 0.34, -2.8], boards[i % boards.length]));
    parts.push(box([0.254, 0.064, 2.76], [x * 1.1, 2.84, -1.66], ['#4b5b56', '#566c5e', '#5d6e62'][i % 3], [-0.14, 0, 0]));
    if (snow) parts.push(box([0.251, 0.04, 2.68], [x * 1.1, 2.893, -1.66], '#e1ebea', [-0.14, 0, 0]));
  }
  parts.push(box([3.08, 0.18, 0.147], [0, 2.64, -0.52], wood));
  for (const x of [-1.23, 1.23]) parts.push(box([0.041, 0.027, 2.29], [x, 0.048, -0.96], '#b1a481'));
  parts.push(rounded([0.45, 0.37, 0.43], [-0.98, 0.2, -2.28], boards[0], 0.018));
  parts.push(rounded([0.43, 0.21, 0.36], [0.97, 0.12, -2.43], boards[1], 0.023));
  return mergeColoredParts(parts);
}

const carBody = roadsterBody();
const wheel = roadsterWheel();
const seat = buildSwingSeat();
const frame = buildSwingFrame();

export function Roadster({ quality, speed = 0, steer = 0, local = false, children }: {
  quality: GraphicsQuality; speed?: number; steer?: number; local?: boolean; children?: ReactNode;
}) {
  const wheels = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const live = local ? walkFrame.pose?.ride : null;
    const currentSpeed = live?.kind === 'car' ? live.speed : speed;
    const currentSteer = live?.kind === 'car' ? live.steer : steer;
    wheels.current?.children.forEach((pivot, i) => {
      pivot.rotation.y = i < 2 ? THREE.MathUtils.damp(pivot.rotation.y, -currentSteer * 0.41, 16, delta) : 0;
      pivot.children[0].rotation.x = (pivot.children[0].rotation.x + currentSpeed * delta / 0.285) % (Math.PI * 2);
    });
  });
  return <group name="Vintage teal roadster">
    <mesh geometry={carBody} castShadow={quality !== 'low'} receiveShadow><meshStandardMaterial vertexColors roughness={0.56} metalness={0.13} /></mesh>
    <group ref={wheels}>
      {[[ -0.638, 0.80 ], [ 0.638, 0.80 ], [ -0.638, -0.79 ], [ 0.638, -0.79 ]].map(([x, z]) => <group key={`${x} ${z}`} position={[x, 0.291, z]}>
        <mesh geometry={wheel} castShadow={quality === 'high'}><meshStandardMaterial vertexColors roughness={0.78} /></mesh>
      </group>)}
    </group>
    <mesh position={[0, 1.049, 0.192]} rotation={[0.198, 0, 0]}>
      <planeGeometry args={[0.83, 0.314]} />
      <meshStandardMaterial color="#a6d4d2" opacity={0.21} transparent depthWrite={false} side={THREE.DoubleSide} roughness={0.24} />
    </mesh>
    {[-1, 1].map((side) => <group key={side}>
      <mesh position={[side * 0.462, 0.704, 1.152]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.096, 0.102, 0.029, 12]} />
        <meshStandardMaterial color="#fff0bd" emissive="#ffd179" emissiveIntensity={1.23} roughness={0.34} />
      </mesh>
      <mesh position={[side * 0.453, 0.531, -1.144]}><boxGeometry args={[0.11, 0.069, 0.030]} /><meshStandardMaterial color="#f27251" emissive="#aa3726" emissiveIntensity={0.62} /></mesh>
    </group>)}
    {children}
  </group>;
}

export function SwingSeat({ angle = 0, local = false, quality, children }: { angle?: number; local?: boolean; quality: GraphicsQuality; children?: ReactNode }) {
  const hinge = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const live = local ? walkFrame.pose?.ride : null;
    if (hinge.current) hinge.current.rotation.x = live?.kind === 'swing' ? live.angle : THREE.MathUtils.damp(hinge.current.rotation.x, angle, 21, delta);
  });
  return <group ref={hinge} name="Suspended swing bench" position={[0, SWING.hinge, 0]}>
    <group position={[0, -SWING.line, 0]}>
      <mesh geometry={seat} castShadow={quality !== 'low'} receiveShadow><meshStandardMaterial vertexColors roughness={0.84} /></mesh>
      {children}
    </group>
  </group>;
}

function GarageSign() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#4e382c';
      ctx.fillRect(0, 0, 384, 96);
      ctx.strokeStyle = '#b68152';
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, 370, 82);
      ctx.font = 'bold 49px Georgia, serif';
      ctx.fillStyle = '#f6dfb8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Bãi xe', 192, 49);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={[0, 2.636, -0.444]}>
    <planeGeometry args={[0.95, 0.176]} />
    <meshStandardMaterial map={texture} roughness={0.87} emissive="#473426" emissiveIntensity={0.26} />
  </mesh>;
}

function RideLantern({ position }: { position: Point3 }) {
  return <group position={position}>
    <mesh position={[0, 0.16, 0]}>
      <cylinderGeometry args={[0.025, 0.025, 0.18, 8]} />
      <meshStandardMaterial color={iron} />
    </mesh>
    <mesh position={[0, 0.086, 0]}>
      <cylinderGeometry args={[0.067, 0.125, 0.061, 6]} />
      <meshStandardMaterial color={bronze} metalness={0.35} roughness={0.65} />
    </mesh>
    <mesh>
      <cylinderGeometry args={[0.079, 0.072, 0.139, 6]} />
      <meshStandardMaterial color={lanternColor} emissive={lanternColor} emissiveIntensity={1.25} />
    </mesh>
    <mesh position={[0, -0.079, 0]}>
      <cylinderGeometry args={[0.092, 0.082, 0.037, 6]} />
      <meshStandardMaterial color={bronze} metalness={0.35} roughness={0.65} />
    </mesh>
    <pointLight color={lanternColor} intensity={11} distance={5.5} position={[0, -0.18, 0]} />
  </group>;
}

export function RideLandmarks({ quality, snow }: { quality: GraphicsQuality; snow: boolean }) {
  const local = useWalkStore((state) => state.localPose?.ride?.kind);
  const carInUse = useWalkStore((state) => Object.values(state.peers).some((peer) => peer.pose.ride?.kind === 'car'));
  const swingInUse = useWalkStore((state) => Object.values(state.peers).some((peer) => peer.pose.ride?.kind === 'swing'));
  const garage = useMemo(() => buildGarage(snow), [snow]);
  useEffect(() => () => garage.dispose(), [garage]);
  const car = MAP_RIDES.car;
  const swing = MAP_RIDES.swing;
  return <>
    <group name="Roadster timber garage" position={[car.x, getWalkingHeight(car.x, car.z), car.z]} rotation={[0, car.yaw, 0]}>
      <mesh geometry={garage} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.86} /></mesh>
      <GarageSign />
      <RideLantern position={[0.92, 2.34, -0.52]} />
      {!carInUse && local !== 'car' && <Roadster quality={quality} />}
    </group>
    <group name="Meadow swing frame" position={[swing.x, getWalkingHeight(swing.x, swing.z), swing.z]} rotation={[0, swing.yaw, 0]}>
      <mesh geometry={frame} castShadow={quality !== 'low'} receiveShadow><meshStandardMaterial vertexColors roughness={0.84} /></mesh>
      <RideLantern position={[0.98, 2.26, 0]} />
      {!swingInUse && local !== 'swing' && <SwingSeat quality={quality} />}
    </group>
  </>;
}
