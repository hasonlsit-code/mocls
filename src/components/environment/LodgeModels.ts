import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LODGE, LODGE_ENTRY, LODGE_FLOORS, LODGE_FURNITURE, LODGE_FURNITURE_IDS, LODGE_LIFT, LODGE_ROOMS, LODGE_TABLE, type LodgeFloor } from '../../config/lodge';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

const brass = '#cb9a5c';
const slate = '#354b49';
const oak = '#72513b';
const stone = '#c1ad91';
const iron = '#303f40';
const linen = '#e8dbc6';
const earth = '#8c6c52';

function soft(size: Point3, at: Point3, color: string, bevel = 0.043): ColoredPart {
  return { geometry: new RoundedBoxGeometry(...size, 2, bevel), at, color };
}

function round(radius: number, height: number, at: Point3, color: string, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.CylinderGeometry(radius, radius, height, 12), at, color, rotation };
}

function ball(radius: number, at: Point3, color: string, scale?: Point3): ColoredPart {
  return { geometry: new THREE.SphereGeometry(radius, 11, 7), at, color, scale };
}

function ring(radius: number, tube: number, at: Point3, color: string, rotation?: Point3): ColoredPart {
  return { geometry: new THREE.TorusGeometry(radius, tube, 8, 23), at, color, rotation };
}

function rotateParts(parts: ColoredPart[], x: number, z: number, yaw: number) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return parts.map((part): ColoredPart => {
    const [px, y, pz] = part.at;
    // This is used for furniture made of upright pieces and for flat architectural segments.
    const rotation: Point3 = part.rotation ? [part.rotation[0], part.rotation[1] + yaw, part.rotation[2]] : [0, yaw, 0];
    return { ...part, at: [x + px * cos + pz * sin, y, z - px * sin + pz * cos], rotation };
  });
}

const { halfWidth: W, halfDepth: D, floorHeight: H } = LODGE;
const bays = [-5.12, -2.58, 0, 2.58, 5.12];
const sideBays = [-3.52, -1.16, 1.16, 3.52];

function bayWindow(parts: ColoredPart[], panes: ColoredPart[], x: number, y: number, width: number, depth: number, tint: string, door: boolean) {
  const frame = door ? brass : slate;
  const low = door ? 0.04 : 0.76;
  const tall = door ? 2.56 : 1.76;
  const rail = y + low + tall / 2;
  if (door) {
    parts.push(box([width + 0.12, 0.15, 0.47], [x, y + 2.61, depth], oak));
    for (const sign of [-1, 1]) parts.push(box([0.14, 2.54, 0.42], [x + sign * width / 2, y + 1.32, depth], oak));
    return;
  }
  parts.push(box([width + 0.08, 0.15, 0.33], [x, y + 0.73, depth], stone));
  parts.push(box([width + 0.07, 0.115, 0.23], [x, rail + tall / 2, depth], frame));
  for (const sign of [-1, 1]) parts.push(box([0.073, tall, 0.26], [x + sign * width / 2, rail, depth], frame));
  parts.push(box([0.052, tall, 0.17], [x, rail, depth], frame));
  parts.push(box([width, 0.052, 0.18], [x, rail + 0.32, depth], frame));
  panes.push(box([width - 0.09, tall - 0.10, 0.035], [x, rail, depth], tint));
}

