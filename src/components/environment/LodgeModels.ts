import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hasBalcony, lodgeFurniture, LODGE, LODGE_BALCONY, LODGE_BOARD, LODGE_ENTRY, LODGE_LIFT, LODGE_MEETING_TABLE, LODGE_ROOF_Y, LODGE_ROOM_FLOORS, LODGE_ROOMS, LODGE_TABLE, type LodgeFloor } from '../../config/lodge';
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
const BALCONY_FLOORS = LODGE_ROOM_FLOORS.filter(hasBalcony);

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

/** Glass sliding door out to the balcony: a fixed pane each side, one leaf slid open over the left pane. */
function balconyDoor(parts: ColoredPart[], panes: ColoredPart[], y: number, tint: string) {
  const width = 2.22;
  const open = LODGE_BALCONY.door;
  const tall = 2.42;
  parts.push(box([width + 0.1, 0.13, 0.3], [0, y + tall + 0.07, D], slate));
  for (const sign of [-1, 1]) {
    parts.push(box([0.08, tall, 0.28], [sign * (width / 2), y + tall / 2, D], slate));
    parts.push(box([0.05, tall, 0.12], [sign * (open / 2 + 0.02), y + tall / 2, D], brass));
    panes.push(box([(width - open) / 2 - 0.04, tall - 0.08, 0.03], [sign * (width / 2 + open / 2) / 2, y + tall / 2, D], tint));
  }
  // The slid-open leaf rests just inside the fixed pane.
  panes.push(box([0.78, tall - 0.1, 0.025], [-0.6, y + tall / 2, D - 0.09], tint));
  parts.push(box([0.82, 0.05, 0.05], [-0.6, y + tall - 0.03, D - 0.09], iron));
  parts.push(box([width - 0.1, 0.03, 0.32], [0, y + 0.015, D], '#8d8a84'));
}

function balconyChair(parts: ColoredPart[], x: number, z: number, y: number) {
  const seat: ColoredPart[] = [
    soft([0.56, 0.08, 0.52], [0, 0.42, 0], '#e9dfcb', 0.035),
    soft([0.56, 0.48, 0.07], [0, 0.69, -0.25], '#e9dfcb', 0.03),
  ];
  for (const sx of [-0.25, 0.25]) {
    seat.push(box([0.04, 0.4, 0.5], [sx, 0.2, 0], iron));
    seat.push(box([0.04, 0.04, 0.5], [sx, 0.6, 0], iron));
  }
  parts.push(...rotateParts(seat, x, z, 0).map((part) => ({ ...part, at: [part.at[0], part.at[1] + y, part.at[2]] as Point3 })));
}

function balcony(parts: ColoredPart[], glass: ColoredPart[], glow: ColoredPart[], y: number, floor: LodgeFloor) {
  const half = LODGE_BALCONY.width / 2;
  const depth = LODGE_BALCONY.depth;
  const mid = D + depth / 2;
  parts.push(box([LODGE_BALCONY.width, 0.2, depth + 0.05], [0, y - 0.1, mid], '#b9b2a6'));
  parts.push(box([LODGE_BALCONY.width + 0.06, 0.06, depth + 0.08], [0, y - 0.21, mid], '#8f8b84'));
  // Teak decking boards.
  for (let i = 0; i < 14; i += 1) {
    const x = -half + 0.2 + i * (LODGE_BALCONY.width - 0.4) / 13;
    parts.push(box([0.38, 0.024, depth - 0.12], [x, y + 0.012, mid], ['#9a6c48', '#a8774f', '#8f6443'][i % 3]));
  }
  // Frameless glass balustrade with a slim steel cap rail.
  const railY = y + 0.55;
  glass.push(box([LODGE_BALCONY.width - 0.08, 1.0, 0.025], [0, railY, D + depth - 0.04], '#cfe4ea'));
  for (const side of [-1, 1]) glass.push(box([0.025, 1.0, depth - 0.1], [side * (half - 0.04), railY, mid], '#cfe4ea'));
  parts.push(box([LODGE_BALCONY.width, 0.045, 0.07], [0, y + 1.07, D + depth - 0.04], '#c9ccce'));
  for (const side of [-1, 1]) parts.push(box([0.07, 0.045, depth], [side * (half - 0.04), y + 1.07, mid], '#c9ccce'));
  for (let post = 0; post < 5; post += 1) parts.push(box([0.05, 0.1, 0.09], [-half + 0.1 + post * (LODGE_BALCONY.width - 0.2) / 4, y + 0.06, D + depth - 0.04], '#9da1a3'));
  // Hanging flower boxes on the outside of the rail.
  for (const side of [-1, 1]) {
    parts.push(box([1.1, 0.22, 0.24], [side * 1.6, y + 0.88, D + depth + 0.1], '#6d4f3b'));
    for (let i = 0; i < 5; i += 1) {
      const color = i % 2 ? '#5f8a4c' : floor % 3 === 0 ? '#d77a8a' : floor % 3 === 1 ? '#e8c35a' : '#b48ad8';
      parts.push(ball(0.11, [side * 1.6 - 0.44 + i * 0.22, y + 1.03, D + depth + 0.1], color, [1, 0.8, 1]));
    }
  }
  // Chairs and side tables that match the seat spots in the config.
  for (const side of [-1, 1]) {
    balconyChair(parts, side * 2.02, D + 0.88, y);
    parts.push(round(0.2, 0.03, [side * 1.42, y + 0.55, D + 0.88], '#d8d2c4'));
    parts.push(round(0.025, 0.53, [side * 1.42, y + 0.27, D + 0.88], iron));
    parts.push(round(0.13, 0.02, [side * 1.42, y + 0.02, D + 0.88], iron));
  }
  glow.push(round(0.06, 0.012, [-1.2, y - 0.215, mid], '#fff0d4'));
  glow.push(round(0.06, 0.012, [1.2, y - 0.215, mid], '#fff0d4'));
}

