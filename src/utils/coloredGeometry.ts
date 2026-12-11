import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Point3 = [number, number, number];

export interface ColoredPart {
  geometry: THREE.BufferGeometry;
  color: string;
  at: Point3;
  scale?: Point3;
  rotation?: Point3;
}

// Merge the pieces of a rigid part so their different colors need only one draw call.
export function mergeColoredParts(parts: ColoredPart[]) {
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const pieces = parts.map(({ geometry, at, scale, rotation, color: tint }) => {
    transform.position.set(...at);
    transform.scale.set(...(scale ?? [1, 1, 1]));
    transform.rotation.set(...(rotation ?? [0, 0, 0]));
    transform.updateMatrix();
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    if (piece !== geometry) geometry.dispose();
    piece.applyMatrix4(transform.matrix);
    const colors = new Float32Array(piece.attributes.position.count * 3);
    color.set(tint);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return piece;
  });
  const result = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  if (!result) throw new Error('Could not merge scenery geometry');
  return result;
}
