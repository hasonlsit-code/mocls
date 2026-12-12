import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { EnvironmentPresetConfig } from '../../config/environments';
import type { GraphicsQuality } from '../../types';
import { SHOOTING_RANGE, getTerrainHeight, pondRadius, POND } from '../../config/world';
import { nearLandmark } from '../../config/mapLandmarks';
import { PANORAMA_CAMERA_POSE } from '../../config/cameras';
import { applyWind, windUniforms } from './windMaterial';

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


/** A tuft of curved, tapering grass blades; height is about 0.5 before instance scale. */
function createGrassTuft(blades: number) {
  const segments = 4;
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let b = 0; b < blades; b += 1) {
    const facing = b * 2.4 + seededRandom(b * 7 + 1) * 0.8;
    const lean = seededRandom(b * 7 + 2) * Math.PI * 2;
    const height = 0.32 + seededRandom(b * 7 + 3) * 0.2;
    const ox = Math.cos(b * 1.9) * 0.05;
    const oz = Math.sin(b * 1.9) * 0.05;
    const base = positions.length / 3;
    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const width = 0.034 * (1 - t * 0.88);
      const bend = t * t * 0.13;
      const cx = ox + Math.cos(lean) * bend;
      const cz = oz + Math.sin(lean) * bend;
      const px = Math.cos(facing) * width / 2;
      const pz = -Math.sin(facing) * width / 2;
      positions.push(cx - px, height * t, cz - pz, cx + px, height * t, cz + pz);
      const shade = 0.42 + t * 0.62;
      for (let k = 0; k < 2; k += 1) {
        colors.push(0.36 * shade, 0.52 * shade + 0.04 * t, 0.22 * shade);
        normals.push(Math.sin(facing) * 0.35, 0.94, Math.cos(facing) * 0.35);
      }
      if (s < segments) {
        const i = base + s * 2;
        indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** A leafy crown made of lumpy blobs, darker underneath like real foliage. */
function createLeafCrown(blobs: Array<[number, number, number, number]>, seed: number, detail: number) {
  const parts = blobs.map(([x, y, z, r], index) => {
    const blob = new THREE.IcosahedronGeometry(r, detail);
    const position = blob.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      const vx = position.getX(i);
      const vy = position.getY(i);
      const vz = position.getZ(i);
      const n = 1 + (Math.sin(vx * 7.1 + seed + index) * Math.cos(vz * 6.3 + vy * 5.2) * 0.12) + (seededRandom(i + seed * 31 + index * 7) - 0.5) * 0.08;
      position.setXYZ(i, vx * n + x, vy * n * 0.86 + y, vz * n + z);
    }
    return blob.toNonIndexed();
  });
  const merged = new THREE.BufferGeometry();
  const total = parts.reduce((sum, part) => sum + part.attributes.position.count, 0);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let offset = 0;
  let top = -Infinity;
  let bottom = Infinity;
  for (const part of parts) {
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i += 1) { top = Math.max(top, p.getY(i)); bottom = Math.min(bottom, p.getY(i)); }
  }
  for (const part of parts) {
    const p = part.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], (offset + i) * 3);
      const light = 0.55 + 0.5 * (p.getY(i) - bottom) / (top - bottom) + (seededRandom(offset + i + seed) - 0.5) * 0.12;
      colors.set([light, light, light], (offset + i) * 3);
    }
    offset += p.count;
    part.dispose();
  }
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeVertexNormals();
  return merged;
}

function createBroadleafTrunk() {
  const trunk = new THREE.CylinderGeometry(0.1, 0.2, 2.1, 8, 3);
  trunk.translate(0, 1.05, 0);
  const position = trunk.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    position.setX(i, position.getX(i) + Math.sin(y * 1.7) * 0.05);
  }
  trunk.computeVertexNormals();
  return trunk;
}

