import { type MutableRefObject, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BICYCLE_PEDALS, BIKE_COLORS, BIKE_IDS, BIKE_PARKING, getRideId, isCarId, MAP_RIDES, RIDE_IDS, SWING, type BikeId, type CarId } from '../../config/mapRides';
import { ModernCar } from './CarModels';
import { CarPark } from './CarPark';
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

function tube(from: Point3, to: Point3, radius: number, color: string): ColoredPart {
  const delta = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), 10);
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
    parts.push(round(0.106, 0.025, [side * 0.462, 0.704, 1.154], '#fff1c6', [Math.PI / 2, 0, 0]));
    parts.push(rounded([0.14, 0.052, 0.035], [side * 0.36, 0.592, -1.153], '#c33829', 0.012));
    parts.push(rounded([0.085, 0.039, 0.109], [side * 0.54, 0.907, 0.224], bronze, 0.017));
    for (let vent = 0; vent < 5; vent += 1) {
      parts.push(rounded([0.126, 0.017, 0.022], [side * 0.28, 0.866, 0.39 + vent * 0.067], deepPaint, 0.005));
    }
    for (const front of [-0.79, 0.80]) {
      for (let segment = 0; segment <= 6; segment += 1) {
        const a = 0.24 + segment * 0.445;
        parts.push(rounded([0.23, 0.063, 0.158], [side * 0.623, 0.291 + Math.sin(a) * 0.328, front + Math.cos(a) * 0.328], paint, 0.023, [Math.PI / 2 - a, 0, 0]));
      }
    }
  }
  parts.push(rounded([0.84, 0.13, 0.12], [0, 0.848, 0.103], '#624b39', 0.028));
  for (const [x, radius] of [[-0.16, 0.048], [-0.036, 0.067], [0.13, 0.043]]) {
    parts.push(round(radius + 0.011, 0.025, [x, 0.881, 0.043], brass, [Math.PI / 2, 0, 0]));
    parts.push(round(radius, 0.016, [x, 0.881, 0.026], '#2d3536', [Math.PI / 2, 0, 0]));
    parts.push(box([0.009, radius * 0.82, 0.008], [x, 0.889, 0.015], '#efd1a1'));
  }
  for (const side of [-1, 1]) {
    parts.push(box([0.025, 0.034, 0.83], [side * 0.535, 0.614, -0.21], '#b3a07a'));
    parts.push(round(0.039, 0.125, [side * 0.415, 0.36, -1.165], '#9b8b72', [Math.PI / 2, 0, 0]));
    parts.push(round(0.028, 0.013, [side * 0.415, 0.36, -1.233], iron, [Math.PI / 2, 0, 0]));
    for (let seam = 0; seam < 5; seam += 1) {
      parts.push(box([0.268, 0.008, 0.014], [side * 0.225, 0.731, -0.37 + seam * 0.06], '#795238'));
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

const bicycleWheelRadius = 0.327;
const bicycleRubber = '#292827';
const bicycleLeather = '#785039';

function buildBicycleWheel() {
  const parts: ColoredPart[] = [
    { geometry: new THREE.TorusGeometry(0.293, 0.032, 8, 28), at: [0, 0, 0], color: bicycleRubber, rotation: [0, Math.PI / 2, 0] },
    { geometry: new THREE.TorusGeometry(0.272, 0.013, 6, 28), at: [0, 0, 0], color: '#d3bc96', rotation: [0, Math.PI / 2, 0] },
    round(0.032, 0.125, [0, 0, 0], bronze, [0, 0, Math.PI / 2]),
  ];
  for (let i = 0; i < 12; i += 1) {
    const a = i * Math.PI / 6;
    parts.push(tube([i % 2 === 0 ? -0.038 : 0.038, 0, 0], [0, 0.27 * Math.cos(a), 0.27 * Math.sin(a)], 0.0048, '#b6b7ae'));
  }
  return mergeColoredParts(parts);
}

function bicycleFender(z: number, y: number, color: string) {
  return { geometry: new THREE.TorusGeometry(0.354, 0.012, 6, 18, Math.PI * 0.92), at: [0, y, z] as Point3,
    color, rotation: [0, Math.PI / 2, 0] as Point3, scale: [1, 1, 3.85] as Point3 };
}

function buildBicycleFrame(color: string) {
  const rear: Point3 = [0, bicycleWheelRadius, -0.704];
  const seat: Point3 = [0, 0.798, -0.287];
  const crank: Point3 = [0, BICYCLE_PEDALS.y, BICYCLE_PEDALS.z];
  const head: Point3 = [0, 0.882, 0.355];
  const parts: ColoredPart[] = [
    tube(crank, [0, 0.749, 0.42], 0.035, color),
    tube([0, 0.666, -0.211], head, 0.029, color),
    tube(crank, seat, 0.028, color),
    tube(seat, [0, 0.89, -0.309], 0.019, brass),
    tube([0, 0.758, 0.411], head, 0.042, color),
    rounded([0.227, 0.053, 0.272], [0, 0.9, -0.288], bicycleLeather, 0.023),
    rounded([0.164, 0.022, 0.263], [0, 0.86, -0.29], iron, 0.01),
    bicycleFender(rear[2], rear[1], color),
    rounded([0.117, 0.059, 0.063], [0, 0.603, -0.974], '#a1362b', 0.015),
    round(0.111, 0.026, [0.066, crank[1], crank[2]], brass, [0, 0, Math.PI / 2]),
    tube([0.082, rear[1] + 0.067, rear[2]], [0.082, crank[1] + 0.088, crank[2]], 0.012, iron),
    tube([0.082, rear[1] - 0.045, rear[2]], [0.082, crank[1] - 0.078, crank[2]], 0.0095, iron),
  ];
  for (const side of [-1, 1]) {
    parts.push(tube([0.063 * side, rear[1], rear[2]], [0.047 * side, crank[1], crank[2]], 0.02, color));
    parts.push(tube([0.063 * side, rear[1], rear[2]], seat, 0.015, color));
    parts.push(tube([0.101 * side, 0.706, -0.486], [0.101 * side, 0.706, -0.917], 0.012, iron));
    parts.push(tube([0.101 * side, 0.706, -0.779], [0.078 * side, rear[1], rear[2]], 0.009, iron));
  }
  for (const z of [-0.49, -0.62, -0.75, -0.9]) parts.push(tube([-0.101, 0.708, z], [0.101, 0.708, z], 0.01, brass));
  return mergeColoredParts(parts);
}

const forkY = 0.877;
const forkZ = 0.358;
const wheelY = bicycleWheelRadius - forkY;
const wheelZ = 0.713 - forkZ;

function buildBicycleFork(color: string) {
  const parts: ColoredPart[] = [
    tube([0, -0.14, 0.073], [0, 0.185, -0.087], 0.029, brass),
    tube([0, 0.185, -0.087], [0, 0.168, -0.178], 0.022, iron),
    bicycleFender(wheelZ, wheelY, color),
    rounded([0.119, 0.115, 0.106], [0, -0.09, 0.147], brass, 0.038),
  ];
  for (const side of [-1, 1]) {
    const bent: Point3 = [side * 0.074, -0.32, 0.115];
    parts.push(tube([side * 0.059, -0.12, 0.031], bent, 0.022, color));
    parts.push(tube(bent, [side * 0.071, wheelY, wheelZ], 0.018, color));
    parts.push(tube([0, 0.17, -0.153], [side * 0.158, 0.166, -0.166], 0.017, brass));
    parts.push(tube([side * 0.149, 0.166, -0.166], [side * 0.218, 0.144, -0.227], 0.024, bicycleLeather));
  }
  return mergeColoredParts(parts);
}

function buildBicycleRack() {
  const parts: ColoredPart[] = [box([7.93, 0.14, 0.18], [0, 0.13, -1.32], wood)];
  for (const side of [-1, 1]) {
    parts.push(box([0.26, 0.19, 0.25], [side * 3.89, 0.07, -1.32], '#777366'));
    parts.push(rounded([0.154, 2.12, 0.152], [side * 3.89, 1.12, -1.32], timber, 0.025));
    parts.push(beam([side * 3.89, 1.87, -1.32], [side * 3.46, 2.11, -1.32], 0.093, wood));
  }
  parts.push(rounded([7.96, 0.14, 0.16], [0, 2.15, -1.32], wood, 0.027));
  for (let i = -3; i <= 3; i += 1) {
    for (const edge of [-1, 1]) parts.push(tube([i * 1.14 + edge * 0.085, 0.067, -1.04], [i * 1.14 + edge * 0.085, 0.219, -1.31], 0.024, bronze));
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

const carBody = roadsterBody();
const wheel = roadsterWheel();
const seat = buildSwingSeat();
const frame = buildSwingFrame();
const bikeWheel = buildBicycleWheel();
const bicycles = Object.fromEntries(BIKE_IDS.map((id) => [id, {
  frame: buildBicycleFrame(BIKE_COLORS[id]), fork: buildBicycleFork(BIKE_COLORS[id]),
}])) as Record<BikeId, { frame: THREE.BufferGeometry; fork: THREE.BufferGeometry }>;
const bikeRack = buildBicycleRack();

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

/** Any drivable car; the original roadster keeps its vintage model. */
export function Car({ id, quality, speed = 0, steer = 0, local = false, children }: {
  id: CarId; quality: GraphicsQuality; speed?: number; steer?: number; local?: boolean; children?: ReactNode;
}) {
  if (id === 'car') return <Roadster quality={quality} speed={speed} steer={steer} local={local}>{children}</Roadster>;
  return <ModernCar id={id} quality={quality} speed={speed} steer={steer} local={local}>{children}</ModernCar>;
}

export function Bicycle({ id, quality, speed = 0, steer = 0, local = false, pedalAngle, children }: {
  id: BikeId; quality: GraphicsQuality; speed?: number; steer?: number; local?: boolean; pedalAngle?: MutableRefObject<number>; children?: ReactNode;
}) {
  const frontWheel = useRef<THREE.Mesh>(null);
  const rearWheel = useRef<THREE.Mesh>(null);
  const fork = useRef<THREE.Group>(null);
  const pedals = useRef<THREE.Group>(null);
  const { frame, fork: front } = bicycles[id];
  const pedalShape = <boxGeometry args={[0.1, 0.022, 0.083]} />;

  useFrame((_, delta) => {
    if (!pedalAngle) return;
    const live = local ? walkFrame.pose?.ride : null;
    const pace = live?.kind === 'bike' ? live.speed : speed;
    const turn = live?.kind === 'bike' ? live.steer : steer;
    if (fork.current) fork.current.rotation.y = THREE.MathUtils.damp(fork.current.rotation.y, -turn * 0.52, 16, delta);
    for (const wheel of [frontWheel.current, rearWheel.current]) {
      if (wheel) wheel.rotation.x = (wheel.rotation.x + pace * delta / bicycleWheelRadius) % (Math.PI * 2);
    }
    pedalAngle.current = (pedalAngle.current + pace * delta * 1.67) % (Math.PI * 2);
    if (pedals.current) {
      for (const [i, pedal] of pedals.current.children.entries()) {
        const angle = pedalAngle.current + i * Math.PI;
        pedal.rotation.x = angle;
        pedal.children[1].rotation.x = -angle;
      }
    }
  });

  return <group name={`Meadow bicycle ${id}`}>
    <mesh geometry={frame} castShadow={quality !== 'low'}><meshStandardMaterial vertexColors roughness={0.56} metalness={0.15} /></mesh>
    <mesh ref={rearWheel} geometry={bikeWheel} position={[0, bicycleWheelRadius, -0.704]}><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
    <group ref={fork} position={[0, forkY, forkZ]}>
      <mesh geometry={front}><meshStandardMaterial vertexColors roughness={0.53} metalness={0.14} /></mesh>
      <mesh ref={frontWheel} geometry={bikeWheel} position={[0, wheelY, wheelZ]}><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
      <mesh position={[0, -0.086, 0.207]}>
        <sphereGeometry args={[0.039, 10, 6]} />
        <meshStandardMaterial color="#ffe7b3" emissive="#efb56e" emissiveIntensity={0.6} />
      </mesh>
    </group>
    <group ref={pedals} position={[0, BICYCLE_PEDALS.y, BICYCLE_PEDALS.z]}>
      {[-1, 1].map((side, index) => <group key={side} rotation={[index * Math.PI, 0, 0]}>
        <mesh position={[side * 0.117, -BICYCLE_PEDALS.radius / 2, 0]}><boxGeometry args={[0.023, BICYCLE_PEDALS.radius, 0.021]} /><meshStandardMaterial color={brass} /></mesh>
        <mesh position={[side * 0.154, -BICYCLE_PEDALS.radius, 0]} rotation={[-index * Math.PI, 0, 0]}>{pedalShape}<meshStandardMaterial color={iron} /></mesh>
      </group>)}
    </group>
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

export function RideSign({ label, position, size, palette }: { label: string; position: Point3; size: [number, number]; palette?: 'garage' }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = palette ? '#24363a' : '#4e382c';
      ctx.fillRect(0, 0, 384, 96);
      ctx.strokeStyle = palette ? '#af8f6f' : '#b68152';
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, 370, 82);
      ctx.font = palette ? '600 46px Arial, sans-serif' : 'bold 45px Georgia, serif';
      ctx.fillStyle = palette ? '#f2eadb' : '#f6dfb8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 192, 49);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [label, palette]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position}>
    <planeGeometry args={size} />
    <meshStandardMaterial map={texture} roughness={0.87} emissive={palette ? '#655748' : '#473426'} emissiveIntensity={palette ? 0.48 : 0.26} />
  </mesh>;
}

export function RideLantern({ position }: { position: Point3 }) {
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

export function RideLandmarks({ quality }: { quality: GraphicsQuality }) {
  const swing = MAP_RIDES.swing;
  return <>
    <CarPark quality={quality} />
    <group name="Bicycle parking rack" position={[BIKE_PARKING.x, getWalkingHeight(BIKE_PARKING.x, BIKE_PARKING.z), BIKE_PARKING.z]} rotation={[0, BIKE_PARKING.yaw, 0]}>
      <mesh geometry={bikeRack} castShadow={quality === 'high'} receiveShadow><meshStandardMaterial vertexColors roughness={0.86} /></mesh>
      <RideSign label="Bãi xe đạp" position={[0, 2.17, -1.218]} size={[1.51, 0.34]} />
      <RideLantern position={[-3.52, 1.81, -1.32]} />
      <RideLantern position={[3.52, 1.81, -1.32]} />
    </group>
    <group name="Meadow swing frame" position={[swing.x, getWalkingHeight(swing.x, swing.z), swing.z]} rotation={[0, swing.yaw, 0]}>
      <mesh geometry={frame} castShadow={quality !== 'low'} receiveShadow><meshStandardMaterial vertexColors roughness={0.84} /></mesh>
      <RideLantern position={[0.98, 2.26, 0]} />
    </group>
    {RIDE_IDS.map((id) => <ParkedRide key={id} id={id} quality={quality} />)}
  </>;
}

function ParkedRide({ id, quality }: { id: (typeof RIDE_IDS)[number]; quality: GraphicsQuality }) {
  const placement = useWalkStore((state) => state.rides[id]);
  const inUse = useWalkStore((state) => {
    const localRide = state.localPose?.ride;
    return (localRide && getRideId(localRide) === id) || Object.values(state.peers).some(({ pose }) => pose.ride && getRideId(pose.ride) === id);
  });
  if (inUse || placement?.occupied) return null;
  const { x, z, yaw } = placement?.position ?? MAP_RIDES[id];
  return <group position={[x, getWalkingHeight(x, z), z]} rotation={[0, yaw, 0]}>
    {isCarId(id) ? <Car id={id} quality={quality} /> : id === 'swing' ? <SwingSeat quality={quality} /> : <Bicycle id={id} quality={quality} />}
  </group>;
}
