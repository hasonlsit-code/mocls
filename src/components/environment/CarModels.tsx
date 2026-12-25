import { useFrame } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_MODELS, type CarId } from '../../config/mapRides';
import { useUIStore } from '../../stores/useUIStore';
import { navigatorSmoothCar } from '../../stores/useRaceStore';
import { walkFrame } from '../../stores/useWalkStore';
import type { GraphicsQuality } from '../../types';
import { useStudioEnvironment } from '../../utils/studioEnvironment';

type Outline = readonly (readonly [u: number, v: number])[];
type LightStyle = 'quad' | 'slim' | 'swept' | 'blade' | 'bar' | 'y' | 'land-cruiser';

interface CarDesign {
  paint: string;
  width: number;
  wheelbase: number;
  wheel: number;
  bottom: number;
  /** Side silhouette of the body below the windows, front bumper to rear bumper. u runs forward, v up. */
  lower: Outline;
  /** Window area and roof panel, drawn in the same plane. */
  cabin: Outline;
  roof: Outline;
  cabinWidth: number;
  roofColor?: string;
  front: { u: number; v: number; style: LightStyle };
  rear: { u: number; v: number; style: LightStyle };
  grille?: 'chrome' | 'frame' | 'mesh' | 'bar' | 'intake' | 'land-cruiser';
  sporty?: boolean;
  plate: string;
}

// Proportions follow each real model, drawn at the meadow's slightly toy-like scale.
const DESIGNS: Record<CarId, CarDesign> = {
  car: {
    paint: '#556c62', width: 1.74, wheelbase: 2.49, wheel: 0.39, bottom: 0.27, cabinWidth: 0.86, plate: 'LC 300',
    lower: [[2.11, 0.30], [2.15, 0.57], [2.12, 0.85], [1.95, 0.96], [0.61, 0.98], [-1.7, 0.99], [-2.06, 0.95], [-2.13, 0.74], [-2.11, 0.3]],
    cabin: [[0.66, 0.97], [0.22, 1.48], [-1.60, 1.48], [-1.93, 1.0]],
    roof: [[0.24, 1.46], [-1.61, 1.46], [-1.68, 1.54], [0.20, 1.54]],
    front: { u: 2.09, v: 0.83, style: 'land-cruiser' }, rear: { u: -2.10, v: 0.83, style: 'land-cruiser' }, grille: 'land-cruiser',
  },
  porsche: {
    paint: '#8e1620', width: 1.56, wheelbase: 2.38, wheel: 0.33, bottom: 0.16, cabinWidth: 0.8, plate: 'AE-911',
    lower: [[1.98, 0.17], [2.01, 0.34], [1.97, 0.5], [1.86, 0.6], [0.75, 0.74], [-0.6, 0.79], [-1.55, 0.75], [-1.97, 0.71], [-2.0, 0.5], [-1.96, 0.2]],
    cabin: [[0.78, 0.74], [0.05, 1.08], [-0.5, 1.09], [-1.5, 0.77], [-0.6, 0.79]],
    roof: [[0.1, 1.065], [-0.52, 1.075], [-0.62, 1.11], [0.06, 1.1]],
    front: { u: 1.92, v: 0.52, style: 'quad' }, rear: { u: -1.97, v: 0.66, style: 'bar' }, grille: 'intake', sporty: true,
  },
  rangerover: {
    paint: '#1a1d20', width: 1.62, wheelbase: 2.42, wheel: 0.37, bottom: 0.25, cabinWidth: 0.86, roofColor: '#0b0c0d', plate: 'AE-777',
    lower: [[1.96, 0.26], [1.99, 0.55], [1.96, 0.78], [1.62, 0.87], [0.7, 0.91], [-1.7, 0.93], [-1.96, 0.9], [-1.99, 0.5], [-1.95, 0.27]],
    cabin: [[0.72, 0.91], [0.28, 1.37], [-1.64, 1.38], [-1.86, 0.93]],
    roof: [[0.3, 1.36], [-1.66, 1.37], [-1.7, 1.44], [0.27, 1.43]],
    front: { u: 1.95, v: 0.73, style: 'slim' }, rear: { u: -1.98, v: 0.8, style: 'slim' }, grille: 'mesh',
  },
  mercedes: {
    paint: '#d5d8db', width: 1.57, wheelbase: 2.5, wheel: 0.34, bottom: 0.17, cabinWidth: 0.82, plate: 'AE-500',
    lower: [[2.03, 0.18], [2.06, 0.4], [2.02, 0.58], [1.9, 0.66], [0.86, 0.78], [-1.05, 0.83], [-1.4, 0.83], [-1.96, 0.79], [-2.04, 0.6], [-2.02, 0.2]],
    cabin: [[0.88, 0.78], [0.18, 1.14], [-0.75, 1.15], [-1.33, 0.84], [-1.05, 0.83]],
    roof: [[0.2, 1.13], [-0.76, 1.14], [-0.8, 1.18], [0.17, 1.17]],
    front: { u: 1.99, v: 0.56, style: 'swept' }, rear: { u: -2.02, v: 0.66, style: 'swept' }, grille: 'chrome',
  },
  audi: {
    paint: '#7b8084', width: 1.56, wheelbase: 2.4, wheel: 0.33, bottom: 0.15, cabinWidth: 0.8, plate: 'AE-RS7',
    lower: [[1.96, 0.16], [1.99, 0.38], [1.95, 0.56], [1.83, 0.62], [0.78, 0.74], [-1.4, 0.79], [-1.92, 0.77], [-1.98, 0.55], [-1.95, 0.18]],
    cabin: [[0.8, 0.74], [0.12, 1.06], [-0.45, 1.07], [-1.42, 0.8]],
    roof: [[0.14, 1.05], [-0.47, 1.06], [-0.52, 1.095], [0.1, 1.09]],
    front: { u: 1.93, v: 0.53, style: 'blade' }, rear: { u: -1.96, v: 0.67, style: 'bar' }, grille: 'frame', sporty: true,
  },
  vf9: {
    paint: '#1e4b86', width: 1.62, wheelbase: 2.55, wheel: 0.37, bottom: 0.24, cabinWidth: 0.86, roofColor: '#101214', plate: 'AE-VF9',
    lower: [[2.02, 0.25], [2.05, 0.55], [2.01, 0.76], [1.7, 0.85], [0.78, 0.9], [-1.6, 0.95], [-1.98, 0.91], [-2.04, 0.55], [-2.0, 0.27]],
    cabin: [[0.8, 0.9], [0.3, 1.32], [-1.45, 1.33], [-1.86, 0.95]],
    roof: [[0.32, 1.31], [-1.46, 1.32], [-1.5, 1.38], [0.29, 1.37]],
    front: { u: 2.0, v: 0.78, style: 'bar' }, rear: { u: -2.02, v: 0.84, style: 'bar' }, grille: 'bar',
  },
  lambo: {
    paint: '#f07c12', width: 1.6, wheelbase: 2.08, wheel: 0.32, bottom: 0.12, cabinWidth: 0.74, roofColor: '#0b0c0d', plate: 'AE-V10',
    lower: [[1.79, 0.14], [1.84, 0.29], [1.82, 0.36], [0.62, 0.6], [-0.9, 0.68], [-1.68, 0.67], [-1.8, 0.62], [-1.83, 0.34], [-1.78, 0.15]],
    cabin: [[0.64, 0.6], [0.0, 0.86], [-0.52, 0.87], [-1.5, 0.68], [-0.9, 0.68]],
    roof: [[0.02, 0.855], [-0.54, 0.865], [-0.58, 0.89], [0.0, 0.885]],
    front: { u: 1.6, v: 0.37, style: 'y' }, rear: { u: -1.82, v: 0.52, style: 'y' }, grille: 'intake', sporty: true,
  },
};

