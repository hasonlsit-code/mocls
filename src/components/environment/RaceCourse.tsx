import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { projectRace, raceAngle, raceAt, RACE_BOULDERS, RACE_BRIDGE, RACE_GATE, RACE_LENGTH, RACE_NAME, RACE_ORIGIN, RACE_PAD_LENGTH, RACE_PAD_WIDTH, RACE_PADS, RACE_POINTS, RACE_SCALE, RACE_SECTORS, RACE_SHOULDER, RACE_START, type RacePoint } from '../../config/raceTrack';
import { getTerrainHeight } from '../../config/world';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

const asphalt = '#333e43';
const rim = '#d1dfcc';
const gold = '#efad63';
const signal = '#54e8d4';

function offset(point: RacePoint, side: number, height: number): Point3 {
  return [point.x + point.tz * side, point.y + height, point.z - point.tx * side];
}

class ColoredSurface {
  private positions: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();

  triangle(a: Point3, b: Point3, c: Point3, color: string) {
    this.positions.push(...a, ...b, ...c);
    this.tint.set(color);
    const { r, g, b: blue } = this.tint;
    this.colors.push(r, g, blue, r, g, blue, r, g, blue);
  }

  quad(a: Point3, b: Point3, c: Point3, d: Point3, color: string) {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function stripe(surface: ColoredSurface, start: number, end: number, side: number, width: number, y: number, color: string) {
  const steps = Math.ceil((end - start) / 3);
  let a = raceAt(start);
  for (let i = 1; i <= steps; i += 1) {
    const b = raceAt(start + (end - start) * i / steps);
    surface.quad(offset(a, side - width / 2, y), offset(b, side - width / 2, y), offset(b, side + width / 2, y), offset(a, side + width / 2, y), color);
    a = b;
  }
}

function rail(from: Point3, to: Point3, size: number, color: string): ColoredPart {
  const direction = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const geometry = new THREE.BoxGeometry(size, direction.length(), size);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  return { geometry, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color };
}

function terrain() {
  const surface = new ColoredSurface();
  const n = 138;
  const m = 104;
  const points = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j): Point3 => {
    const lx = -205 + i * 405 / n;
    const lz = -154 + j * 303 / m;
    const x = RACE_ORIGIN.x + lx * RACE_SCALE;
    const z = RACE_ORIGIN.z + lz * RACE_SCALE;
    const near = projectRace(x, z);
    const drop = Math.max(0, Math.min(1, (near.gap - near.half - 5) / 38));
    const valley = 2.0 + 4.4 * Math.sin(lx * 0.038 + lz * 0.019) ** 2 + 3.2 * Math.sin(lz * 0.071 - lx * 0.026);
    const bridgeGap = Math.max(0, Math.min(1, (near.distance - RACE_BRIDGE.from) / 20, (RACE_BRIDGE.to - near.distance) / 20));
    const ravine = bridgeGap * Math.max(0, Math.min(1, (near.half + 15 - near.gap) / 8));
    return [x, ((near.y - 0.50) * (1 - drop) + valley * drop) * (1 - ravine) - 0.9 * ravine, z];
  }));
  const grass = ['#627366', '#566b62', '#6b7b6c', '#607b70', '#738076'];
  const rock = ['#859089', '#747e78', '#777f79', '#8a8d7e'];
  for (let i = 0; i < n; i += 1) for (let j = 0; j < m; j += 1) {
    const a = points[i][j];
    const b = points[i][j + 1];
    const c = points[i + 1][j + 1];
    const d = points[i + 1][j];
    const palette = Math.abs(a[1] - c[1]) > 1.52 || a[1] > 17 ? rock : grass;
    surface.triangle(a, b, c, palette[(i * 7 + j * 3) % palette.length]);
    surface.triangle(a, c, d, palette[(i * 7 + j * 3 + (i % 2)) % palette.length]);
  }
  return surface.geometry();
}

