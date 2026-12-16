import { useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createSoftDiscTexture } from '../../utils/softDiscTexture';

const ground = (x: number, z: number) =>
  0.25 * Math.sin(x * 0.3 + z * 0.27) + 0.17 * Math.cos(z * 0.52 - x * 0.18);
const ridgeColors = ['#49686c', '#35565c', '#29494e', '#213e42'];
const glow = createSoftDiscTexture(96, 2.7);
const fireX = 3.8;
const fireZ = 1.1;

function random(seed: number) {
  const value = Math.sin(seed * 59.47 + 43.33) * 43758.5453;
  return value - Math.floor(value);
}

function Terrain() {
  const meadow = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(125, 90, 72, 50).rotateX(-Math.PI / 2).translate(0, 0, -13);
    const points = geometry.attributes.position;
    const colors = [];
    const moss = new THREE.Color('#355348');
    const shade = new THREE.Color('#192d2d');
    const path = new THREE.Color('#7d6950');
    const color = new THREE.Color();
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i);
      const z = points.getZ(i);
      points.setY(i, ground(x, z));
      color.copy(shade).lerp(moss, 0.47 + Math.sin(x * 0.32 + z * 0.31) * 0.17 + random(i) * 0.2);
      const route = fireX - 3 * Math.sin(z * 0.22) - 0.24 * z;
      const trail = 1 - THREE.MathUtils.smoothstep(Math.abs(x - route), 0.34, 1.3);
      color.lerp(path, trail * THREE.MathUtils.smoothstep(z, -20, -5) * 0.75);
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }, []);

  const ridges = useMemo(() => ridgeColors.map((_, layer) => {
    const vertices: number[] = [];
    function peak(x: number, i: number) {
      return 6.2 + Math.sin(x * 0.075 + layer * 2.2) * (3.1 + layer * 0.2) +
        Math.sin(x * 0.15 + layer) * 1.95 + random(i * 3 + layer) * 1.2;
    }
    const z = -70 + layer * 12;
    for (let i = 0; i < 72; i++) {
      const x = -90 + i * 2.5;
      const next = x + 2.5;
      const y = peak(x, i) * (1.17 - layer * 0.14);
      const nextY = peak(next, i + 1) * (1.17 - layer * 0.14);
      vertices.push(x, -4, z, next, -4, z, x, y, z, next, -4, z, next, nextY, z, x, y, z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geometry;
  }), []);

  return <>
    {ridges.map((geometry, i) => <mesh key={i} geometry={geometry}>
      <meshBasicMaterial color={ridgeColors[i]} fog={false} />
    </mesh>)}
    <mesh geometry={meadow}><meshStandardMaterial vertexColors roughness={0.98} /></mesh>
  </>;
}

function Pines() {
  const crowns = useRef<THREE.InstancedMesh>(null);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const trees = useMemo(() => Array.from({ length: 116 }, (_, i) => {
    const side = i < 58 ? -1 : 1;
    const z = -41 + random(i * 5 + 2) * 49;
    const x = side * (3.7 + random(i * 5 + 1) * 25) - z * 0.11;
    const height = 1.5 + random(i * 5 + 3) * 4.2;
    return { x, z, height, rotation: random(i * 5 + 4) * Math.PI * 2 };
  }), []);

  useLayoutEffect(() => {
    const trunkMesh = trunks.current;
    const crownMesh = crowns.current;
    if (!trunkMesh || !crownMesh) return;
    const transform = new THREE.Object3D();
    const color = new THREE.Color();
    const litPine = new THREE.Color('#57756b');
    const tiers = [0.39, 0.57, 0.73, 0.87];
    for (const [i, { x, z, height, rotation }] of trees.entries()) {
      const base = ground(x, z);
      transform.position.set(x, base + height * 0.22, z);
      transform.scale.set(height * 0.035, height * 0.45, height * 0.038);
      transform.updateMatrix();
      trunkMesh.setMatrixAt(i, transform.matrix);
      for (const [tier, y] of tiers.entries()) {
        const width = height * (0.24 - tier * 0.034);
        transform.position.set(x, base + height * y, z);
        transform.rotation.y = rotation + tier * 0.47;
        transform.scale.set(width, height * (0.53 - tier * 0.05), width * 0.94);
        transform.updateMatrix();
        const index = i * tiers.length + tier;
        crownMesh.setMatrixAt(index, transform.matrix);
        color.set('#31574e').lerp(litPine, random(i * 4 + tier) * 0.45);
        crownMesh.setColorAt(index, color);
      }
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
  }, [trees]);

  return <>
    <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]}>
      <cylinderGeometry args={[0.64, 1, 1, 5]} />
      <meshStandardMaterial color="#3c392f" />
    </instancedMesh>
    <instancedMesh ref={crowns} args={[undefined, undefined, trees.length * 4]}>
      <coneGeometry args={[1, 1, 7]} />
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  </>;
}

