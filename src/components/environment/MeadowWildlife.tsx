import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from '../../config/world';
import type { GraphicsQuality, WeatherId } from '../../types';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';

const flock = [
  { side: 0, behind: 0, size: 1.1 }, { side: -1.6, behind: -0.85, size: 0.96 },
  { side: 1.55, behind: -1.1, size: 1 }, { side: -3.1, behind: -2.35, size: 0.88 },
  { side: 3.05, behind: -2.55, size: 0.9 }, { side: -4.6, behind: -3.6, size: 0.86 },
  { side: 4.5, behind: -3.85, size: 0.86 },
];

const poultry = [
  { x: -5.73, z: -0.7, size: 1, phase: 0.35, radius: 1.04, colors: ['#ad5731', '#553b32', '#dca164'] },
  { x: -5.95, z: 1.2, size: 0.94, phase: 2.4, radius: 1.18, colors: ['#e3c495', '#baa081', '#f6e3b9'] },
  { x: -5.62, z: -2.12, size: 1.08, phase: 5.2, radius: 0.92, colors: ['#4e5865', '#302d39', '#a5a099'] },
  { x: -5.32, z: 0.43, size: 0.58, phase: 2.1, radius: 0.49, colors: ['#f7c564', '#ce984e', '#fff2b1'] },
  { x: -5.15, z: 0.89, size: 0.54, phase: 1.4, radius: 0.42, colors: ['#d3a45d', '#a57948', '#fce2a7'] },
];

function ellipsoid(at: Point3, scale: Point3, color: string, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.SphereGeometry(1, 12, 8), color, at, scale, rotation };
}

function makeBird() {
  const body = mergeColoredParts([
    ellipsoid([0, 0, 0], [0.144, 0.12, 0.275], '#9bafb2'),
    ellipsoid([0, -0.04, 0.095], [0.13, 0.084, 0.2], '#eee0c5'),
    ellipsoid([0, 0.035, 0.204], [0.093, 0.094, 0.127], '#4d6974'),
    { geometry: new THREE.ConeGeometry(0.035, 0.155, 8), at: [0, 0.016, 0.347], rotation: [Math.PI / 2, 0, 0], color: '#cc9960' },
    ...[-1, 0, 1].map((i) => ellipsoid([i * 0.055, 0.008, -0.27], [0.066, 0.02, 0.205], '#647d87', [0, -i * 0.24, 0])),
    ...[-1, 1].map((i) => ellipsoid([i * 0.076, 0.062, 0.25], [0.019, 0.015, 0.016], '#18232a')),
  ]);
  const wing = mergeColoredParts([
    ellipsoid([0.265, 0.012, -0.008], [0.34, 0.068, 0.15], '#889da5', [0, 0.2, -0.08]),
    ellipsoid([0.23, -0.025, -0.046], [0.28, 0.037, 0.134], '#d9d3c2'),
    ...Array.from({ length: 6 }, (_, i) => ellipsoid(
      [0.41 + i * 0.073, -0.012 + i * 0.003, -0.11 - i * 0.012],
      [0.205 - i * 0.011, 0.025, 0.052], i < 3 ? '#728b97' : '#465d70', [0, 0.58 - i * 0.056, -0.13],
    )),
  ]);
  return { body, wing };
}