export function Landscape({ preset, quality, reducedMotion }: LandscapeProps) {
  const trunkMeshRef = useRef<THREE.InstancedMesh>(null);
  const foliageLowRef = useRef<THREE.InstancedMesh>(null);
  const foliageMidRef = useRef<THREE.InstancedMesh>(null);
  const foliageTopRef = useRef<THREE.InstancedMesh>(null);
  const rockMeshRef = useRef<THREE.InstancedMesh>(null);
  const grassMeshRef = useRef<THREE.InstancedMesh>(null);
  const broadleafTrunkRef = useRef<THREE.InstancedMesh>(null);
  const broadleafCrownRef = useRef<THREE.InstancedMesh>(null);
  const bushRef = useRef<THREE.InstancedMesh>(null);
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
  const pineMaterials = useMemo(() => [1.65, 2.55, 3.35].map((base, index) => applyWind(new THREE.MeshStandardMaterial({
    color: snowDepth ? ['#526f6a', '#6d8987', '#aabebd'][index] : autumn ? ['#4c4c2c', '#62613b', '#7e7447'][index] : ['#21382d', '#294537', '#325241'][index],
    roughness: 0.88, flatShading: lowQuality,
  }), { amplitude: 0.14, height: 4.3, base, flutter: 0.01, speed: 0.9 })), [snowDepth, autumn, lowQuality]);
  useEffect(() => () => pineMaterials.forEach((material) => material.dispose()), [pineMaterials]);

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

  // Dense meadow grass: thousands of instanced tufts bent by the shared GPU wind.
  const grassCount = snowDepth ? 0 : quality === 'low' ? 2200 : quality === 'medium' ? 6500 : 12000;
  const grassTuft = useMemo(() => createGrassTuft(quality === 'low' ? 3 : 5), [quality]);
  useEffect(() => () => grassTuft.dispose(), [grassTuft]);
  const grassMaterial = useMemo(() => applyWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88 }),
    { amplitude: 0.085, height: 0.52, flutter: 0.008, speed: 1.7 }), []);
  useEffect(() => () => grassMaterial.dispose(), [grassMaterial]);
  const grassBlades = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
    let seed = 500;
    while (list.length < grassCount && seed < grassCount * 5 + 600) {
      seed += 1;
      const a = seededRandom(seed) * Math.PI * 2;
      const r = 3.3 + Math.sqrt(seededRandom(seed + 50)) * 24;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - 1.0;
      if (Math.abs(x) < 3.6 && z > -9.6 && z < -3.2) continue;
      if (Math.hypot(x, z + 1) > 24.5) continue;
      if (pondRadius(x, z) < 1.08 || (x > 3 && x < 9 && Math.abs(z - (3.8 - 0.61 * x)) < 0.48)) continue;
      if (nearLandmark(x, z, -0.68, 0.40)) continue;
      list.push({ x, y: getTerrainHeight(x, z), z, scale: 0.7 + seededRandom(seed + 90) * 0.75, rotY: seededRandom(seed + 130) * Math.PI * 2 });
    }
    return list;
  }, [grassCount, snowDepth]);

  // Broadleaf trees and shrubs mixed in with the pines.
  const broadleafCount = quality === 'low' ? 10 : quality === 'medium' ? 18 : 28;
  const crownGeometry = useMemo(() => createLeafCrown([
    [0, 0.2, 0, 1.05], [0.75, -0.15, 0.2, 0.78], [-0.7, -0.05, -0.25, 0.8], [0.1, 0.85, -0.1, 0.72], [-0.25, -0.35, 0.7, 0.66], [0.3, -0.25, -0.75, 0.66],
  ], 3, lowQuality ? 1 : 2), [lowQuality]);
  const bushGeometry = useMemo(() => createLeafCrown([[0, 0.28, 0, 0.42], [0.36, 0.18, 0.1, 0.32], [-0.3, 0.2, -0.12, 0.34], [0.05, 0.25, 0.35, 0.3]], 9, 1), []);
  const trunkGeometry = useMemo(createBroadleafTrunk, []);
  useEffect(() => () => { crownGeometry.dispose(); bushGeometry.dispose(); trunkGeometry.dispose(); }, [crownGeometry, bushGeometry, trunkGeometry]);
  const leafMaterial = useMemo(() => applyWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
    { amplitude: 0.16, height: 4.2, base: 2.6, flutter: 0.035, speed: 1.1 }), []);
  const bushMaterial = useMemo(() => applyWind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    { amplitude: 0.05, height: 0.7, flutter: 0.02, speed: 1.4 }), []);
  useEffect(() => () => { leafMaterial.dispose(); bushMaterial.dispose(); }, [leafMaterial, bushMaterial]);
  const broadleaves = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; phase: number }> = [];
    let seed = 2100;
    while (list.length < broadleafCount && seed < 4000) {
      seed += 1;
      const angle = seededRandom(seed) * Math.PI * 2;
      const radius = 8.5 + seededRandom(seed + 70) * 18;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius - 2;
      if (z > 2 && Math.abs(x - 1.5) < 4.6 && z < 28) continue;
      if (Math.abs(x) < 6.0 && z > -12.5 && z < -2.5) continue;
      if (pondRadius(x, z) < 1.7 || Math.hypot(x - SHOOTING_RANGE.x, z - SHOOTING_RANGE.z) < 5.0) continue;
      if (nearLandmark(x, z, 1.6, 2.3)) continue;
      if (trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 2.4) || list.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 3.2)) continue;
      list.push({ x, y: getTerrainHeight(x, z), z, scale: 0.85 + seededRandom(seed + 9) * 0.5, phase: seededRandom(seed + 11) * Math.PI * 2 });
    }
    return list;
  }, [broadleafCount, trees]);
  const bushes = useMemo(() => {
    const list: Array<{ x: number; y: number; z: number; scale: number; phase: number }> = [];
    let seed = 6100;
    const count = quality === 'low' ? 36 : quality === 'medium' ? 70 : 110;
    while (list.length < count && seed < 9000) {
      seed += 1;
      const angle = seededRandom(seed) * Math.PI * 2;
      const radius = 5.2 + seededRandom(seed + 33) * 19;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius - 1.5;
      if (Math.abs(x) < 4.6 && z > -10.5 && z < -2.8) continue;
      if (Math.hypot(x, z + 1) > 23.5 || pondRadius(x, z) < 1.25) continue;
      if (Math.hypot(x - SHOOTING_RANGE.x, z - SHOOTING_RANGE.z) < 3.0 || nearLandmark(x, z, 0.4, 0.75)) continue;
      list.push({ x, y: getTerrainHeight(x, z), z, scale: 0.65 + seededRandom(seed + 5) * 0.8, phase: seededRandom(seed + 7) * Math.PI * 2 });
    }
    return list;
  }, [quality]);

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
      const radius = 14 + ((i * 5) % 4) * 4.5;
      const dist = Math.max(52 + (i % 3) * 7, radius + 43);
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

    const tiers = [[foliageLowRef.current, 1.65, 1, 0], [foliageMidRef.current, 2.55, 0.82, 0.5], [foliageTopRef.current, 3.35, 0.62, 1.0]] as const;
    for (const [canopy, lift, size, turn] of tiers) {
      if (!canopy) continue;
      trees.forEach((tree, i) => {
        dummy.position.set(tree.x, tree.y + lift * tree.scale, tree.z);
        dummy.scale.setScalar(tree.scale * size);
        dummy.rotation.set(0, tree.phase + turn, 0);
        dummy.updateMatrix();
        canopy.setMatrixAt(i, dummy.matrix);
      });
      canopy.instanceMatrix.needsUpdate = true;
    }

    const leafTint = new THREE.Color();
    const palette = snowDepth ? ['#dfe7e4', '#c9d6cf', '#e8eeec'] : autumn ? ['#d2803a', '#c4532f', '#e0a83f', '#a8692d'] : ['#5c8a3f', '#4c7a37', '#6d9a46', '#557f3a'];
    if (broadleafTrunkRef.current && broadleafCrownRef.current) {
      broadleaves.forEach((tree, i) => {
        dummy.position.set(tree.x, tree.y - 0.05, tree.z);
        dummy.scale.setScalar(tree.scale);
        dummy.rotation.set(0, tree.phase, 0);
        dummy.updateMatrix();
        broadleafTrunkRef.current!.setMatrixAt(i, dummy.matrix);
        dummy.position.set(tree.x, tree.y + 2.6 * tree.scale, tree.z);
        dummy.scale.set(tree.scale * 1.15, tree.scale, tree.scale * 1.15);
        dummy.updateMatrix();
        broadleafCrownRef.current!.setMatrixAt(i, dummy.matrix);
        broadleafCrownRef.current!.setColorAt(i, leafTint.set(palette[i % palette.length]));
      });
      broadleafTrunkRef.current.instanceMatrix.needsUpdate = true;
      broadleafCrownRef.current.instanceMatrix.needsUpdate = true;
      if (broadleafCrownRef.current.instanceColor) broadleafCrownRef.current.instanceColor.needsUpdate = true;
    }
    if (bushRef.current) {
      bushes.forEach((bush, i) => {
        dummy.position.set(bush.x, bush.y - 0.05, bush.z);
        dummy.scale.set(bush.scale * 1.2, bush.scale, bush.scale * 1.2);
        dummy.rotation.set(0, bush.phase, 0);
        dummy.updateMatrix();
        bushRef.current!.setMatrixAt(i, dummy.matrix);
        bushRef.current!.setColorAt(i, leafTint.set(palette[(i + 1) % palette.length]).multiplyScalar(0.85));
      });
      bushRef.current.instanceMatrix.needsUpdate = true;
      if (bushRef.current.instanceColor) bushRef.current.instanceColor.needsUpdate = true;
    }
    if (grassMeshRef.current) {
      const grassTint = new THREE.Color();
      const base = new THREE.Color(autumn ? '#c9b36a' : preset.weather === 'storm' ? '#8fa07c' : '#b9d08f');
      grassBlades.forEach((blade, i) => {
        dummy.position.set(blade.x, blade.y - 0.02, blade.z);
        dummy.scale.set(blade.scale, blade.scale * (0.85 + (i % 7) * 0.05), blade.scale);
        dummy.rotation.set(0, blade.rotY, 0);
        dummy.updateMatrix();
        grassMeshRef.current!.setMatrixAt(i, dummy.matrix);
        const variation = (seededRandom(i * 3.3) - 0.5) * 0.22;
        grassMeshRef.current!.setColorAt(i, grassTint.copy(base).offsetHSL(variation * 0.12, variation * 0.3, variation * 0.35));
      });
      grassMeshRef.current.instanceMatrix.needsUpdate = true;
      if (grassMeshRef.current.instanceColor) grassMeshRef.current.instanceColor.needsUpdate = true;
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
  }, [rocks, trees, wildflowers, dummy, broadleaves, bushes, grassBlades, snowDepth, autumn, preset.weather]);

  // Subtle wind animation for pine foliage, grass tufts, and wildflowers
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const windStrength = reducedMotion ? 0 : preset.wind;
    const gust = preset.weather === 'storm' ? 0.82 + 0.35 * Math.sin(t * 1.15) : 0;

    windUniforms.uWindTime.value = reducedMotion ? 0 : t * (0.75 + preset.wind * 0.2);
    windUniforms.uWindStrength.value = reducedMotion ? 0.12 : Math.min(2.6, 0.45 + windStrength * 0.6 + gust * 0.9);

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

      <instancedMesh ref={foliageLowRef} args={[undefined, undefined, trees.length]} castShadow={quality !== 'low'} receiveShadow material={pineMaterials[0]}>
        <primitive object={pineTiers[0]} attach="geometry" />
      </instancedMesh>
      <instancedMesh ref={foliageMidRef} args={[undefined, undefined, trees.length]} castShadow={quality === 'high'} material={pineMaterials[1]}>
        <primitive object={pineTiers[1]} attach="geometry" />
      </instancedMesh>
      <instancedMesh ref={foliageTopRef} args={[undefined, undefined, trees.length]} material={pineMaterials[2]}>
        <primitive object={pineTiers[2]} attach="geometry" />
      </instancedMesh>

      {/* Broadleaf trees and shrubs with fluttering leaves */}
      <instancedMesh ref={broadleafTrunkRef} args={[trunkGeometry, undefined, broadleaves.length]} castShadow={quality === 'high'}>
        <meshStandardMaterial color="#5a4433" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={broadleafCrownRef} args={[crownGeometry, leafMaterial, broadleaves.length]} castShadow={quality !== 'low'} receiveShadow />
      <instancedMesh ref={bushRef} args={[bushGeometry, bushMaterial, bushes.length]} receiveShadow />

      {/* Instanced Mossy Rocks */}
      <instancedMesh
        ref={rockMeshRef}
        args={[undefined, undefined, rocks.length]}
        receiveShadow
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#59615b" roughness={0.94} flatShading />
      </instancedMesh>

      {/* Dense wind-blown meadow grass */}
      {grassBlades.length > 0 && <instancedMesh key={grassBlades.length} ref={grassMeshRef} args={[grassTuft, grassMaterial, grassBlades.length]} frustumCulled={false} receiveShadow />}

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