export function buildLodgeShell() {
  const parts: ColoredPart[] = [box([13.04, 0.38, 9.73], [0, -0.18, 0], '#797469')];
  const groundDetails: ColoredPart[] = [];
  const railGlass: ColoredPart[] = [];
  const glow: ColoredPart[] = [];
  const windows = LODGE_ROOM_FLOORS.map((floor) => {
    const y = H * (floor - 1);
    const tint = LODGE_ROOMS[floor].accent;
    const panels: ColoredPart[] = [];
    const facade = floor === 1 ? '#ac9a7f' : floor === 10 ? '#d6b994' : floor % 2 ? '#b69472' : '#c2a181';
    parts.push(box([W * 2 + 0.38, 0.22, D * 2 + 0.37], [0, y - 0.12, 0], floor === 1 ? '#8e8273' : stone));
    parts.push(box([W * 2 + 0.53, 0.053, D * 2 + 0.53], [0, y + 0.026, 0], '#9a7d60'));
    for (const side of [-1, 1]) {
      const z = D * side;
      parts.push(box([W * 2, 0.76, 0.20], [0, y + H - 0.40, z], facade));
      const opening = side === 1 ? (floor === 1 ? LODGE_ENTRY.width : 2.22) : 0;
      if (opening) {
        const band = W - opening / 2;
        for (const wing of [-1, 1]) parts.push(box([band, 0.78, 0.19], [wing * (W - band / 2), y + 0.35, z], facade));
      } else parts.push(box([W * 2, 0.78, 0.20], [0, y + 0.35, z], facade));
      for (const x of [-W + 0.10, -3.85, -1.38, 1.38, 3.85, W - 0.10]) {
        parts.push(box([0.31, H - 0.23, 0.27], [x, y + 1.69, z], x === -W + 0.10 || x === W - 0.10 ? oak : facade));
      }
      for (const x of bays) {
        if (side === 1 && x === 0 && hasBalcony(floor)) balconyDoor(parts, panels, y, tint);
        else bayWindow(parts, panels, x, y, floor === 1 && x === 0 && side === 1 ? LODGE_ENTRY.width : 2.22, z, tint, floor === 1 && side === 1 && x === 0);
      }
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
    // Projecting rails divide the facade into clearly readable levels.
    parts.push(box([W * 2 + 0.37, 0.072, 0.16], [0, y + 2.83, D + 0.12], brass));
    if (hasBalcony(floor)) balcony(parts, railGlass, glow, y, floor);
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

  roof(parts, railGlass, glow);
  return {
    shell: mergeColoredParts(parts), porch: mergeColoredParts(groundDetails), windows,
    railGlass: mergeColoredParts(railGlass), glow: mergeColoredParts(glow),
  };
}

/** The roof slab, glass parapet, decking and the lift housing; the terrace furniture is built separately. */
function roof(parts: ColoredPart[], glass: ColoredPart[], glow: ColoredPart[]) {
  const top = LODGE_ROOF_Y;
  parts.push(box([W * 2 + 0.5, 0.3, D * 2 + 0.5], [0, top - 0.15, 0], slate));
  parts.push(box([W * 2 + 0.6, 0.07, D * 2 + 0.6], [0, top - 0.33, 0], brass));
  // Decking boards run front to back.
  for (let i = 0; i < 30; i += 1) {
    const x = -W + 0.22 + i * (W * 2 - 0.44) / 29;
    parts.push(box([0.4, 0.03, D * 2 - 0.3], [x, top + 0.015, 0], ['#8d6a4c', '#9b7553', '#86644a', '#a27b58'][i % 4]));
  }
  for (const edge of [-1, 1]) {
    parts.push(box([W * 2 + 0.5, 0.32, 0.24], [0, top + 0.16, edge * (D + 0.13)], '#c3b9a8'));
    parts.push(box([0.24, 0.32, D * 2 + 0.5], [edge * (W + 0.13), top + 0.16, 0], '#c3b9a8'));
    glass.push(box([W * 2 + 0.3, 0.95, 0.03], [0, top + 0.8, edge * (D + 0.13)], '#cfe4ea'));
    glass.push(box([0.03, 0.95, D * 2 + 0.3], [edge * (W + 0.13), top + 0.8, 0], '#cfe4ea'));
    parts.push(box([W * 2 + 0.5, 0.05, 0.1], [0, top + 1.3, edge * (D + 0.13)], '#c9ccce'));
    parts.push(box([0.1, 0.05, D * 2 + 0.5], [edge * (W + 0.13), top + 1.3, 0], '#c9ccce'));
    // Warm LED strip under the cap rail.
    glow.push(box([W * 2 + 0.3, 0.02, 0.03], [0, top + 1.27, edge * (D + 0.07)], '#ffd9a0'));
  }
  // Lift machine housing with a brass-trimmed stone portal around the doors.
  const lx = LODGE_LIFT.x;
  const lz = LODGE_LIFT.z;
  const hw = LODGE_LIFT.width / 2 + 0.2;
  const back = -D + 0.02;
  const front = LODGE_LIFT.doorZ + 0.03;
  const tall = 3.05;
  parts.push(box([0.14, tall, front - back], [lx - hw, top + tall / 2, (front + back) / 2], '#cfc6b6'));
  parts.push(box([0.14, tall, front - back], [lx + hw, top + tall / 2, (front + back) / 2], '#cfc6b6'));
  parts.push(box([hw * 2, tall, 0.14], [lx, top + tall / 2, back], '#cfc6b6'));
  parts.push(box([hw * 2 + 0.3, 0.16, front - back + 0.3], [lx, top + tall + 0.08, (front + back) / 2], slate));
  // Solar panels on the housing roof.
  for (const x of [-0.62, 0.62]) {
    parts.push({ ...box([1.1, 0.04, 1.5], [lx + x, top + tall + 0.38, lz - 0.1], '#1d2e48'), rotation: [0.3, 0, 0] });
    parts.push(box([0.05, 0.3, 0.05], [lx + x, top + tall + 0.25, lz + 0.4], iron));
  }
  const doorHalf = 0.55;
  for (const side of [-1, 1]) {
    const width = hw - doorHalf;
    parts.push(box([width, tall, 0.06], [lx + side * (doorHalf + width / 2), top + tall / 2, front], '#2f3a38'));
  }
  parts.push(box([doorHalf * 2, tall - 2.16, 0.06], [lx, top + 2.16 + (tall - 2.16) / 2, front], '#2f3a38'));
  for (const side of [-1, 1]) parts.push(box([0.07, 2.23, 0.04], [lx + side * (doorHalf + 0.035), top + 1.115, front + 0.045], brass));
  parts.push(box([doorHalf * 2 + 0.14, 0.07, 0.04], [lx, top + 2.195, front + 0.045], brass));
  glow.push(box([0.6, 0.04, 0.04], [lx, top + 2.9, front + 0.05], '#ffe2b8'));
}

/** Stainless doors shown in the roof housing while nobody is up there to run the lift. */
export function buildRoofLiftDoors() {
  const top = LODGE_ROOF_Y;
  const parts: ColoredPart[] = [];
  for (const side of [-1, 1]) parts.push(box([0.56, 2.16, 0.03], [LODGE_LIFT.x + side * 0.28, top + 1.08, LODGE_LIFT.doorZ - 0.03], '#a9adb0'));
  parts.push(box([0.012, 2.14, 0.034], [LODGE_LIFT.x, top + 1.08, LODGE_LIFT.doorZ - 0.03], '#1d1f21'));
  return mergeColoredParts(parts);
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
  const { x, z } = lodgeFurniture(1).bed;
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

function tube(from: Point3, to: Point3, radius: number, color: string): ColoredPart {
  const delta = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), 10);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()));
  return { geometry, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color };
}

