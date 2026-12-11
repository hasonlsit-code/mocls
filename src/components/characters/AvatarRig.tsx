import { type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { OutfitId } from '../../config/avatarStyles';
import type { GraphicsQuality } from '../../types';
import { ShoeDetails } from './AvatarClothes';

type Profile = readonly (readonly [radius: number, height: number])[];
type Point = [number, number, number];

const armProfile: Profile = [
  [0, -0.283], [0.047, -0.283], [0.055, -0.263], [0.058, -0.228],
  [0.063, -0.181], [0.067, -0.144], [0.069, -0.112], [0.076, -0.069],
  [0.086, -0.023], [0.083, 0.015], [0.066, 0.047], [0.038, 0.061], [0, 0.067],
];
const legProfile: Profile = [
  [0, -0.653], [0.061, -0.653], [0.071, -0.625], [0.077, -0.557],
  [0.081, -0.47], [0.083, -0.393], [0.086, -0.349], [0.088, -0.316],
  [0.091, -0.275], [0.102, -0.174], [0.111, -0.076], [0.104, 0.022],
  [0.072, 0.079], [0, 0.095],
];
const sweaterProfile: Profile = [
  [0, -0.206], [0.147, -0.204], [0.176, -0.186], [0.192, -0.153],
  [0.207, -0.094], [0.215, -0.005], [0.213, 0.086], [0.205, 0.164],
  [0.186, 0.232], [0.152, 0.273], [0.117, 0.29], [0, 0.291],
];

function loft(profile: Profile, segments: number) {
  return new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), segments);
}

const limbSpecs = {
  arm: { joint: 0.143, length: 0.28, blend: 0.062, profile: armProfile },
  leg: { joint: 0.338, length: 0.642, blend: 0.081, profile: legProfile },
};

function createLimb(kind: keyof typeof limbSpecs, detailed: boolean) {
  const { joint, blend, profile } = limbSpecs[kind];
  const geometry = loft(profile, detailed ? 18 : 10);
  geometry.scale(1, 1, kind === 'arm' ? 0.96 : 0.92);
  const points = geometry.getAttribute('position');
  const indices = new Uint16Array(points.count * 4);
  const weights = new Float32Array(points.count * 4);
  for (let i = 0; i < points.count; i += 1) {
    const lower = THREE.MathUtils.smoothstep(-points.getY(i), joint - blend, joint + blend);
    indices[i * 4 + 1] = 1;
    weights[i * 4] = 1 - lower;
    weights[i * 4 + 1] = lower;
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  return geometry;
}

const limbs = {
  arm: [createLimb('arm', false), createLimb('arm', true)],
  leg: [createLimb('leg', false), createLimb('leg', true)],
};
const sweaters = [loft(sweaterProfile, 14), loft(sweaterProfile, 24)];
const boot = new RoundedBoxGeometry(0.155, 0.115, 0.235, 2, 0.036);
const sole = new RoundedBoxGeometry(0.163, 0.035, 0.238, 1, 0.014);

function createWeave() {
  const side = 64;
  const data = new Uint8Array(side * side);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      data[y * side + x] = 142 + 29 * Math.cos(x * Math.PI / 2) * Math.cos(y * Math.PI / 4) + 15 * Math.sin(y * Math.PI / 2);
    }
  }
  const texture = new THREE.DataTexture(data, side, side, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const weave = createWeave();

export function Sweater({ color, quality }: { color: string; quality: GraphicsQuality }) {
  return <mesh scale={[1, 1, 0.88]} castShadow={quality !== 'low'} receiveShadow>
    <primitive object={sweaters[quality === 'high' ? 1 : 0]} attach="geometry" />
    <meshStandardMaterial color={color} roughness={0.82} bumpMap={quality === 'high' ? weave : null} bumpScale={0.045} />
  </mesh>;
}

export function AvatarLimb({ kind, at, upper, hinge, tip, color, quality, children }: {
  kind: keyof typeof limbSpecs;
  at: Point;
  upper: RefObject<THREE.Group>;
  hinge: RefObject<THREE.Bone>;
  tip?: RefObject<THREE.Group>;
  color: string;
  quality: GraphicsQuality;
  children: ReactNode;
}) {
  const surface = useRef<THREE.SkinnedMesh>(null);
  const base = useRef<THREE.Bone>(null);
  const { joint, length } = limbSpecs[kind];

  useLayoutEffect(() => {
    if (!surface.current || !base.current || !hinge.current) return;
    const skeleton = new THREE.Skeleton([base.current, hinge.current]);
    surface.current.bind(skeleton);
    return () => skeleton.dispose();
  }, [hinge]);

  return <group ref={upper} position={at}>
    <skinnedMesh ref={surface} name={kind === 'arm' ? 'Articulated sleeve' : 'Articulated trousers'} castShadow={quality === 'high'} frustumCulled={false}>
      <primitive object={limbs[kind][quality === 'high' ? 1 : 0]} attach="geometry" />
      <meshStandardMaterial color={color} roughness={0.86} bumpMap={quality === 'high' ? weave : null} bumpScale={0.032} />
      <bone ref={base}>
        <bone ref={hinge} position={[0, -joint, 0]}>
          <group ref={tip} position={[0, joint - length, 0]}>{children}</group>
        </bone>
      </bone>
    </skinnedMesh>
  </group>;
}

export function AvatarBoot({ color, outfit }: { color: string; outfit: OutfitId }) {
  const at: Point = [0, -0.017, 0.047];
  return <>
    <mesh position={at}>
      <primitive object={boot} attach="geometry" />
      <meshStandardMaterial color={color} roughness={0.71} />
    </mesh>
    {outfit === 'original' && <mesh position={[0, -0.066, 0.047]}>
      <primitive object={sole} attach="geometry" />
      <meshStandardMaterial color="#322d32" roughness={0.94} />
    </mesh>}
    <ShoeDetails outfit={outfit} at={at} />
  </>;
}
