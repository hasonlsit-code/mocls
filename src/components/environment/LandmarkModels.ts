import * as THREE from 'three';
import { POND_PIER, pierHalfWidth } from '../../config/mapLandmarks';
import { getTerrainHeight, pierHeight } from '../../config/world';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';

const cedar = ['#875940', '#a5744c', '#956849', '#b38151'];
const frame = '#604335';
const endGrain = '#c3986a';
const shingles = ['#4a574e', '#516257', '#43534c'];
const copper = ['#78554c', '#895c4b', '#a46c51'];
const snowColor = '#e3eeed';

export const box = (size: Point3, at: Point3, color: string, rotation?: Point3): ColoredPart => ({
  geometry: new THREE.BoxGeometry(...size), at, color, rotation,
});

function round(top: number, bottom: number, height: number, at: Point3, color: string, segments = 12, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.CylinderGeometry(top, bottom, height, segments), at, color, rotation };
}

function sphere(radius: number, at: Point3, color: string, scale?: Point3): ColoredPart {
  return { geometry: new THREE.SphereGeometry(radius, 10, 7), at, color, scale };
}

function beam(from: Point3, to: Point3, width: number, color: string, thickness = width): ColoredPart {
  const direction = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = new THREE.BoxGeometry(width, direction.length(), thickness);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  return { geometry, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color };
}

function timberPost(parts: ColoredPart[], x: number, z: number, height: number, width: number) {
  parts.push(box([width * 1.42, 0.16, width * 1.33], [x, 0.071, z], '#68625b'));
  parts.push(box([width, height, width], [x, height / 2 + 0.035, z], frame));
  parts.push(box([width * 1.12, 0.09, width * 1.12], [x, height - 0.03, z], cedar[1]));
}

function roof(parts: ColoredPart[], eave: number, rise: number, half: number, depth: number, snow: boolean, palette = shingles) {
  const angle = Math.atan2(rise, half);
  const tiles = Math.ceil(half / 0.25);
  for (const side of [-1, 1]) {
    for (let index = 0; index < tiles; index += 1) {
      const fraction = (index + 0.5) / tiles;
      const x = side * fraction * half;
      const y = eave + (1 - fraction) * rise;
      const width = half / (tiles * Math.cos(angle));
      parts.push(box([width + 0.026, 0.053, depth], [x, y, 0], palette[index % palette.length], [0, 0, -side * angle]));
      if (snow) parts.push(box([width + 0.01, 0.038, depth - 0.07], [x, y + 0.047, 0], snowColor, [0, 0, -side * angle]));
    }
    for (const z of [-depth / 2, depth / 2]) {
      parts.push(beam([0, eave + rise, z], [side * (half + 0.03), eave - 0.016, z], 0.093, frame, 0.112));
    }
  }
  parts.push(box([0.16, 0.088, depth + 0.12], [0, eave + rise + 0.014, 0], snow ? snowColor : endGrain));
}

export function gateModel(snow: boolean) {
  const parts: ColoredPart[] = [];
  for (const side of [-1, 1]) {
    timberPost(parts, side * 1.37, 0, 2.76, 0.22);
    parts.push(beam([side * 1.37, 1.93, 0], [side * 0.82, 2.50, 0], 0.13, cedar[2]));
    parts.push(box([0.29, 0.07, 0.29], [side * 1.37, 0.36, 0], cedar[2]));
    parts.push(round(0.073, 0.083, 0.08, [side * 1.03, 2.13, 0.08], frame, 8));
  }
  parts.push(box([3.42, 0.23, 0.24], [0, 2.57, 0], cedar[0]));
  parts.push(box([2.19, 0.43, 0.10], [0, 2.48, 0.172], '#372a26'));
  roof(parts, 2.77, 0.54, 1.79, 0.97, snow);
  return mergeColoredParts(parts);
}