const rubber = '#1f2224';
const alloy = '#a7acaf';
const chrome = '#d6d9db';

function treadmill(parts: ColoredPart[], glow: ColoredPart[], x: number, z: number, accent: string) {
  parts.push(soft([0.76, 0.15, 1.86], [x, 0.1, z - 0.05], '#2b2f32', 0.04));
  for (const side of [-1, 1]) parts.push(soft([0.09, 0.05, 1.72], [x + side * 0.335, 0.2, z - 0.08], alloy, 0.02));
  parts.push(soft([0.76, 0.22, 0.34], [x, 0.2, z + 0.86], rubber, 0.06));
  for (const side of [-1, 1]) {
    parts.push(tube([x + side * 0.32, 0.25, z + 0.84], [x + side * 0.3, 1.28, z + 0.66], 0.032, '#3a3f43'));
    parts.push(tube([x + side * 0.34, 1.05, z + 0.68], [x + side * 0.34, 1.05, z + 0.22], 0.022, alloy));
  }
  parts.push({ ...soft([0.76, 0.3, 0.1], [x, 1.34, z + 0.64], rubber, 0.03), rotation: [-0.35, 0, 0] });
  glow.push({ ...box([0.44, 0.16, 0.01], [x, 1.36, z + 0.585], '#4fd1ff'), rotation: [-0.35, 0, 0] });
  glow.push({ ...box([0.6, 0.02, 0.012], [x, 1.21, z + 0.63], accent), rotation: [-0.35, 0, 0] });
}