function outlineShape(points: Outline) {
  const shape = new THREE.Shape();
  points.forEach(([u, v], i) => (i ? shape.lineTo(u, v) : shape.moveTo(u, v)));
  shape.closePath();
  return shape;
}

/** Lower body with wheel arches cut into the sill line (used for outer side walls). */
function bodyShape(design: CarDesign) {
  const shape = new THREE.Shape();
  const { lower, wheelbase, wheel, bottom } = design;
  shape.moveTo(lower[0][0], lower[0][1]);
  for (let i = 1; i < lower.length; i += 1) shape.lineTo(lower[i][0], lower[i][1]);
  const arch = wheel + 0.06;
  const dip = Math.asin(THREE.MathUtils.clamp((bottom - wheel) / arch, -1, 1));
  for (const centre of [-wheelbase / 2, wheelbase / 2]) {
    shape.lineTo(centre - Math.cos(dip) * arch, bottom);
    shape.absarc(centre, wheel, arch, Math.PI - dip, dip, true);
  }
  shape.closePath();
  return shape;
}

/** Center lower body recessed across the cabin down to floorY so the interior is unclipped. */
function bodyShapeRecessed(design: CarDesign, cutFront: number, cutRear: number, floorY: number) {
  const { lower } = design;
  const shape = new THREE.Shape();
  const pts: [number, number][] = [];
  let opened = false;
  let closed = false;
  const interpV = (a: readonly [number, number], b: readonly [number, number], u: number) => {
    const t = Math.abs(b[0] - a[0]) < 1e-5 ? 0 : (u - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * THREE.MathUtils.clamp(t, 0, 1);
  };
  for (let i = 0; i < lower.length; i += 1) {
    const cur = lower[i];
    const prev = i > 0 ? lower[i - 1] : null;
    if (prev && !opened && prev[0] > cutFront && cur[0] <= cutFront && prev[1] > floorY + 0.08 && cur[1] > floorY + 0.08) {
      pts.push([cutFront, interpV(prev, cur, cutFront)]);
      pts.push([cutFront, floorY]);
      opened = true;
    }
    if (opened && !closed) {
      if (cur[0] <= cutRear) {
        const yRear = prev ? interpV(prev, cur, cutRear) : cur[1];
        pts.push([cutRear, floorY]);
        pts.push([cutRear, Math.max(floorY + 0.08, yRear)]);
        closed = true;
        pts.push([cur[0], cur[1]]);
      }
      continue;
    }
    pts.push([cur[0], cur[1]]);
  }
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  return shape;
}

/** Extrudes a side outline across the car's width, centred and turned so u points forward along +z. */
function extrude(shape: THREE.Shape, width: number, bevel: number) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 14,
  });
  geometry.translate(0, 0, -(width - bevel * 2) / 2);
  geometry.rotateY(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Rounds an extruded slab into a car-like volume: sides lean in toward the top (tumblehome)
 * and the corners pull in at the nose and tail when seen from above.
 */
function sculpt(geometry: THREE.BufferGeometry, halfLength: number, low: number, high: number, tumble: number, taper: number) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const z = position.getZ(i);
    const t = THREE.MathUtils.clamp((y - low) / Math.max(0.01, high - low), 0, 1);
    const end = Math.min(1, Math.abs(z) / halfLength);
    const lean = 1 - tumble * t * t;
    const plan = 1 - taper * end ** 5;
    position.setX(i, position.getX(i) * lean * plan);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A slim post between two points of the side outline, used for the window pillars. */
function strut(from: readonly [number, number], to: readonly [number, number], x: number, thickness: number) {
  const du = to[0] - from[0];
  const dv = to[1] - from[1];
  const length = Math.hypot(du, dv);
  const geometry = new THREE.BoxGeometry(thickness, length, 0.07);
  geometry.rotateX(Math.atan2(du, dv));
  geometry.translate(x, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2);
  return geometry;
}

function box(size: [number, number, number], at: [number, number, number], rotation?: [number, number, number]) {
  const geometry = new THREE.BoxGeometry(...size);
  if (rotation) geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]);
  geometry.translate(...at);
  return geometry;
}

function merge(list: THREE.BufferGeometry[]) {
  const pieces = list.map((piece) => (piece.index ? piece.toNonIndexed() : piece));
  for (const piece of pieces) {
    for (const name of Object.keys(piece.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') piece.deleteAttribute(name);
    if (!piece.attributes.uv) piece.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(piece.attributes.position.count * 2), 2));
  }
  const merged = mergeGeometries(pieces);
  list.forEach((piece) => piece.dispose());
  pieces.forEach((piece) => piece.dispose());
  return merged;
}