function trackModels() {
  const road = new ColoredSurface();
  const accents = new ColoredSurface();
  const guard: ColoredPart[] = [];
  const scenery: ColoredPart[] = [];
  for (let i = 0; i < RACE_POINTS.length; i += 1) {
    const a = RACE_POINTS[i];
    const b = RACE_POINTS[(i + 1) % RACE_POINTS.length];
    road.quad(offset(a, -a.half, 0), offset(b, -b.half, 0), offset(b, b.half, 0), offset(a, a.half, 0), i % 4 === 0 ? '#37444a' : asphalt);
    for (const side of [-1, 1]) {
      const edge = (p: RacePoint, swell: number, y: number) => offset(p, side * (p.half + swell), y);
      road.quad(edge(a, 0, -0.002), edge(b, 0, -0.002), edge(b, RACE_SHOULDER, -0.12), edge(a, RACE_SHOULDER, -0.12), '#8f7e65');
      accents.quad(edge(a, -0.42, 0.019), edge(b, -0.42, 0.019), edge(b, -0.62, 0.019), edge(a, -0.62, 0.019), rim);
      const overBridge = a.distance > RACE_BRIDGE.from && a.distance < RACE_BRIDGE.to;
      const guardColor = overBridge ? '#c4c9be' : i % 6 < 3 ? '#9eaaa1' : '#737f7b';
      guard.push(rail(edge(a, RACE_SHOULDER, 0.57), edge(b, RACE_SHOULDER, 0.57), 0.148, guardColor));
      guard.push(box([0.19, 0.80, 0.19], edge(a, RACE_SHOULDER, 0.32), '#303c40'));
      if (i % 2 === 0) guard.push(box([0.19, 0.19, 0.19], edge(a, RACE_SHOULDER - 0.04, 0.72), side === 1 ? '#e5ac64' : '#b4e0c7'));
      if (overBridge) {
        guard.push(rail(edge(a, 1.39, -0.43), edge(b, 1.39, -0.43), 0.59, '#a9ae9f'));
        guard.push(rail(edge(a, 1.45, -0.55), edge(b, 1.44, 0.65), 0.14, '#69817c'));
        if (i % 3 === 0) guard.push(box([1.06, a.y + 0.4, 1.32], edge(a, -1.4, -a.y / 2 - 0.24), '#87968c'));
      }
      if (i % 7 === 3) {
        const spread = 5.8 + (i % 6) * 0.45;
        const [x, y, z] = edge(a, spread, -1.2);
        const height = 2.4 + i % 5 * 0.48;
        scenery.push({ geometry: new THREE.DodecahedronGeometry(1), at: [x, y + height * 0.26, z], color: i % 2 ? '#667470' : '#77837a',
          scale: [1.5 + i % 3 * .65, height * 0.53, 1.7], rotation: [0.13, i * .34, 0.16] });
      }
      if (i % 9 === 4) {
        const [x, y, z] = edge(a, 9 + i % 3 * 1.85, -1.1);
        const height = 3.2 + (i % 4) * 0.7;
        scenery.push({ geometry: new THREE.CylinderGeometry(0.15, 0.23, height * 0.72, 6), at: [x, y + height * 0.31, z], color: '#5d5140' });
        for (const [layer, radius] of [[0, 0.95], [1, 0.75], [2, 0.57]]) {
          scenery.push({ geometry: new THREE.ConeGeometry(radius * height / 3.2, height * 0.58, 7), at: [x, y + height * (0.45 + layer * 0.19), z], color: layer === 2 ? '#527563' : '#405f56' });
        }
      }
    }
  }
  for (let s = 32; s < RACE_LENGTH; s += 11.4) stripe(accents, s, s + 5.5, 0, 0.129, 0.024, '#a5b8ae');
  for (let row = 0; row < 2; row += 1) for (let lane = -11; lane < 11; lane += 1) {
    stripe(accents, RACE_START + row * 0.73, RACE_START + (row + 1) * 0.73, lane + 0.5, 1, 0.030, (lane + row) % 2 === 0 ? '#ebe1c9' : '#263239');
  }
  for (let i = -2; i <= 2; i += 1) {
    stripe(accents, RACE_START - 4.2, RACE_START, 3.45 * i - 1.35, 0.10, 0.021, rim);
    stripe(accents, RACE_START - 4.2, RACE_START, 3.45 * i + 1.35, 0.10, 0.024, rim);
    stripe(accents, RACE_START - 4.2, RACE_START - 4, 3.45 * i, 2.78, 0.021, rim);
  }
  for (const pad of RACE_PADS) {
    const start = pad.at * RACE_LENGTH;
    stripe(accents, start - RACE_PAD_LENGTH / 2, start + RACE_PAD_LENGTH / 2, pad.side, RACE_PAD_WIDTH, 0.028, '#196c6f');
    for (let i = -3; i <= 3; i += 1) {
      const base = start + i * 1.51;
      accents.triangle(raceOffset(base, pad.side - 1.98), raceOffset(base + 1.18, pad.side), raceOffset(base, pad.side + 1.98), signal);
    }
  }
  for (let s = 24; s < RACE_LENGTH - 4; s += 4.2) {
    const here = raceAt(s);
    const turn = raceAngle(raceAt(s + 26).yaw - here.yaw);
    if (Math.abs(turn) < 0.32) continue;
    const side = Math.sign(turn);
    stripe(accents, s, s + 4.15, side * (here.half - 1.08), 0.64, 0.024, Math.floor(s / 4.2) % 2 === 0 ? '#c66c40' : '#e8d1b7');
  }
  for (const rock of RACE_BOULDERS) {
    scenery.push({ geometry: new THREE.DodecahedronGeometry(1), at: [rock.x, rock.y + rock.radius * 0.36, rock.z], color: '#7a7970',
      scale: [rock.radius, rock.radius * 0.76, rock.radius], rotation: [0.13, rock.yaw, 0.18] });
    const road = raceAt(rock.distance);
    const side = (rock.x - road.x) * road.tz - (rock.z - road.z) * road.tx;
    for (const lead of [-5, 4]) {
      const marker = raceAt(rock.distance + lead, Math.sign(side) * (road.half + RACE_SHOULDER - 0.28));
      scenery.push({ geometry: new THREE.ConeGeometry(0.23, 0.68, 9), at: [marker.x, marker.y + .32, marker.z], color: '#ed9b57' });
    }
  }
  for (let i = 0; i < 14; i += 1) {
    const a = i / 14 * Math.PI * 2;
    const x = RACE_ORIGIN.x + Math.cos(a) * (183 + i % 3 * 16) * RACE_SCALE;
    const z = RACE_ORIGIN.z + Math.sin(a) * (139 + i % 3 * 14) * RACE_SCALE;
    scenery.push({ geometry: new THREE.ConeGeometry(1, 1, 5), at: [x, 14, z], scale: [(27 + i % 4 * 6) * RACE_SCALE, 46 + i % 6 * 12, 31 * RACE_SCALE], rotation: [0, a, 0], color: i % 2 ? '#6d7b7e' : '#72898b' });
  }
  return { road: road.geometry(), accents: accents.geometry(), ground: terrain(), guard: mergeColoredParts(guard), scenery: mergeColoredParts(scenery) };
}