function exerciseBike(parts: ColoredPart[], glow: ColoredPart[], x: number, z: number, accent: string) {
  // Matches the rider offsets used by the avatar: saddle above the spot, cranks 0.235 m ahead.
  parts.push(box([0.56, 0.06, 0.09], [x, 0.03, z - 0.42], '#2b2f32'));
  parts.push(box([0.56, 0.06, 0.09], [x, 0.03, z + 0.55], '#2b2f32'));
  parts.push(tube([x, 0.06, z - 0.42], [x, 0.06, z + 0.55], 0.04, '#2b2f32'));
  parts.push(tube([x, 0.06, z - 0.3], [x, 0.84, z - 0.02], 0.04, accent));
  parts.push(tube([x, 0.44, z + 0.235], [x, 0.07, z + 0.5], 0.04, accent));
  parts.push(tube([x, 0.44, z + 0.235], [x, 1.02, z + 0.5], 0.042, accent));
  parts.push(soft([0.2, 0.07, 0.3], [x, 0.9, z - 0.01], rubber, 0.03));
  parts.push(box([0.54, 0.035, 0.05], [x, 1.07, z + 0.55], '#3a3f43'));
  for (const side of [-1, 1]) parts.push(soft([0.06, 0.06, 0.16], [x + side * 0.27, 1.08, z + 0.5], rubber, 0.02));
  parts.push({ ...soft([0.22, 0.14, 0.05], [x, 1.12, z + 0.47], rubber, 0.02), rotation: [-0.5, 0, 0] });
  glow.push({ ...box([0.16, 0.08, 0.01], [x, 1.13, z + 0.445], '#7ef0c0'), rotation: [-0.5, 0, 0] });
  parts.push(soft([0.1, 0.5, 0.5], [x, 0.45, z + 0.43], '#2e3336', 0.05));
}

function benchPress(parts: ColoredPart[], x: number, z: number) {
  parts.push(soft([0.34, 0.1, 1.32], [x, 0.42, z - 0.2], '#1c1e21', 0.04));
  for (const end of [-0.7, 0.3]) parts.push(box([0.3, 0.38, 0.06], [x, 0.19, z + end], '#3a3f43'));
  parts.push(box([0.5, 0.04, 0.1], [x, 0.02, z - 0.7], '#3a3f43'));
  parts.push(box([0.5, 0.04, 0.1], [x, 0.02, z + 0.3], '#3a3f43'));
  for (const side of [-1, 1]) {
    parts.push(box([0.07, 1.25, 0.07], [x + side * 0.56, 0.62, z - 0.82], '#2d3236'));
    parts.push(box([0.09, 0.05, 0.12], [x + side * 0.56, 1.06, z - 0.76], '#c43d33'));
    parts.push(box([0.32, 0.05, 0.42], [x + side * 0.56, 0.03, z - 0.82], '#2d3236'));
  }
  // Spare plates stacked on a tree beside the bench.
  parts.push(tube([x + 0.95, 0.02, z + 0.2], [x + 0.95, 0.9, z + 0.2], 0.03, alloy));
  for (let i = 0; i < 4; i += 1) parts.push(round(0.2 - i * 0.025, 0.045, [x + 0.95, 0.1 + i * 0.06, z + 0.2], i % 2 ? '#2a2d30' : '#a8302a'));
}

function dumbbellRack(parts: ColoredPart[], x: number, z: number) {
  parts.push(box([2.9, 0.06, 0.5], [x, 0.42, z], '#2d3236'));
  parts.push(box([2.9, 0.06, 0.4], [x, 0.78, z - 0.04], '#2d3236'));
  for (const end of [-1.4, 1.4]) parts.push(box([0.07, 0.82, 0.5], [x + end, 0.41, z], '#2d3236'));
  for (let i = 0; i < 9; i += 1) {
    const px = x - 1.25 + i * 0.31;
    const size = 0.05 + i * 0.006;
    for (const [y, dz] of [[0.5, 0.06], [0.86, 0]] as const) {
      parts.push(round(0.014, 0.26, [px, y + size, z + dz], chrome, [0, 0, Math.PI / 2]));
      for (const end of [-1, 1]) parts.push({ geometry: new THREE.CylinderGeometry(size, size, 0.06, 6), at: [px + end * 0.13, y + size, z + dz], color: '#25282b', rotation: [0, 0, Math.PI / 2] });
    }
  }
}

function squatRack(parts: ColoredPart[], x: number, z: number) {
  for (const dx of [-0.65, 0.65]) for (const dz of [-0.55, 0.55]) parts.push(box([0.08, 2.3, 0.08], [x + dx, 1.15, z + dz], '#2d3236'));
  for (const dz of [-0.55, 0.55]) parts.push(box([1.38, 0.08, 0.08], [x, 2.28, z + dz], '#2d3236'));
  for (const dx of [-0.65, 0.65]) parts.push(box([0.08, 0.08, 1.18], [x + dx, 2.28, z], '#2d3236'));
  parts.push(round(0.016, 2.0, [x, 1.38, z + 0.55], chrome, [0, 0, Math.PI / 2]));
  for (const end of [-0.82, 0.82]) for (let i = 0; i < 2; i += 1) parts.push(round(0.24 - i * 0.05, 0.05, [x + end + Math.sign(end) * i * 0.055, 1.38, z + 0.55], i ? '#2a2d30' : '#2f5f9e', [0, 0, Math.PI / 2]));
  parts.push(box([1.5, 0.02, 1.4], [x, 0.05, z], '#3a3530'));
}