export function buildLodgeShell() {
  const parts: ColoredPart[] = [box([13.04, 0.38, 9.73], [0, -0.18, 0], '#797469')];
  const groundDetails: ColoredPart[] = [];
  const windows = LODGE_FLOORS.map((floor) => {
    const y = H * (floor - 1);
    const tint = LODGE_ROOMS[floor].accent;
    const panels: ColoredPart[] = [];
    const facade = floor === 1 ? '#ac9a7f' : floor === 8 ? '#d6b994' : floor % 2 ? '#b69472' : '#c2a181';
    parts.push(box([W * 2 + 0.38, 0.22, D * 2 + 0.37], [0, y - 0.12, 0], floor === 1 ? '#8e8273' : stone));
    parts.push(box([W * 2 + 0.53, 0.053, D * 2 + 0.53], [0, y + 0.026, 0], '#9a7d60'));
    for (const side of [-1, 1]) {
      const z = D * side;
      parts.push(box([W * 2, 0.76, 0.20], [0, y + H - 0.40, z], facade));
      if (side === 1 && floor === 1) {
        const band = W - LODGE_ENTRY.width / 2;
        for (const wing of [-1, 1]) parts.push(box([band, 0.78, 0.19], [wing * (W - band / 2), y + 0.35, z], facade));
      } else parts.push(box([W * 2, 0.78, 0.20], [0, y + 0.35, z], facade));
      for (const x of [-W + 0.10, -3.85, -1.38, 1.38, 3.85, W - 0.10]) {
        parts.push(box([0.31, H - 0.23, 0.27], [x, y + 1.69, z], x === -W + 0.10 || x === W - 0.10 ? oak : facade));
      }
      for (const x of bays) bayWindow(parts, panels, x, y, floor === 1 && x === 0 && side === 1 ? LODGE_ENTRY.width : 2.22, z, tint, floor === 1 && side === 1 && x === 0);
    }
    for (const side of [-1, 1]) {
      const along: ColoredPart[] = [];
      const glass: ColoredPart[] = [];
      along.push(box([D * 2, 0.78, 0.20], [0, y + 0.35, W], facade));
      along.push(box([D * 2, 0.76, 0.20], [0, y + H - 0.40, W], facade));
      for (const p of [-D + 0.1, -2.34, 0, 2.34, D - 0.1]) along.push(box([0.27, H - 0.24, 0.26], [p, y + 1.7, W], facade));
      for (const p of sideBays) bayWindow(along, glass, p, y, 2.05, W, tint, false);
      parts.push(...rotateParts(along, 0, 0, side * Math.PI / 2));
      panels.push(...rotateParts(glass, 0, 0, side * Math.PI / 2));
    }
    // Projecting rails divide the facade into eight clearly readable levels.
    parts.push(box([W * 2 + 0.37, 0.072, 0.16], [0, y + 2.83, D + 0.12], brass));
    if (floor > 1 && floor % 2 === 0) {
      for (const side of [-1, 1]) {
        const x = side * 4.96;
        parts.push(box([2.41, 0.18, 0.61], [x, y + 0.18, D + 0.29], stone));
        parts.push(box([2.43, 0.062, 0.12], [x, y + 0.79, D + 0.56], oak));
        for (let post = -3; post <= 3; post += 1) parts.push(box([0.046, 0.49, 0.042], [x + post * 0.36, y + 0.535, D + 0.55], slate));
        parts.push(box([0.77, 0.22, 0.21], [x, y + 0.41, D + 0.265], '#9b6d50'));
        for (const shift of [-0.25, 0, 0.25]) parts.push(ball(0.133, [x + shift, y + 0.60, D + 0.26], floor === 8 ? '#8f9972' : '#647d50'));
      }
    }
    return mergeColoredParts(panels);
  });

  for (const side of [-1, 1]) {
    groundDetails.push(soft([0.25, 2.72, 0.27], [2.03 * side, 1.27, 5.93], oak));
    groundDetails.push(soft([0.36, 0.24, 0.36], [2.03 * side, 0.03, 5.93], stone));
    groundDetails.push(box([0.69, 0.36, 0.76], [2.61 * side, 0.12, 5.46], '#8c654c'));
    for (let i = 0; i < 5; i += 1) groundDetails.push(ball(0.23, [2.61 * side + Math.sin(i * 1.8) * 0.22, 0.46 + i % 3 * 0.07, 5.46 + Math.cos(i * 1.8) * 0.22], '#697f54', [1, 1.16, 0.93]));
  }
  groundDetails.push(box([4.72, 0.17, 1.60], [0, 2.73, 5.49], slate));
  groundDetails.push(box([4.86, 0.10, 0.15], [0, 2.64, 6.26], brass));
  groundDetails.push(box([4.44, 0.33, 1.60], [0, -0.196, 5.49], '#989185'));
  groundDetails.push(box([3.05, 0.16, 0.51], [0, -0.30, 6.51], '#91877b'));
  for (const x of [-1.98, 1.98]) groundDetails.push(box([0.038, 0.025, 1.48], [x, -0.022, 5.52], '#d2a877'));

  const top = H * 8;
  parts.push(box([W * 2 + 0.82, 0.27, D * 2 + 0.78], [0, top - 0.12, 0], slate));
  parts.push(box([W * 2 + 0.91, 0.08, D * 2 + 0.85], [0, top + 0.068, 0], brass));
  for (const edge of [-1, 1]) {
    parts.push(box([W * 2 + 0.52, 0.63, 0.21], [0, top + 0.35, edge * (D + 0.25)], slate));
    parts.push(box([0.23, 0.63, D * 2 + 0.52], [edge * (W + 0.25), top + 0.35, 0], slate));
    parts.push(box([W * 2 + 0.58, 0.061, 0.24], [0, top + 0.685, edge * (D + 0.25)], brass));
  }
  parts.push(soft([4.98, 0.84, 2.47], [0, top + 0.48, -0.24], '#575d59', 0.08));
  parts.push(box([5.17, 0.09, 2.64], [0, top + 0.92, -0.24], brass));
  return { shell: mergeColoredParts(parts), porch: mergeColoredParts(groundDetails), windows };
}

