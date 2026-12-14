import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { VILLA_CEILING_Y, VILLA_DOOR, VILLA_HOUSE, VILLA_LOT, VILLA_LOWER_Y, VILLA_STAIRS, VILLA_UPPER_ROOM, VILLA_UPPER_Y, VILLAS, villaPlan, type Villa, type VillaSeat } from '../../config/villaDistrict';
import { villaDoorProgress } from '../../stores/useWalkStore';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

import { buildVillaInterior } from './VillaInterior';
const stone = '#ded2bc';
const steel = '#313d40';
const cedar = '#8e634d';
const planter = '#b0a18b';
const leaves = ['#556d43', '#6f844e', '#849568'];

type Opening = { x: number; y: number; w: number; h: number; door?: boolean };

function wall(parts: ColoredPart[], panes: ColoredPart[], width: number, floor: number, ceiling: number,
  x: number, z: number, yaw: number, color: string, openings: Opening[]) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const section = (left: number, right: number, low: number, high: number, tint: string, depth = 0.19, offset = 0) => {
    const middle = (left + right) / 2;
    return { ...box([right - left, high - low, depth], [x + middle * cos + offset * sin, (low + high) / 2, z - middle * sin + offset * cos], tint),
      rotation: [0, yaw, 0] as Point3 };
  };
  let edge = -width / 2;
  for (const entry of openings.sort((a, b) => a.x - b.x)) {
    const left = entry.x - entry.w / 2;
    const right = entry.x + entry.w / 2;
    const bottom = entry.y - entry.h / 2;
    const top = entry.y + entry.h / 2;
    parts.push(section(edge, left, floor, ceiling, color), section(left, right, top, ceiling, color));
    if (!entry.door) parts.push(section(left, right, floor, bottom, color));
    const trim = entry.door ? cedar : steel;
    parts.push(section(left - .044, left + .035, bottom, top, trim, .23),
      section(right - .035, right + .044, bottom, top, trim, .23),
      section(left - .044, right + .044, top - .035, top + .039, trim, .23));
    if (!entry.door) {
      parts.push(section(left - .077, right + .077, bottom - .04, bottom + .025, stone, .30));
      parts.push(section(entry.x - .018, entry.x + .018, bottom, top, steel, .112));
      parts.push(section(left, right, entry.y - .27, entry.y - .241, steel, .112));
      panes.push(section(left + .026, right - .026, bottom + .018, top - .025, '#a0bfb8', .019));
    }
    edge = right;
  }
  parts.push(section(edge, width / 2, floor, ceiling, color));
}

function floorSlab(stairX: number): ColoredPart[] {
  const { halfX: W, halfZ: D } = VILLA_HOUSE;
  const xMin = -W - .125;
  const xMax = W + .125;
  const zMin = -D - .105;
  const zMax = D + .105;
  const left = stairX - VILLA_STAIRS.half;
  const right = stairX + VILLA_STAIRS.half;
  const slab = (x0: number, x1: number, z0: number, z1: number) =>
    box([x1 - x0, .17, z1 - z0], [(x0 + x1) / 2, VILLA_UPPER_Y - .085, (z0 + z1) / 2], stone);
  return [slab(xMin, left, zMin, zMax), slab(right, xMax, zMin, zMax),
    slab(left, right, zMin, VILLA_STAIRS.top), slab(left, right, VILLA_STAIRS.bottom, zMax)];
}

function plant(parts: ColoredPart[], position: Point3, size: number, variant: number) {
  parts.push({ geometry: new THREE.IcosahedronGeometry(size, 1), at: position, scale: [1, 0.92 + variant * 0.12, 0.88], color: leaves[variant % leaves.length] });
}

