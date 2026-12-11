import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { LODGE_BOARD } from '../../config/lodge';
import { drawBoard, requestBoardState, useBoardStore } from '../../stores/useBoardStore';

/** Projected tactics board on the meeting-room wall, redrawn whenever someone draws. */
export function MeetingBoard() {
  const revision = useBoardStore((state) => state.revision);
  const canvas = useMemo(() => {
    const element = document.createElement('canvas');
    element.width = 1280;
    element.height = 720;
    return element;
  }, []);
  const texture = useMemo(() => {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [canvas]);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => { requestBoardState(); }, []);
  useEffect(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { template, strokes } = useBoardStore.getState();
    drawBoard(ctx, template, strokes);
    texture.needsUpdate = true;
  }, [canvas, revision, texture]);

  const b = LODGE_BOARD;
  return <group name="Tactics board">
    <mesh position={[b.x - 0.045, b.y, b.z]} rotation={[0, -Math.PI / 2, 0]}>
      <planeGeometry args={[b.width, b.height]} />
      <meshBasicMaterial map={texture} toneMapped={false} color="#f2f2f2" />
    </mesh>
    {/* Faint beam from the ceiling projector to the screen. */}
    <mesh position={[4.46, 2.3, b.z]} rotation={[0, 0, 1.208]} scale={[1, 1, 1.6]}>
      <coneGeometry args={[0.95, 3.85, 24, 1, true]} />
      <meshBasicMaterial color="#cfe6ff" transparent opacity={0.035} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  </group>;
}