function chair(fabric: string, wood: string) {
  const parts = [
    soft([0.49, 0.11, 0.47], [0, 0.40, 0], wood),
    soft([0.45, 0.08, 0.43], [0, 0.47, 0.016], fabric),
    soft([0.47, 0.39, 0.085], [0, 0.73, -0.212], wood),
    soft([0.39, 0.27, 0.032], [0, 0.72, -0.16], fabric, 0.015),
  ];
  for (const x of [-0.172, 0.172]) for (const z of [-0.172, 0.172]) parts.push(box([0.071, 0.39, 0.067], [x, 0.195, z], wood));
  return parts;
}

function plant(x: number, y: number, z: number, color: string, scale = 1) {
  const parts = [round(0.14 * scale, 0.19 * scale, [x, y + 0.10 * scale, z], oak)];
  for (let i = 0; i < 5; i += 1) {
    const angle = i * 2.4;
    parts.push(ball(0.11 * scale, [x + Math.sin(angle) * scale * 0.14, y + (0.29 + i * 0.024) * scale, z + Math.cos(angle) * scale * 0.14], color, [0.76, 1.4, 0.78]));
  }
  return parts;
}

function restRoom(parts: ColoredPart[], accent: string, fabric: string, wood: string) {
  const { x, z } = LODGE_FURNITURE.bed;
  parts.push(soft([1.45, 0.29, 2.09], [x, 0.245, z], wood));
  parts.push(soft([1.41, 0.25, 2.02], [x, 0.49, z], linen, 0.09));
  parts.push(soft([1.43, 0.10, 1.30], [x, 0.63, z + 0.31], fabric));
  parts.push(soft([1.40, 0.028, 0.14], [x, 0.689, z - 0.25], accent, 0.012));
  parts.push(soft([1.52, 0.95, 0.10], [x, 0.60, z - 1.03], wood));
  parts.push(soft([0.64, 0.17, 0.37], [x, 0.66, z - 0.72], '#f0e4d1', 0.07));
  parts.push(box([2.54, 0.029, 2.33], [x - 0.08, 0.015, z + 0.05], fabric));
  parts.push(soft([0.54, 0.53, 0.50], [x + 1.09, 0.26, z - 0.61], wood));
  parts.push(round(0.12, 0.26, [x + 1.09, 0.67, z - 0.61], brass));
  parts.push(soft([0.29, 0.24, 0.28], [x + 1.09, 0.88, z - 0.61], '#efca91', 0.05));
}

function desk(parts: ColoredPart[], x: number, z: number, depth: number, wood: string, tint = brass) {
  parts.push(soft([1.1, 0.092, depth], [x, 0.87, z], wood));
  for (const end of [-1, 1]) {
    parts.push(box([0.065, 0.83, 0.067], [x - 0.45, 0.43, z + end * (depth / 2 - 0.115)], tint));
    parts.push(box([0.059, 0.83, 0.065], [x + 0.45, 0.43, z + end * (depth / 2 - 0.115)], tint));
  }
}

function monitor(parts: ColoredPart[], glow: ColoredPart[], x: number, z: number, color: string, wide: number, code = false) {
  const screenY = 1.29;
  parts.push(soft([0.067, 0.51, wide], [x, screenY, z], iron, 0.024));
  parts.push(round(0.038, 0.27, [x - 0.01, 1.0, z], iron));
  parts.push(box([0.27, 0.026, 0.27], [x, 0.93, z], iron));
  glow.push(box([0.017, 0.426, wide - 0.065], [x + 0.042, screenY, z], color));
  const lines = code ? 7 : 4;
  for (let row = 0; row < lines; row += 1) {
    const length = wide * (0.24 + row % 4 * 0.105);
    glow.push(box([0.022, 0.014, length], [x + 0.055, screenY + 0.16 - row * 0.052, z - wide * 0.40 + length / 2], code ? ['#7be4b1', '#e7c78d', '#99aaff'][row % 3] : '#d5b6ff'));
  }
  parts.push(soft([0.20, 0.031, 0.44], [x + 0.37, 0.928, z], iron, 0.01));
}