function gable(center: number, width: number, depth: number, base: number, trim: string): ColoredPart[] {
  const rise = 0.92;
  const half = width / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-half, 0);
  outline.lineTo(0, rise);
  outline.lineTo(half, 0);
  outline.closePath();
  const endWall = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false });
  const angle = Math.atan2(rise, half);
  return [
    { geometry: endWall, at: [center, base, -depth / 2 - 0.35], color: trim },
    ...[-1, 1].map((side) => ({
      ...box([Math.hypot(half + 0.24, rise) + 0.17, 0.15, depth + 0.48], [center + side * (half / 2 + 0.07), base + rise * 0.49, -0.35], steel),
      rotation: [0, 0, -side * angle] as Point3,
    })),
  ];
}

const numeral = ['', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc'];
const segments = [
  ['a', 0, 0.12, 0.13, 0.023], ['b', 0.073, 0.061, 0.023, 0.11], ['c', 0.073, -0.061, 0.023, 0.11],
  ['d', 0, -0.12, 0.13, 0.023], ['e', -0.073, -0.061, 0.023, 0.11], ['f', -0.073, 0.061, 0.023, 0.11],
  ['g', 0, 0, 0.13, 0.023],
] as const;

function buildVilla(villa: Villa) {
  const { halfX: W, halfZ: D } = VILLA_HOUSE;
  const { upperX, entryX, stairX } = villaPlan(villa);
  const upper = VILLA_UPPER_ROOM;
  const upperZ = upper.z + upper.halfZ;
  const parts: ColoredPart[] = [
    box([W * 2 + 0.20, 0.32, D * 2 + 0.11], [0, 0, 0], '#9b9686'),
    ...floorSlab(stairX),
    box([2.28, 0.13, 0.82], [entryX, 2.48, D + 0.38], steel),
    box([2.05, 0.11, 0.66], [entryX, 0.055, D + 0.34], stone),
    box([1.58, 0.035, 1.25], [entryX / 2, 0.02, D + 1.01], '#a89c87'),
    box([5.7, 0.18, 1.35], [upperX, 2.86, D + 0.03], stone),
    box([5.7, 0.074, 0.075], [upperX, 3.74, D + 0.66], steel),
  ];
  const glass: ColoredPart[] = [];
  const panes: ColoredPart[] = [];
  const front = [-2.36, 2.36].map((x) => ({ x, y: 1.46, w: 1.43, h: 1.53 }));
  wall(parts, panes, W * 2, VILLA_LOWER_Y, VILLA_UPPER_Y, 0, D, 0, villa.color,
    [...front, { x: entryX, y: VILLA_LOWER_Y + VILLA_DOOR.height / 2, w: VILLA_DOOR.half * 2, h: VILLA_DOOR.height, door: true }]);
  wall(parts, panes, W * 2, VILLA_LOWER_Y, VILLA_UPPER_Y, 0, -D, Math.PI, villa.color,
    [-1.98, 0, 1.98].map((x) => ({ x, y: 1.52, w: 1.25, h: 1.11 })));
  wall(parts, panes, upper.halfX * 2, VILLA_UPPER_Y, VILLA_CEILING_Y, upperX, upperZ, 0, villa.color,
    [-1.38, 1.38].map((x) => ({ x, y: 3.95, w: 1.72, h: 1.51 })));
  wall(parts, panes, upper.halfX * 2, VILLA_UPPER_Y, VILLA_CEILING_Y, upperX, upper.z - upper.halfZ, Math.PI, villa.color,
    [-1.60, 1.60].map((x) => ({ x, y: 3.92, w: 1.58, h: 1.21 })));
  for (const side of [-1, 1]) {
    wall(parts, panes, 2 * D, VILLA_LOWER_Y, VILLA_UPPER_Y, side * W, 0, side * Math.PI / 2, villa.color,
      [{ x: -.25 * side, y: 1.36, w: 1.24, h: 1.28 }]);
    wall(parts, panes, upper.halfZ * 2, VILLA_UPPER_Y, VILLA_CEILING_Y, upperX + side * upper.halfX, upper.z, side * Math.PI / 2, villa.color,
      [{ x: -.64 * side, y: 3.91, w: 1.24, h: 1.28 }]);
    parts.push(box([0.14, 2.36, 0.17], [side * (W - 0.18), 1.43, D + 0.08], villa.accent));
    parts.push(box([0.077, 0.84, 0.075], [upperX + side * 2.78, 3.31, D + 0.66], steel));
    parts.push(box([0.07, 0.07, 1.22], [upperX + side * 2.78, 3.74, D + 0.09], steel));
    const bedX = side * 2.45;
    parts.push(box([1.24, 0.26, 0.53], [bedX, 0.13, D + 1.04], planter));
    parts.push(box([1.03, 0.23, 0.29], [upperX + side * 2.08, 3.05, D + 0.40], cedar));
    for (let i = 0; i < 3; i += 1) {
      plant(parts, [bedX + (i - 1) * 0.34, 0.35, D + 1.04], 0.2, i);
      plant(parts, [upperX + side * 2.08 + (i - 1) * 0.29, 3.22, D + 0.40], 0.14, i);
    }
    parts.push(box([0.08, 1.23, 0.08], [entryX + side * 0.915, 1.73, D + 0.186], steel));
    const gardenX = side * 3.98;
    const treeZ = villa.seat % 2 ? -1.91 : -2.68;
    parts.push({
      geometry: new THREE.CylinderGeometry(0.052, 0.093, 1.41, 7),
      at: [gardenX, 0.68, treeZ], color: cedar,
    });
    plant(parts, [gardenX, 1.49, treeZ], 0.57, villa.seat + side);
    plant(parts, [gardenX - side * 0.15, 1.82, treeZ - 0.13], 0.37, villa.seat);
    for (let i = 0; i < 5; i += 1) plant(parts, [side * (1.2 + 0.62 * i), 0.30, -4.33], 0.34, i);
    const lampX = entryX + side * 0.76;
    parts.push(box([0.13, 0.28, 0.11], [lampX, 2.02, D + 0.245], steel));
    glass.push(box([0.081, 0.166, 0.041], [lampX, 2.018, D + 0.305], '#ffde9f'));
  }
  glass.push(box([5.56, 0.67, 0.027], [upperX, 3.34, D + 0.635], '#738e8c'));

  if (villa.roof === 'gable') {
    parts.push(box([6.78, 0.12, 5.52], [upperX, 5.16, -0.37], stone));
    parts.push(...gable(upperX, 6.52, 5.24, 5.16, villa.accent));
  } else {
    parts.push(box([6.69, 0.19, 5.57], [upperX, 5.18, -0.37], steel));
    parts.push(box([6.42, 0.13, 5.32], [upperX, 5.31, -0.37], stone));
    parts.push(box([6.42, 0.35, 0.13], [upperX, 5.5, -2.96], villa.accent));
    for (const side of [-1, 1]) parts.push(box([0.13, 0.35, 5.32], [upperX + side * 3.16, 5.5, -0.37], villa.accent));
    parts.push(box([1.53, 0.13, 1.27], [upperX + 1.55, 5.45, -1.3], '#314757'));
  }
  const plaqueX = entryX > 0 ? -1.08 : 1.08;
  const plaqueZ = D + 1.67;
  parts.push(box([0.32, 0.84, 0.29], [plaqueX, 0.42, plaqueZ], villa.accent));
  parts.push(box([0.33, 0.31, 0.045], [plaqueX, 0.75, plaqueZ + 0.155], steel));
  for (const [segment, x, y, w, h] of segments) {
    if (numeral[villa.seat].includes(segment)) parts.push(box([w, h, 0.02], [plaqueX + x, 0.75 + y, plaqueZ + 0.183], '#fff1cb'));
  }
  return { shell: mergeColoredParts(parts), accents: mergeColoredParts(glass), panes: mergeColoredParts(panes) };
}

function VillaDoor({ villa }: { villa: Villa }) {
  const hinge = useRef<THREE.Group>(null);
  const geometry = useMemo(() => {
    const width = VILLA_DOOR.half * 2 - 0.095;
    const height = VILLA_DOOR.height - 0.068;
    const parts = [
      box([width, height, .076], [width / 2, height / 2, 0], cedar),
      box([width - .22, height - .34, .037], [width / 2, height / 2, .034], villa.accent),
      box([width - .22, height - .34, .037], [width / 2, height / 2, -.034], villa.accent),
    ];
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 5; i += 1) parts.push(box([.019, height - .39, .014], [width * i / 6, height / 2, side * .057], cedar));
      parts.push(box([.069, .25, .052], [width - .18, .96, side * .078], '#cfad70'));
    }
    return mergeColoredParts(parts);
  }, [villa]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    const progress = villaDoorProgress[villa.seat - 1];
    if (hinge.current) hinge.current.rotation.y = 1.8 * progress * progress * (3 - 2 * progress);
  });
  return <group ref={hinge} name="Villa automatic entry door"
    position={[villaPlan(villa).entryX - VILLA_DOOR.half + .047, VILLA_LOWER_Y + .032, VILLA_HOUSE.halfZ]}>
    <mesh geometry={geometry}><meshStandardMaterial vertexColors roughness={.66} /></mesh>
  </group>;
}