function raceOffset(distance: number, side: number): Point3 {
  const point = raceAt(distance, side);
  return [point.x, point.y + 0.052, point.z];
}

function CourseSign({ text, width, position, height = 1.1, back = false }: { text: string; width: number; position: Point3; height?: number; back?: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 126;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#17333a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#ebaf75'; ctx.lineWidth = 5; ctx.strokeRect(9, 9, 702, 108);
      ctx.fillStyle = '#f2dfbf'; ctx.font = 'bold 57px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, 360, 65, 659);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position} rotation={[0, back ? Math.PI : 0, 0]}>
    <planeGeometry args={[width, height]} /><meshBasicMaterial map={texture} />
  </mesh>;
}

function Gantry({ start, width, title, signWidth, night = false }: { start: boolean; width: number; title: string; signWidth: number; night?: boolean }) {
  const color = start ? '#263f44' : '#526063';
  return <>
    {[-1, 1].map((side) => <group key={side} position={[side * width, 0, 0]}>
      <mesh position={[0, 2.10, 0]}><boxGeometry args={[0.44, 4.35, 0.56]} /><meshStandardMaterial color={color} roughness={0.74} /></mesh>
      <mesh position={[0, 0.3, 0]}><boxGeometry args={[0.79, 0.60, 0.87]} /><meshStandardMaterial color="#9b8e78" /></mesh>
      <mesh position={[0, 3.85, -0.326]}><boxGeometry args={[0.27, 0.14, 0.11]} /><meshBasicMaterial color={start ? gold : signal} /></mesh>
    </group>)}
    <mesh position={[0, 4.12, 0]}><boxGeometry args={[width * 2 + 0.53, 0.41, 0.53]} /><meshStandardMaterial color={color} /></mesh>
    <mesh position={[0, 4.39, 0]}><boxGeometry args={[width * 2 + 0.61, 0.065, 0.68]} /><meshBasicMaterial color={start ? gold : '#a2b8ac'} /></mesh>
    <CourseSign text={title} width={signWidth} position={[0, 4.15, -0.279]} height={start ? 0.97 : 0.75} back />
    {night && <pointLight color="#ffe1ad" intensity={26} distance={10} position={[0, 3.58, -1.28]} />}
  </>;
}

const sectors = ['Dốc đá', 'Cua tay áo', 'Cầu Đá Trắng', 'Khúc chữ S', 'Dốc Sương', 'Cua xuống đèo'];

export function RaceCourse() {
  const models = useMemo(trackModels, []);
  useEffect(() => () => Object.values(models).forEach((geometry) => geometry.dispose()), [models]);
  return <group name="Deo May mountain race course">
    <mesh geometry={models.ground}><meshStandardMaterial vertexColors roughness={0.96} side={THREE.DoubleSide} /></mesh>
    <mesh geometry={models.road}><meshStandardMaterial vertexColors roughness={0.92} side={THREE.DoubleSide} /></mesh>
    <mesh geometry={models.accents}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>
    <mesh geometry={models.guard}><meshStandardMaterial vertexColors roughness={0.78} /></mesh>
    <mesh geometry={models.scenery}><meshStandardMaterial vertexColors roughness={0.93} /></mesh>
    <mesh position={[RACE_ORIGIN.x, 0.84, RACE_ORIGIN.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[393 * RACE_SCALE, 291 * RACE_SCALE]} /><meshStandardMaterial color="#496f70" roughness={0.43} metalness={0.13} />
    </mesh>
    {[RACE_START + 0.5, ...RACE_SECTORS.slice(0, -1).map((value) => value * RACE_LENGTH + RACE_START)].map((distance, index) => {
      const p = raceAt(distance);
      return <group key={distance} position={[p.x, p.y, p.z]} rotation={[0, p.yaw, 0]} name={index === 0 ? 'Race start and finish grid' : `Race checkpoint ${index}`}>
        <Gantry start={index === 0} width={p.half + 1.61} title={index === 0 ? `${RACE_NAME}  /  Xuất phát · Về đích` : `${index}  /  ${sectors[index - 1]}`} signWidth={index === 0 ? 8.15 : 5.8} />
      </group>;
    })}
  </group>;
}

export function RaceEntrance() {
  const y = getTerrainHeight(RACE_GATE.x, RACE_GATE.z);
  return <group name="Deo May race entrance" position={[RACE_GATE.x, y, RACE_GATE.z]} rotation={[0, Math.PI / 2, 0]}>
    <mesh position={[0, -0.003, 0.67]}><boxGeometry args={[8.72, 0.082, 8.99]} /><meshStandardMaterial color={asphalt} roughness={0.91} /></mesh>
    {[-1, 1].map((side) => <mesh key={side} position={[side * 4.10, 0.05, 0.6]}><boxGeometry args={[0.11, 0.025, 8.77]} /><meshStandardMaterial color={rim} /></mesh>)}
    <mesh position={[0, 0.048, -1.31]}><boxGeometry args={[7.8, 0.022, 0.33]} /><meshBasicMaterial color={signal} /></mesh>
    <Gantry start width={4.28} title="Bãi đua Đèo Mây" signWidth={4.95} night />
  </group>;
}