function bookshelf(parts: ColoredPart[], x: number, z: number, depth: number, wood: string, accent: string) {
  const spines = [accent, '#9a7663', '#718574', '#d3b47c', '#695b83', '#b4a38e'];
  parts.push(box([0.12, 2.48, depth], [x - 0.22, 1.26, z], wood));
  for (const end of [-1, 1]) parts.push(box([0.49, 2.48, 0.082], [x, 1.26, z + end * depth / 2], wood));
  for (let shelf = 0; shelf < 5; shelf += 1) {
    const y = 0.16 + shelf * 0.49;
    parts.push(box([0.52, 0.073, depth], [x, y, z], wood));
    const count = Math.floor(depth / 0.16) - 2;
    for (let i = 0; i < count; i += 1) {
      const height = 0.22 + ((i + shelf * 3) % 5) * 0.031;
      parts.push(box([0.29, height, 0.102], [x + 0.05, y + 0.042 + height / 2, z + (i - (count - 1) / 2) * 0.158], spines[(i + shelf) % spines.length]));
    }
  }
}

function kitchen(parts: ColoredPart[], glow: ColoredPart[], wood: string) {
  for (let i = 0; i < 4; i += 1) {
    const z = -1.05 + i * 0.92;
    parts.push(soft([0.81, 0.82, 0.90], [-5.64, 0.45, z], '#75856e'));
    parts.push(box([0.068, 0.04, 0.29], [-5.19, 0.66, z], brass));
    parts.push(soft([0.48, 0.63, 0.90], [-5.86, 1.87, z], wood));
    parts.push(box([0.055, 0.11, 0.027], [-5.6, 1.73, z + 0.25], brass));
  }
  parts.push(soft([0.88, 0.09, 3.67], [-5.63, 0.89, 0.33], '#c6b59c'));
  parts.push(soft([0.58, 0.035, 0.74], [-5.61, 0.948, -0.89], '#708b88', 0.014));
  parts.push(round(0.037, 0.22, [-5.91, 1.05, -0.90], brass));
  parts.push(round(0.035, 0.17, [-5.85, 1.153, -0.90], brass, [0, 0, Math.PI / 2]));
  parts.push(soft([0.59, 0.025, 0.75], [-5.64, 0.948, 0.12], '#343c40', 0.012));
  for (const z of [-0.08, 0.29]) parts.push(ring(0.106, 0.011, [-5.63, 0.968, z], '#ab967d', [Math.PI / 2, 0, 0]));
  parts.push(soft([0.96, 1.92, 1.16], [-5.53, 0.98, 2.79], '#c1cdc8', 0.074));
  parts.push(soft([0.083, 1.23, 1.05], [-5.03, 0.69, 2.79], '#dbe0d3'));
  parts.push(soft([0.083, 0.54, 1.05], [-5.03, 1.62, 2.79], '#d5ded6'));
  for (const y of [0.92, 1.53]) parts.push(soft([0.11, 0.29, 0.043], [-4.94, y, 3.16], '#647573', 0.012));
  glow.push(box([0.016, 0.07, 0.14], [-4.975, 1.62, 2.64], '#79caa6'));
  desk(parts, -4.12, 2.84, 1.24, wood);
  parts.push(...plant(-4.25, 0.92, 3.09, '#718d5c', 0.85));
}

function library(parts: ColoredPart[], wood: string, accent: string) {
  bookshelf(parts, -5.70, 0.57, 4.15, wood, accent);
  desk(parts, -4.12, 2.84, 1.3, wood);
  parts.push(box([0.31, 0.042, 0.52], [-4.04, 0.939, 2.81], '#ae8d63'));
  parts.push(box([0.29, 0.040, 0.24], [-4.04, 0.96, 2.67], linen));
  parts.push(box([0.29, 0.040, 0.24], [-4.04, 0.96, 2.94], '#f2e4cb'));
  const bookcase: ColoredPart[] = [];
  bookshelf(bookcase, 0, 0, 2.0, wood, accent);
  parts.push(...rotateParts(bookcase, 1.12, -4.12, -Math.PI / 2));
}