function kettlebells(parts: ColoredPart[], x: number, z: number) {
  parts.push(box([0.5, 0.05, 2.1], [x, 0.4, z], '#2d3236'));
  for (const end of [-1, 1]) parts.push(box([0.5, 0.42, 0.05], [x, 0.2, z + end * 1.03], '#2d3236'));
  for (let i = 0; i < 6; i += 1) {
    const kz = z - 0.85 + i * 0.34;
    const r = 0.09 + i * 0.008;
    for (const y of [0.05, 0.43]) {
      parts.push(ball(r, [x, y + r, kz], i % 2 ? '#25282b' : '#8a2a24'));
      parts.push(ring(0.06, 0.013, [x, y + r * 2 + 0.03, kz], '#25282b', [0, Math.PI / 2, 0]));
    }
  }
}

function gym(parts: ColoredPart[], glow: ColoredPart[], accent: string) {
  // Rubber tiles with fine joints, a mirror wall and an accent stripe.
  parts.push(box([5.1, 0.02, D * 2 - 0.3], [3.65, 0.05, 0], '#25292b'));
  parts.push(box([5.0, 0.02, D * 2 - 0.3], [-3.65, 0.05, 0], '#25292b'));
  for (let i = 0; i < 9; i += 1) {
    parts.push(box([0.012, 0.022, D * 2 - 0.3], [1.15 + i * 0.62, 0.052, 0], '#1a1d1f'));
    parts.push(box([0.012, 0.022, D * 2 - 0.3], [-1.15 - i * 0.6, 0.052, 0], '#1a1d1f'));
  }
  parts.push(box([5.3, 2.05, 0.03], [3.4, 1.38, -D + 0.17], '#aebec2'));
  parts.push(box([5.42, 0.06, 0.05], [3.4, 2.43, -D + 0.17], alloy));
  parts.push(box([5.42, 0.06, 0.05], [3.4, 0.33, -D + 0.17], alloy));
  parts.push(box([0.03, 0.22, D * 2 - 0.4], [W - 0.16, 1.55, 0], accent));
  parts.push(box([0.03, 0.06, D * 2 - 0.4], [W - 0.16, 1.4, 0], '#e8e8e8'));
  treadmill(parts, glow, 2.05, 2.55, accent);
  treadmill(parts, glow, 3.45, 2.55, accent);
  exerciseBike(parts, glow, 4.95, 2.6, accent);
  exerciseBike(parts, glow, -2.3, 2.6, accent);
  benchPress(parts, 3.0, -1.45);
  dumbbellRack(parts, 3.0, -4.3);
  squatRack(parts, -4.35, 1.1);
  kettlebells(parts, -5.95, 3.0);
  // Punching bag mount; the bag itself swings in the scene.
  parts.push(box([0.5, 0.05, 0.5], [5.15, H - 0.25, -1.25], '#2d3236'));
  // Yoga mats and a water cooler.
  for (const [mx, color] of [[-3.0, '#5b7f92'], [-2.2, '#8d5f86']] as const) parts.push(box([0.62, 0.012, 1.7], [mx, 0.062, -0.4], color));
  parts.push(round(0.13, 0.9, [-1.5, 0.45, -1.4], '#3f7a9a'));
  parts.push(soft([0.34, 0.95, 0.34], [-5.9, 0.48, -1.3], '#e4e6e7', 0.05));
  parts.push(round(0.13, 0.35, [-5.9, 1.12, -1.3], '#9fd6ef'));
  for (const lz of [-2.6, 0, 2.6]) {
    parts.push(box([0.1, 0.05, 1.8], [2.9, H - 0.36, lz], '#2d3236'));
    glow.push(box([0.06, 0.02, 1.7], [2.9, H - 0.39, lz], '#f1f6ff'));
    parts.push(box([0.1, 0.05, 1.8], [-3.2, H - 0.36, lz], '#2d3236'));
    glow.push(box([0.06, 0.02, 1.7], [-3.2, H - 0.39, lz], '#f1f6ff'));
  }
}

function officeChair(fabric: string) {
  const parts: ColoredPart[] = [
    soft([0.5, 0.09, 0.48], [0, 0.46, 0], fabric, 0.04),
    soft([0.46, 0.56, 0.07], [0, 0.8, -0.23], fabric, 0.04),
    soft([0.3, 0.1, 0.06], [0, 1.13, -0.24], fabric, 0.03),
    round(0.03, 0.3, [0, 0.27, 0], chrome),
    round(0.05, 0.08, [0, 0.4, 0], '#2a2d30'),
  ];
  for (let i = 0; i < 5; i += 1) {
    const a = i * Math.PI * 2 / 5;
    parts.push(tube([0, 0.08, 0], [Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3], 0.02, '#2a2d30'));
    parts.push(ball(0.03, [Math.sin(a) * 0.3, 0.03, Math.cos(a) * 0.3], '#151618'));
  }
  for (const side of [-1, 1]) {
    parts.push(box([0.04, 0.2, 0.04], [side * 0.26, 0.58, -0.02], '#2a2d30'));
    parts.push(soft([0.06, 0.03, 0.26], [side * 0.26, 0.69, 0.02], '#2a2d30', 0.012));
  }
  return parts;
}