function lights(style: LightStyle, u: number, v: number, width: number, rear: boolean) {
  const out: THREE.BufferGeometry[] = [];
  const x = width * 0.36;
  const face = rear ? -1 : 1;
  const z = u + face * 0.012;
  for (const side of [-1, 1]) {
    if (style === 'quad') for (const [dx, dy] of [[-0.05, 0.03], [0.05, 0.03], [-0.05, -0.03], [0.05, -0.03]]) out.push(box([0.05, 0.035, 0.03], [side * x + dx, v + dy, z]));
    if (style === 'slim') out.push(box([0.32, 0.045, 0.03], [side * (x - 0.02), v, z]));
    if (style === 'land-cruiser') {
      out.push(box([0.32, 0.034, 0.03], [side * x, v + 0.019, z]));
      out.push(box([0.255, 0.026, 0.026], [side * (x + 0.027), v - 0.028, z]));
      out.push(box([0.028, 0.080, 0.03], [side * (x + 0.14), v - 0.013, z]));
    }
    if (style === 'swept') out.push(box([0.34, 0.07, 0.03], [side * x, v, z], [0, 0, side * 0.12]));
    if (style === 'blade') {
      out.push(box([0.3, 0.06, 0.03], [side * x, v, z]));
      out.push(box([0.28, 0.014, 0.032], [side * x, v + 0.05, z], [0, 0, -side * 0.1]));
    }
    if (style === 'y') {
      out.push(box([0.2, 0.025, 0.03], [side * (x - 0.03), v, z], [0, 0, side * 0.5]));
      out.push(box([0.2, 0.025, 0.03], [side * (x - 0.03), v - 0.06, z], [0, 0, -side * 0.5]));
      out.push(box([0.14, 0.025, 0.03], [side * (x + 0.08), v - 0.03, z]));
    }
  }
  if (style === 'bar') out.push(box([width * 0.86, rear ? 0.04 : 0.03, 0.03], [0, v, z]));
  if (style === 'bar' && !rear) for (const side of [-1, 1]) out.push(box([0.26, 0.06, 0.03], [side * x, v - 0.2, z]));
  return merge(out);
}

interface CarParts {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  chrome: THREE.BufferGeometry;
  interior: THREE.BufferGeometry;
  upholstery: THREE.BufferGeometry;
  instruments: THREE.BufferGeometry;
  steering: THREE.BufferGeometry;
  accents: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  tire: THREE.BufferGeometry;
  rim: THREE.BufferGeometry;
  caliper: THREE.BufferGeometry;
  disc: THREE.BufferGeometry;
  rubberDetail: THREE.BufferGeometry;
  lenses: THREE.BufferGeometry;
  bumper: THREE.BufferGeometry;
}