function arcade(parts: ColoredPart[], glow: ColoredPart[], wood: string, accent: string) {
  for (const z of [-0.86, 0.78]) {
    parts.push(soft([0.71, 1.82, 0.91], [-5.54, 0.93, z], '#434363'));
    parts.push(box([0.045, 0.66, 0.67], [-5.16, 1.31, z], iron));
    glow.push(box([0.017, 0.54, 0.55], [-5.131, 1.31, z], accent));
    glow.push(box([0.022, 0.114, 0.52], [-5.12, 1.73, z], '#d4a2ec'));
    parts.push(soft([0.28, 0.07, 0.70], [-5.08, 0.93, z], '#675c91', 0.024));
    parts.push(round(0.024, 0.10, [-5.02, 1.0, z - 0.19], iron));
    parts.push(ball(0.051, [-5.02, 1.062, z - 0.19], '#df835c'));
    for (const i of [0, 1, 2]) parts.push(round(0.043, 0.022, [-5.05, 0.982, z + i * 0.091], ['#f1c761', '#c17fe1', '#71c6a2'][i]));
  }
  desk(parts, -4.22, 2.74, 2.18, wood, accent);
  monitor(parts, glow, -4.45, 2.20, '#504377', 0.83);
  monitor(parts, glow, -4.44, 3.22, '#464f8a', 0.86);
}

function studio(parts: ColoredPart[], glow: ColoredPart[], wood: string, accent: string) {
  parts.push(soft([0.11, 2.38, 2.94], [-6.14, 1.27, 0.56], '#566e73'));
  for (let i = 0; i < 9; i += 1) parts.push(box([0.085, 2.34 - i % 3 * 0.1, 0.12], [-6.06, 1.27, -0.77 + i * 0.32], '#8e687a'));
  for (const z of [-0.60, 1.48]) {
    parts.push(round(0.058, 1.57, [-5.01, 0.79, z], iron));
    parts.push(round(0.19, 0.043, [-5.01, 0.04, z], iron));
    glow.push(ring(0.29, 0.044, [-5.01, 1.89, z], '#efcfaf', [0, Math.PI / 2, 0]));
  }
  parts.push(round(0.043, 1.2, [-5.35, 0.61, 0.39], iron));
  parts.push(soft([0.20, 0.18, 0.32], [-5.34, 1.28, 0.40], '#343e45'));
  parts.push(round(0.066, 0.109, [-5.19, 1.29, 0.40], '#6a7e83', [0, 0, Math.PI / 2]));
  desk(parts, -4.17, 2.72, 1.67, wood, accent);
  monitor(parts, glow, -4.43, 2.70, '#704662', 0.94);
  parts.push(round(0.025, 0.31, [-3.87, 1.08, 3.16], iron));
  parts.push(soft([0.11, 0.23, 0.12], [-3.87, 1.33, 3.16], '#333a44', 0.045));
}

function sport(parts: ColoredPart[], glow: ColoredPart[], wood: string, accent: string) {
  parts.push(box([1.8, 0.037, 3.7], [-5.17, 0.022, 0.57], '#4d6965'));
  parts.push(soft([0.54, 0.14, 1.22], [-5.62, 0.49, 1.26], '#394c4b'));
  for (const z of [0.80, 1.71]) parts.push(box([0.34, 0.43, 0.12], [-5.62, 0.23, z], iron));
  for (const z of [-1.01, -0.53, -0.05]) {
    parts.push(round(0.033, 0.55, [-5.55, 0.66, z], brass, [0, 0, Math.PI / 2]));
    for (const x of [-5.81, -5.29]) parts.push(round(0.13, 0.12, [x, 0.66, z], '#303e43', [0, 0, Math.PI / 2]));
  }
  parts.push(soft([0.68, 0.1, 1.47], [-5.57, 0.46, -0.55], iron));
  parts.push(soft([0.08, 0.61, 0.89], [-6.16, 2.17, 0.61], '#d0bca0'));
  parts.push(ring(0.221, 0.023, [-5.84, 2.01, 0.61], accent, [Math.PI / 2, 0, 0]));
  parts.push(ball(0.155, [-4.82, 0.175, 1.93], accent));
  desk(parts, -4.13, 2.85, 1.44, wood);
  for (const z of [2.51, 2.67]) parts.push(round(0.061, 0.23, [-4.17, 1.03, z], '#6ba39a'));
  glow.push(box([0.043, 0.021, 0.57], [-6.11, 2.44, 0.61], linen));
}

