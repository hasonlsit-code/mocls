import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LODGE, LODGE_FLOORS, LODGE_LIFT, LODGE_TOP_FLOOR, lodgeLocal, type LodgeFloor } from '../../config/lodge';
import { campfireAudio } from '../../services/audioEngine';
import { useUIStore } from '../../stores/useUIStore';
import { chooseLodgeFloor, LODGE_LIFT_DOOR_SECONDS, lodgeLiftDoorsOpen, lodgeLiftReadout, setLodgeLiftDoors, useWalkStore, walkFrame } from '../../stores/useWalkStore';
import type { Point3 } from '../../utils/coloredGeometry';

// Car coordinates: the origin is the middle of the shaft on the floor, +z points out through the doors.
const HW = LODGE_LIFT.width / 2;
const HD = LODGE_LIFT.depth / 2;
const FRONT = LODGE_LIFT.doorZ - LODGE_LIFT.z;
const SHAFT_H = LODGE.floorHeight - 0.04;
const CAR_H = 2.52;
const DOOR_W = 1.1;
const DOOR_H = 2.16;
const LEAF_W = DOOR_W / 2 + 0.02;
const LEAF_Z = FRONT - 0.03;
const INNER_FRONT = FRONT - 0.085;
const CAR_DEPTH = INNER_FRONT + HD;
const CAR_MID = (INNER_FRONT - HD) / 2;
const PANEL_Z = INNER_FRONT - 0.4;

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Deterministic noise so every visit shows the same grain.
function random(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function brushedSteel() {
  // Fine, low-contrast vertical grain; most of the brushed look comes from the anisotropic highlight.
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#c4c7c9';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i += 1) {
      const x = random(i) * 256;
      const shade = random(i + 9000) < 0.5 ? 170 + random(i + 11) * 30 : 215 + random(i + 13) * 30;
      ctx.strokeStyle = `rgba(${shade},${shade + 1},${shade + 3},${0.05 + random(i + 3000) * 0.09})`;
      ctx.lineWidth = 0.5 + random(i + 7000) * 0.6;
      const y = random(i + 5000) * 256;
      const length = 30 + random(i + 1) * 120;
      ctx.beginPath();
      ctx.moveTo(x, y - length);
      ctx.lineTo(x, y + length);
      ctx.stroke();
    }
  });
}

function granite() {
  return canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#2b2a28';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i += 1) {
      const shade = random(i) < 0.12 ? 150 + random(i + 1) * 70 : 40 + random(i + 2) * 55;
      ctx.fillStyle = `rgba(${shade},${shade * 0.97},${shade * 0.92},${0.35 + random(i + 3) * 0.5})`;
      const size = 0.8 + random(i + 4) * 2.6;
      ctx.fillRect(random(i + 5) * 512, random(i + 6) * 512, size, size);
    }
    // Four honed tiles with a narrow grout joint.
    ctx.strokeStyle = 'rgba(12,12,11,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(256, 0); ctx.lineTo(256, 512);
    ctx.moveTo(0, 256); ctx.lineTo(512, 256);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,170,120,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 484, 484);
  });
}

