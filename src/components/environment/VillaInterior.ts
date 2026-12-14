import * as THREE from 'three';
import { VILLA_FURNITURE, VILLA_LOWER_Y, VILLA_STAIRS, VILLA_UPPER_ROOM, VILLA_UPPER_Y, villaPlan, type Villa, type VillaSeat } from '../../config/villaDistrict';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

const themes: Record<VillaSeat, {
  wood: string; fabric: string; rug: string; sheet: string; trim: string; floor: string;
}> = {
  1: { wood: '#85543d', fabric: '#b46d50', rug: '#b49574', sheet: '#e8c4a7', trim: '#d1aa69', floor: '#aa7954' },
  2: { wood: '#668067', fabric: '#537f6d', rug: '#a6ad86', sheet: '#cedac2', trim: '#dec28b', floor: '#a3a483' },
  3: { wood: '#454e69', fabric: '#5575a0', rug: '#879ac1', sheet: '#c8d9ee', trim: '#78bac8', floor: '#8793a4' },
  4: { wood: '#664d3b', fabric: '#b78b52', rug: '#d2af72', sheet: '#e7dabc', trim: '#d3a967', floor: '#927253' },
  5: { wood: '#7f724f', fabric: '#777b4b', rug: '#b3aa79', sheet: '#e0d3a5', trim: '#d8ad61', floor: '#9d8969' },
  6: { wood: '#664f70', fabric: '#8e729d', rug: '#aa8eab', sheet: '#d4c3df', trim: '#cfb2d6', floor: '#a99aac' },
  7: { wood: '#875a57', fabric: '#a76e77', rug: '#c99593', sheet: '#edc7bd', trim: '#d9ae87', floor: '#b28a7b' },
};

const charcoal = '#35363b';
const cream = '#e4d8bf';
const brushed = '#a7a19d';

function rounded(radius: number, height: number, at: Point3, tint: string, angle = 0): ColoredPart {
  return { geometry: new THREE.CylinderGeometry(radius, radius, height, 12), at, color: tint, rotation: [angle, 0, 0] };
}

function plant(parts: ColoredPart[], at: Point3, size: number, pot: string) {
  const [x, y, z] = at;
  parts.push({ geometry: new THREE.CylinderGeometry(size * 0.62, size * 0.49, size * 0.93, 10),
    at: [x, y + size * 0.47, z], color: pot });
  for (let i = 0; i < 4; i += 1) {
    const a = i * Math.PI / 2 + 0.45;
    parts.push({ geometry: new THREE.IcosahedronGeometry(size * 0.55, 1),
      at: [x + Math.sin(a) * size * 0.43, y + size * (1.31 + i * 0.20), z + Math.cos(a) * size * 0.41],
      scale: [0.72, 1.3, 0.8], color: ['#6b8659', '#759b61', '#4c795c', '#9ba971'][i] });
  }
}