function coder(parts: ColoredPart[], glow: ColoredPart[], wood: string, accent: string) {
  for (const z of [-0.75, 0.63]) {
    parts.push(soft([0.78, 1.77, 0.85], [-5.55, 0.94, z], '#384f52'));
    for (let i = 0; i < 8; i += 1) {
      const y = 0.30 + i * 0.177;
      parts.push(box([0.053, 0.12, 0.66], [-5.13, y, z], '#263538'));
      glow.push(box([0.018, 0.022, 0.124], [-5.097, y, z - 0.20], i % 3 === 0 ? '#e0ab6d' : accent));
    }
  }
  desk(parts, -4.19, 2.78, 2, wood, '#627e7e');
  monitor(parts, glow, -4.49, 2.37, '#284e55', 0.80, true);
  monitor(parts, glow, -4.51, 3.20, '#344558', 0.76, true);
  parts.push(...plant(-4.48, 0.92, 3.66, '#789f78', 0.63));
}

function cycleWorkshop(parts: ColoredPart[], wood: string) {
  parts.push(soft([1.45, 0.12, 3.35], [-5.30, 0.062, 0.40], '#77735a'));
  parts.push(box([0.10, 1.58, 2.57], [-6.11, 1.66, 0.36], '#92794e'));
  for (const z of [-0.55, 0.40, 1.34]) parts.push(ring(0.31, 0.033, [-6.02, 1.84, z], iron, [0, Math.PI / 2, 0]));
  desk(parts, -4.16, 2.87, 1.66, wood);
  parts.push(soft([0.30, 0.29, 0.53], [-4.30, 1.07, 3.28], '#af6a4c'));
  parts.push(box([0.095, 0.037, 0.27], [-4.30, 1.239, 3.28], brass));
}

function suite(parts: ColoredPart[], glow: ColoredPart[], wood: string, fabric: string) {
  parts.push(soft([0.92, 0.31, 2.99], [-5.54, 0.31, 0.47], wood));
  parts.push(soft([0.85, 0.21, 2.84], [-5.48, 0.57, 0.47], fabric, 0.08));
  parts.push(soft([0.26, 0.58, 2.93], [-5.95, 0.83, 0.47], fabric, 0.08));
  for (const z of [-0.94, 1.83]) parts.push(soft([0.88, 0.35, 0.22], [-5.52, 0.75, z], fabric));
  for (const z of [-0.57, 0.43, 1.35]) parts.push(soft([0.22, 0.35, 0.39], [-5.75, 0.94, z], z === 0.43 ? '#d6ad71' : '#b6af86'));
  desk(parts, -4.16, 2.85, 1.83, wood);
  parts.push(soft([0.18, 0.06, 0.44], [-4.15, 0.948, 2.78], brass));
  parts.push(round(0.12, 0.29, [-4.10, 1.10, 2.82], '#94604c'));
  parts.push(soft([2.15, 0.61, 0.54], [1.0, 0.34, -4.11], wood));
  parts.push(...plant(0.32, 0.66, -4.11, '#5b7e60', 1.14));
  glow.push(ring(0.56, 0.033, [0.12, 2.79, 0.45], '#efbd81', [Math.PI / 2, 0, 0]));
  glow.push(ring(0.38, 0.025, [0.12, 2.70, 0.45], '#efbd81', [Math.PI / 2, 0, 0]));
}