function laptop(parts: ColoredPart[], glow: ColoredPart[], x: number, z: number, facing: number) {
  const pieces: ColoredPart[] = [box([0.34, 0.015, 0.24], [0, 0.808, 0], '#9ea3a7')];
  pieces.push({ ...box([0.34, 0.22, 0.012], [0, 0.92, 0.13], '#9ea3a7'), rotation: [0.25, 0, 0] });
  parts.push(...rotateParts(pieces, x, z, facing));
  glow.push(...rotateParts([{ ...box([0.3, 0.18, 0.004], [0, 0.92, 0.121], '#a8d2ff'), rotation: [0.25, 0, 0] }], x, z, facing));
}

function meeting(parts: ColoredPart[], glow: ColoredPart[], accent: string, fabric: string, wood: string) {
  const t = LODGE_MEETING_TABLE;
  parts.push(box([W * 2 - 0.35, 0.016, D * 2 - 0.35], [0, 0.044, 0], '#3a4550'));
  parts.push(box([5.6, 0.018, 2.9], [t.x, 0.05, t.z], '#2c3640'));
  // Walnut table on two slab legs, with a brass inlay and a cable trough.
  parts.push(soft([t.width, 0.07, t.depth], [t.x, 0.76, t.z], '#5b3d2a', 0.025));
  parts.push(box([t.width - 0.3, 0.008, 0.06], [t.x, 0.797, t.z], brass));
  for (const end of [-1.55, 1.55]) {
    parts.push(box([0.12, 0.72, 1.0], [t.x + end, 0.37, t.z], '#2b2f33'));
    parts.push(box([0.5, 0.04, 1.1], [t.x + end, 0.02, t.z], '#2b2f33'));
  }
  parts.push(round(0.12, 0.05, [t.x, 0.82, t.z], '#22262a'));
  glow.push(ring(0.08, 0.008, [t.x, 0.85, t.z], accent, [Math.PI / 2, 0, 0]));
  for (const spot of Object.values(lodgeFurniture(10))) {
    if (spot.kind !== 'chair') continue;
    parts.push(...rotateParts(officeChair(fabric), spot.x, spot.z, spot.yaw));
    const facing = spot.yaw;
    laptop(parts, glow, spot.x, spot.z + Math.cos(facing) * 0.55, facing);
    parts.push(box([0.16, 0.006, 0.22], [spot.x + 0.28, 0.8, spot.z + Math.cos(facing) * 0.5], '#f2efe6'));
  }
  // Screen frame on the end wall; the drawing surface is rendered live.
  const b = LODGE_BOARD;
  parts.push(box([0.05, b.height + 0.16, b.width + 0.16], [b.x - 0.01, b.y, b.z], '#1a1c1e'));
  parts.push(box([0.12, 0.06, b.width], [b.x - 0.07, b.y - b.height / 2 - 0.1, b.z], alloy));
  for (let i = 0; i < 4; i += 1) parts.push(round(0.012, 0.13, [b.x - 0.07, b.y - b.height / 2 - 0.06, b.z - 0.5 + i * 0.12], ['#d33', '#36c', '#2a2', '#222'][i], [Math.PI / 2, 0, 0]));
  // Ceiling projector aimed at the screen.
  parts.push(round(0.02, 0.4, [t.x + 1.4, H - 0.2, t.z], '#2a2d30'));
  parts.push(soft([0.42, 0.13, 0.32], [t.x + 1.4, H - 0.46, t.z], '#e8e9ea', 0.03));
  parts.push(round(0.05, 0.05, [t.x + 1.63, H - 0.46, t.z], '#151618', [0, 0, Math.PI / 2]));
  glow.push(round(0.035, 0.012, [t.x + 1.66, H - 0.46, t.z], '#cfe6ff', [0, 0, Math.PI / 2]));
  // Pendant light bar over the table.
  for (const end of [-1.3, 1.3]) parts.push(round(0.006, 0.85, [t.x + end, H - 0.55, t.z], '#2a2d30'));
  parts.push(box([3.0, 0.05, 0.12], [t.x, H - 0.98, t.z], '#2a2d30'));
  glow.push(box([2.9, 0.012, 0.08], [t.x, H - 1.01, t.z], '#fff3e0'));
  // Credenza, coffee bar and a cabinet of trophies.
  parts.push(soft([0.8, 0.72, 3.2], [-5.75, 0.36, 1.2], wood, 0.03));
  parts.push(...plant(-5.75, 0.72, 0.1, '#5f8a5c', 1.2));
  parts.push(soft([0.28, 0.32, 0.03], [-5.98, 0.95, 1.6], '#e9e3d6', 0.01));
  parts.push(soft([2.5, 0.95, 0.85], [-3.0, 0.48, 3.85], '#d8d2c6', 0.03));
  parts.push(soft([2.56, 0.05, 0.9], [-3.0, 0.97, 3.85], '#2f3438', 0.01));
  parts.push(soft([0.36, 0.42, 0.34], [-3.6, 1.2, 3.95], '#2b2e31', 0.04));
  for (let i = 0; i < 4; i += 1) parts.push(round(0.04, 0.09, [-2.8 + i * 0.13, 1.04, 3.72], '#f4f1ea'));
  parts.push(soft([3.0, 0.8, 0.55], [3.9, 0.4, -4.3], wood, 0.03));
  for (let i = 0; i < 3; i += 1) {
    parts.push(box([0.12, 0.05, 0.12], [3.0 + i * 0.9, 0.83, -4.3], '#2b2e31'));
    parts.push(round(0.06, 0.18, [3.0 + i * 0.9, 0.98, -4.3], '#d8b45a'));
    parts.push(ball(0.07, [3.0 + i * 0.9, 1.12, -4.3], '#e2c46a'));
  }
  for (const px of [2.4, 4.2, 6.0 - 0.6]) parts.push(box([1.0, 0.7, 0.03], [px, 1.8, -D + 0.16], '#2f4d3a'));
  for (const px of [2.4, 4.2, 5.4]) parts.push(box([0.9, 0.6, 0.032], [px, 1.8, -D + 0.162], '#3c7a4d'));
}

