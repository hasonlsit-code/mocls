import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { VILLA_HOUSE, VILLA_LOT, VILLAS } from '../../config/villaDistrict';
import type { GraphicsQuality } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

type Villa = (typeof VILLAS)[number];
const stone = '#ded2bc';
const steel = '#313d40';
const cedar = '#8e634d';
const planter = '#b0a18b';
const leaves = ['#556d43', '#6f844e', '#849568'];

function windowFrame(parts: ColoredPart[], glass: ColoredPart[], x: number, y: number, z: number, w: number, h: number, facing = 1) {
  parts.push(box([w + 0.15, h + 0.13, 0.12], [x, y, z], steel));
  glass.push(box([w, h, 0.025], [x, y, z + facing * 0.068], '#9fbcb8'));
  parts.push(box([0.04, h, 0.035], [x, y, z + facing * 0.092], steel));
  parts.push(box([w, 0.036, 0.035], [x, y - h / 3, z + facing * 0.092], steel));
  parts.push(box([w + 0.22, 0.078, 0.22], [x, y - h / 2 - 0.05, z + facing * 0.035], stone));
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
  const upperX = villa.seat % 2 ? -0.42 : 0.46;
  const upperZ = D - 0.72;
  const entryX = villa.seat % 2 ? 0.78 : -0.78;
  const parts: ColoredPart[] = [
    box([W * 2 + 0.20, 0.32, D * 2 + 0.11], [0, 0.04, 0], '#9b9686'),
    box([W * 2, 2.55, D * 2], [0, 1.44, 0], villa.color),
    box([6.15, 2.36, 5.12], [upperX, 3.95, -0.39], villa.color),
    box([W * 2 + 0.25, 0.17, D * 2 + 0.21], [0, 2.72, 0], stone),
    box([1.65, 2.44, 0.15], [entryX, 1.36, D + 0.075], villa.accent),
    box([1.11, 2.11, 0.068], [entryX, 1.21, D + 0.184], cedar),
    box([0.061, 0.25, 0.049], [entryX + 0.36, 1.18, D + 0.231], '#c7af79'),
    box([2.28, 0.13, 0.82], [entryX, 2.48, D + 0.38], steel),
    box([2.05, 0.11, 0.66], [entryX, 0.055, D + 0.34], stone),
    box([1.58, 0.035, 1.25], [entryX / 2, 0.02, D + 1.01], '#a89c87'),
    box([5.7, 0.18, 1.35], [upperX, 2.86, D + 0.03], stone),
    box([5.7, 0.074, 0.075], [upperX, 3.74, D + 0.66], steel),
  ];
  const glass: ColoredPart[] = [];
  for (const side of [-1, 1]) {
    windowFrame(parts, glass, side * 2.1, 1.46, D, 1.58, 1.53);
    windowFrame(parts, glass, upperX + side * 1.38, 3.95, upperZ, 1.72, 1.51);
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
    // Tall side windows and masonry strips give the walk-around view its own facade.
    for (const y of [1.36, 3.91]) {
      const at = y < 2 ? side * W : upperX + side * 3.08;
      parts.push(box([0.12, 1.39, 1.22], [at, y, 0.25], steel));
      glass.push(box([0.027, 1.26, 1.06], [at + side * 0.071, y, 0.25], '#92aead'));
      parts.push(box([0.18, 0.068, 1.37], [at, y - 0.73, 0.25], stone));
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
  for (const x of [-1.98, 0, 1.98]) windowFrame(parts, glass, x, 1.51, -D - 0.084, 1.25, 1.11, -1);
  for (const x of [-1.6, 1.6]) windowFrame(parts, glass, upperX + x, 3.92, -D - 0.084, 1.58, 1.21, -1);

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
  return { shell: mergeColoredParts(parts), windows: mergeColoredParts(glass) };
}

const VillaBuilding = memo(function VillaBuilding({ villa, night, quality }: { villa: Villa; night: boolean; quality: GraphicsQuality }) {
  const geometry = useMemo(() => buildVilla(villa), [villa]);
  useEffect(() => () => {
    geometry.shell.dispose();
    geometry.windows.dispose();
  }, [geometry]);

  return <group name={`Biệt thự ${villa.seat}`} position={[villa.x, VILLA_LOT.height, villa.z]} rotation={[0, villa.facing < 0 ? Math.PI : 0, 0]}>
    <mesh geometry={geometry.shell} receiveShadow={quality === 'high'}>
      <meshStandardMaterial vertexColors roughness={0.76} />
    </mesh>
    <mesh geometry={geometry.windows}>
      <meshStandardMaterial vertexColors color={night ? '#f5c78e' : '#b9d6e2'} roughness={0.25} metalness={0.32}
        emissive={night ? '#ffb86d' : '#2a5267'} emissiveIntensity={night ? 0.34 : 0.11} />
    </mesh>
  </group>;
});

export const VillaDistrict = memo(function VillaDistrict({ night, quality }: { night: boolean; quality: GraphicsQuality }) {
  return <group name="Khu biệt thự Anh Em">
    {VILLAS.map((villa) => <VillaBuilding key={villa.seat} villa={villa} night={night} quality={quality} />)}
  </group>;
});
