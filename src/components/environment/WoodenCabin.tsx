import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { APP_BRAND } from '../../config/constants';
import type { GraphicsQuality } from '../../types';

interface WoodenCabinProps {
  quality: GraphicsQuality;
  reducedMotion: boolean;
}

/**
 * Renders a crisp high-DPI canvas texture for the wooden signboard
 * displaying "Bình Nguyên Bán Muối" with full Vietnamese diacritics.
 */
function createWoodenSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich warm carved wood background
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#5a3e2b');
    grad.addColorStop(0.5, '#6b4b35');
    grad.addColorStop(1, '#4c3322');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(32, 18, 10, 0.24)';
    ctx.lineWidth = 2;
    for (let y = 16; y < canvas.height; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(240, y + 6, 520, y - 6, canvas.width, y + 2);
      ctx.stroke();
    }

    // Inner warm ivory carved border
    ctx.strokeStyle = 'rgba(237, 226, 203, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    // Engraved Vietnamese title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 54px "Cormorant Garamond", Georgia, serif';

    // Subtle dark carved drop shadow
    ctx.fillStyle = 'rgba(22, 12, 6, 0.75)';
    ctx.fillText(text, canvas.width / 2 + 2, canvas.height / 2 + 3);

    // Warm ivory lettering
    ctx.fillStyle = '#EDE2CB';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function WoodenCabin({ quality, reducedMotion }: WoodenCabinProps) {
  const lanternLeftRef = useRef<THREE.Group>(null);
  const lanternRightRef = useRef<THREE.Group>(null);
  const chimneySmokeRef = useRef<THREE.InstancedMesh>(null);

  const signTexture = useMemo(() => createWoodenSignTexture(APP_BRAND.name), []);

  useEffect(() => {
    return () => {
      signTexture.dispose();
    };
  }, [signTexture]);

  const smokeCount = 8;
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!reducedMotion) {
      const swing = Math.sin(t * 1.4) * 0.045;
      if (lanternLeftRef.current) lanternLeftRef.current.rotation.z = swing;
      if (lanternRightRef.current) lanternRightRef.current.rotation.z = -swing * 0.9;
    }

    if (chimneySmokeRef.current) {
      for (let i = 0; i < smokeCount; i += 1) {
        const p = reducedMotion ? i / smokeCount : ((i / smokeCount) + t * 0.11) % 1;
        dummy.position.set(
          2.05 + p * 0.55 + Math.sin(t * 0.8 + i) * 0.12,
          5.05 + p * 2.4,
          -0.65 - p * 0.25
        );
        const s = (0.18 + p * 0.36) * (1 - p * 0.35);
        dummy.scale.setScalar(Math.max(0.02, s));
        dummy.rotation.set(i, t * 0.25, 0);
        dummy.updateMatrix();
        chimneySmokeRef.current.setMatrixAt(i, dummy.matrix);
      }
      chimneySmokeRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={[0, 0, -6.9]}>
      {/* Stone Foundation Plinth */}
      <mesh position={[0, 0.16, 0.35]} receiveShadow castShadow={quality === 'high'}>
        <boxGeometry args={[6.2, 0.32, 5.4]} />
        <meshStandardMaterial color="#585450" roughness={0.95} flatShading />
      </mesh>

      {/* Front Porch Wooden Deck & Steps */}
      <mesh position={[0, 0.34, 2.15]} receiveShadow castShadow={quality !== 'low'}>
        <boxGeometry args={[6.0, 0.14, 1.75]} />
        <meshStandardMaterial color="#7d5c41" roughness={0.88} flatShading />
      </mesh>
      <mesh position={[0, 0.21, 3.12]} receiveShadow>
        <boxGeometry args={[1.65, 0.14, 0.38]} />
        <meshStandardMaterial color="#6e5038" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0, 0.08, 3.42]} receiveShadow>
        <boxGeometry args={[1.85, 0.14, 0.42]} />
        <meshStandardMaterial color="#614631" roughness={0.9} flatShading />
      </mesh>

      {/* Main Wooden Cabin Body */}
      <mesh position={[0, 1.85, -0.35]} castShadow={quality !== 'low'} receiveShadow>
        <boxGeometry args={[5.6, 2.95, 3.65]} />
        <meshStandardMaterial color="#79593F" roughness={0.88} flatShading />
      </mesh>

      {/* Upper Gable Triangle Fill (rotated box tucked under pitched roof) */}
      <mesh position={[0, 3.45, -0.35]} rotation={[0, 0, Math.PI / 4]} castShadow={quality === 'high'}>
        <boxGeometry args={[2.35, 2.35, 3.58]} />
        <meshStandardMaterial color="#6d4f37" roughness={0.9} flatShading />
      </mesh>

      {/* Corner Timber Pillars */}
      {[-2.74, 2.74].map((x) =>
        [-2.12, 1.42].map((z) => (
          <mesh key={`${x}_${z}`} position={[x, 1.85, z]}>
            <boxGeometry args={[0.22, 3.0, 0.22]} />
            <meshStandardMaterial color="#4e3726" roughness={0.9} flatShading />
          </mesh>
        ))
      )}

      {/* Sloped Main Roof & Porch Overhang */}
      <mesh
        position={[-1.68, 3.92, 0.3]}
        rotation={[0, 0, 0.56]}
        castShadow={quality !== 'low'}
        receiveShadow
      >
        <boxGeometry args={[3.85, 0.22, 5.65]} />
        <meshStandardMaterial color="#383432" roughness={0.86} flatShading />
      </mesh>
      <mesh
        position={[1.68, 3.92, 0.3]}
        rotation={[0, 0, -0.56]}
        castShadow={quality !== 'low'}
        receiveShadow
      >
        <boxGeometry args={[3.85, 0.22, 5.65]} />
        <meshStandardMaterial color="#383432" roughness={0.86} flatShading />
      </mesh>
      {/* Roof Ridge Beam */}
      <mesh position={[0, 4.86, 0.3]}>
        <boxGeometry args={[0.32, 0.26, 5.75]} />
        <meshStandardMaterial color="#2a2625" roughness={0.9} flatShading />
      </mesh>

      {/* Porch Roof Support Posts & Railings */}
      {[-2.72, -0.95, 0.95, 2.72].map((px, idx) => (
        <mesh key={idx} position={[px, 1.68, 2.88]} castShadow={quality === 'high'}>
          <boxGeometry args={[0.16, 2.58, 0.16]} />
          <meshStandardMaterial color="#563d2b" roughness={0.88} flatShading />
        </mesh>
      ))}
      {/* Porch Top Crossbeam */}
      <mesh position={[0, 2.86, 2.88]}>
        <boxGeometry args={[5.8, 0.18, 0.2]} />
        <meshStandardMaterial color="#4e3726" roughness={0.88} flatShading />
      </mesh>

      {/* Left & Right Porch Railings */}
      {[-1.84, 1.84].map((rx, sideIdx) => (
        <group key={sideIdx} position={[rx, 0.78, 2.88]}>
          <mesh position={[0, 0.24, 0]}>
            <boxGeometry args={[1.66, 0.08, 0.1]} />
            <meshStandardMaterial color="#674934" roughness={0.88} flatShading />
          </mesh>
          {[-0.6, -0.3, 0, 0.3, 0.6].map((bx, bIdx) => (
            <mesh key={bIdx} position={[bx, -0.04, 0]}>
              <boxGeometry args={[0.06, 0.56, 0.06]} />
              <meshStandardMaterial color="#5b402d" roughness={0.9} flatShading />
            </mesh>
          ))}
        </group>
      ))}

      {/* Wooden Signboard: "Bình Nguyên Bán Muối" */}
      <group position={[0, 2.92, 3.02]}>
        {/* Backing Frame */}
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[2.46, 0.64, 0.08]} />
          <meshStandardMaterial color="#3f2b1d" roughness={0.88} flatShading />
        </mesh>
        {/* Front Engraved Plaque */}
        <mesh position={[0, 0, 0.015]}>
          <planeGeometry args={[2.34, 0.56]} />
          <meshStandardMaterial
            map={signTexture}
            roughness={0.72}
            emissive="#f6a34b"
            emissiveMap={signTexture}
            emissiveIntensity={0.2}
          />
        </mesh>
      </group>

      {/* Wooden Front Door */}
      <group position={[0, 1.42, 1.49]}>
        {/* Door Frame */}
        <mesh position={[0, 0.04, -0.01]}>
          <boxGeometry args={[1.18, 2.16, 0.12]} />
          <meshStandardMaterial color="#453021" roughness={0.9} flatShading />
        </mesh>
        {/* Door Leaf */}
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[0.98, 2.02, 0.08]} />
          <meshStandardMaterial color="#5c3e2a" roughness={0.85} flatShading />
        </mesh>
        {/* Warm Small Door Glass Pane */}
        <mesh position={[0, 0.52, 0.08]}>
          <boxGeometry args={[0.46, 0.38, 0.03]} />
          <meshStandardMaterial
            color="#ffd596"
            emissive="#ffae4d"
            emissiveIntensity={1.35}
            roughness={0.3}
          />
        </mesh>
        {/* Brass Doorknob */}
        <mesh position={[0.35, -0.05, 0.11]}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshStandardMaterial color="#e0aa5b" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>

      {/* Warm Illuminated Windows (Left & Right) */}
      {[-1.75, 1.75].map((wx, idx) => (
        <group key={idx} position={[wx, 1.76, 1.49]}>
          {/* Window Frame */}
          <mesh>
            <boxGeometry args={[1.22, 1.18, 0.12]} />
            <meshStandardMaterial color="#483222" roughness={0.9} flatShading />
          </mesh>
          {/* Glowing Window Glass */}
          <mesh position={[0, 0, 0.04]}>
            <boxGeometry args={[1.04, 1.0, 0.06]} />
            <meshStandardMaterial
              color="#ffe0a6"
              emissive="#f6a34b"
              emissiveIntensity={1.65}
              roughness={0.25}
            />
          </mesh>
          {/* Window Mullions (Crossbars) */}
          <mesh position={[0, 0, 0.08]}>
            <boxGeometry args={[0.07, 1.04, 0.05]} />
            <meshStandardMaterial color="#483222" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <boxGeometry args={[1.04, 0.07, 0.05]} />
            <meshStandardMaterial color="#483222" roughness={0.9} />
          </mesh>
          {/* Window Flower Box & Cozy Foliage */}
          <mesh position={[0, -0.68, 0.14]}>
            <boxGeometry args={[1.18, 0.22, 0.26]} />
            <meshStandardMaterial color="#5d402c" roughness={0.9} flatShading />
          </mesh>
          {[-0.36, -0.12, 0.14, 0.38].map((fx, fIdx) => (
            <group key={fIdx} position={[fx, -0.5, 0.16]}>
              <mesh>
                <dodecahedronGeometry args={[0.14, 0]} />
                <meshStandardMaterial color="#3c5c45" roughness={0.9} flatShading />
              </mesh>
              <mesh position={[0, 0.1, 0.03]}>
                <dodecahedronGeometry args={[0.06, 0]} />
                <meshStandardMaterial
                  color={fIdx % 2 === 0 ? '#f6a34b' : '#ede2cb'}
                  roughness={0.7}
                  flatShading
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Small Hanging Porch Lights */}
      <group ref={lanternLeftRef} position={[-0.78, 2.52, 1.72]}>
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.24, 6]} />
          <meshStandardMaterial color="#2a2421" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.18, 0.24, 0.18]} />
          <meshStandardMaterial
            color="#ffe5b4"
            emissive="#ffad47"
            emissiveIntensity={2.1}
          />
        </mesh>
      </group>

      <group ref={lanternRightRef} position={[0.78, 2.52, 1.72]}>
        <mesh position={[0, 0.12, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.24, 6]} />
          <meshStandardMaterial color="#2a2421" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.18, 0.24, 0.18]} />
          <meshStandardMaterial
            color="#ffe5b4"
            emissive="#ffad47"
            emissiveIntensity={2.1}
          />
        </mesh>
      </group>

      {/* Warm Porch Ambient Light Spill */}
      <pointLight
        position={[0, 2.25, 2.15]}
        color="#FFB86B"
        intensity={8.5}
        distance={8.5}
        decay={2}
      />

      {/* Decorative Potted Plants on Porch */}
      {[-2.35, 2.35].map((px, idx) => (
        <group key={idx} position={[px, 0.42, 2.35]}>
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.2, 0.15, 0.32, 8]} />
            <meshStandardMaterial color="#8f5838" roughness={0.88} flatShading />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <dodecahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial color="#3c5e47" roughness={0.88} flatShading />
          </mesh>
          <mesh position={[0.08, 0.62, 0.04]}>
            <dodecahedronGeometry args={[0.17, 0]} />
            <meshStandardMaterial color="#517558" roughness={0.88} flatShading />
          </mesh>
        </group>
      ))}

      {/* Chimney & Curling Chimney Smoke */}
      <mesh position={[2.05, 4.35, -0.65]} castShadow={quality === 'high'}>
        <boxGeometry args={[0.66, 1.65, 0.66]} />
        <meshStandardMaterial color="#5e554e" roughness={0.95} flatShading />
      </mesh>
      <mesh position={[2.05, 5.18, -0.65]}>
        <boxGeometry args={[0.78, 0.14, 0.78]} />
        <meshStandardMaterial color="#47403b" roughness={0.95} flatShading />
      </mesh>
      <instancedMesh ref={chimneySmokeRef} args={[undefined, undefined, smokeCount]}>
        <dodecahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color="#cfd6dc"
          transparent
          opacity={0.18}
          roughness={1}
          depthWrite={false}
          flatShading
        />
      </instancedMesh>
    </group>
  );
}