function adirondack(color: string) {
  const parts: ColoredPart[] = [
    soft([0.62, 0.06, 0.58], [0, 0.4, 0.02], color, 0.02),
    { ...soft([0.6, 0.7, 0.06], [0, 0.75, -0.3], color, 0.02), rotation: [-0.28, 0, 0] },
    soft([0.52, 0.08, 0.48], [0, 0.46, 0.04], '#e9e2d0', 0.035),
  ];
  for (const side of [-1, 1]) {
    parts.push(soft([0.11, 0.04, 0.72], [side * 0.36, 0.64, 0.02], color, 0.015));
    parts.push(box([0.06, 0.62, 0.06], [side * 0.34, 0.31, 0.3], color));
    parts.push(box([0.06, 0.42, 0.06], [side * 0.3, 0.21, -0.25], color));
  }
  return parts;
}

/** The roof terrace: deck chairs facing the camp, a pergola lounge facing the mountains and planted borders. */
export function buildLodgeRooftop() {
  const top = LODGE_ROOF_Y;
  const parts: ColoredPart[] = [];
  const glow: ColoredPart[] = [];
  const foliage: ColoredPart[] = [];
  const lift = (list: ColoredPart[]) => list.map((part) => ({ ...part, at: [part.at[0], part.at[1] + top, part.at[2]] as Point3 }));
  const roofSpots = lodgeFurniture(11);
  const local: ColoredPart[] = [];
  for (const spot of Object.values(roofSpots)) {
    if (spot.yaw === 0) local.push(...rotateParts(adirondack('#c88f5b'), spot.x, spot.z, spot.yaw));
    else {
      const sofa: ColoredPart[] = [
        soft([0.8, 0.38, 0.72], [0, 0.2, 0], '#5d5148', 0.05),
        soft([0.72, 0.14, 0.62], [0, 0.46, 0.03], '#efe7d6', 0.06),
        soft([0.8, 0.5, 0.18], [0, 0.6, -0.3], '#5d5148', 0.05),
        soft([0.62, 0.36, 0.12], [0, 0.72, -0.2], '#d9cdb5', 0.05),
      ];
      local.push(...rotateParts(sofa, spot.x, spot.z, spot.yaw));
    }
  }
  for (const x of [-1.8, 0, 1.8]) {
    local.push(round(0.22, 0.03, [x, 0.5, 3.1], '#d7cfbf'));
    local.push(round(0.03, 0.48, [x, 0.25, 3.1], '#2f3438'));
    local.push(round(0.15, 0.02, [x, 0.01, 3.1], '#2f3438'));
  }
  local.push(soft([1.1, 0.32, 0.62], [3.4, 0.16, -4.15], '#7a5a40', 0.04));
  local.push(box([4.6, 0.012, 2.6], [3.5, 0.035, -3.0], '#b6a37f'));
  // Pergola with slatted roof, vines and string lights.
  for (const px of [1.6, 5.5]) for (const pz of [-1.55, -4.45]) local.push(box([0.13, 2.6, 0.13], [px, 1.3, pz], '#6d4b34'));
  for (const pz of [-1.55, -4.45]) local.push(box([4.3, 0.16, 0.12], [3.55, 2.62, pz], '#6d4b34'));
  for (let i = 0; i < 13; i += 1) local.push(box([0.07, 0.07, 3.3], [1.7 + i * 0.32, 2.74, -3.0], '#7c573c'));
  for (let i = 0; i < 18; i += 1) {
    const vx = 1.6 + (i % 9) * 0.49;
    foliage.push(ball(0.16 + (i % 3) * 0.03, [vx, 2.82, i < 9 ? -1.6 : -4.4], i % 4 ? '#4f7f3f' : '#6a9a48', [1.3, 0.7, 1]));
  }
  for (let i = 0; i < 16; i += 1) {
    const a = i / 15;
    glow.push(ball(0.035, [1.7 + a * 3.7, 2.45 - Math.sin(a * Math.PI) * 0.18, -3.0], '#ffd89a'));
  }
  // Planter strips with shrubs and small trees along both sides.
  const planter = (x: number, z: number, length: number) => {
    local.push(box([0.82, 0.6, length], [x, 0.3, z], '#6b4d38'));
    local.push(box([0.72, 0.04, length - 0.1], [x, 0.6, z], '#3d2e24'));
    const count = Math.floor(length / 0.42);
    for (let i = 0; i < count; i += 1) {
      const pz = z - length / 2 + 0.25 + i * (length - 0.5) / Math.max(1, count - 1);
      foliage.push(ball(0.2 + (i % 3) * 0.04, [x + (i % 2 ? 0.1 : -0.1), 0.78, pz], i % 5 === 0 ? '#c46c8f' : i % 2 ? '#56853f' : '#4b7537', [1, 0.85, 1]));
    }
    for (let i = 0; i < Math.floor(length / 2.2); i += 1) {
      const tz = z - length / 2 + 1.1 + i * 2.2;
      local.push(tube([x, 0.6, tz], [x, 2.0, tz], 0.05, '#5a4232'));
      for (let k = 0; k < 6; k += 1) {
        const a = k * 1.05;
        foliage.push(ball(0.34, [x + Math.sin(a) * 0.3, 2.05 + (k % 3) * 0.18, tz + Math.cos(a) * 0.3], k % 2 ? '#3f6f35' : '#4f8240', [1, 0.9, 1]));
      }
    }
  };
  planter(5.75, 0, 7.8);
  planter(-5.75, 1.15, 5.5);
  for (const side of [-1, 1]) {
    local.push(round(0.55, 0.7, [side * 4.4, 0.35, 4.05], '#cfc5b3'));
    local.push(tube([side * 4.4, 0.7, 4.05], [side * 4.4, 2.6, 4.05], 0.07, '#5a4232'));
    for (let k = 0; k < 9; k += 1) {
      const a = k * 0.7;
      foliage.push(ball(0.42, [side * 4.4 + Math.sin(a) * 0.45, 2.6 + (k % 3) * 0.25, 4.05 + Math.cos(a) * 0.45], k % 2 ? '#3d6b36' : '#4c7d3f', [1, 0.9, 1]));
    }
  }
  // Lantern posts.
  for (const [lx, lz] of [[-1.0, -0.9], [1.0, 1.3]] as const) {
    local.push(round(0.03, 1.6, [lx, 0.8, lz], '#2f3438'));
    glow.push(round(0.08, 0.2, [lx, 1.68, lz], '#ffd89a'));
  }
  parts.push(...lift(local));
  return { furniture: mergeColoredParts(parts), glow: mergeColoredParts(lift(glow)), foliage: mergeColoredParts(lift(foliage)) };
}

