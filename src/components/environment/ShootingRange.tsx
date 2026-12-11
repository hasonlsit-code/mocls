import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { SHOOTING_RANGE, getTerrainHeight } from '../../config/world';
import { rangeState, SHOOTING_WIDTH, type ShootingStanding } from '../../config/shooting';
import { useShootingLeaderboard } from '../../hooks/useShootingLeaderboard';
import { useUIStore } from '../../stores/useUIStore';
import type { GraphicsQuality } from '../../types';

function leaderboardTexture(entries: ShootingStanding[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 1010;
  canvas.height = 690;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 1010, 690);
    sky.addColorStop(0, '#352b25'); sky.addColorStop(1, '#243236');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1010, 690);
    ctx.lineWidth = 4; ctx.strokeStyle = '#c18c58'; ctx.strokeRect(12, 12, 986, 666);
    ctx.font = 'bold 52px system-ui, sans-serif'; ctx.fillStyle = '#f3c58c'; ctx.fillText('SÂN BẮN SÚNG', 65, 81);
    ctx.font = 'bold 29px system-ui, sans-serif'; ctx.fillStyle = '#afdbc9'; ctx.fillText('BIA DI ĐỘNG · ĐẠN VÔ HẠN', 67, 132);
    ctx.font = '500 24px system-ui, sans-serif'; ctx.fillText('TIẾN LẠI GẦN VÀ BẤM ĐỂ CHƠI', 62, 643);
    if (!entries.length) ctx.fillText('Đang tải bảng điểm…', 64, 218);
    for (const [index, entry] of entries.slice(0, 7).entries()) {
      const row = 199 + index * 54;
      ctx.fillStyle = index === 0 && entry.score ? '#ffba681d' : '#0f151623'; ctx.fillRect(49, row - 35, 914, 49);
      ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillStyle = '#e9b886'; ctx.fillText(`${index + 1}.`, 66, row);
      ctx.font = '600 31px system-ui, sans-serif'; ctx.fillStyle = '#f6e4c9'; ctx.fillText(entry.name, 132, row, 655);
      ctx.font = 'bold 32px system-ui, sans-serif'; ctx.fillStyle = '#ffcf93';
      ctx.textAlign = 'right'; ctx.fillText(String(entry.score), 936, row); ctx.textAlign = 'left';
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const previewSeed = 95479;
const previewTargets = rangeState(previewSeed, 0);

export function ShootingRange({ quality, active, onOpen }: { quality: GraphicsQuality; active: boolean; onOpen: () => void }) {
  const leaderboard = useShootingLeaderboard(active);
  const reducedMotion = useUIStore((state) => state.reducedMotion);
  const board = useMemo(() => leaderboardTexture(leaderboard), [leaderboard]);
  const [hover, setHover] = useState(false);
  const targetGroups = useRef<Array<THREE.Group | null>>([]);
  const { x, z, yaw } = SHOOTING_RANGE;
  const ground = getTerrainHeight(x, z);
  useEffect(() => () => board.dispose(), [board]);
  useEffect(() => {
    if (!hover) return;
    document.body.style.cursor = 'pointer';
    return () => { document.body.style.cursor = ''; };
  }, [hover]);
  useFrame(({ clock }) => {
    const time = reducedMotion ? 0 : clock.elapsedTime * 720;
    rangeState(previewSeed, time).forEach((target, index) => {
      const group = targetGroups.current[index];
      if (group) {
        group.position.x = (target.x / SHOOTING_WIDTH - 0.5) * 5.8;
        group.position.y = 3.65 - target.y * 0.006;
      }
    });
  });

  return (
    <group position={[x, ground, z]} rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.035, 0.98]} receiveShadow>
        <cylinderGeometry args={[1.66, 1.81, 0.08, 10]} />
        <meshStandardMaterial color="#725037" roughness={0.95} />
      </mesh>
      {[-1.48, 1.48].map((side) => (
        <group key={side} position={[side, 0, 0]}>
          <mesh position={[0, 1.14, 0]} castShadow={quality !== 'low'}>
            <boxGeometry args={[0.18, 2.24, 0.20]} /><meshStandardMaterial color="#553724" roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.04, 0.21]}>
            <dodecahedronGeometry args={[0.105, 0]} /><meshStandardMaterial color="#ffd79a" emissive="#ed9d4a" emissiveIntensity={1.4} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.40, 0.015]} castShadow={quality === 'high'} receiveShadow>
        <boxGeometry args={[3.15, 1.85, 0.20]} /><meshStandardMaterial color={hover ? '#bf8955' : '#745135'} roughness={0.87} />
      </mesh>
      <mesh position={[0, 1.40, 0.121]}
        onPointerOver={(event) => { if (active) { event.stopPropagation(); setHover(true); } }}
        onPointerOut={() => setHover(false)}
        onClick={(event) => { if (active && event.delta <= 4) { event.stopPropagation(); onOpen(); } }}>
        <planeGeometry args={[2.91, 1.68]} /><meshBasicMaterial map={board} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.37, 0.045]} rotation={[-0.12, 0, 0]}>
        <boxGeometry args={[3.50, 0.13, 0.61]} /><meshStandardMaterial color="#4c3228" roughness={0.85} />
      </mesh>
      {previewTargets.map(({ depth, color, radius }, index) => (
        <group key={depth} ref={(node) => { targetGroups.current[index] = node; }} position={[0, 2.8, -4.4 + index * 0.96]} scale={radius * 0.022}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1, 1, 0.21, 16]} /><meshStandardMaterial color="#1c3038" roughness={0.74} />
          </mesh>
          <mesh position={[0, 0, 0.12]}>
            <ringGeometry args={[0.69, 0.91, 20]} /><meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[0, 0, 0.125]}>
            <circleGeometry args={[0.27, 16]} /><meshBasicMaterial color={color} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 4 }, (_, index) => (
        <mesh key={index} position={[Math.sin(index * 0.73) * 0.23, 0.045, 1.22 + index * 0.55]} scale={[0.34, 0.10, 0.31]} rotation={[0, index * 0.9, 0]} receiveShadow>
          <dodecahedronGeometry args={[1, 0]} /><meshStandardMaterial color={index % 2 ? '#9a8064' : '#88745e'} roughness={0.9} />
        </mesh>
      ))}
      {active && <Html position={[0, 2.57, 0.18]} style={{ pointerEvents: 'none' }} center distanceFactor={7}>
        <button type="button" className="sr-only focus:not-sr-only hearth-pill pointer-events-auto whitespace-nowrap rounded-full px-3 py-1.5 text-xs" onClick={onOpen}>Chơi tại sân bắn súng</button>
      </Html>}
    </group>
  );
}