export function buildLodgeRoom(floor: LodgeFloor) {
  const { accent, fabric, wall, wood } = LODGE_ROOMS[floor];
  const parts: ColoredPart[] = [];
  const glow: ColoredPart[] = [];
  const boards = floor === 8 ? ['#a99073', '#b69a7b', '#c1a88d'] : ['#7f634d', '#907359', '#86694f', '#987d61'];
  for (let i = 0; i < 25; i += 1) {
    const w = (W * 2 - 0.21) / 25;
    parts.push(box([w - 0.012, 0.042, D * 2 - 0.2], [-W + 0.105 + w * (i + 0.5), 0.014, 0], boards[i % boards.length]));
  }
  for (const edge of [-1, 1]) {
    parts.push(box([0.08, 0.16, D * 2 - 0.24], [edge * (W - 0.145), 0.107, 0], wood));
    parts.push(box([W * 2 - 0.22, 0.21, 0.054], [0, 2.68, edge * (D - 0.13)], wall));
  }
  parts.push(box([1.84, 0.017, 7.77], [0, 0.046, 0.21], floor === 8 ? '#cabb9d' : '#a99073'));
  for (const x of [-0.87, 0.87]) parts.push(box([0.042, 0.018, 7.75], [x, 0.056, 0.21], accent));
  parts.push(box([4.1, 0.016, 4.39], [3.55, 0.046, 0.19], fabric));
  for (const x of [1.55, 5.55]) parts.push(box([0.042, 0.012, 4.29], [x, 0.055, 0.19], accent));
  for (const z of [-1.96, 2.34]) parts.push(box([4.0, 0.012, 0.041], [3.55, 0.055, z], accent));
  parts.push(soft([LODGE_TABLE.width, 0.104, LODGE_TABLE.depth], [LODGE_TABLE.x, 0.765, LODGE_TABLE.z], wood));
  for (const x of [-0.61, 0.61]) for (const z of [-1.06, 1.06]) parts.push(box([0.102, 0.73, 0.10], [LODGE_TABLE.x + x, 0.37, LODGE_TABLE.z + z], oak));
  parts.push(box([0.26, 0.018, 2.17], [LODGE_TABLE.x, 0.827, LODGE_TABLE.z], accent));
  parts.push(...plant(LODGE_TABLE.x, 0.829, 0.32, '#77966f', 0.75));
  for (const side of [-1, 1]) {
    parts.push(round(0.079, 0.12, [LODGE_TABLE.x + side * 0.51, 0.882, 0.88], linen));
    parts.push(ring(0.044, 0.012, [LODGE_TABLE.x + side * 0.60, 0.883, 0.88], linen));
  }
  for (const id of LODGE_FURNITURE_IDS) {
    if (id === 'bed') continue;
    const seat = LODGE_FURNITURE[id];
    parts.push(...rotateParts(chair(fabric, wood), seat.x, seat.z, seat.yaw));
  }
  restRoom(parts, accent, fabric, wood);
  for (const [x, z] of [[-3.7, 2.1], [3.53, 0.40], [0, -2.19]]) {
    parts.push(round(0.095, 0.36, [x, H - 0.33, z], iron));
    parts.push(round(0.35, 0.095, [x, H - 0.48, z], oak));
    glow.push(round(0.28, 0.049, [x, H - 0.545, z], '#f8d3a4'));
  }
  const { x: liftX, z: liftZ, width, depth, doorZ } = LODGE_LIFT;
  parts.push(box([width + 0.33, 0.07, depth + 0.21], [liftX, 0.036, liftZ], '#a89172'));
  parts.push(box([width + 0.27, 2.88, 0.14], [liftX, 1.46, liftZ - depth / 2], '#5b6b66'));
  for (const side of [-1, 1]) {
    parts.push(box([0.15, 2.88, depth], [liftX + side * width / 2, 1.46, liftZ], '#61726a'));
    parts.push(box([0.23, 2.62, 0.23], [liftX + side * width / 2, 1.32, doorZ], brass));
    parts.push(box([0.075, 0.058, depth * 0.72], [liftX + side * (width / 2 - 0.12), 0.89, liftZ], brass));
  }
  parts.push(box([width + 0.34, 0.35, 0.24], [liftX, 2.74, doorZ], slate));
  parts.push(box([0.17, 0.38, 0.14], [liftX + width / 2 + 0.18, 1.22, doorZ + 0.02], iron));
  glow.push(round(0.041, 0.027, [liftX + width / 2 + 0.18, 1.27, doorZ + 0.105], '#ffcb77', [Math.PI / 2, 0, 0]));
  glow.push(box([1.36, 0.041, 0.85], [liftX, 2.61, liftZ], '#f6d8ae'));
  if (floor === 1) kitchen(parts, glow, wood);
  if (floor === 2) library(parts, wood, accent);
  if (floor === 3) arcade(parts, glow, wood, accent);
  if (floor === 4) studio(parts, glow, wood, accent);
  if (floor === 5) sport(parts, glow, wood, accent);
  if (floor === 6) coder(parts, glow, wood, accent);
  if (floor === 7) cycleWorkshop(parts, wood);
  if (floor === 8) suite(parts, glow, wood, fabric);
  return { furniture: mergeColoredParts(parts), glow: mergeColoredParts(glow) };
}