function makeChicken(colors: string[]) {
  const [coat, dark, breast] = colors;
  const body = mergeColoredParts([
    ellipsoid([0, 0.417, -0.032], [0.235, 0.223, 0.339], coat),
    ellipsoid([0, 0.438, 0.181], [0.185, 0.212, 0.215], breast, [-0.18, 0, 0]),
    ...[-1, 1].map((side) => ellipsoid([side * 0.163, 0.444, -0.056], [0.109, 0.132, 0.242], coat, [0.22, side * 0.16, side * 0.19])),
    ...[-1, 0, 1].map((i) => ellipsoid([i * 0.078, 0.544, -0.325], [0.063, 0.206, 0.052], dark, [-0.74 - Math.abs(i) * 0.11, 0, i * -0.34])),
    ...[-1, 1].flatMap((side) => Array.from({ length: 3 }, (_, i) => ellipsoid(
      [side * (0.221 - i * 0.012), 0.425 + i * 0.04, -0.074 - i * 0.045], [0.036, 0.026, 0.121],
      i % 2 ? dark : breast, [-0.18, side * 0.11, 0],
    ))),
  ]);
  const head = mergeColoredParts([
    ellipsoid([0, 0.105, 0.055], [0.119, 0.19, 0.116], breast, [0.34, 0, 0]),
    ellipsoid([0, 0.253, 0.104], [0.12, 0.116, 0.133], coat),
    { geometry: new THREE.ConeGeometry(0.058, 0.134, 8), at: [0, 0.236, 0.259], rotation: [Math.PI / 2, 0, 0], scale: [1, 1, 0.76], color: '#e7af45' },
    ...[0.034, 0.09, 0.144].map((z, i) => ellipsoid([0, 0.352 + i * 0.012, z], [0.027, 0.072, 0.036], '#bb4337', [-0.19, 0, 0])),
    ...[-1, 1].flatMap((side) => [
      ellipsoid([side * 0.108, 0.273, 0.168], [0.024, 0.023, 0.02], '#e8cd81'),
      ellipsoid([side * 0.122, 0.275, 0.175], [0.013, 0.015, 0.013], '#211b24'),
      ellipsoid([side * 0.035, 0.192, 0.203], [0.035, 0.052, 0.03], '#b64136'),
    ]),
  ]);
  const leg = mergeColoredParts([
    { geometry: new THREE.CylinderGeometry(0.027, 0.02, 0.26, 8), at: [0, -0.132, 0], color: '#c89443' },
    ...[-1, 0, 1].map((i) => ellipsoid([i * 0.039, -0.263, 0.05 - Math.abs(i) * 0.012], [0.013, 0.012, 0.067], '#bc833b', [0, i * 0.48, 0])),
  ]);
  return { body, head, leg };
}

function Flock({ count, reducedMotion, high }: { count: number; reducedMotion: boolean; high: boolean }) {
  const animals = useRef<THREE.Group>(null);
  const flightTime = useRef(0);
  const bird = useMemo(makeBird, []);
  useEffect(() => () => { bird.body.dispose(); bird.wing.dispose(); }, [bird]);

  useFrame((_, delta) => {
    if (!reducedMotion) flightTime.current += Math.min(delta, 0.2);
    const t = flightTime.current;
    const angle = t * 0.215 + 0.28;
    const heading = Math.atan2(Math.cos(angle) * 12.8, Math.sin(angle) * 7.4);
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const centerX = Math.sin(angle) * 12.8;
    const centerZ = -8.8 - Math.cos(angle) * 7.4;
    animals.current?.children.forEach((birdGroup, i) => {
      const { side, behind } = flock[i];
      const glide = Math.max(0, Math.sin(t * 0.61 + i * 0.45));
      const flap = reducedMotion ? 0.07 : Math.sin(t * 11.5 + i * 0.73) * (1 - glide * 0.87) * 0.77;
      birdGroup.position.set(
        centerX + forwardX * behind + forwardZ * side,
        6.35 + Math.sin(angle) * 0.58 + Math.sin(t * 1.9 + i * 0.6) * 0.13 - Math.abs(side) * 0.09,
        centerZ + forwardZ * behind - forwardX * side,
      );
      birdGroup.rotation.set(-0.035, heading, 0.16 * Math.cos(angle));
      birdGroup.children[1].rotation.z = flap + 0.09;
      birdGroup.children[2].rotation.z = -flap - 0.09;
    });
  });

  return <group name="Flying woodland flock" ref={animals}>
    {flock.slice(0, count).map(({ size }, index) => <group key={index} scale={size}>
      <mesh geometry={bird.body}>
        <meshStandardMaterial vertexColors roughness={0.69} />
      </mesh>
      {[-1, 1].map((side) => <mesh key={side} geometry={bird.wing} name="Flapping wing" position={[side * 0.105, 0.018, 0.02]} scale={[side, 1, 1]}>
        <meshStandardMaterial vertexColors roughness={0.75} side={high ? THREE.DoubleSide : THREE.FrontSide} />
      </mesh>)}
    </group>)}
  </group>;
}