function ceilingLight() {
  return canvasTexture(256, 256, (ctx) => {
    const glow = ctx.createRadialGradient(128, 128, 20, 128, 128, 180);
    glow.addColorStop(0, '#fffaf0');
    glow.addColorStop(1, '#f2e5cf');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(120,112,100,0.55)';
    for (let x = 8; x < 256; x += 16) for (let y = 8; y < 256; y += 16) {
      ctx.beginPath();
      ctx.arc(x, y, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function engraving() {
  return canvasTexture(300, 1000, (ctx) => {
    ctx.clearRect(0, 0, 300, 1000);
    ctx.fillStyle = 'rgba(40,42,44,0.86)';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(LODGE.name.toUpperCase(), 150, 202);
    ctx.font = '17px Arial, sans-serif';
    ctx.fillText('Tải trọng 630 kg · 8 người', 150, 230);
    // Intercom grille.
    for (let row = 0; row < 4; row += 1) for (let column = 0; column < 7; column += 1) {
      ctx.beginPath();
      ctx.arc(96 + column * 18, 880 + row * 18, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '19px Arial, sans-serif';
    ctx.fillText('Liên lạc khẩn cấp', 150, 974);
  });
}

function buttonLabel(label: string) {
  return canvasTexture(128, 128, (ctx) => {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#25282b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (label === 'open' || label === 'close') {
      const draw = (x: number, pointRight: boolean) => {
        ctx.beginPath();
        ctx.moveTo(x + (pointRight ? 15 : -15), 64);
        ctx.lineTo(x + (pointRight ? -9 : 9), 44);
        ctx.lineTo(x + (pointRight ? -9 : 9), 84);
        ctx.closePath();
        ctx.fill();
      };
      ctx.fillRect(61, 40, 6, 48);
      if (label === 'open') { draw(36, false); draw(92, true); } else { draw(34, true); draw(94, false); }
      return;
    }
    ctx.font = `bold ${label.length > 1 ? 60 : 78}px Arial, sans-serif`;
    ctx.fillText(label, 64, 68);
  });
}

function drawReadout(ctx: CanvasRenderingContext2D, floor: number, direction: number) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#070807';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,120,40,0.06)';
  for (let x = 2; x < width; x += 6) for (let y = 2; y < height; y += 6) ctx.fillRect(x, y, 3, 3);
  ctx.shadowColor = '#ff8a3a';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffb066';
  if (direction) {
    const x = width * 0.27;
    const y = height / 2;
    const size = height * 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y - direction * size);
    ctx.lineTo(x - size * 0.95, y + direction * size * 0.7);
    ctx.lineTo(x + size * 0.95, y + direction * size * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = `bold ${Math.round(height * 0.72)}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(floor), direction ? width * 0.64 : width / 2, height * 0.54);
  ctx.shadowBlur = 0;
}

interface Readout {
  texture: THREE.CanvasTexture;
  key: string;
}

const readouts = new Set<Readout>();

/** A floor display texture that refreshReadouts redraws whenever the car's floor or direction changes. */
function useReadout(width: number, height: number) {
  const value = useMemo<Readout>(() => ({ texture: canvasTexture(width, height, (ctx) => drawReadout(ctx, 1, 0)), key: '' }), [width, height]);
  useEffect(() => {
    readouts.add(value);
    return () => {
      readouts.delete(value);
      value.texture.dispose();
    };
  }, [value]);
  return value;
}

function refreshReadouts(floor: number, direction: number) {
  const key = `${floor}:${direction}`;
  for (const readout of readouts) {
    if (readout.key === key) continue;
    const ctx = (readout.texture.image as HTMLCanvasElement).getContext('2d');
    if (!ctx) continue;
    drawReadout(ctx, floor, direction);
    readout.texture.needsUpdate = true;
    readout.key = key;
  }
}

function useLiftMaterials() {
  const gl = useThree((state) => state.gl);
  const materials = useMemo(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, 0.035);
    room.dispose();
    generator.dispose();
    const envMap = environment.texture;
    const brushed = brushedSteel();
    brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
    const stone = granite();
    const light = ceilingLight();
    // Brushed stainless: vertical grain in the colour map and stretched highlights from anisotropy.
    const steel = (repeat: [number, number], options: THREE.MeshPhysicalMaterialParameters = {}) => {
      const map = brushed.clone();
      map.repeat.set(...repeat);
      map.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({
        color: '#b4b8bb', map, metalness: 0.9, roughness: 0.44, anisotropy: 0.4, anisotropyRotation: Math.PI / 2,
        envMap, envMapIntensity: 0.42, ...options,
      });
    };
    return {
      environment,
      textures: [brushed, stone, light] as THREE.Texture[],
      panel: steel([2, 3]),
      leaf: steel([2, 3]),
      trim: steel([1, 1], { color: '#cfd2d4', roughness: 0.26 }),
      mirror: new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 1, roughness: 0.05, envMap, envMapIntensity: 0.7 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2d3033', metalness: 0.75, roughness: 0.4, envMap, envMapIntensity: 0.6 }),
      brass: new THREE.MeshStandardMaterial({ color: '#c99a5e', metalness: 0.9, roughness: 0.3, envMap, envMapIntensity: 0.9 }),
      floor: new THREE.MeshStandardMaterial({ map: stone, roughness: 0.24, metalness: 0.05, envMap, envMapIntensity: 0.45 }),
      portal: new THREE.MeshStandardMaterial({ color: '#2f3a38', roughness: 0.27, metalness: 0.08, envMap, envMapIntensity: 0.5 }),
      shaft: new THREE.MeshStandardMaterial({ color: '#647069', roughness: 0.86 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.9 }),
      light: new THREE.MeshBasicMaterial({ map: light, toneMapped: false }),
      glass: new THREE.MeshStandardMaterial({ color: '#050606', roughness: 0.08, metalness: 0.2, envMap, envMapIntensity: 0.8 }),
    };
  }, [gl]);
  useEffect(() => () => {
    materials.environment.dispose();
    materials.textures.forEach((texture) => texture.dispose());
    for (const value of Object.values(materials)) {
      if (value instanceof THREE.MeshStandardMaterial) {
        if (value.map && !materials.textures.includes(value.map)) value.map.dispose();
        value.dispose();
      } else if (value instanceof THREE.MeshBasicMaterial) value.dispose();
    }
  }, [materials]);
  return materials;
}

type LiftMaterials = ReturnType<typeof useLiftMaterials>;

function Box({ size, at, material, rotation }: { size: Point3; at: Point3; material: THREE.Material; rotation?: Point3 }) {
  return <mesh position={at} rotation={rotation} material={material}><boxGeometry args={size} /></mesh>;
}

function Rail({ from, to, material }: { from: Point3; to: Point3; material: THREE.Material }) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const length = start.distanceTo(end);
  const middle = start.clone().add(end).multiplyScalar(0.5);
  const direction = end.clone().sub(start).normalize();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  // Standoffs point back to the wall the rail runs along.
  const toWall = Math.abs(direction.x) > 0.5 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(Math.sign(from[0]), 0, 0);
  return <group>
    <mesh position={middle} quaternion={quaternion} material={material}><cylinderGeometry args={[0.019, 0.019, length, 16]} /></mesh>
    {[start, end].map((point, index) => <mesh key={index} position={point} material={material}><sphereGeometry args={[0.019, 14, 10]} /></mesh>)}
    {[0.12, 0.88].map((t) => {
      const point = start.clone().lerp(end, t).addScaledVector(toWall, 0.035);
      return <mesh key={t} position={point} rotation={toWall.x ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]} material={material}>
        <cylinderGeometry args={[0.009, 0.012, 0.07, 10]} />
      </mesh>;
    })}
  </group>;
}

interface ButtonSpec {
  id: string;
  label: string;
  at: [number, number];
  name: string;
  press: () => void;
}

function LiftButton({ spec, lit, active, materials }: { spec: ButtonSpec; lit: boolean; active: boolean; materials: LiftMaterials }) {
  const [hover, setHover] = useState(false);
  const [flash, setFlash] = useState(false);
  const face = useRef<THREE.Mesh>(null);
  const label = useMemo(() => buttonLabel(spec.label), [spec.label]);
  useEffect(() => () => label.dispose(), [label]);
  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(false), 380);
    return () => window.clearTimeout(timer);
  }, [flash]);
  useEffect(() => () => { if (hover) document.body.style.cursor = ''; }, [hover]);
  useFrame((_, delta) => {
    if (face.current) face.current.position.z = THREE.MathUtils.damp(face.current.position.z, flash ? 0.0035 : 0.0085, 22, delta);
  });
  const glowing = lit || flash;
  const halo = glowing ? '#ffb15e' : hover && active ? '#8fa6b4' : '#3b4045';
  const events = active ? {
    onPointerOver: (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      setHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHover(false);
      document.body.style.cursor = '';
    },
    onClick: (event: ThreeEvent<MouseEvent>) => {
      if (event.delta > 6) return;
      event.stopPropagation();
      setFlash(true);
      campfireAudio.playLiftCue('button');
      spec.press();
    },
  } : {};
  return <group position={[spec.at[0], spec.at[1], 0.008]} name={spec.name}>
    <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.trim}><cylinderGeometry args={[0.031, 0.032, 0.007, 32]} /></mesh>
    <mesh position={[0, 0, 0.0037]}>
      <ringGeometry args={[0.0245, 0.0292, 40]} />
      <meshBasicMaterial color={halo} toneMapped={!glowing} />
    </mesh>
    <mesh ref={face} position={[0, 0, 0.0085]} rotation={[Math.PI / 2, 0, 0]} material={materials.panel} {...events}>
      <cylinderGeometry args={[0.0235, 0.0235, 0.012, 32]} />
    </mesh>
    <mesh position={[0, 0, 0.0152]} renderOrder={1}>
      <circleGeometry args={[0.019, 28]} />
      <meshBasicMaterial map={label} transparent depthWrite={false} color={glowing ? '#ff9b45' : '#ffffff'} />
    </mesh>
  </group>;
}

function CarPanel({ materials, active }: { materials: LiftMaterials; active: boolean }) {
  const target = useWalkStore((state) => state.lodgeLift?.target);
  const shut = useWalkStore((state) => state.lodgeLift?.shut ?? false);
  const display = useReadout(256, 128);
  const engraved = useMemo(engraving, []);
  useEffect(() => () => engraved.dispose(), [engraved]);
  const buttons = useMemo<ButtonSpec[]>(() => [
    ...LODGE_FLOORS.map((floor): ButtonSpec => ({
      id: `floor-${floor}`, label: String(floor), name: `Lift button ${floor}`,
      at: [floor === LODGE_TOP_FLOOR ? 0 : floor % 2 ? -0.062 : 0.062, -0.215 + Math.floor((floor - 1) / 2) * 0.085],
      press: () => chooseLodgeFloor(floor),
    })),
    { id: 'open', label: 'open', name: 'Lift door open button', at: [-0.062, -0.305], press: () => setLodgeLiftDoors(true) },
    { id: 'close', label: 'close', name: 'Lift door close button', at: [0.062, -0.305], press: () => setLodgeLiftDoors(false) },
  ], []);
  return <group name="Lift car operating panel" position={[HW - 0.024, 1.2, PANEL_Z]} rotation={[0, -Math.PI / 2, 0]}>
    <mesh material={materials.trim}><boxGeometry args={[0.3, 1.02, 0.014]} /></mesh>
    <mesh position={[0, 0, 0.0072]} renderOrder={1}>
      <planeGeometry args={[0.3, 1.02]} />
      <meshBasicMaterial map={engraved} transparent depthWrite={false} />
    </mesh>
    <mesh position={[0, 0.41, 0.009]} material={materials.glass}><boxGeometry args={[0.22, 0.12, 0.006]} /></mesh>
    <mesh position={[0, 0.41, 0.0125]}>
      <planeGeometry args={[0.196, 0.098]} />
      <meshBasicMaterial map={display.texture} toneMapped={false} />
    </mesh>
    {buttons.map((spec) => <LiftButton key={spec.id} spec={spec} materials={materials} active={active}
      lit={spec.id === `floor-${target}` || (spec.id === 'close' && shut)} />)}
  </group>;
}

function HallCallPanel({ floor, lit, materials }: { floor: LodgeFloor; lit: boolean; materials: LiftMaterials }) {
  const arrows = [floor < LODGE_TOP_FLOOR && 1, floor > 1 && -1].filter(Boolean) as number[];
  const arrowShape = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.011);
    shape.lineTo(-0.011, -0.007);
    shape.lineTo(0.011, -0.007);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, []);
  useEffect(() => () => arrowShape.dispose(), [arrowShape]);
  return <group name="Lift hall call buttons" position={[DOOR_W / 2 + 0.34, 1.12, FRONT + 0.065]}>
    <mesh material={materials.trim}><boxGeometry args={[0.11, 0.26, 0.012]} /></mesh>
    {arrows.map((direction, index) => <group key={direction} position={[0, arrows.length > 1 ? (index ? -0.055 : 0.055) : 0, 0.007]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={materials.trim}><cylinderGeometry args={[0.027, 0.028, 0.006, 28]} /></mesh>
      <mesh position={[0, 0, 0.0035]}><ringGeometry args={[0.02, 0.025, 32]} /><meshBasicMaterial color={lit ? '#ffb15e' : '#3b4045'} toneMapped={!lit} /></mesh>
      <mesh position={[0, 0, 0.005]} rotation={[0, 0, direction > 0 ? 0 : Math.PI]} geometry={arrowShape}>
        <meshBasicMaterial color={lit ? '#ffcf96' : '#2a2d30'} toneMapped={!lit} />
      </mesh>
    </group>)}
  </group>;
}

function Indicator({ at, facing, materials }: { at: Point3; facing: 1 | -1; materials: LiftMaterials }) {
  const readout = useReadout(256, 96);
  return <group position={at} rotation={[0, facing > 0 ? 0 : Math.PI, 0]}>
    <mesh material={materials.trim}><boxGeometry args={[0.46, 0.17, 0.02]} /></mesh>
    <mesh position={[0, 0, 0.011]} material={materials.glass}><boxGeometry args={[0.4, 0.13, 0.004]} /></mesh>
    <mesh position={[0, 0, 0.0135]}>
      <planeGeometry args={[0.38, 0.115]} />
      <meshBasicMaterial map={readout.texture} toneMapped={false} />
    </mesh>
  </group>;
}

function CarShell({ materials }: { materials: LiftMaterials }) {
  const panels = useMemo(() => {
    const back: { x: number; width: number; mirror: boolean }[] = [];
    const backWidth = HW * 2 - 0.03;
    const widths = [backWidth * 0.3, backWidth * 0.4, backWidth * 0.3];
    let left = -HW + 0.015;
    widths.forEach((width, index) => {
      back.push({ x: left + width / 2, width: width - 0.012, mirror: index === 1 });
      left += width;
    });
    const side: { z: number; depth: number }[] = [];
    const sideDepth = CAR_DEPTH - 0.02;
    let start = -HD + 0.01;
    for (let index = 0; index < 3; index += 1) {
      side.push({ z: start + sideDepth / 6, depth: sideDepth / 3 - 0.012 });
      start += sideDepth / 3;
    }
    return { back, side };
  }, []);
  const panelHeight = CAR_H - 0.14;
  const panelY = 0.12 + panelHeight / 2;
  return <group name="Lift car">
    {/* Floor, reveal shadow line and kick plates */}
    <mesh position={[0, 0.02, CAR_MID]} material={materials.floor} receiveShadow><boxGeometry args={[HW * 2, 0.04, CAR_DEPTH]} /></mesh>
    <Box size={[HW * 2 - 0.004, CAR_H, 0.01]} at={[0, CAR_H / 2, -HD + 0.004]} material={materials.rubber} />
    <Box size={[HW * 2 - 0.02, 0.08, 0.02]} at={[0, 0.08, -HD + 0.015]} material={materials.dark} />
    {[-1, 1].map((side) => <group key={side}>
      <Box size={[0.01, CAR_H, CAR_DEPTH]} at={[side * (HW - 0.004), CAR_H / 2, CAR_MID]} material={materials.rubber} />
      <Box size={[0.02, 0.08, CAR_DEPTH - 0.02]} at={[side * (HW - 0.015), 0.08, CAR_MID]} material={materials.dark} />
      {panels.side.map(({ z, depth }) => <Box key={z} size={[0.014, panelHeight, depth]} at={[side * (HW - 0.016), panelY, z]} material={materials.panel} />)}
    </group>)}
    {panels.back.map(({ x, width, mirror }) => <Box key={x} size={[width, panelHeight, 0.014]} at={[x, panelY, -HD + 0.016]} material={mirror ? materials.mirror : materials.panel} />)}

    {/* Front return panels and transom around the doorway, seen from inside */}
    {[-1, 1].map((side) => <Box key={side} size={[HW - DOOR_W / 2 - 0.01, CAR_H, 0.02]} at={[side * (DOOR_W / 2 + (HW - DOOR_W / 2) / 2), CAR_H / 2, INNER_FRONT]} material={materials.panel} />)}
    <Box size={[DOOR_W + 0.02, CAR_H - DOOR_H, 0.02]} at={[0, DOOR_H + (CAR_H - DOOR_H) / 2, INNER_FRONT]} material={materials.panel} />
    {[-1, 1].map((side) => <Box key={side} size={[0.03, DOOR_H, 0.05]} at={[side * (DOOR_W / 2 + 0.015), DOOR_H / 2, INNER_FRONT + 0.01]} material={materials.trim} />)}

    {/* Handrails */}
    <Rail from={[-HW + 0.3, 0.92, -HD + 0.085]} to={[HW - 0.3, 0.92, -HD + 0.085]} material={materials.trim} />
    {[-1, 1].map((side) => <Rail key={side} from={[side * (HW - 0.085), 0.92, -HD + 0.3]} to={[side * (HW - 0.085), 0.92, PANEL_Z - 0.32]} material={materials.trim} />)}

    {/* Ceiling with a perforated light panel and downlights */}
    <Box size={[HW * 2, 0.05, CAR_DEPTH]} at={[0, CAR_H + 0.025, CAR_MID]} material={materials.dark} />
    <Box size={[1.6, 0.012, 1.4]} at={[0, CAR_H - 0.006, CAR_MID]} material={materials.trim} />
    <mesh position={[0, CAR_H - 0.0135, CAR_MID]} rotation={[Math.PI / 2, 0, 0]} material={materials.light}><planeGeometry args={[1.5, 1.3]} /></mesh>
    {[-1, 1].flatMap((x) => [-1, 1].map((z) => <mesh key={`${x}${z}`} position={[x * 0.97, CAR_H - 0.004, CAR_MID + z * 0.88]} rotation={[Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.035, 20]} /><meshBasicMaterial color="#fff3df" toneMapped={false} side={THREE.DoubleSide} />
    </mesh>))}
  </group>;
}

function HallPortal({ materials }: { materials: LiftMaterials }) {
  const jamb = HW + 0.12 - DOOR_W / 2;
  return <group name="Lift hall portal">
    {/* Shaft enclosure */}
    <Box size={[HW * 2 + 0.24, SHAFT_H, 0.12]} at={[0, SHAFT_H / 2, -HD - 0.06]} material={materials.shaft} />
    {[-1, 1].map((side) => <Box key={side} size={[0.12, SHAFT_H, FRONT + HD + 0.12]} at={[side * (HW + 0.06), SHAFT_H / 2, (FRONT - HD - 0.12) / 2]} material={materials.shaft} />)}
    <Box size={[HW * 2 + 0.24, SHAFT_H - CAR_H - 0.05, CAR_DEPTH]} at={[0, CAR_H + 0.05 + (SHAFT_H - CAR_H - 0.05) / 2, CAR_MID]} material={materials.shaft} />
    {/* Polished stone surround with a brass architrave */}
    {[-1, 1].map((side) => <Box key={side} size={[jamb, SHAFT_H, 0.06]} at={[side * (DOOR_W / 2 + jamb / 2), SHAFT_H / 2, FRONT + 0.03]} material={materials.portal} />)}
    <Box size={[DOOR_W, SHAFT_H - DOOR_H, 0.06]} at={[0, DOOR_H + (SHAFT_H - DOOR_H) / 2, FRONT + 0.03]} material={materials.portal} />
    {[-1, 1].map((side) => <Box key={side} size={[0.07, DOOR_H + 0.07, 0.03]} at={[side * (DOOR_W / 2 + 0.035), (DOOR_H + 0.07) / 2, FRONT + 0.07]} material={materials.brass} />)}
    <Box size={[DOOR_W + 0.14, 0.07, 0.03]} at={[0, DOOR_H + 0.035, FRONT + 0.07]} material={materials.brass} />
    <Box size={[HW * 2 + 0.24, 0.05, 0.08]} at={[0, SHAFT_H - 0.025, FRONT + 0.04]} material={materials.brass} />
    {/* Aluminium sill with a door guide groove */}
    <Box size={[DOOR_W + 0.1, 0.014, 0.2]} at={[0, 0.007, FRONT - 0.02]} material={materials.trim} />
    <Box size={[DOOR_W + 0.1, 0.016, 0.008]} at={[0, 0.008, LEAF_Z]} material={materials.rubber} />
  </group>;
}

/** Elevator for the current floor: the car the local player rides and the hall entrance in front of it. */
export function LodgeElevator({ floor }: { floor: LodgeFloor }) {
  const materials = useLiftMaterials();
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const opening = useRef(0);
  const [callLit, setCallLit] = useState(false);
  const inside = useWalkStore((state) => state.lodgeLift !== null);
  const reducedMotion = useUIStore((state) => state.reducedMotion);

  useFrame((_, delta) => {
    const trip = useWalkStore.getState().lodgeLift;
    const pose = walkFrame.pose;
    let open = false;
    let near = false;
    if (trip) open = lodgeLiftDoorsOpen(trip);
    else if (pose?.floor === floor && !pose.furniture) {
      const here = lodgeLocal(pose.x, pose.z);
      near = Math.hypot(here.x - LODGE_LIFT.x, here.z - LODGE_LIFT.landingZ) < 2.4;
      open = near;
    }
    if (near !== callLit) setCallLit(near);
    const seconds = reducedMotion ? 0.3 : LODGE_LIFT_DOOR_SECONDS;
    opening.current = THREE.MathUtils.clamp(opening.current + (open ? 1 : -1) * Math.min(delta, 0.1) / seconds, 0, 1);
    const t = opening.current;
    const travel = t * t * (3 - 2 * t) * (LEAF_W - 0.02);
    if (left.current) left.current.position.x = -LEAF_W / 2 - travel;
    if (right.current) right.current.position.x = LEAF_W / 2 + travel;
    const readout = trip ? lodgeLiftReadout(trip, performance.now()) : { floor, direction: 0 };
    refreshReadouts(readout.floor, readout.direction);
  });

  return <group name="Lodge elevator" position={[LODGE_LIFT.x, 0, LODGE_LIFT.z]}>
    {/* On the roof the stone portal and housing are part of the building shell. */}
    {floor !== LODGE_TOP_FLOOR && <HallPortal materials={materials} />}
    <CarShell materials={materials} />
    {[left, right].map((ref, index) => <group key={index} ref={ref} position={[index ? LEAF_W / 2 : -LEAF_W / 2, 0, LEAF_Z]}>
      <mesh position={[0, DOOR_H / 2, 0]} material={materials.leaf}><boxGeometry args={[LEAF_W, DOOR_H, 0.034]} /></mesh>
      <mesh position={[index ? -LEAF_W / 2 + 0.006 : LEAF_W / 2 - 0.006, DOOR_H / 2, 0]} material={materials.rubber}><boxGeometry args={[0.012, DOOR_H - 0.02, 0.038]} /></mesh>
    </group>)}
    <Indicator at={[0, DOOR_H + 0.3, FRONT + 0.07]} facing={1} materials={materials} />
    <Indicator at={[0, DOOR_H + 0.18, INNER_FRONT - 0.015]} facing={-1} materials={materials} />
    <HallCallPanel floor={floor} lit={callLit} materials={materials} />
    <CarPanel materials={materials} active={inside} />
    <pointLight position={[0, CAR_H - 0.25, CAR_MID]} color="#fff0da" intensity={6.5} distance={3.6} decay={2} />
  </group>;
}