export function teaModel(snow: boolean) {
  const parts: ColoredPart[] = [];
  for (const x of [-1.12, 1.12]) {
    for (const z of [-0.72, 0.59]) timberPost(parts, x, z, 1.94, 0.14);
    parts.push(beam([x, 1.34, 0.59], [x, 1.81, 0.19], 0.087, cedar[1]));
  }
  parts.push(box([2.32, 0.12, 1.44], [0, 0.07, -0.044], cedar[0]));
  parts.push(box([2.5, 0.1, 0.56], [0, 0.93, 0.46], cedar[3]));
  parts.push(box([2.36, 0.11, 0.25], [0, 1.88, 0.57], frame));
  parts.push(box([1.04, 0.265, 0.075], [0, 2.12, 0.816], frame));
  for (const x of [-0.37, 0.37]) parts.push(box([0.065, 0.32, 0.078], [x, 1.98, 0.755], cedar[2]));
  for (let i = 0; i < 11; i += 1) {
    const x = (i - 5) * 0.212;
    parts.push(box([0.202, 0.69, 0.059], [x, 0.51, 0.542], cedar[i % 3]));
    parts.push(box([0.204, 1.69, 0.06], [x, 0.97, -0.72], cedar[(i + 1) % 3]));
    const awningColor = i % 2 ? '#ad704f' : '#e2bd84';
    parts.push(box([0.222, 0.047, 1.84], [x, 1.98, 0.02], awningColor, [0.18, 0, 0]));
    parts.push(box([0.215, 0.17, 0.045], [x, 1.735, 0.91], awningColor));
    if (snow) parts.push(box([0.213, 0.034, 0.76], [x, 2.095, -0.47], snowColor, [0.18, 0, 0]));
  }
  for (const y of [1.14, 1.53]) parts.push(box([1.87, 0.064, 0.37], [0, y, -0.52], cedar[3]));
  for (let i = 0; i < 6; i += 1) {
    for (const y of [1.14, 1.53]) {
      const jarHeight = 0.14 + 0.035 * (i % 3);
      parts.push(round(0.067, 0.085, jarHeight, [(i - 2.5) * 0.26, y + 0.03 + jarHeight / 2, -0.50], ['#708872', '#b98454', '#c2a681'][i % 3], 9));
    }
  }
  parts.push(sphere(0.14, [-0.59, 1.09, 0.50], '#496d5d', [1.18, 0.82, 1]));
  parts.push(round(0.043, 0.07, 0.128, [-0.43, 1.137, 0.49], '#5c7c65', 8, [0, 0, -0.92]));
  for (const x of [-0.18, 0.02, 0.27]) parts.push(round(0.046, 0.038, 0.075, [x, 1.014, 0.53], '#e4e1c8', 8));
  for (const x of [-1.36, 1.36]) {
    parts.push(round(0.16, 0.15, 0.19, [x, 0.11, 0.79], '#8f6343', 9));
    parts.push(round(0.197, 0.173, 0.056, [x, 0.235, 0.79], cedar[1]));
  }
  return mergeColoredParts(parts);
}

export function millModel(snow: boolean) {
  const parts: ColoredPart[] = [];
  const stone = ['#827675', '#756f70', '#a19481', '#918176'];
  parts.push(round(0.71, 1.20, 3.48, [0, 1.73, 0], '#605550', 16));
  for (let course = 0; course < 12; course += 1) {
    const y = 0.161 + course * 0.287;
    const radius = 1.19 - y * 0.138;
    for (let index = 0; index < 15; index += 1) {
      const a = (index + course % 2 * 0.5) / 15 * Math.PI * 2;
      parts.push(box([radius * 0.404, 0.264, 0.16], [Math.sin(a) * radius, y, Math.cos(a) * radius], stone[(index + course * 3) % stone.length], [0, a, 0]));
    }
  }
  parts.push(round(0.76, 0.84, 0.24, [0, 3.40, 0], cedar[0]));
  parts.push(round(0.062, 1.08, 1.13, [0, 4.01, 0], '#6c4b3c', 12));
  parts.push(round(0.048, 1.10, snow ? 1.08 : 0.11, [0, snow ? 4.065 : 3.48, 0], snow ? snowColor : frame, 12));
  parts.push(box([0.48, 0.83, 0.15], [0, 0.43, 1.221], frame));
  for (let i = 0; i < 4; i += 1) parts.push(box([0.103, 0.77, 0.054], [(i - 1.5) * 0.112, 0.43, 1.31], cedar[i]));
  parts.push(box([0.59, 0.10, 0.13], [0, 0.884, 1.27], endGrain));
  parts.push(box([0.27, 0.34, 0.10], [0.37, 2.39, 0.751], frame));
  parts.push(box([0.29, 0.055, 0.15], [0.37, 2.21, 0.78], cedar[2]));
  parts.push(round(0.101, 0.135, 0.32, [-0.64, 0.16, 1.09], '#b18e6d', 9));
  parts.push(sphere(0.17, [0.62, 0.16, 1.06], '#9d856b', [0.98, 1.24, 0.86]));
  return mergeColoredParts(parts);
}

