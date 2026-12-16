import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MEADOW_WIND_DIRECTION, type EnvironmentPresetConfig } from '../../config/environments';
import type { GraphicsQuality } from '../../types';
import { createSoftDiscTexture } from '../../utils/softDiscTexture';
import { WeatherParticles } from './WeatherParticles';

interface SkyAndAtmosphereProps {
  preset: EnvironmentPresetConfig;
  quality: GraphicsQuality;
  reducedMotion: boolean;
}

export function SkyAndAtmosphere({
  preset,
  quality,
  reducedMotion,
}: SkyAndAtmosphereProps) {
  const cloudsGroupRef = useRef<THREE.Group>(null);
  const firefliesRef = useRef<THREE.Points>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);
  const glowTexture = useMemo(() => createSoftDiscTexture(64, 2.4), []);
  useEffect(() => () => glowTexture.dispose(), [glowTexture]);
  const isSun = preset.celestialType === 'sun';
  const haloSize = isSun ? 15 : 10;

  // Gradient sky dome shader uniforms
  const skyUniforms = useMemo(
    () => ({
      topColor: { value: new THREE.Color(preset.skyTopColor) },
      bottomColor: { value: new THREE.Color(preset.skyHorizonColor) },
    }),
    []
  );
  const skyTargets = useMemo(
    () => ({ top: new THREE.Color(preset.skyTopColor), horizon: new THREE.Color(preset.skyHorizonColor) }),
    [preset.skyTopColor, preset.skyHorizonColor],
  );

  // Starfield coordinates on upper hemisphere
  const starPositions = useMemo(() => {
    const count = quality === 'low' ? 420 : 900;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const goldenAngle = i * 2.3999632;
      const y = 0.08 + ((i + 0.5) / count) * 0.92;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const dist = 88;
      arr[i * 3] = dist * r * Math.cos(goldenAngle);
      arr[i * 3 + 1] = dist * y;
      arr[i * 3 + 2] = dist * r * Math.sin(goldenAngle);
    }
    return arr;
  }, [quality]);

  // Fireflies floating across the meadow & pine trees
  const maxFireflies = 60;
  const fireflyData = useMemo(() => {
    const positions = new Float32Array(maxFireflies * 3);
    const seeds = Array.from({ length: maxFireflies }, (_, i) => ({
      baseX: Math.sin(i * 1.9) * (4.2 + (i % 9) * 1.9),
      baseY: 0.65 + (i % 5) * 0.55,
      baseZ: Math.cos(i * 2.3) * (4.2 + (i % 8) * 2.1) + 1.5,
      speed: 0.35 + (i % 7) * 0.1,
      phase: i * 1.37,
    }));
    seeds.forEach((s, i) => {
      positions[i * 3] = s.baseX;
      positions[i * 3 + 1] = s.baseY;
      positions[i * 3 + 2] = s.baseZ;
    });
    return { positions, seeds };
  }, []);

  // Soft stylized drifting clouds
  const clouds = useMemo(
    () => [
      { pos: [-18, 15.5, -28] as [number, number, number], scale: 1.3 },
      { pos: [9, 17, -33] as [number, number, number], scale: 1.5 },
      { pos: [24, 14.5, -24] as [number, number, number], scale: 1.1 },
      { pos: [-6, 18.5, -38] as [number, number, number], scale: 1.4 },
      { pos: [-35, 14, 1] as [number, number, number], scale: 1.6 },
      { pos: [32, 18, 15] as [number, number, number], scale: 1.5 },
      { pos: [-16, 17, 31] as [number, number, number], scale: 1.3 },
      { pos: [11, 15, 32] as [number, number, number], scale: 1.6 },
    ],
    []
  );

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    // Smoothly transition sky dome colors when user switches environment preset
    const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 5);
    skyUniforms.topColor.value.lerp(skyTargets.top, blend);
    skyUniforms.bottomColor.value.lerp(skyTargets.horizon, blend);

    if (starsMatRef.current) {
      const twinkle = reducedMotion ? 0 : Math.sin(t * 1.7) * 0.07;
      starsMatRef.current.opacity = preset.starsOpacity * (1 + twinkle);
    }

    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.children.forEach((cloud, i) => {
        const drift = reducedMotion ? 0 : THREE.MathUtils.euclideanModulo(t * (0.21 + preset.wind * 0.36) + i * 19, 156) - 64;
        cloud.position.x = clouds[i].pos[0] + drift * MEADOW_WIND_DIRECTION[0];
        cloud.position.z = clouds[i].pos[2] + drift * MEADOW_WIND_DIRECTION[1];
      });
    }

    // Floating fireflies
    firefliesRef.current?.geometry.setDrawRange(0, preset.firefliesCount);
    if (firefliesRef.current && !reducedMotion) {
      const attr = firefliesRef.current.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < preset.firefliesCount; i += 1) {
        const s = fireflyData.seeds[i];
        arr[i * 3] = s.baseX + Math.sin(t * s.speed + s.phase) * 1.15;
        arr[i * 3 + 1] = s.baseY + Math.sin(t * s.speed * 1.4 + s.phase) * 0.45;
        arr[i * 3 + 2] = s.baseZ + Math.cos(t * s.speed * 0.9 + s.phase) * 1.15;
      }
      attr.needsUpdate = true;
    }

  });

  return (
    <group>
      {/* Smooth Procedural Sky Dome */}
      <mesh scale={[115, 115, 115]}>
        <sphereGeometry args={[1, 24, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying vec3 vWorldPosition;
            void main() {
              vec4 worldPosition = modelMatrix * vec4(position, 1.0);
              vWorldPosition = worldPosition.xyz;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            uniform vec3 topColor;
            uniform vec3 bottomColor;
            varying vec3 vWorldPosition;
            void main() {
              float h = normalize(vWorldPosition + vec3(0.0, 12.0, 0.0)).y;
              float mixVal = pow(max(h, 0.0), 0.62);
              gl_FragColor = vec4(mix(bottomColor, topColor, mixVal), 1.0);
              #include <colorspace_fragment>
            }
          `}
        />
      </mesh>

      {/* Starry Night Sky */}
      <points name="Stars" visible={preset.starsOpacity > 0} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[starPositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={starsMatRef}
          color="#F3E5C8"
          size={0.28}
          transparent
          opacity={preset.starsOpacity}
          fog={false}
          depthWrite={false}
        />
      </points>

      <group name={isSun ? 'Sun' : 'Moon'} position={preset.celestialPosition}>
        <mesh>
          <sphereGeometry
            args={[isSun ? 2.15 : 1.75, 24, 18]}
          />
          <meshBasicMaterial color={preset.celestialColor} transparent opacity={preset.celestialOpacity} depthWrite={false} fog={false} />
        </mesh>
        {/* Soft Atmospheric Halo */}
        <sprite scale={[haloSize, haloSize, 1]}>
          <spriteMaterial
            map={glowTexture}
            color={preset.celestialColor}
            transparent
            opacity={0.5 * preset.celestialOpacity}
            fog={false}
            depthWrite={false}
          />
        </sprite>
      </group>

      {/* Slowly Moving Stylized Clouds */}
      <group ref={cloudsGroupRef}>
        {clouds.map((cloud, idx) => (
          <group key={idx} position={cloud.pos} scale={cloud.scale * (preset.weather === 'storm' ? 1.65 : 1)}>
            <mesh position={[0, 0, 0]}>
              <dodecahedronGeometry args={[2.1, 1]} />
              <meshBasicMaterial
                color={preset.cloudsColor}
                transparent
                opacity={preset.cloudCover}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[1.9, -0.35, 0.3]}>
              <dodecahedronGeometry args={[1.55, 1]} />
              <meshBasicMaterial
                color={preset.cloudsColor}
                transparent
                opacity={preset.cloudCover * 0.84}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[-1.8, -0.4, -0.2]}>
              <dodecahedronGeometry args={[1.45, 1]} />
              <meshBasicMaterial
                color={preset.cloudsColor}
                transparent
                opacity={preset.cloudCover * 0.84}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Fireflies */}
      {preset.firefliesCount > 0 && (
        <points ref={firefliesRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={maxFireflies}
              array={fireflyData.positions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#F9D976"
            map={glowTexture}
            size={0.18}
            transparent
            opacity={0.88}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}

      <WeatherParticles preset={preset} quality={quality} reducedMotion={reducedMotion} />

      {preset.mistOpacity > 0.1 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.28, 1]}>
          <ringGeometry args={[3.9, 26, 32]} />
          <meshBasicMaterial
            color={preset.fogColor}
            transparent
            opacity={preset.mistOpacity * 0.45}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