const VillaBuilding = memo(function VillaBuilding({ villa, night, quality, occupied }: { villa: Villa; night: boolean; quality: GraphicsQuality; occupied: boolean }) {
  const geometry = useMemo(() => buildVilla(villa), [villa]);
  const interior = useMemo(() => buildVillaInterior(villa), [villa]);
  const furnishings = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (furnishings.current) {
      const dx = camera.position.x - villa.x;
      const dz = camera.position.z - villa.z;
      furnishings.current.visible = occupied || dx * dx + dz * dz < 28 * 28;
    }
  });
  useEffect(() => () => {
    geometry.shell.dispose();
    geometry.accents.dispose();
    geometry.panes.dispose();
    interior.furniture.dispose();
    interior.light.dispose();
  }, [geometry, interior]);

  return <group name={`Biệt thự ${villa.seat}`} position={[villa.x, VILLA_LOT.height, villa.z]} rotation={[0, villa.facing < 0 ? Math.PI : 0, 0]}>
    <mesh geometry={geometry.shell} receiveShadow={quality === 'high'}>
      <meshStandardMaterial vertexColors roughness={0.76} />
    </mesh>
    <group ref={furnishings}>
      <mesh geometry={interior.furniture}><meshStandardMaterial vertexColors roughness={.78} /></mesh>
      <mesh geometry={interior.light}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
    <VillaDoor villa={villa} />
    <mesh geometry={geometry.accents}>
      <meshStandardMaterial vertexColors color={night ? '#f5c78e' : '#b9d6e2'} roughness={0.25} metalness={0.32}
        emissive={night ? '#ffb86d' : '#2a5267'} emissiveIntensity={night ? 0.34 : 0.11} />
    </mesh>
    <mesh geometry={geometry.panes}>
      <meshStandardMaterial vertexColors color="#a5c0ca" transparent opacity={night ? .39 : .22}
        roughness={.29} metalness={.16} depthWrite={false} />
    </mesh>
    {occupied && <>
      <pointLight position={[.38, 2.48, .07]} color="#ffe4be" intensity={night ? 10 : 5} distance={5.9} />
      <pointLight position={[.38, 4.97, .03]} color="#ffebcd" intensity={night ? 9 : 4} distance={5.65} />
    </>}
  </group>;
});

export const VillaDistrict = memo(function VillaDistrict({ night, quality, occupied }: { night: boolean; quality: GraphicsQuality; occupied?: VillaSeat }) {
  return <group name="Khu biệt thự Anh Em">
    {VILLAS.map((villa) => <VillaBuilding key={villa.seat} villa={villa} night={night} quality={quality} occupied={occupied === villa.seat} />)}
  </group>;
});