export function buildLodgeRoom(floor: LodgeFloor) {
  const { accent, fabric, wall, wood } = LODGE_ROOMS[floor];
  const parts: ColoredPart[] = [];
  const glow: ColoredPart[] = [];
  const boards = floor === 8 ? ['#a99073', '#b69a7b', '#c1a88d'] : floor === 9 ? ['#3b3f42', '#43474a'] : floor === 10 ? ['#7a6450', '#846c56']
    : ['#7f634d', '#907359', '#86694f', '#987d61'];
  for (let i = 0; i < 25; i += 1) {
    const w = (W * 2 - 0.21) / 25;
    parts.push(box([w - 0.012, 0.042, D * 2 - 0.2], [-W + 0.105 + w * (i + 0.5), 0.014, 0], boards[i % boards.length]));
  }
  for (const edge of [-1, 1]) {
    parts.push(box([0.08, 0.16, D * 2 - 0.24], [edge * (W - 0.145), 0.107, 0], wood));
    parts.push(box([W * 2 - 0.22, 0.21, 0.054], [0, 2.68, edge * (D - 0.13)], wall));
  }
  if (floor <= 8) {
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
    for (const spot of Object.values(lodgeFurniture(floor))) {
      if (spot.kind === 'chair' && spot.z < D) parts.push(...rotateParts(chair(fabric, wood), spot.x, spot.z, spot.yaw));
    }
    restRoom(parts, accent, fabric, wood);
    for (const [x, z] of [[-3.7, 2.1], [3.53, 0.40], [0, -2.19]]) {
      parts.push(round(0.095, 0.36, [x, H - 0.33, z], iron));
      parts.push(round(0.35, 0.095, [x, H - 0.48, z], oak));
      glow.push(round(0.28, 0.049, [x, H - 0.545, z], '#f8d3a4'));
    }
  }
  if (floor === 1) kitchen(parts, glow, wood);
  if (floor === 2) library(parts, wood, accent);
  if (floor === 3) arcade(parts, glow, wood, accent);
  if (floor === 4) studio(parts, glow, wood, accent);
  if (floor === 5) sport(parts, glow, wood, accent);
  if (floor === 6) coder(parts, glow, wood, accent);
  if (floor === 7) cycleWorkshop(parts, wood);
  if (floor === 8) suite(parts, glow, wood, fabric);
  if (floor === 9) gym(parts, glow, accent);
  if (floor === 10) meeting(parts, glow, accent, fabric, wood);
  return { furniture: mergeColoredParts(parts), glow: mergeColoredParts(glow) };
}
