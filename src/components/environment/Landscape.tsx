import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { EnvironmentPresetConfig } from '../../config/environments';
import type { GraphicsQuality } from '../../types';
import { SHOOTING_RANGE, getTerrainHeight, pondRadius, POND } from '../../config/world';
import { nearLandmark } from '../../config/mapLandmarks';
import { PANORAMA_CAMERA_POSE } from '../../config/cameras';

interface LandscapeProps {
  preset: EnvironmentPresetConfig;
  quality: GraphicsQuality;
  reducedMotion: boolean;
}

// Deterministic pseudo-random helper so terrain & foliage remain stable across renders
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}


function createClearingTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / (size - 1) - 0.5) * 2;
      const v = (y / (size - 1) - 0.5) * 2;
      const angle = Math.atan2(v, u);
      const radius = Math.hypot(u, v);
      const edge = 0.88 + Math.sin(angle * 7) * 0.035 + Math.cos(angle * 11) * 0.025;
      const grain = seededRandom(y * size + x);
      const stoneFleck = grain > 0.97 ? 31 : 0;
      const shade = 207 + Math.sin(u * 8 + v * 11) * 12 + grain * 18 + stoneFleck;
      const offset = (y * size + x) * 4;
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = Math.min(255, shade);
      pixels[offset + 3] = 255 * (1 - THREE.MathUtils.smoothstep(radius, edge - 0.19, edge));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createMeadowTexture() {
  const side = 128;
  const pixels = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const u = x / side * Math.PI * 2;
      const v = y / side * Math.PI * 2;
      const moss = Math.cos(3 * u + 2 * Math.sin(v * 2)) * Math.sin(v * 4 - u * 2);
      const blade = Math.pow(0.5 + 0.5 * Math.sin(u * 22 - v * 8 + Math.cos(v * 3) * 2), 8);
      const grain = seededRandom(y * side + x) - 0.5;
      const shade = 227 + moss * 12 + blade * 9 + grain * 21;
      const offset = (y * side + x) * 4;
      pixels[offset] = shade - blade * 7;
      pixels[offset + 1] = shade + moss * 4;
      pixels[offset + 2] = shade - blade * 12;
      pixels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, side, side);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(40, 40);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createPineTier(radius: number, height: number, lowQuality: boolean) {
  if (lowQuality) return new THREE.ConeGeometry(radius, height, 7);
  const profile = [
    [0, -0.46], [0.86, -0.45], [1, -0.31], [0.72, -0.13],
    [0.43, 0.14], [0.2, 0.32], [0, 0.53],
  ].map(([width, y]) => new THREE.Vector2(radius * width, y * height));
  const geometry = new THREE.LatheGeometry(profile, 9);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const angle = Math.atan2(z, x);
    const branch = Math.sin(angle * 4 + 1.4);
    const spread = 1 + branch * 0.13;
    const hem = branch * height * 0.065 * Math.hypot(x, z) / radius;
    positions.setXYZ(i, x * spread, y + hem, z * spread);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function Landscape({ preset, quality, reducedMotion }: LandscapeProps) {
  const trunkMeshRef = useRef<THREE.InstancedMesh>(null);
  const foliageLowRef = useRef<THREE.InstancedMesh>(null);
  const foliageMidRef = useRef<THREE.InstancedMesh>(null);
  const foliageTopRef = useRef<THREE.InstancedMesh>(null);
  const rockMeshRef = useRef<THREE.InstancedMesh>(null);
  const grassMeshRef = useRef<THREE.InstancedMesh>(null);
  const flowerStemRef = useRef<THREE.InstancedMesh>(null);
  const flowerHeadRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const clearingTexture = useMemo(createClearingTexture, []);
  const meadowTexture = useMemo(createMeadowTexture, []);
  const lowQuality = quality === 'low';
  const snowDepth = preset.snowDepth;
  const autumn = preset.weather === 'autumn';
  const pineTiers = useMemo(() => [
    createPineTier(1.15, 1.85, lowQuality),
    createPineTier(1, 1.65, lowQuality),
    createPineTier(0.82, 1.45, lowQuality),
  ], [lowQuality]);
  useEffect(() => () => pineTiers.forEach((tier) => tier.dispose()), [pineTiers]);

  // Rolling meadow geometry
  const terrainGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(150, 150, 150, 150);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const patches = Math.sin(vx * 0.55 + vz * 0.14) * Math.cos(vz * 0.41 - vx * 0.15);
      const shade = 0.95 + patches * 0.19 + (seededRandom(i) - 0.5) * 0.1;
      const exposed = snowDepth
        ? THREE.MathUtils.smoothstep(Math.hypot(vx, vz) + patches * 0.5, 3.5, 5.1)
          * THREE.MathUtils.smoothstep(pondRadius(vx, vz), 0.95, 1.22)
        : 0;
      pos.setY(i, getTerrainHeight(vx, vz) + snowDepth * exposed * (0.76 + patches * 0.32));
      colors[i * 3] = snowDepth ? shade * (0.20 + exposed * 0.76) : shade + patches * 0.1;
      colors[i * 3 + 1] = snowDepth ? shade * (0.25 + exposed * 0.71) : shade;
      colors[i * 3 + 2] = snowDepth ? shade * (0.18 + exposed * 0.80) : shade - patches * 0.07;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [snowDepth]);

  useEffect(() => () => terrainGeometry.dispose(), [terrainGeometry]);
  useEffect(() => () => clearingTexture.dispose(), [clearingTexture]);
  useEffect(() => () => meadowTexture.dispose(), [meadowTexture]);

  // Winding dirt & stepping-stone path leading from meadow foreground to campfire & cabin porch
  const pathSegments = useMemo(() => {
    const stones: Array<{ pos: [number, number, number]; scale: [number, number, number]; rotY: number }> = [];
    // Foreground meadow path -> campfire clearing
    for (let i = 0; i < 24; i += 1) {
      const t = i / 23;
      const z = 4.1 + t * 21.5;
      const x = Math.sin(t * Math.PI * 1.65) * 2.6 + t * 1.4;
      const y = getTerrainHeight(x, z) + 0.025;
      stones.push({
        pos: [x, y, z],
        scale: [0.68 + (i % 3) * 0.14, 0.06, 0.48 + ((i + 1) % 3) * 0.1],
        rotY: Math.cos(t * Math.PI * 1.65) * 0.28 + (i % 2) * 0.15,
      });
    }
    // Campfire ring -> Cabin porch steps
    for (let j = 0; j < 5; j += 1) {
      const z = -1.45 - j * 0.48;
      const x = Math.sin(j * 0.8) * 0.12;
      stones.push({
        pos: [x, 0.025, z],
        scale: [0.56, 0.06, 0.34],
        rotY: (j % 2 === 0 ? 1 : -1) * 0.08,
      });
    }
    return stones;
  }, []);

  // Pine trees around the meadow clearing (keeping sightline along winding path open)
  const treeCount = quality === 'low' ? 46 : quality === 'medium' ? 68 : 88;
  const trees = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; phase: number }> = [];
    let seed = 11;
    while (list.length < treeCount && seed < 1500) {
      seed += 1;
      const angle = seededRandom(seed) * Math.PI * 2;
      const radius = 9.2 + Math.pow(seededRandom(seed + 100), 0.82) * 32;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius - 2.0;

      // Keep front camera & winding path corridor open
      if (z > 2 && Math.abs(x - 1.5) < 4.6 && z < 28) continue;
      const { position, target } = PANORAMA_CAMERA_POSE;
      const alongView = (z - position[2]) / (target[2] - position[2]);
      if (alongView > -0.14 && alongView < 0.45 && Math.abs(x - THREE.MathUtils.lerp(position[0], target[0], alongView)) < 2.9) continue;
      // Keep cabin footprint clear
      if (Math.abs(x) < 6.0 && z > -12.5 && z < -2.5) continue;
      if (pondRadius(x, z) < 1.55 || (x > 3 && x < 9 && z > -2 && z < 3)) continue;
      if (Math.hypot(x - SHOOTING_RANGE.x, z - SHOOTING_RANGE.z) < 5.0) continue;
      if (nearLandmark(x, z, 1.36, 2.12)) continue;

      const y = getTerrainHeight(x, z);
      const scale = 0.82 + seededRandom(seed + 200) * 0.78;
      list.push({ x, y, z, scale, phase: seededRandom(seed + 300) * Math.PI * 2 });
    }
    return list;
  }, [treeCount]);

  // Small rocks
  const rockCount = 34;
  const rocks = useMemo(() => {
    const list: Array<{
      pos: [number, number, number];
      scale: [number, number, number];
      rot: [number, number, number];
    }> = [];
    for (let i = 0; i < rockCount; i += 1) {
      const a = seededRandom(i * 17 + 3) * Math.PI * 2;
      const r = 4.6 + seededRandom(i * 19 + 7) * 20;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - 1.5;
      if (Math.abs(x) < 4.5 && z > -10 && z < -3) continue;
      if (pondRadius(x, z) < 1.2) continue;
      if (Math.hypot(x - SHOOTING_RANGE.x, z - SHOOTING_RANGE.z) < 2.6) continue;
      if (nearLandmark(x, z, 0.32, 0.59)) continue;
      const y = getTerrainHeight(x, z);
      const s = 0.18 + seededRandom(i * 23) * 0.34;
      list.push({
        pos: [x, y + s * 0.32, z],
        scale: [s * 1.25, s * 0.78, s],
        rot: [seededRandom(i) * 2, seededRandom(i + 5) * 3, 0],
      });
    }
    return list;
  }, []);

  // Swaying meadow grass tufts
  const grassCount = quality === 'low' ? 180 : quality === 'medium' ? 380 : 620;
  const grassBlades = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; h: number; rotY: number; phase: number }> = [];
    let seed = 500;
    while (list.length < grassCount && seed < 4000) {
      seed += 1;
      const a = seededRandom(seed) * Math.PI * 2;
      const r = 3.55 + Math.sqrt(seededRandom(seed + 50)) * 22;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - 1.0;
      if (Math.abs(x) < 3.6 && z > -9.6 && z < -3.2) continue;
      if (pondRadius(x, z) < 1.08 || (x > 3 && x < 9 && Math.abs(z - (3.8 - 0.61 * x)) < 0.48)) continue;
      if (nearLandmark(x, z, -0.68, 0.40)) continue;
      const y = getTerrainHeight(x, z);
      list.push({
        x,
        y,
        z,
        h: 0.24 + seededRandom(seed + 90) * 0.28,
        rotY: seededRandom(seed + 130) * Math.PI,
        phase: seededRandom(seed + 170) * Math.PI * 2,
      });
    }
    return list;
  }, [grassCount]);

  // Wildflowers
  const flowerCount = quality === 'low' ? 32 : 76;
  const wildflowers = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; phase: number; color: string }> = [];
    const palette = ['#EDE2CB', '#F6A34B', '#D9A7B0', '#E8C872'];
    for (let i = 0; i < flowerCount; i += 1) {
      const a = seededRandom(i * 31 + 900) * Math.PI * 2;
      const r = 3.9 + seededRandom(i * 37 + 910) * 15.5;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - 0.8;
      if (Math.abs(x) < 3.8 && z > -9.8 && z < -3.3) continue;
      if (pondRadius(x, z) < 1.12 || (x > 3 && x < POND.x && Math.abs(z - (3.8 - 0.61 * x)) < 0.57)) continue;
      if (nearLandmark(x, z, -0.71, 0.47)) continue;
      const y = getTerrainHeight(x, z);
      list.push({
        x,
        y,
        z,
        scale: 0.8 + seededRandom(i * 41) * 0.55,
        phase: seededRandom(i * 43) * Math.PI * 2,
        color: palette[i % palette.length],
      });
    }
    return list;
  }, [flowerCount]);

  // Distant mountain ring
  const mountains = useMemo(() => {
    const peaks: Array<{ pos: [number, number, number]; radius: number; height: number; rotY: number }> = [];
    const count = 22;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const dist = 52 + (i % 3) * 7;
      const radius = 14 + ((i * 5) % 4) * 4.5;
      const height = 13 + ((i * 7) % 5) * 4.2;
      peaks.push({
        pos: [Math.sin(a) * dist, height * 0.42 - 1.5, Math.cos(a) * dist - 4],
        radius,
        height,
        rotY: i * 0.7,
      });
    }
    return peaks;
  }, []);

  // Populate static rock & flower colors once
  useEffect(() => {
    if (rockMeshRef.current) {
      rocks.forEach((rock, i) => {
        dummy.position.set(...rock.pos);
        dummy.scale.set(...rock.scale);
        dummy.rotation.set(...rock.rot);
        dummy.updateMatrix();
        rockMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      rockMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (trunkMeshRef.current) {
      trees.forEach((tree, i) => {
        dummy.position.set(tree.x, tree.y + 0.65 * tree.scale, tree.z);
        dummy.scale.set(tree.scale, tree.scale, tree.scale);
        dummy.rotation.set(0, tree.phase, 0);
        dummy.updateMatrix();
        trunkMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const tint = new THREE.Color();
    for (const canopy of [foliageLowRef.current, foliageMidRef.current, foliageTopRef.current]) {
      if (!canopy) continue;
      trees.forEach((tree, index) => {
        const variation = Math.sin(tree.phase) * 0.15;
        canopy.setColorAt(index, tint.setRGB(1 + variation * 0.45, 1 + variation, 1 - variation * 0.4));
      });
      if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    }

    if (flowerHeadRef.current) {
      const c = new THREE.Color();
      wildflowers.forEach((f, i) => {
        c.set(f.color);
        flowerHeadRef.current!.setColorAt(i, c);
      });
      if (flowerHeadRef.current.instanceColor) {
        flowerHeadRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [rocks, trees, wildflowers, dummy]);

  // Subtle wind animation for pine foliage, grass tufts, and wildflowers
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const windStrength = reducedMotion ? 0 : preset.wind;
    const gust = preset.weather === 'storm' ? 0.82 + 0.35 * Math.sin(t * 1.15) : 0;

    if (foliageLowRef.current && foliageMidRef.current && foliageTopRef.current) {
      for (let i = 0; i < trees.length; i += 1) {
        const tree = trees[i];
        const sway = (Math.sin(t * (0.65 + preset.wind * 0.25) + tree.phase) + gust) * 0.028 * windStrength;

        dummy.position.set(tree.x + sway * 0.4, tree.y + 1.65 * tree.scale, tree.z);
        dummy.scale.setScalar(tree.scale);
        dummy.rotation.set(0, tree.phase, -sway);
        dummy.updateMatrix();
        foliageLowRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tree.x + sway * 0.85, tree.y + 2.55 * tree.scale, tree.z);
        dummy.scale.setScalar(tree.scale * 0.82);
        dummy.rotation.set(0, tree.phase + 0.5, -sway * 1.25);
        dummy.updateMatrix();
        foliageMidRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tree.x + sway * 1.3, tree.y + 3.35 * tree.scale, tree.z);
        dummy.scale.setScalar(tree.scale * 0.62);
        dummy.rotation.set(0, tree.phase + 1.0, -sway * 1.5);
        dummy.updateMatrix();
        foliageTopRef.current.setMatrixAt(i, dummy.matrix);
      }
      foliageLowRef.current.instanceMatrix.needsUpdate = true;
      foliageMidRef.current.instanceMatrix.needsUpdate = true;
      foliageTopRef.current.instanceMatrix.needsUpdate = true;
    }

    if (grassMeshRef.current) {
      for (let i = 0; i < grassBlades.length; i += 1) {
        const g = grassBlades[i];
        const bend = Math.sin(t * 1.65 + g.phase + g.x * 0.25) * 0.16 * windStrength;
        dummy.position.set(g.x, g.y + g.h * 0.42, g.z);
        dummy.scale.set(1, g.h / 0.35, 1);
        dummy.rotation.set(bend, g.rotY, bend * 0.6);
        dummy.updateMatrix();
        grassMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      grassMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (flowerStemRef.current && flowerHeadRef.current) {
      for (let i = 0; i < wildflowers.length; i += 1) {
        const f = wildflowers[i];
        const sway = Math.sin(t * 1.5 + f.phase) * 0.11 * windStrength;

        dummy.position.set(f.x, f.y + 0.17 * f.scale, f.z);
        dummy.scale.setScalar(f.scale);
        dummy.rotation.set(sway, f.phase, sway * 0.5);
        dummy.updateMatrix();
        flowerStemRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(
          f.x + Math.sin(sway) * 0.08,
          f.y + 0.35 * f.scale,
          f.z + Math.sin(sway) * 0.08
        );
        dummy.scale.setScalar(f.scale);
        dummy.rotation.set(0, f.phase, 0);
        dummy.updateMatrix();
        flowerHeadRef.current.setMatrixAt(i, dummy.matrix);
      }
      flowerStemRef.current.instanceMatrix.needsUpdate = true;
      flowerHeadRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Rolling Grass Meadow */}
      <mesh name={snowDepth ? 'Snow-covered meadow' : 'Meadow'} geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          color={snowDepth ? '#deebf5' : preset.groundColor}
          map={lowQuality || snowDepth ? null : meadowTexture}
          bumpMap={quality === 'high' && !snowDepth ? meadowTexture : null}
          bumpScale={0.058}
          roughness={0.96}
          vertexColors
          flatShading={lowQuality}
        />
      </mesh>

      {/* Cozy Compacted Earth Circle Around Campfire & Seats */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow>
        <planeGeometry args={[8.7, 8.7]} />
        <meshStandardMaterial map={clearingTexture} color="#6a5340" roughness={0.96} transparent depthWrite={false} />
      </mesh>

      {/* Winding Stepping-Stone & Earth Path */}
      {pathSegments.map((seg, idx) => (
        <mesh
          key={idx}
          position={seg.pos}
          rotation={[0, seg.rotY, 0]}
          scale={seg.scale}
          receiveShadow
        >
          <cylinderGeometry args={[0.55, 0.62, 1, 7]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? '#655c51' : '#554d44'}
            roughness={0.95}
            flatShading
          />
        </mesh>
      ))}

      {/* Instanced Pine Trees */}
      <instancedMesh
        ref={trunkMeshRef}
        args={[undefined, undefined, trees.length]}
        castShadow={quality === 'high'}
      >
        <cylinderGeometry args={[0.14, 0.22, 1.35, 6]} />
        <meshStandardMaterial color="#4e3829" roughness={0.92} flatShading />
      </instancedMesh>

      <instancedMesh
        ref={foliageLowRef}
        args={[undefined, undefined, trees.length]}
        castShadow={quality !== 'low'}
        receiveShadow
      >
        <primitive object={pineTiers[0]} attach="geometry" />
        <meshStandardMaterial color={snowDepth ? '#526f6a' : autumn ? '#4c4c2c' : '#21382d'} roughness={0.9} flatShading />
      </instancedMesh>

      <instancedMesh
        ref={foliageMidRef}
        args={[undefined, undefined, trees.length]}
        castShadow={quality === 'high'}
      >
        <primitive object={pineTiers[1]} attach="geometry" />
        <meshStandardMaterial color={snowDepth ? '#6d8987' : autumn ? '#62613b' : '#294537'} roughness={0.88} flatShading />
      </instancedMesh>

      <instancedMesh ref={foliageTopRef} args={[undefined, undefined, trees.length]}>
        <primitive object={pineTiers[2]} attach="geometry" />
        <meshStandardMaterial color={snowDepth ? '#aabebd' : autumn ? '#7e7447' : '#325241'} roughness={0.88} flatShading />
      </instancedMesh>

      {/* Instanced Mossy Rocks */}
      <instancedMesh
        ref={rockMeshRef}
        args={[undefined, undefined, rocks.length]}
        receiveShadow
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#59615b" roughness={0.94} flatShading />
      </instancedMesh>

      {/* Instanced Swaying Meadow Grass */}
      <instancedMesh ref={grassMeshRef} args={[undefined, undefined, grassBlades.length]}>
        <coneGeometry args={[0.055, 0.35, 4]} />
        <meshStandardMaterial color="#385743" roughness={0.9} flatShading />
      </instancedMesh>

      {/* Instanced Wildflowers */}
      <instancedMesh ref={flowerStemRef} args={[undefined, undefined, wildflowers.length]}>
        <cylinderGeometry args={[0.015, 0.02, 0.34, 4]} />
        <meshStandardMaterial color="#4c6e53" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={flowerHeadRef} args={[undefined, undefined, wildflowers.length]}>
        <dodecahedronGeometry args={[0.065, 0]} />
        <meshStandardMaterial roughness={0.65} flatShading />
      </instancedMesh>

      {/* Distant Mountain Horizon Silhouettes */}
      <group>
        {mountains.map((m, idx) => (
          <mesh key={idx} position={m.pos} rotation={[0, m.rotY, 0]}>
            <coneGeometry args={[m.radius, m.height, 6]} />
            <meshStandardMaterial color="#182936" roughness={0.98} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
}
