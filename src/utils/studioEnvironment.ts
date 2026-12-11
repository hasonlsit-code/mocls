import { useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const cache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

/** A soft studio reflection map, built once per renderer, for glossy paint, chrome and glass. */
export function useStudioEnvironment() {
  const gl = useThree((state) => state.gl);
  return useMemo(() => {
    const existing = cache.get(gl);
    if (existing) return existing;
    const generator = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = generator.fromScene(room, 0.04).texture;
    room.dispose();
    generator.dispose();
    cache.set(gl, texture);
    return texture;
  }, [gl]);
}
