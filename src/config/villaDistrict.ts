export const VILLA_DISTRICT = { minX: -32, maxX: 14, minZ: -42, maxZ: -14.9 } as const;
export const VILLA_AVENUE_Z = -28;
export const VILLA_LOT = { halfX: 4.75, halfZ: 5.55, height: 0.44 } as const;
export const VILLA_HOUSE = { halfX: 3.45, halfZ: 2.9, height: 6.35 } as const;

export const VILLAS = [
  { seat: 1, x: -25.5, z: -35.7, facing: 1, color: '#c98a68', accent: '#8e4c3d', roof: 'gable' },
  { seat: 2, x: -14.5, z: -35.7, facing: 1, color: '#78a195', accent: '#326d66', roof: 'flat' },
  { seat: 3, x: -3.5, z: -35.7, facing: 1, color: '#9baecf', accent: '#4e6994', roof: 'gable' },
  { seat: 4, x: 7.5, z: -35.7, facing: 1, color: '#d8bc6e', accent: '#946839', roof: 'flat' },
  { seat: 5, x: 2, z: -20.35, facing: -1, color: '#a6a077', accent: '#666847', roof: 'gable' },
  { seat: 6, x: -9, z: -20.35, facing: -1, color: '#b69bbd', accent: '#745984', roof: 'flat' },
  { seat: 7, x: -20, z: -20.35, facing: -1, color: '#d6a5a3', accent: '#955b64', roof: 'gable' },
] as const;

export function inVillaDistrict(x: number, z: number) {
  return x >= VILLA_DISTRICT.minX && x <= VILLA_DISTRICT.maxX && z >= VILLA_DISTRICT.minZ && z <= VILLA_DISTRICT.maxZ;
}

export function villaPlotDistance(x: number, z: number) {
  if (x < VILLA_DISTRICT.minX - 3 || x > VILLA_DISTRICT.maxX + 3 || z < VILLA_DISTRICT.minZ - 3 || z > VILLA_DISTRICT.maxZ + 3) return Infinity;
  let nearest = Infinity;
  for (const villa of VILLAS) {
    nearest = Math.min(nearest, Math.max(Math.abs(x - villa.x) - VILLA_LOT.halfX, Math.abs(z - villa.z) - VILLA_LOT.halfZ));
  }
  return nearest;
}

export function hitsVilla(x: number, z: number, y = 0) {
  if (!inVillaDistrict(x, z) || y > VILLA_LOT.height + VILLA_HOUSE.height) return false;
  return VILLAS.some((villa) =>
    Math.abs(x - villa.x) < VILLA_HOUSE.halfX + 0.13 && Math.abs(z - villa.z) < VILLA_HOUSE.halfZ + 0.13);
}