function stairs(parts: ColoredPart[], stairX: number, wood: string, rail: string) {
  const { top, bottom, half, steps } = VILLA_STAIRS;
  const rise = VILLA_UPPER_Y - VILLA_LOWER_Y;
  const depth = (bottom - top) / steps;
  for (let i = 0; i < steps; i += 1) {
    const y = VILLA_LOWER_Y + (i + 1) * rise / steps;
    const z = bottom - (i + .5) * depth;
    parts.push(box([half * 2, 0.19, depth + 0.024], [stairX, y - 0.095, z], wood));
    parts.push(box([half * 2 + 0.015, 0.034, 0.019], [stairX, y - 0.019, z + depth / 2 + 0.012], rail));
  }
  const slope = Math.atan2(rise, bottom - top);
  for (const side of [-1, 1]) {
    const x = stairX + side * (half - 0.02);
    parts.push({
      ...box([0.092, 0.15, Math.hypot(rise, bottom - top)], [x, VILLA_LOWER_Y + rise / 2 - 0.13, (top + bottom) / 2], wood),
      rotation: [slope, 0, 0],
    });
    parts.push({
      ...box([0.059, 0.055, Math.hypot(rise, bottom - top)], [x, VILLA_LOWER_Y + rise / 2 + 0.82, (top + bottom) / 2], wood),
      rotation: [slope, 0, 0],
    });
    for (let i = 0; i <= steps; i += 2) {
      const y = VILLA_LOWER_Y + i * rise / steps;
      const z = bottom - i * depth;
      parts.push(box([0.038, 0.82, 0.045], [x, y + 0.41, z], rail));
    }
    // Guard the upper landing on both sides of the stair opening.
    const rimX = stairX + side * (half + 0.065);
    parts.push(box([0.055, 0.057, bottom - top], [rimX, VILLA_UPPER_Y + 0.82, (top + bottom) / 2], wood));
    for (let i = 1; i <= 6; i += 1) {
      parts.push(box([0.038, 0.82, 0.038], [rimX, VILLA_UPPER_Y + 0.41, top + i * (bottom - top) / 6], rail));
    }
  }
  parts.push(box([half * 2 + 0.18, 0.053, 0.07], [stairX, VILLA_UPPER_Y + 0.82, bottom + 0.04], wood));
  for (const x of [-0.4, 0, 0.4]) parts.push(box([0.04, 0.82, 0.037], [stairX + x, VILLA_UPPER_Y + 0.41, bottom + 0.04], rail));
}

function displayPieces(parts: ColoredPart[], light: ColoredPart[], seat: VillaSeat, y: number, wood: string, trim: string) {
  const z = -2.45;
  switch (seat) {
    case 1:
      // Reading nook with a compact library and books left on the shelf.
      for (const height of [-0.03, .27, .56]) {
        parts.push(box([1.08, 0.045, 0.32], [0, y + height, z], wood));
        for (let i = 0; i < 7; i += 1) {
          const h = .14 + i % 3 * .029;
          parts.push(box([.085, h, .15], [-.4 + .12 * i, y + height + .023 + h / 2, z + .03], [trim, cream, '#815140'][i % 3]));
        }
      }
      break;
    case 2:
      for (let i = 0; i < 4; i += 1) plant(parts, [-.45 + i * .3, y, z + .04], .085 + i % 2 * .04, i % 2 ? cream : wood);
      parts.push(box([1.12, .05, .15], [0, y + .49, z - .08], wood));
      plant(parts, [-.34, y + .52, z - .08], .12, '#b47a54');
      break;
    case 3:
      for (const x of [-.27, .27]) {
        parts.push(box([.48, .3, .065], [x, y + .24, z], charcoal), box([.055, .15, .07], [x, y + .091, z], brushed));
        light.push(box([.43, .245, .012], [x, y + .24, z + .038], x < 0 ? '#6679ce' : '#397984'));
      }
      parts.push(box([.36, .025, .115], [0, y + .02, z + .2], cream));
      break;
    case 4:
      parts.push(box([.52, .08, .29], [0, y + .04, z], charcoal),
        rounded(.111, .017, [-.07, y + .087, z], '#18191e'),
        rounded(.023, .021, [-.07, y + .101, z], trim));
      for (const x of [-.45, .45]) {
        parts.push(box([.24, .43, .18], [x, y + .215, z], wood),
          rounded(.081, .023, [x, y + .18, z + .098], charcoal, Math.PI / 2),
          rounded(.04, .021, [x, y + .293, z + .098], charcoal, Math.PI / 2));
      }
      break;
    case 5:
      parts.push(box([.48, .37, .29], [-.21, y + .185, z], charcoal), box([.4, .07, .044], [-.21, y + .22, z + .16], brushed));
      for (const x of [.13, .29, .45]) parts.push(rounded(.053, .078, [x, y + .039, z + .045], cream));
      light.push(box([.04, .016, .01], [-.21, y + .285, z + .153], '#f0bf62'));
      break;
    case 6:
      parts.push(box([.29, .52, .037], [-.12, y + .26, z], wood),
        box([.35, .38, .035], [-.12, y + .27, z + .05], cream),
        box([.24, .095, .014], [-.12, y + .16, z + .075], '#b384b9'),
        box([.13, .13, .016], [-.07, y + .24, z + .078], '#a17ca2'));
      for (let i = 0; i < 4; i += 1) parts.push(rounded(.037, .095, [.13 + i * .105, y + .048, z + .12], ['#c99ea5', '#c5a46f', '#9a8eb7', '#7d9f9d'][i]));
      break;
    case 7:
      for (let i = 0; i < 3; i += 1) {
        const x = -.38 + .37 * i;
        parts.push({ geometry: new THREE.SphereGeometry(.105, 11, 8), at: [x, y + .13 + .018 * i, z], scale: [1, 1.15 + i * .22, .85],
          color: [cream, trim, '#ad776e'][i] });
        parts.push(rounded(.05, .11, [x, y + .28 + .041 * i, z], [cream, trim, '#ad776e'][i]));
      }
      plant(parts, [.43, y, z + .06], .11, '#a45d63');
      break;
  }
}