function Chickens({ quality, reducedMotion, weather }: { quality: GraphicsQuality; reducedMotion: boolean; weather: WeatherId }) {
  const animals = useRef<THREE.Group>(null);
  const meadowTime = useRef(0);
  const count = quality === 'high' ? 5 : quality === 'medium' ? 3 : 2;
  const chickens = useMemo(() => poultry.slice(0, count).map(({ colors }) => makeChicken(colors)), [count]);
  useEffect(() => () => chickens.forEach(({ body, head, leg }) => { body.dispose(); head.dispose(); leg.dispose(); }), [chickens]);

  useFrame((_, delta) => {
    if (!reducedMotion) meadowTime.current += Math.min(delta, 0.2);
    const time = meadowTime.current;
    animals.current?.children.forEach((chicken, i) => {
      const { x, z, size, phase, radius } = poultry[i];
      const timeWithOffset = time + phase;
      const cycle = 6.7 + (i % 3) * 0.36;
      const withinCycle = timeWithOffset % cycle;
      const stride = THREE.MathUtils.smoothstep(withinCycle, 0, 4.5);
      const angle = (Math.floor(timeWithOffset / cycle) + stride) * 1.13 + i * 1.55;
      const roaming = weather === 'storm' ? 0.57 : 1;
      const px = x + Math.cos(angle) * radius * roaming;
      const pz = z + Math.sin(angle) * radius * 0.86 * roaming;
      const walk = reducedMotion ? 0 : THREE.MathUtils.smoothstep(withinCycle, 0, 0.38) * (1 - THREE.MathUtils.smoothstep(withinCycle, 4.05, 4.5));
      const step = Math.sin(time * 10 + i) * 0.36 * walk;
      const peck = reducedMotion || withinCycle < 4.67 ? 0 : Math.abs(Math.sin((withinCycle - 4.67) * 5.3)) ** 4;
      chicken.position.set(px, getTerrainHeight(px, pz) + (weather === 'snow' ? 0.18 : 0), pz);
      chicken.rotation.y = Math.atan2(-Math.sin(angle), Math.cos(angle) * 0.86);
      const [body, head, left, right] = chicken.children;
      body.position.y = Math.abs(step) * 0.065 * size;
      head.position.y = 0.487 + body.position.y - peck * 0.165;
      head.rotation.x = peck * 0.95 + walk * Math.sin(time * 10 + i) * 0.09;
      left.rotation.x = step;
      right.rotation.x = -step;
      left.position.y = 0.271 + Math.max(0, step) * 0.12;
      right.position.y = 0.271 + Math.max(0, -step) * 0.12;
    });
  });

  return <group name="Free-ranging hens and chicks" ref={animals}>
    {chickens.map(({ body, head, leg }, i) => <group key={i} scale={poultry[i].size}>
      <mesh geometry={body} castShadow={quality !== 'low'} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.83} />
      </mesh>
      <mesh geometry={head} name="Pecking head" position={[0, 0.487, 0.201]} castShadow={quality === 'high'}>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </mesh>
      {[-1, 1].map((side) => <mesh key={side} geometry={leg} position={[side * 0.105, 0.271, 0.016]}>
        <meshStandardMaterial vertexColors roughness={0.91} />
      </mesh>)}
    </group>)}
  </group>;
}

export function MeadowWildlife({ quality, reducedMotion, weather }: { quality: GraphicsQuality; reducedMotion: boolean; weather: WeatherId }) {
  const count = quality === 'high' ? 7 : quality === 'medium' ? 5 : 3;
  return <>
    {weather !== 'storm' && <Flock count={count} reducedMotion={reducedMotion} high={quality === 'high'} />}
    <Chickens quality={quality} reducedMotion={reducedMotion} weather={weather} />
  </>;
}