export function sailsModel() {
  const parts: ColoredPart[] = [];
  for (let blade = 0; blade < 4; blade += 1) {
    const angle = blade * Math.PI / 2;
    const at = (x: number, y: number): Point3 => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), 0];
    parts.push(beam(at(0, 0.04), at(0, 2.14), 0.083, frame, 0.082));
    parts.push(beam(at(0.44, 0.84), at(0.44, 2.01), 0.062, cedar[1]));
    for (let row = 0; row < 7; row += 1) {
      const y = 0.84 + row * 0.193;
      parts.push(box([0.46, 0.174, 0.032], at(0.21, y), row % 2 ? '#b49672' : '#c5a680', [0, 0, angle]));
    }
    parts.push(beam(at(-0.028, 2.04), at(0.467, 2.04), 0.052, frame));
  }
  parts.push(round(0.162, 0.176, 0.23, [0, 0, 0], cedar[3], 10, [Math.PI / 2, 0, 0]));
  return mergeColoredParts(parts);
}

export function pavilionModel(snow: boolean) {
  const parts: ColoredPart[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.03, 1.02]) {
      timberPost(parts, side * 1.28, z, 2.16, 0.17);
      parts.push(beam([side * 1.28, 1.66, z], [side * 0.91, 2.12, z], 0.098, cedar[1]));
    }
    for (const z of [-0.72, -0.44, -0.16, 0.12, 0.40, 0.68]) {
      parts.push(beam([side * 1.28, 0.22, z - 0.15], [side * 1.28, 0.72, z + 0.15], 0.052, cedar[1]));
    }
    parts.push(box([0.103, 0.101, 2.06], [side * 1.28, 0.76, 0.003], frame));
    parts.push(box([0.087, 0.080, 2.06], [side * 1.28, 0.19, 0.003], frame));
    parts.push(box([0.13, 0.139, 0.35], [side * 0.79, 0.20, -0.93], frame));
  }
  for (let i = 0; i < 14; i += 1) {
    parts.push(box([0.189, 0.075, 2.26], [(i - 6.5) * 0.189, 0.027, 0], cedar[(i + 1) % cedar.length]));
  }
  parts.push(box([1.91, 0.095, 0.39], [0, 0.39, -0.93], cedar[3]));
  parts.push(box([1.97, 0.082, 0.085], [0, 0.68, -1.03], cedar[1]));
  parts.push(box([2.77, 0.19, 0.14], [0, 2.08, 1.02], cedar[0]));
  parts.push(box([2.77, 0.19, 0.14], [0, 2.08, -1.03], cedar[0]));
  roof(parts, 2.24, 0.88, 1.69, 2.74, snow, copper);
  return mergeColoredParts(parts);
}

export function pierModel() {
  const parts: ColoredPart[] = [];
  const { x, shoreZ, length, landingStart, halfWidth, halfLanding, ramp } = POND_PIER;
  const deck = (start: number, end: number, half: number) => {
    const count = Math.ceil((end - start) / 0.153);
    const run = (end - start) / count;
    for (let i = 0; i < count; i += 1) {
      const depth = start + (i + 0.5) * run;
      const slope = Math.atan2(pierHeight(depth + run / 2) - pierHeight(depth - run / 2), run);
      parts.push(box([half * 2, 0.087, run - 0.003], [x, pierHeight(depth) - 0.041, shoreZ - depth], cedar[i % cedar.length], [slope, 0, 0]));
    }
  };
  deck(0, ramp, halfWidth);
  deck(ramp, landingStart, halfWidth);
  deck(landingStart, length, halfLanding);
  for (const side of [-1, 1]) {
    for (const depth of [0.40, 1.29, landingStart, 2.73, length - 0.06]) {
      const px = x + side * (pierHalfWidth(depth) - 0.064);
      const z = shoreZ - depth;
      const top = pierHeight(depth) + 0.68;
      const bottom = getTerrainHeight(px, z) - 0.07;
      parts.push(box([0.115, top - bottom, 0.114], [px, (top + bottom) * 0.5, z], frame));
      parts.push(box([0.145, 0.055, 0.145], [px, top, z], endGrain));
    }
    for (const height of [0.28, 0.6]) {
      const rail = (depth: number, half: number): Point3 => [x + side * (half - 0.064), pierHeight(depth) + height, shoreZ - depth];
      parts.push(beam(rail(0.40, halfWidth), rail(1.29, halfWidth), 0.073, cedar[1]));
      parts.push(beam(rail(1.29, halfWidth), rail(landingStart, halfWidth), 0.073, cedar[1]));
      parts.push(beam(rail(landingStart, halfWidth), rail(landingStart, halfLanding), 0.073, cedar[1]));
      parts.push(beam(rail(landingStart, halfLanding), rail(length - 0.06, halfLanding), 0.073, cedar[1]));
    }
  }
  for (const height of [0.28, 0.60]) {
    parts.push(beam([x - halfLanding + 0.05, pierHeight(length) + height, shoreZ - length + 0.06], [x + halfLanding - 0.05, pierHeight(length) + height, shoreZ - length + 0.06], 0.073, cedar[1]));
  }
  return mergeColoredParts(parts);
}