function buildCar(id: CarId, design: CarDesign): CarParts {
  const { width, cabinWidth, lower, wheelbase, wheel, bottom } = design;
  const frontU = lower[0][0];
  const rearU = lower[lower.length - 1][0];
  const cabinW = width * cabinWidth;
  const belt = lower.reduce((sum, [, v]) => Math.max(sum, v), 0);
  const trim: THREE.BufferGeometry[] = [];
  const chrome: THREE.BufferGeometry[] = [];
  const bumper: THREE.BufferGeometry[] = [];
  const lenses: THREE.BufferGeometry[] = [];
  const accents: THREE.BufferGeometry[] = [];
  // Black sills, bumper lips, mirrors and a pillar between the doors.
  for (const side of [-1, 1]) {
    trim.push(box([0.05, 0.07, wheelbase - wheel * 2 - 0.1], [side * (width / 2 - 0.02), bottom + 0.04, 0]));
    trim.push(box([0.16, 0.06, 0.1], [side * (cabinW / 2 + 0.08), belt + 0.08, design.cabin[0][0] - 0.1]));
    trim.push(box([0.03, belt * 0.2 + 0.18, 0.06], [side * (cabinW / 2 + 0.005), belt + 0.16, (design.cabin[0][0] + design.cabin[design.cabin.length - 2][0]) / 2 - 0.1]));
    chrome.push(box([0.012, 0.016, Math.abs(design.cabin[0][0] - design.cabin[design.cabin.length - 2][0]) - 0.1], [side * (cabinW / 2 + 0.006), belt + 0.005,
      (design.cabin[0][0] + design.cabin[design.cabin.length - 2][0]) / 2]));
    // Sculpted shoulder, recessed handles and a dark sill line between the wheel arches.
    accents.push(box([0.02, 0.023, wheelbase - wheel * 2 - 0.15], [side * (width * 0.481), belt - 0.156, -0.03]));
    accents.push(box([0.020, 0.030, 0.127], [side * (width / 2 + 0.010), belt - 0.103, 0.25]));
    if (!design.sporty || id === 'audi' || id === 'porsche') {
      accents.push(box([0.020, 0.030, 0.127], [side * (width / 2 + 0.010), belt - 0.103, -0.55]));
    }
    bumper.push(box([0.019, 0.032, 0.27], [side * (width * 0.46), bottom + 0.14, -1.28], [0, side * 0.12, 0]));
    accents.push(box([0.17, 0.035, 0.03], [side * (width * 0.305), bottom + 0.169, rearU - 0.093]));
    trim.push(box([0.006, belt - bottom - 0.12, 0.01], [side * (width / 2 + 0.003), (belt + bottom) / 2, -0.15]));
    const mirrorX = side * (cabinW / 2 + 0.14);
    trim.push(new RoundedBoxGeometry(0.13, 0.053, 0.045, 2, 0.014).translate(mirrorX, belt + 0.09, design.cabin[0][0] - 0.17));
    bumper.push(box([0.013, 0.028, wheelbase - wheel * 2 - 0.17], [side * (width / 2 + 0.011), bottom + 0.086, 0]));
    for (const { u, v, style, face } of [{ ...design.front, face: 1 }, { ...design.rear, face: -1 }]) {
      const span = style === 'quad' ? 0.28 : style === 'bar' ? 0.32 : 0.37;
      lenses.push(new RoundedBoxGeometry(span, style === 'quad' ? 0.157 : 0.115, 0.042, 3, 0.019)
        .rotateY(side * -face * 0.16).translate(side * width * 0.36, v, u + face * 0.071));
    }
    bumper.push(new RoundedBoxGeometry(width * 0.27, id === 'vf9' ? 0.10 : 0.13, 0.075, 2, 0.027)
      .rotateY(side * 0.18).translate(side * width * 0.28, bottom + 0.11, rearU - 0.066));
    if (id !== 'vf9' && id !== 'car') {
      const pipe = new THREE.TorusGeometry(design.sporty ? 0.034 : 0.027, 0.008, 8, 21);
      chrome.push(pipe.translate(side * width * 0.29, bottom + 0.105, rearU - 0.116));
    }
  }
  if (design.rear.style === 'bar') lenses.push(box([width * 0.86, 0.06, 0.035], [0, design.rear.v, design.rear.u - 0.078]));
  const lowerGrille = new RoundedBoxGeometry(width * 0.50, 0.13, 0.06, 3, 0.024);
  bumper.push(lowerGrille.translate(0, bottom + 0.102, frontU + 0.055));
  for (let slat = -3; slat <= 3; slat += 1) chrome.push(box([0.012, 0.079, 0.018], [slat * width * 0.061, bottom + 0.102, frontU + 0.09]));
  if (id === 'vf9') {
    for (const side of [-1, 1]) chrome.push(box([0.19, 0.020, 0.025], [side * 0.102, design.front.v + 0.021, design.front.u + 0.093], [0, 0, -side * 0.22]));
  }
  trim.push(box([width * 0.8, 0.07, 0.07], [0, bottom + 0.05, frontU - 0.02]));
  trim.push(box([width * 0.8, 0.07, 0.07], [0, bottom + 0.05, rearU + 0.02]));
  // Grille and intakes.
  const grilleV = (bottom + design.front.v) / 2;
  if (design.grille === 'land-cruiser') {
    const grilleZ = frontU + 0.064;
    bumper.push(new RoundedBoxGeometry(1.02, 0.42, 0.086, 3, 0.03).translate(0, 0.70, grilleZ));
    for (let i = 0; i < 4; i++) chrome.push(box([0.90 + i * 0.02, 0.031, 0.034], [0, 0.557 + i * 0.089, grilleZ + 0.048]));
    for (const side of [-1, 1]) {
      chrome.push(box([0.035, 0.36, 0.034], [side * 0.475, 0.70, grilleZ + 0.049], [0, 0, -side * 0.09]));
      trim.push(box([0.06, 0.032, 1.5], [side * 0.56, 1.549, -0.63]));
      trim.push(box([0.13, 0.08, 1.43], [side * 0.825, 0.29, -0.06]));
      bumper.push(box([0.23, 0.21, 0.06], [side * 0.66, 0.50, frontU + 0.031]));
    }
    chrome.push(new THREE.TorusGeometry(0.052, 0.007, 8, 26).scale(1.43, 0.82, 1).translate(0, 0.752, grilleZ + 0.076));
    chrome.push(new THREE.TorusGeometry(0.042, 0.006, 8, 26).scale(0.45, 1, 1).translate(0, 0.752, grilleZ + 0.078));
  } else if (design.grille === 'chrome') {
    trim.push(box([0.5, 0.2, 0.03], [0, grilleV + 0.06, frontU - 0.005]));
    chrome.push(box([0.54, 0.24, 0.02], [0, grilleV + 0.06, frontU - 0.012]));
    for (let i = 0; i < 4; i += 1) chrome.push(box([0.5, 0.012, 0.035], [0, grilleV - 0.02 + i * 0.05, frontU + 0.005]));
  } else if (design.grille === 'frame') {
    trim.push(box([0.56, 0.26, 0.03], [0, grilleV, frontU - 0.005]));
    chrome.push(box([0.6, 0.02, 0.02], [0, grilleV + 0.14, frontU - 0.01]));
  } else if (design.grille === 'mesh') {
    trim.push(box([0.6, 0.14, 0.03], [0, design.front.v - 0.02, frontU - 0.012]));
    for (let i = 0; i < 6; i += 1) chrome.push(box([0.012, 0.12, 0.035], [-0.25 + i * 0.1, design.front.v - 0.02, frontU - 0.005]));
  } else if (design.grille === 'bar') {
    chrome.push(box([0.42, 0.03, 0.03], [0, design.front.v - 0.08, frontU - 0.008], [0, 0, 0.28]));
    trim.push(box([0.9, 0.18, 0.03], [0, bottom + 0.2, frontU - 0.012]));
  } else {
    for (const side of [-1, 1]) trim.push(box([0.32, 0.12, 0.03], [side * width * 0.3, bottom + 0.14, frontU - 0.01]));
    trim.push(box([0.5, 0.08, 0.03], [0, bottom + 0.12, frontU - 0.005]));
  }
  if (design.sporty) {
    for (const side of [-1, 1]) chrome.push(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 14).rotateX(Math.PI / 2).translate(side * 0.3, bottom + 0.08, rearU - 0.01));
    trim.push(box([width * 0.7, 0.04, 0.12], [0, belt - 0.02, rearU + 0.08]));
  }
  const dashU = design.cabin[0][0] - 0.18;
  const roofTop = design.roof.reduce((top, [, v]) => Math.max(top, v), 0);
  const dashSize = design.sporty ? 0.24 : 0.30;
  const floorY = Math.max(bottom + 0.09, belt - 0.44);
  const cutFront = dashU + 0.14;
  const cabinRearU = design.cabin.reduce((minU, [u]) => Math.min(minU, u), Infinity);
  const cutRear = Math.max(rearU + 0.35, cabinRearU + 0.35);
  const steeringY = design.sporty && id === 'lambo' ? belt - 0.01 : belt + 0.03;
  const panelInnerX = cabinW / 2 - 0.075;
  const consoleLen = Math.max(0.76, cutFront - cutRear - 0.22);
  const consoleZ = cutFront - 0.24 - consoleLen / 2;
  const consoleH = Math.max(0.24, belt - floorY - 0.06);

  const interior: THREE.BufferGeometry[] = [
    // Cabin floor mat & sloped firewall sealing the front footwell
    box([cabinW - 0.1, 0.024, cutFront - cutRear + 0.06], [0, floorY + 0.012, (cutFront + cutRear) / 2]),
    box([cabinW - 0.08, belt - floorY + 0.04, 0.05], [0, (belt + floorY) / 2, cutFront - 0.02], [0.22, 0, 0]),
    // Sculpted upper dashboard cowl, lower knee panel & glovebox slab
    new RoundedBoxGeometry(cabinW - 0.055, 0.095, 0.30, 2, 0.03).translate(0, belt + 0.01, dashU - 0.01),
    new RoundedBoxGeometry(cabinW - 0.08, Math.max(0.16, belt - floorY - 0.16), 0.18, 2, 0.025).translate(0, (belt + floorY) / 2 + 0.04, dashU + 0.02),
    // Recessed instrument binnacle behind steering wheel & center infotainment bezel
    box([0.30, 0.105, 0.085], [0.3, belt + 0.092, dashU - 0.11], [0.14, 0, 0]),
    box([dashSize + 0.036, 0.125, 0.038], [-0.04, belt + 0.072, dashU - 0.115], [0.14, 0, 0]),
    // Full center console tunnel extending from firewall back between the bucket seats
    new RoundedBoxGeometry(0.23, consoleH, consoleLen, 2, 0.024).translate(0, floorY + consoleH / 2, consoleZ),
    // Gear shifter boot & vertical rally handbrake grip
    new THREE.CylinderGeometry(0.022, 0.052, 0.075, 10).translate(0.03, floorY + consoleH + 0.038, dashU - 0.34),
    new THREE.CylinderGeometry(0.013, 0.016, 0.21, 8).rotateX(-0.28).translate(-0.06, floorY + consoleH + 0.10, dashU - 0.43),
    // Steering column shaft joining wheel hub cleanly into the dashboard
    new THREE.CylinderGeometry(0.024, 0.03, 0.24, 12).rotateX(Math.PI / 2 + 0.35).translate(0.3, steeringY - 0.12 * Math.sin(0.35), dashU - 0.24 + 0.12 * Math.cos(0.35)),
    // Interior rally windshield header bar, dual sun visors & rear-view mirror
    box([cabinW * 0.78, 0.034, 0.06], [0, roofTop - 0.055, design.roof[0][0] - 0.02]),
    box([0.016, 0.065, 0.02], [0, roofTop - 0.095, design.roof[0][0] - 0.05]),
    new RoundedBoxGeometry(0.19, 0.055, 0.022, 2, 0.008).translate(0, roofTop - 0.13, design.roof[0][0] - 0.06),
  ];
  const upholstery: THREE.BufferGeometry[] = [
    // Padded center armrest cushion atop the rear console tunnel
    new RoundedBoxGeometry(0.19, 0.055, 0.30, 2, 0.02).translate(0, floorY + consoleH + 0.028, dashU - 0.66),
  ];
  const instruments: THREE.BufferGeometry[] = [];
  const steering: THREE.BufferGeometry[] = [
    new THREE.TorusGeometry(0.125, 0.018, 10, 32),
    new RoundedBoxGeometry(0.122, 0.066, 0.034, 2, 0.015),
    box([0.042, 0.099, 0.027], [0, -0.063, 0]),
    box([0.21, 0.022, 0.024], [0, 0.012, 0]),
  ];
  // Footwell pedals (gas, brake, clutch) mounted ahead of driver seat
  for (const [px, pw, ph] of [[0.20, 0.032, 0.088], [0.30, 0.048, 0.062], [0.39, 0.040, 0.062]] as const) {
    chrome.push(box([pw, ph, 0.012], [px, floorY + 0.085, dashU + 0.02], [0.38, 0, 0]));
    trim.push(box([0.008, 0.11, 0.008], [px, floorY + 0.14, dashU + 0.04], [0.22, 0, 0]));
  }
  // Shifter stalk, metallic knob & console brushed trim rings
  chrome.push(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 10).translate(0.03, floorY + consoleH + 0.105, dashU - 0.34));
  chrome.push(new THREE.SphereGeometry(0.022, 12, 10).translate(0.03, floorY + consoleH + 0.165, dashU - 0.34));
  chrome.push(box([cabinW - 0.12, 0.014, 0.016], [0, belt - 0.02, dashU - 0.135]));
  // Rally handbrake grip cap
  accents.push(new THREE.CylinderGeometry(0.019, 0.018, 0.075, 10).rotateX(-0.28).translate(-0.06, floorY + consoleH + 0.195, dashU - 0.458));
  // Twin cupholders recessed behind gear shifter
  for (const cz of [dashU - 0.48, dashU - 0.56]) {
    trim.push(new THREE.TorusGeometry(0.031, 0.005, 6, 16).rotateX(Math.PI / 2).translate(0.045, floorY + consoleH + 0.004, cz));
  }
  // Dual sun visors tucked beneath the header bar
  for (const side of [-1, 1]) {
    trim.push(new RoundedBoxGeometry(cabinW * 0.28, 0.018, 0.10, 2, 0.006).rotateX(0.2).translate(side * (cabinW * 0.22), roofTop - 0.072, design.roof[0][0] - 0.08));
  }
  // Full-height sport bucket seats & inner door cards
  const seatBaseY = floorY + 0.08;
  const seatSpan = Math.max(0.75, cutFront - cutRear - 0.06);
  const doorH = Math.max(0.26, belt - floorY);
  const doorZ = (cutFront + cutRear) / 2;
  for (const side of [-1, 1]) {
    const x = side * 0.31;
    // Seat cushion, reclined backrest, headrest & lateral rally bolsters
    upholstery.push(new RoundedBoxGeometry(0.39, 0.095, 0.44, 2, 0.038).translate(x, seatBaseY, dashU - 0.64));
    upholstery.push(new RoundedBoxGeometry(0.39, Math.max(0.34, belt - seatBaseY + 0.12), 0.105, 2, 0.042).rotateX(-0.17).translate(x, seatBaseY + 0.21, dashU - 0.84));
    upholstery.push(new RoundedBoxGeometry(0.21, 0.135, 0.085, 2, 0.038).translate(x, seatBaseY + 0.44, dashU - 0.88));
    for (const edge of [-1, 1]) upholstery.push(box([0.066, 0.082, 0.38], [x + edge * 0.155, seatBaseY + 0.048, dashU - 0.63]));
    // Full-height inner door panel reaching cleanly down to floorY
    interior.push(box([0.036, doorH, seatSpan], [side * panelInnerX, floorY + doorH / 2, doorZ]));
    // Padded door armrest
    upholstery.push(new RoundedBoxGeometry(0.062, 0.042, 0.48, 2, 0.014).translate(side * (panelInnerX - 0.032), belt - 0.13, dashU - 0.50));
    // Metallic window-sill trim strip & interior chrome door pull handle
    chrome.push(box([0.014, 0.014, seatSpan - 0.12], [side * (panelInnerX - 0.018), belt + 0.008, doorZ]));
    chrome.push(box([0.018, 0.022, 0.11], [side * (panelInnerX - 0.034), belt - 0.065, dashU - 0.34]));
    // Side dashboard AC vent louvers
    for (let v = -2; v <= 2; v += 1) {
      trim.push(box([0.095, 0.006, 0.032], [side * (cabinW * 0.36), belt + 0.025 + v * 0.008, dashU - 0.132]));
    }
  }
  for (let vent = -3; vent <= 3; vent += 1) {
    trim.push(box([0.16, 0.006, 0.036], [-0.04, belt - 0.012 + vent * 0.006, dashU - 0.132]));
  }
  // Tiny indicator bar under infotainment so merged `instruments` is non-empty
  instruments.push(box([dashSize - 0.04, 0.008, 0.008], [-0.04, belt + 0.004, dashU - 0.136]));
  const tireProfile = [
    [wheel * 0.62, -0.11], [wheel * 0.9, -0.12], [wheel * 0.99, -0.09], [wheel, 0], [wheel * 0.99, 0.09], [wheel * 0.9, 0.12], [wheel * 0.62, 0.11],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tire = new THREE.LatheGeometry(tireProfile, 42).rotateZ(Math.PI / 2);
  const rimParts: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(wheel * 0.64, wheel * 0.64, 0.2, 28, 1, true).rotateZ(Math.PI / 2),
    new THREE.CylinderGeometry(wheel * 0.12, wheel * 0.12, 0.22, 14).rotateZ(Math.PI / 2),
  ];
  const spokes = id === 'rangerover' ? 7 : id === 'vf9' || id === 'car' ? 6 : 5;
  const split = id === 'porsche' || id === 'mercedes' || id === 'lambo';
  for (let i = 0; i < spokes; i += 1) {
    const a = i * Math.PI * 2 / spokes;
    for (const side of [-1, 1]) for (const fork of split ? [-0.05, 0.05] : [0]) {
      rimParts.push(box([0.028, wheel * 0.51, split ? 0.023 : 0.045],
        [side * 0.107, Math.cos(a + fork) * wheel * 0.34, Math.sin(a + fork) * wheel * 0.34], [a + fork * 3.2, 0, 0]));
    }
  }
  const tireDetails: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    rimParts.push(new THREE.TorusGeometry(wheel * 0.645, 0.011, 7, 38).rotateY(Math.PI / 2).translate(side * 0.114, 0, 0));
    tireDetails.push(new THREE.TorusGeometry(wheel * 0.83, 0.004, 5, 40).rotateY(Math.PI / 2).translate(side * 0.118, 0, 0));
    for (let s = 0; s < 26; s += 1) {
      const a = s * Math.PI * 2 / 26;
      tireDetails.push(box([0.076, 0.007, 0.017], [side * 0.043, Math.cos(a) * wheel * 0.996, Math.sin(a) * wheel * 0.996], [a, side * 0.25, 0]));
    }
  }
  const disc = new THREE.CylinderGeometry(wheel * 0.53, wheel * 0.53, 0.125, 28).rotateZ(Math.PI / 2);
  const caliper = merge([-1, 1].map((side) => box([0.04, 0.13, 0.08], [side * 0.075, wheel * 0.36, 0.08])));
  const halfLength = (frontU - rearU) / 2;
  // Window pillars from the beltline up to the roof, in the colour of the roof.
  const pillars: THREE.BufferGeometry[] = [];
  const cabin = design.cabin;
  const roofFront = design.roof[0];
  const roofRear = design.roof[1];
  for (const side of [-1, 1]) {
    const x = side * (cabinW / 2) * (1 - 0.16);
    pillars.push(strut(cabin[0], roofFront, x, 0.07));
    pillars.push(strut([cabin[cabin.length - 2][0] + 0.04, cabin[cabin.length - 2][1]], roofRear, x, 0.1));
  }
  if (id === 'car' || id === 'rangerover' || id === 'vf9' || id === 'mercedes') {
    const centre = (roofFront[0] + roofRear[0]) / 2;
    accents.push(box([cabinW * 0.62, 0.015, Math.max(0.33, Math.abs(roofFront[0] - roofRear[0]) - 0.2)], [0, roofTop + 0.019, centre], [0.012, 0, 0]));
  } else if (design.sporty) {
    trim.push(box([width * 0.67, 0.065, 0.155], [0, belt + 0.035, rearU + 0.11]));
  }
  // Hollow cabin: left & right outer side walls preserve wheel arches & silhouette,
  // while the center floor pan recesses down to floorY so the cockpit interior is open.
  const innerW = cabinW - 0.16;
  const sideW = Math.max(0.14, (width - innerW) / 2);
  const outerShape = bodyShape(design);
  const centerShape = bodyShapeRecessed(design, cutFront, cutRear, floorY);
  const leftWall = extrude(outerShape, sideW, 0.045);
  leftWall.translate((width - sideW) / 2, 0, 0);
  const rightWall = extrude(outerShape, sideW, 0.045);
  rightWall.translate(-(width - sideW) / 2, 0, 0);
  const centerBody = extrude(centerShape, innerW + 0.06, 0.035);
  const hollowBody = sculpt(merge([leftWall, rightWall, centerBody]), halfLength, bottom, belt, 0.07, 0.16);
  return {
    body: hollowBody,
    glass: sculpt(extrude(outlineShape(design.cabin), cabinW, 0.04), halfLength, belt, roofTop, 0.2, 0.1),
    roof: merge([sculpt(extrude(outlineShape(design.roof), cabinW + 0.02, 0.025), halfLength, belt, roofTop, 0.2, 0.1), ...pillars]),
    trim: merge(trim), chrome: merge(chrome), interior: merge(interior),
    upholstery: merge(upholstery), instruments: merge(instruments), steering: merge(steering), accents: merge(accents),
    head: lights(design.front.style, design.front.u + 0.091, design.front.v, width, false),
    tail: lights(design.rear.style, design.rear.u - 0.092, design.rear.v, width, true),
    tire, rim: merge(rimParts), caliper, disc, rubberDetail: merge(tireDetails), lenses: merge(lenses), bumper: merge(bumper),
  };
}