function Hearth({ reduced }: { reduced: boolean }) {
  const flame = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const sparks = useRef<THREE.Points>(null);
  const points = useMemo(() => new Float32Array(34 * 3), []);
  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    const pulse = 0.69 + 0.18 * Math.sin(t * 8.7) + 0.13 * Math.sin(t * 13.1);
    if (flame.current) {
      flame.current.scale.set(1 - pulse * 0.11, 0.81 + pulse * 0.46, 1 - pulse * 0.11);
      flame.current.rotation.z = Math.sin(t * 2.7) * 0.12;
    }
    if (light.current) light.current.intensity = 15 + 5 * pulse;
    for (let i = 0; i < points.length / 3; i++) {
      const rise = (random(i + 5) + t * (0.16 + random(i + 63) * 0.25)) % 1;
      points[i * 3] = (random(i + 17) - 0.5) * (0.4 + rise) + rise * rise * 1.15;
      points[i * 3 + 1] = 0.42 + rise * (1.4 + random(i + 98) * 2.15);
      points[i * 3 + 2] = (random(i + 37) - 0.5) * (0.4 + rise);
    }
    if (sparks.current) sparks.current.geometry.attributes.position.needsUpdate = true;
  });
  return <group position={[fireX, ground(fireX, fireZ), fireZ]}>
    <pointLight ref={light} position={[0, 0.65, 0]} color="#ffab60" intensity={20} distance={9} decay={2} />
    <mesh rotation-x={-Math.PI / 2} position-y={0.018}>
      <planeGeometry args={[7.5, 7.5]} />
      <meshBasicMaterial map={glow} color="#e78448" transparent opacity={0.34} depthWrite={false} fog={false} />
    </mesh>
    {Array.from({ length: 12 }, (_, i) => {
      const angle = i * Math.PI / 6;
      return <mesh key={i} position={[Math.cos(angle) * 0.74, 0.12, Math.sin(angle) * 0.74]} rotation={[i, angle, i / 4]} scale={[0.31, 0.15 + random(i) * 0.12, 0.23]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={i % 2 ? '#85827a' : '#666f69'} />
      </mesh>;
    })}
    {[0.6, -0.6, 1.57].map((angle) => <mesh key={angle} position={[0, 0.17, 0]} rotation={[Math.PI / 2, 0, angle]}>
      <cylinderGeometry args={[0.09, 0.13, 1.05, 8]} />
      <meshStandardMaterial color="#714127" />
    </mesh>)}
    <group ref={flame} position-y={0.22}>
      {[[-0.15, 0.03, 0.71], [0.16, -0.07, 0.95], [0.03, 0.11, 0.62]].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h * 0.48, z]} rotation-z={x * 1.6}>
          <coneGeometry args={[0.25, h, 7]} />
          <meshBasicMaterial color={['#ef7742', '#ffbd71', '#fff0bc'][i]} fog={false} />
        </mesh>
      ))}
    </group>
    <sprite position={[0, 0.55, -0.19]} scale={[3, 3, 1]}>
      <spriteMaterial map={glow} color="#ff9f52" transparent opacity={0.58} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </sprite>
    <points ref={sparks} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry>
      <pointsMaterial map={glow} color="#ffc275" transparent size={0.102} opacity={0.87} depthWrite={false} />
    </points>
  </group>;
}

function LandscapeCamera({ reduced }: { reduced: boolean }) {
  const { camera, size } = useThree();
  const target = useMemo(() => new THREE.Vector3(-0.6, 2.65, -8), []);
  useFrame(({ clock, pointer }, delta) => {
    const wide = size.width >= size.height;
    const time = reduced ? 0 : clock.elapsedTime;
    const sway = reduced ? 0 : pointer.x * 0.36 + Math.sin(time * 0.24) * 0.25;
    const easing = 1 - Math.exp(-3 * delta);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, 4.1 + sway, easing);
    camera.position.y = wide ? 4.4 : 4.75;
    camera.lookAt(target);
  });
  return null;
}

export default function WelcomeLandscape({ reduced }: { reduced: boolean }) {
  const stars = useMemo(() => Float32Array.from(Array.from({ length: 126 }, (_, i) => [
    random(i * 4) * 155 - 77, 7 + random(i * 4 + 1) * 51, -89 - random(i * 4 + 2) * 12,
  ]).flat()), []);
  return <Canvas camera={{ position: [4.1, 4.4, 14], fov: 49, near: 0.1, far: 170 }}
    dpr={[1, 1.45]} gl={{ alpha: true, antialias: true, toneMapping: THREE.NoToneMapping, powerPreference: 'low-power' }}
    frameloop={reduced ? 'demand' : 'always'}>
    <fogExp2 attach="fog" args={['#53777c', 0.033]} />
    <hemisphereLight args={['#adcacc', '#655341', 1.75]} />
    <directionalLight position={[-15, 20, -17]} color="#91b6c0" intensity={0.48} />
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[stars, 3]} /></bufferGeometry>
      <pointsMaterial color="#dce5d7" fog={false} size={0.12} transparent opacity={0.75} depthWrite={false} />
    </points>
    <sprite position={[-21, 18, -79]} scale={[20, 20, 1]}>
      <spriteMaterial map={glow} color="#f5d7a8" fog={false} transparent opacity={0.24} depthWrite={false} />
    </sprite>
    <mesh position={[-21, 18, -78]}>
      <circleGeometry args={[2.24, 64]} />
      <meshBasicMaterial color="#f6e3bb" fog={false} />
    </mesh>
    <Terrain />
    <Pines />
    <Hearth reduced={reduced} />
    <LandscapeCamera reduced={reduced} />
  </Canvas>;
}
