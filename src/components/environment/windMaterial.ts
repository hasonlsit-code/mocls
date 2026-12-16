import * as THREE from 'three';
import { MEADOW_WIND_DIRECTION } from '../../config/environments';

/** Shared wind clock: Landscape advances it every frame and every swaying material reads it on the GPU. */
export const windUniforms = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 1 },
  uWindDir: { value: new THREE.Vector2(...MEADOW_WIND_DIRECTION) },
};

interface WindOptions {
  /** How far tips travel in a steady breeze, in metres. */
  amplitude: number;
  /** Local height (before instance scale) that counts as the tip. */
  height: number;
  /** Local height added before weighting, for crowns placed above their trunk. */
  base?: number;
  /** Leaf flutter on top of the sway, in metres. */
  flutter?: number;
  speed?: number;
}

/**
 * Bends vertices in world space by height so grass blades, crowns and shrubs sway with gusts.
 * Works for plain and instanced meshes; the shadow pass keeps the resting shape.
 */
export function applyWind<T extends THREE.Material>(material: T, options: WindOptions): T {
  const { amplitude, height, base = 0, flutter = 0, speed = 1 } = options;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uWindTime;
uniform float uWindStrength;
uniform vec2 uWindDir;`)
      .replace('#include <project_vertex>', `
vec4 windWorld = vec4(transformed, 1.0);
vec4 windAnchor = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  windWorld = instanceMatrix * windWorld;
  windAnchor = instanceMatrix * windAnchor;
#endif
windWorld = modelMatrix * windWorld;
windAnchor = modelMatrix * windAnchor;
float windWeight = clamp((transformed.y + ${base.toFixed(3)}) / ${height.toFixed(3)}, 0.0, 1.0);
windWeight *= windWeight;
float windPhase = uWindTime * ${speed.toFixed(3)} - dot(windAnchor.xz, uWindDir) * 0.34;
float windGust = 0.55 + 0.45 * sin(uWindTime * 0.33 + windAnchor.x * 0.045 + windAnchor.z * 0.03);
float windSway = (sin(windPhase) * 0.65 + sin(windPhase * 2.37 + 1.3) * 0.25 + 0.35) * windGust;
vec2 windBend = uWindDir * windSway * uWindStrength * ${amplitude.toFixed(3)} * windWeight;
float windFlutter = sin(uWindTime * 6.3 + windWorld.x * 3.7 + windWorld.y * 2.9 + windWorld.z * 3.1) * ${flutter.toFixed(3)} * uWindStrength * windWeight;
windWorld.xz += windBend + vec2(windFlutter, -windFlutter * 0.7);
windWorld.y -= dot(windBend, windBend) * 0.35 / max(${amplitude.toFixed(3)}, 0.001);
vec4 mvPosition = viewMatrix * windWorld;
gl_Position = projectionMatrix * mvPosition;`);
  };
  material.customProgramCacheKey = () => `wind-${amplitude}-${height}-${base}-${flutter}-${speed}`;
  return material;
}
