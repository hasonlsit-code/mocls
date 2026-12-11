import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { EnvironmentPresetConfig } from '../../config/environments';
import type { GraphicsQuality } from '../../types';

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
  const rainRef = useRef<THREE.Points>(null);
  const starsMatRef = useRef<THREE.PointsMaterial>(null);

  // Gradient sky dome shader uniforms
  const skyUniforms = useMemo(
    () => ({
      topColor: { value: new THREE.Color(preset.skyTopColor) },
      bottomColor: { value: new THREE.Color(preset.skyHorizonColor) },
    }),
    []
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

  // Rain streaks for 'rainy_night'
  const maxRain = 420;
  const rainPositions = useMemo(() => {
    const arr = new Float32Array(maxRain * 3);
    for (let i = 0; i < maxRain; i += 1) {
      arr[i * 3] = (Math.random() - 0.5) * 34;
      arr[i * 3 + 1] = Math.random() * 18;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    return arr;
  }, []);

  // Soft stylized drifting clouds
  const clouds = useMemo(
    () => [
      { pos: [-18, 15.5, -28] as [number, number, number], scale: 1.3 },
      { pos: [9, 17, -33] as [number, number, number], scale: 1.5 },
      { pos: [24, 14.5, -24] as [number, number, number], scale: 1.1 },
      { pos: [-6, 18.5, -38] as [number, number, number], scale: 1.4 },
    ],
    []
  );

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    // Smoothly transition sky dome colors when user switches environment preset
    skyUniforms.topColor.value.lerp(new THREE.Color(preset.skyTopColor), 0.06);
    skyUniforms.bottomColor.value.lerp(new THREE.Color(preset.skyHorizonColor), 0.06);

    if (starsMatRef.current) {
      const twinkle = reducedMotion ? 0 : Math.sin(t * 1.7) * 0.07;
      starsMatRef.current.opacity = Math.max(0, preset.starsOpacity + twinkle);
    }

    // Slowly moving clouds
    if (cloudsGroupRef.current && !reducedMotion) {
      cloudsGroupRef.current.position.x = Math.sin(t * 0.035) * 4.5;
    }

    // Floating fireflies
    if (firefliesRef.current && !reducedMotion) {
      const attr = firefliesRef.current.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const activeCount = preset.firefliesCount;

      for (let i = 0; i < maxFireflies; i += 1) {
        if (i >= activeCount) {
          arr[i * 3 + 1] = -20; // hide excess fireflies underground
          continue;
        }
        const s = fireflyData.seeds[i];
        arr[i * 3] = s.baseX + Math.sin(t * s.speed + s.phase) * 1.15;
        arr[i * 3 + 1] = s.baseY + Math.sin(t * s.speed * 1.4 + s.phase) * 0.45;
        arr[i * 3 + 2] = s.baseZ + Math.cos(t * s.speed * 0.9 + s.phase) * 1.15;
      }
      attr.needsUpdate = true;
    }

    // Falling rain droplets in 'rainy_night'
    if (rainRef.current && preset.rainCount > 0 && !reducedMotion) {
      const attr = rainRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < maxRain; i += 1) {
        arr[i * 3 + 1] -= delta * 17.5;
        arr[i * 3] -= delta * 1.4;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 17 + Math.random() * 2;
          arr[i * 3] = (Math.random() - 0.5) * 34;
        }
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
            }
          `}
        />
      </mesh>

      {/* Starry Night Sky */}
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={starPositions.length / 3}
            array={starPositions}
            itemSize={3}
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

      {/* Glowing Moon or Sunset Sun */}
      <group position={preset.celestialPosition}>
        <mesh>
          <sphereGeometry
            args={[preset.celestialType === 'sunset_sun' ? 2.5 : 1.75, 24, 18]}
          />
          <meshBasicMaterial color={preset.celestialColor} fog={false} />
        </mesh>
        {/* Soft Atmospheric Halo */}
        <mesh>
          <sphereGeometry
            args={[preset.celestialType === 'sunset_sun' ? 4.4 : 3.1, 24, 18]}
          />
          <meshBasicMaterial
            color={preset.celestialColor}
            transparent
            opacity={0.16}
            fog={false}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Slowly Moving Stylized Clouds */}
      <group ref={cloudsGroupRef}>
        {clouds.map((cloud, idx) => (
          <group key={idx} position={cloud.pos} scale={cloud.scale}>
            <mesh position={[0, 0, 0]}>
              <dodecahedronGeometry args={[2.1, 1]} />
              <meshStandardMaterial
                color={preset.celestialType === 'sunset_sun' ? '#d49477' : '#32485c'}
                transparent
                opacity={0.34}
                roughness={1}
                flatShading
                depthWrite={false}
              />
            </mesh>
            <mesh position={[1.9, -0.35, 0.3]}>
              <dodecahedronGeometry args={[1.55, 1]} />
              <meshStandardMaterial
                color={preset.celestialType === 'sunset_sun' ? '#c88369' : '#2c4052'}
                transparent
                opacity={0.3}
                roughness={1}
                flatShading
                depthWrite={false}
              />
            </mesh>
            <mesh position={[-1.8, -0.4, -0.2]}>
              <dodecahedronGeometry args={[1.45, 1]} />
              <meshStandardMaterial
                color={preset.celestialType === 'sunset_sun' ? '#c88369' : '#2c4052'}
                transparent
                opacity={0.3}
                roughness={1}
                flatShading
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
            size={0.14}
            transparent
            opacity={0.88}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}

      {/* Rain Particles ('Đêm mưa') */}
      {preset.rainCount > 0 && (
        <points ref={rainRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={maxRain}
              array={rainPositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#aec6de"
            size={0.08}
            transparent
            opacity={0.52}
            depthWrite={false}
          />
        </points>
      )}

      {/* Low Ground Mist Layer ('Sương sớm' / 'Đêm mưa') */}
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