const cars = new Map<CarId, CarParts>();
function carParts(id: CarId) {
  let parts = cars.get(id);
  if (!parts) {
    parts = buildCar(id, DESIGNS[id]);
    cars.set(id, parts);
  }
  return parts;
}

function plateTexture(text: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f4f4ef';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#1b1b1b';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function gaugeClusterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090e11';
    ctx.fillRect(0, 0, 512, 176);
    ctx.strokeStyle = '#1f363c';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 168);

    const drawDial = (cx: number, cy: number, r: number, color: string, label: string, val: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
      ctx.strokeStyle = '#24353a';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 1.9);
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.stroke();

      for (let i = 0; i <= 10; i += 1) {
        const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
        ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
        ctx.strokeStyle = i >= 8 ? '#ff5538' : '#b8d3d6';
        ctx.lineWidth = i % 2 === 0 ? 3.5 : 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(Math.PI * 1.65) * (r - 20), cy + Math.sin(Math.PI * 1.65) * (r - 20));
      ctx.strokeStyle = '#ff5035';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#e5ecee';
      ctx.fill();

      ctx.fillStyle = '#e8f5f2';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(val, cx, cy + 36);
      ctx.fillStyle = '#6f9296';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(label, cx, cy + 52);
    };

    drawDial(126, 94, 62, '#ff683b', 'RPM x1000', '5.8');
    drawDial(386, 94, 62, '#4ce5d4', 'KM/H', 'RALLY');

    ctx.fillStyle = '#122226';
    ctx.fillRect(216, 40, 80, 96);
    ctx.strokeStyle = '#36585e';
    ctx.lineWidth = 2;
    ctx.strokeRect(216, 40, 80, 96);
    ctx.fillStyle = '#53f2de';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('4', 256, 98);
    ctx.fillStyle = '#8cb3b5';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('GEAR', 256, 122);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function infotainmentTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d1719';
    ctx.fillRect(0, 0, 512, 224);
    ctx.strokeStyle = '#274447';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 504, 216);

    // Subtle terrain contour grid on left map panel
    ctx.fillStyle = '#122324';
    ctx.fillRect(18, 36, 300, 170);
    ctx.strokeStyle = '#1e3a3b';
    ctx.lineWidth = 1.5;
    for (let x = 48; x < 318; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, 36); ctx.lineTo(x, 206); ctx.stroke();
    }
    for (let y = 66; y < 206; y += 34) {
      ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(318, y); ctx.stroke();
    }
    // Winding rally route line
    ctx.beginPath();
    ctx.moveTo(46, 186);
    ctx.bezierCurveTo(96, 160, 82, 108, 152, 118);
    ctx.bezierCurveTo(222, 128, 204, 62, 286, 62);
    ctx.strokeStyle = '#48f0d8';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(152, 118, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb84d';
    ctx.fill();

    // Right telemetry bars
    ctx.fillStyle = '#89b4b0';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('DEO RUNG MU', 18, 26);
    ctx.fillStyle = '#48f0d8';
    ctx.fillText('LIVE TELEMETRY', 338, 26);

    const bars = [
      ['TEMP', 0.62, '#51e0c4'],
      ['TURBO', 0.78, '#ffae42'],
      ['GRIP', 0.44, '#ff6844'],
      ['DIFF', 0.85, '#6ce5ff'],
    ] as const;
    bars.forEach(([label, pct, color], i) => {
      const y = 52 + i * 40;
      ctx.fillStyle = '#b4cccc';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(label, 336, y);
      ctx.fillStyle = '#1b2c2e';
      ctx.fillRect(336, y + 8, 156, 12);
      ctx.fillStyle = color;
      ctx.fillRect(336, y + 8, 156 * pct, 12);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function useCarMaterials(id: CarId, design: CarDesign, quality: GraphicsQuality) {
  const envMap = useStudioEnvironment();
  const materials = useMemo(() => {
    const finish = (color: string, roughness: number) => quality === 'high'
      ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.52, roughness, clearcoat: 1, clearcoatRoughness: 0.13, envMap })
      : new THREE.MeshStandardMaterial({ color, metalness: 0.46, roughness: roughness + 0.08, envMap });
    const seats = { car: '#645546', porsche: '#713834', rangerover: '#ad8a62', mercedes: '#a88b72', audi: '#383d43', vf9: '#8b735a', lambo: '#3d3b3a' };
    return {
      paint: finish(design.paint, 0.24),
      roof: finish(design.roofColor ?? design.paint, 0.27),
      glass: new THREE.MeshStandardMaterial({ color: '#29454a', metalness: 0.19, roughness: 0.15, envMap, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.FrontSide }),
      trim: new THREE.MeshStandardMaterial({ color: '#0d0e10', metalness: 0.4, roughness: 0.3, envMap, envMapIntensity: 0.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#e4e6e8', metalness: 1, roughness: 0.12, envMap }),
      interior: new THREE.MeshStandardMaterial({ color: '#25282c', roughness: 0.78 }),
      upholstery: new THREE.MeshStandardMaterial({ color: seats[id], roughness: 0.85 }),
      instruments: new THREE.MeshBasicMaterial({ color: id === 'lambo' ? '#ec9c60' : '#4de0cd' }),
      gaugeScreen: new THREE.MeshBasicMaterial({ map: gaugeClusterTexture() }),
      infotainmentScreen: new THREE.MeshBasicMaterial({ map: infotainmentTexture() }),
      rallyRed: new THREE.MeshStandardMaterial({ color: '#e03224', roughness: 0.42 }),
      accents: new THREE.MeshStandardMaterial({ color: '#353d41', roughness: 0.45, metalness: 0.47, envMap }),
      head: new THREE.MeshBasicMaterial({ color: '#f4f8ff', toneMapped: false }),
      tail: new THREE.MeshBasicMaterial({ color: '#ff2a1f', toneMapped: false }),
      tire: new THREE.MeshStandardMaterial({ color: '#151617', roughness: 0.92 }),
      rim: new THREE.MeshStandardMaterial({ color: design.sporty ? '#2b2e31' : '#c9cdd0', metalness: 0.9, roughness: 0.25, envMap }),
      caliper: new THREE.MeshStandardMaterial({ color: design.sporty ? '#d4241c' : '#6e7174', roughness: 0.4 }),
      disc: new THREE.MeshStandardMaterial({ color: '#82918e', metalness: 0.74, roughness: 0.46, envMap }),
      tread: new THREE.MeshStandardMaterial({ color: '#272c2c', roughness: 0.91 }),
      lens: new THREE.MeshStandardMaterial({ color: '#263c43', roughness: 0.16, metalness: 0.36, envMap }),
      plate: new THREE.MeshStandardMaterial({ map: plateTexture(design.plate), roughness: 0.5 }),
    };
  }, [design, envMap, id, quality]);
  // A studio reflection would glow at night; dim it to match the hour.
  const timeOfDay = useUIStore((state) => state.timeOfDay);
  useEffect(() => {
    const level = timeOfDay === 'night' ? 0.22 : timeOfDay === 'sunset' ? 0.55 : 0.9;
    for (const material of Object.values(materials)) {
      if (material instanceof THREE.MeshStandardMaterial && material.envMap) material.envMapIntensity = material === materials.glass ? level * 0.28 : level;
    }
  }, [materials, timeOfDay]);
  useEffect(() => () => {
    for (const material of Object.values(materials)) {
      if ('map' in material && material.map) material.map.dispose();
      material.dispose();
    }
  }, [materials]);
  return materials;
}

export function ModernCar({ id, quality, speed = 0, steer = 0, local = false, cockpitView = false, useNavTelemetry = false, children }: {
  id: CarId; quality: GraphicsQuality; speed?: number; steer?: number; local?: boolean; cockpitView?: boolean; useNavTelemetry?: boolean; children?: ReactNode;
}) {
  const design = DESIGNS[id];
  const parts = carParts(id);
  const m = useCarMaterials(id, design, quality);
  const wheels = useRef<THREE.Group>(null);
  const chassis = useRef<THREE.Group>(null);
  const cabin = useRef<THREE.Group>(null);
  const steering = useRef<THREE.Group>(null);
  const worldPosition = useMemo(() => new THREE.Vector3(), []);
  const cast = quality === 'high';
  useEffect(() => {
    m.glass.opacity = 0.46;
  }, [m.glass]);
  useFrame(({ camera }, delta) => {
    const live = local ? walkFrame.pose?.ride : null;
    const currentSpeed = useNavTelemetry && navigatorSmoothCar.valid ? navigatorSmoothCar.speed : live?.kind === 'car' ? live.speed : speed;
    const currentSteer = useNavTelemetry && navigatorSmoothCar.valid ? navigatorSmoothCar.steer : live?.kind === 'car' ? live.steer : steer;
    const body = chassis.current;
    if (body && cabin.current) {
      cabin.current.visible = local || useNavTelemetry || camera.position.distanceToSquared(body.getWorldPosition(worldPosition)) < 19 * 19;
    }
    if (steering.current) steering.current.rotation.z = -currentSteer * 1.48;
    if (body && quality !== 'low') {
      const roll = useUIStore.getState().reducedMotion ? 0 : currentSteer * Math.min(1, Math.abs(currentSpeed) / 13) * 0.047;
      body.rotation.z = THREE.MathUtils.damp(body.rotation.z, roll, 11, delta);
    }
    wheels.current?.children.forEach((pivot, i) => {
      pivot.rotation.y = i < 2 ? THREE.MathUtils.damp(pivot.rotation.y, -currentSteer * 0.45, 16, delta) : 0;
      pivot.children[0].rotation.x = (pivot.children[0].rotation.x + currentSpeed * delta / design.wheel) % (Math.PI * 2);
    });
  });
  const frontU = design.lower[0][0];
  const rearU = design.lower[design.lower.length - 1][0];
  const track = design.width / 2 - 0.13;
  const belt = Math.max(...design.lower.map(([, height]) => height));
  const dashU = design.cabin[0][0] - 0.18;
  const dashSize = design.sporty ? 0.24 : 0.30;
  const steeringY = design.sporty && id === 'lambo' ? belt - 0.01 : belt + 0.03;
  return <group name={CAR_MODELS[id].name}>
    <group ref={chassis} dispose={null}>
    <mesh geometry={parts.body} material={m.paint} castShadow={cast} receiveShadow />
    <mesh geometry={parts.roof} material={m.roof} castShadow={cast} />
    <mesh geometry={parts.trim} material={m.trim} />
    <mesh geometry={parts.chrome} material={m.chrome} />
    <mesh geometry={parts.accents} material={m.accents} />
    <group ref={cabin}>
      <mesh geometry={parts.interior} material={m.interior} />
      <mesh geometry={parts.upholstery} material={m.upholstery} />
      <mesh geometry={parts.instruments} material={m.instruments} />
      {/* Detailed digital rally gauge cluster behind wheel */}
      <mesh position={[0.3, belt + 0.092, dashU - 0.155]} rotation={[0.14, Math.PI, 0]} material={m.gaugeScreen}>
        <planeGeometry args={[0.26, 0.088]} />
      </mesh>
      {/* Crisp navigation / telemetry center display */}
      <mesh position={[-0.04, belt + 0.072, dashU - 0.138]} rotation={[0.14, Math.PI, 0]} material={m.infotainmentScreen}>
        <planeGeometry args={[dashSize + 0.012, 0.104]} />
      </mesh>
      {/* Full 360° steering wheel with red 12-o'clock rally centering band */}
      <group position={[0.3, steeringY, dashU - 0.24]} rotation={[-0.35, 0, 0]}>
        <group ref={steering}>
          <mesh geometry={parts.steering} material={m.interior} />
          <mesh position={[0, 0.125, 0]} material={m.rallyRed}>
            <boxGeometry args={[0.026, 0.042, 0.042]} />
          </mesh>
          <mesh position={[0, 0, -0.02]} material={m.chrome}>
            <cylinderGeometry args={[0.016, 0.016, 0.008, 12]} />
          </mesh>
        </group>
      </group>
    </group>
    <mesh geometry={parts.bumper} material={m.trim} />
    <mesh geometry={parts.lenses} material={m.lens} />
    <mesh geometry={parts.head} material={m.head} />
    <mesh geometry={parts.tail} material={m.tail} />
    <mesh position={[0, design.bottom + 0.23, frontU + 0.113]} material={m.plate}><planeGeometry args={[0.36, 0.09]} /></mesh>
    <mesh position={[0, design.rear.v - 0.16, rearU - 0.102]} rotation={[0, Math.PI, 0]} material={m.plate}><planeGeometry args={[0.36, 0.09]} /></mesh>
    {children}
    <mesh geometry={parts.glass} material={m.glass} visible={!cockpitView} renderOrder={2} />
    </group>
    <group ref={wheels}>
      {[[track, design.wheelbase / 2], [-track, design.wheelbase / 2], [track, -design.wheelbase / 2], [-track, -design.wheelbase / 2]].map(([x, z]) =>
        <group key={`${x} ${z}`} position={[x, design.wheel, z]}>
          <group>
            <mesh geometry={parts.tire} material={m.tire} castShadow={quality === 'high'} />
            {quality === 'high' && <mesh geometry={parts.rubberDetail} material={m.tread} />}
            <mesh geometry={parts.disc} material={m.disc} />
            <mesh geometry={parts.rim} material={m.rim} />
          </group>
          <mesh geometry={parts.caliper} material={m.caliper} />
        </group>)}
    </group>
  </group>;
}