export function buildVillaInterior(villa: Villa) {
  const { wood, fabric, rug, sheet, trim, floor } = themes[villa.seat];
  const { side, stairX, upperX } = villaPlan(villa);
  const y = VILLA_LOWER_Y;
  const up = VILLA_UPPER_Y;
  const parts: ColoredPart[] = [];
  const light: ColoredPart[] = [];
  const block = (w: number, h: number, d: number, x: number, at: number, z: number, color: string) =>
    parts.push(box([w, h, d], [x * side, at, z], color));

  block(6.68, .009, 5.61, 0, y + .005, 0, floor);
  for (let i = 0; i < 15; i += 1) block(.010, .003, 5.58, -3.16 + .45 * i, y + .011, 0, wood);
  const left = stairX - VILLA_STAIRS.half;
  const right = stairX + VILLA_STAIRS.half;
  const minX = upperX - VILLA_UPPER_ROOM.halfX + .10;
  const maxX = upperX + VILLA_UPPER_ROOM.halfX - .10;
  const minZ = VILLA_UPPER_ROOM.z - VILLA_UPPER_ROOM.halfZ + .10;
  const maxZ = VILLA_UPPER_ROOM.z + VILLA_UPPER_ROOM.halfZ - .10;
  const finish = (x0: number, x1: number, z0: number, z1: number) =>
    parts.push(box([x1 - x0, .011, z1 - z0], [(x1 + x0) / 2, up + .005, (z1 + z0) / 2], floor));
  finish(minX, left, minZ, maxZ);
  finish(right, maxX, minZ, maxZ);
  finish(left, right, minZ, VILLA_STAIRS.top);
  finish(left, right, VILLA_STAIRS.bottom, maxZ);
  stairs(parts, stairX, wood, charcoal);

  const { sofa, coffee, dining, kitchen, studio } = VILLA_FURNITURE[1];
  block(2.05, .018, 2.45, 1.76, y + .021, .42, rug);
  block(1.8, .019, .027, 1.76, y + .029, -.66, trim);
  block(1.8, .019, .027, 1.76, y + .029, 1.52, trim);
  block(.72, .31, 1.99, sofa[0], y + .21, sofa[1], fabric);
  block(.19, .67, 1.99, sofa[0] + .25, y + .387, sofa[1], fabric);
  for (const edge of [-1, 1]) {
    block(.66, .44, .16, sofa[0] - .012, y + .30, sofa[1] + edge * .91, fabric);
    block(.28, .15, .27, sofa[0] + .135, y + .49, sofa[1] + edge * .62, edge < 0 ? sheet : trim);
  }
  block(.51, .06, .96, coffee[0], y + .40, coffee[1], wood);
  for (const x of [-.16, .16]) for (const z of [-.32, .32]) block(.064, .39, .064, coffee[0] + x, y + .198, coffee[1] + z, charcoal);
  block(.23, .025, .16, coffee[0] + .07, y + .44, coffee[1] + .05, cream);
  parts.push(rounded(.064, .09, [coffee[0] * side, y + .469, coffee[1] - .22], trim));

  block(1.08, .075, .71, dining[0], y + .71, dining[1], wood);
  block(.15, .66, .29, dining[0], y + .34, dining[1], charcoal);
  for (const edge of [-1, 1]) {
    block(.39, .088, .4, dining[0] + edge * .73, y + .42, dining[1], fabric);
    block(.067, .37, .40, dining[0] + edge * .90, y + .63, dining[1], wood);
    for (const dz of [-.13, .13]) block(.056, .38, .058, dining[0] + edge * .73, y + .19, dining[1] + dz, wood);
  }

  block(2.22, .84, .60, kitchen[0], y + .42, kitchen[1], wood);
  block(2.26, .059, .63, kitchen[0], y + .852, kitchen[1], cream);
  block(2.23, .47, .31, kitchen[0], y + 1.72, kitchen[1] - .17, sheet);
  for (let i = -2; i <= 2; i += 1) {
    block(.12, .029, .03, kitchen[0] + .416 * i, y + .65, kitchen[1] + .31, trim);
    block(.09, .029, .03, kitchen[0] + .418 * i, y + 1.6, kitchen[1] + .004, charcoal);
  }
  block(.48, .027, .37, kitchen[0] - .5, y + .896, kitchen[1], brushed);
  block(.35, .026, .26, kitchen[0] - .5, y + .912, kitchen[1], charcoal);
  block(.31, .012, .19, kitchen[0] - .5, y + .928, kitchen[1], '#617777');
  block(.057, .23, .06, kitchen[0] - .5, y + 1, kitchen[1] - .20, brushed);
  block(.50, .019, .39, kitchen[0] + .51, y + .892, kitchen[1], charcoal);
  for (const dx of [-.1, .1]) for (const dz of [-.093, .093]) parts.push(rounded(.066, .013, [(kitchen[0] + .51 + dx) * side, y + .91, kitchen[1] + dz], '#55535a'));

  block(1.30, .72, .58, studio[0], y + .36, studio[1], wood);
  block(1.37, .065, .635, studio[0], y + .749, studio[1], cream);
  displayPieces(parts, light, villa.seat, y + .785, wood, trim);

  const { bed, chest, desk } = VILLA_FURNITURE[2];
  block(1.94, .015, 2.22, bed[0], up + .014, bed[1] + .045, rug);
  block(1.53, .31, 1.80, bed[0], up + .16, bed[1], wood);
  block(1.45, .22, 1.73, bed[0], up + .42, bed[1], cream);
  block(1.46, .105, 1.19, bed[0], up + .564, bed[1] + .24, sheet);
  block(1.48, .038, .13, bed[0], up + .633, bed[1] + .70, fabric);
  block(1.59, .83, .13, bed[0], up + .42, bed[1] - .87, wood);
  for (const x of [-.36, .36]) block(.53, .12, .29, bed[0] + x, up + .594, bed[1] - .53, '#ebdfd4');
  block(.19, .043, .23, bed[0], up + .62, bed[1] + .11, trim);
  block(.63, .83, .96, chest[0], up + .416, chest[1], wood);
  for (let i = 0; i < 3; i += 1) {
    block(.037, .204, .87, chest[0] - .33, up + .18 + .23 * i, chest[1], sheet);
    block(.039, .029, .20, chest[0] - .36, up + .18 + .23 * i, chest[1], trim);
  }
  plant(parts, [chest[0] * side, up + .84, chest[1] - .23], .145, cream);
  block(1.20, .09, .62, desk[0], up + .73, desk[1], wood);
  for (const edge of [-1, 1]) block(.073, .70, .48, desk[0] + .48 * edge, up + .35, desk[1], wood);
  block(.43, .041, .29, desk[0] + .23, up + .797, desk[1], sheet);
  block(.25, .57, .045, desk[0] - .32, up + 1.04, desk[1] + .28, trim);
  block(.2, .51, .016, desk[0] - .32, up + 1.04, desk[1] + .254, '#90acac');

  for (const height of [y + 2.43, up + 2.16]) {
    parts.push(rounded(.24, .096, [0.38 * side, height, .02], charcoal));
    light.push(rounded(.196, .023, [0.38 * side, height - .049, .02], '#ffdfaa'));
  }
  return { furniture: mergeColoredParts(parts), light: mergeColoredParts(light) };
}
