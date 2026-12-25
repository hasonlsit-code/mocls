import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  projectRace,
  raceAngle,
  raceAt,
  raceCliffAt,
  RACE_BOULDERS,
  RACE_BRIDGE,
  RACE_CLIFFS,
  RACE_GATE,
  RACE_LENGTH,
  RACE_MUD_ZONES,
  RACE_NAME,
  RACE_ORIGIN,
  RACE_PAD_LENGTH,
  RACE_PAD_WIDTH,
  RACE_PADS,
  RACE_POINTS,
  RACE_SCALE,
  RACE_SHOULDER,
  RACE_START,
  ROAD_LEFT,
  ROAD_RIGHT,
  type RacePoint,
} from '../../config/raceTrack';
import { getTerrainHeight } from '../../config/world';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

const asphalt = '#2e353a';
const asphaltAlt = '#363d42';
const rim = '#dfd5c0';
const gold = '#f5a54a';
const signal = '#4cf0d6';
const mudSurface = '#422914';
const mudEdge = '#614125';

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

function stripe(surface: ColoredSurface, start: number, end: number, side: number, width: number, y: number, color: string, stepLen = 3.2) {
  const steps = Math.max(1, Math.ceil((end - start) / stepLen));
  let a = raceAt(start);
  for (let i = 1; i <= steps; i += 1) {
    const b = raceAt(start + ((end - start) * i) / steps);
    surface.quad(offset(a, side - width / 2, y), offset(b, side - width / 2, y), offset(b, side + width / 2, y), offset(a, side + width / 2, y), color);
    a = b;
  }
}

function rail(from: Point3, to: Point3, size: number, color: string): ColoredPart {
  const direction = new THREE.Vector3(...to).sub(new THREE.Vector3(...from));
  const len = Math.max(0.05, direction.length());
  const geometry = new THREE.BoxGeometry(size, len, size);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
  return { geometry, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], color };
}

function buildTerrain() {
  const surface = new ColoredSurface();
  const n = 148;
  const m = 116;
  const points = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j): Point3 => {
      const lx = -215 + (i * 425) / n;
      const lz = -162 + (j * 318) / m;
      const x = RACE_ORIGIN.x + lx * RACE_SCALE;
      const z = RACE_ORIGIN.z + lz * RACE_SCALE;
      const near = projectRace(x, z);
      const cliff = raceCliffAt(near.distance, near.side);
      const drop = Math.max(0, Math.min(1, (near.gap - near.half - 4.2) / 30));
      const valley = -12 + 8 * Math.sin(lx * 0.036 + lz * 0.022) ** 2 + 5 * Math.sin(lz * 0.068 - lx * 0.029);
      const bridgeGap = Math.max(0, Math.min(1, (near.distance - RACE_BRIDGE.from) / 18, (RACE_BRIDGE.to - near.distance) / 18));
      const ravine = bridgeGap * Math.max(0, Math.min(1, (near.half + 26 - near.gap) / 9));

      let y = (near.y - 0.52) * (1 - drop) + valley * drop;
      if (cliff && near.gap > near.half + 1.0) {
        const edgeDist = near.gap - near.half - 1.0;
        const plunge = Math.min(cliff.depth + 8, edgeDist * 2.15 + edgeDist * edgeDist * 0.055);
        y = Math.min(y, near.y - plunge);
      }
      y = y * (1 - ravine) - 24 * ravine;
      return [x, y, z];
    })
  );

  const grass = ['#4b614e', '#405648', '#566b56', '#4d6558', '#5d6b57'];
  const rock = ['#5a5f61', '#4c5154', '#636664', '#504b44'];
  const chasm = ['#2c3336', '#252b2f', '#343b3e'];

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < m; j += 1) {
      const a = points[i][j];
      const b = points[i][j + 1];
      const c = points[i + 1][j + 1];
      const d = points[i + 1][j];
      const slope = Math.abs(a[1] - c[1]) + Math.abs(b[1] - d[1]);
      const palette = a[1] < -2 ? chasm : slope > 3.6 || a[1] > 32 ? rock : grass;
      surface.triangle(a, b, c, palette[(i * 7 + j * 3) % palette.length]);
      surface.triangle(a, c, d, palette[(i * 7 + j * 3 + (i % 2)) % palette.length]);
    }
  }
  return surface.geometry();
}

function buildTrackModels() {
  const road = new ColoredSurface();
  const accents = new ColoredSurface();
  const mud = new ColoredSurface();
  const guard: ColoredPart[] = [];
  const scenery: ColoredPart[] = [];

  for (let i = 0; i < RACE_POINTS.length; i += 1) {
    const a = RACE_POINTS[i];
    const b = RACE_POINTS[(i + 1) % RACE_POINTS.length];
    road.quad(
      offset(a, -a.half, 0),
      offset(b, -b.half, 0),
      offset(b, b.half, 0),
      offset(a, a.half, 0),
      i % 3 === 0 ? asphaltAlt : asphalt
    );

    const bend = raceAngle(b.yaw - a.yaw);

    for (const side of [ROAD_RIGHT, ROAD_LEFT]) {
      const edge = (p: RacePoint, swell: number, y: number) => offset(p, side * (p.half + swell), y);
      const isCliff = Boolean(raceCliffAt(a.distance, side));
      const overBridge = a.distance > RACE_BRIDGE.from && a.distance < RACE_BRIDGE.to;

      // Dirt rally shoulder
      road.quad(
        edge(a, 0, -0.002),
        edge(b, 0, -0.002),
        edge(b, RACE_SHOULDER, -0.14),
        edge(a, RACE_SHOULDER, -0.14),
        isCliff ? '#6e4e35' : '#80694f'
      );

      // Edge line
      accents.quad(
        edge(a, -0.35, 0.022),
        edge(b, -0.35, 0.022),
        edge(b, -0.58, 0.022),
        edge(a, -0.58, 0.022),
        isCliff ? '#e85d3f' : rim
      );

      if (isCliff) {
        // Drop-off sheer rock lip beneath the road edge (NO solid guardrail — real falling danger!)
        road.quad(
          edge(a, RACE_SHOULDER, -0.14),
          edge(b, RACE_SHOULDER, -0.14),
          edge(b, RACE_SHOULDER + 2.4, -18),
          edge(a, RACE_SHOULDER + 2.4, -18),
          '#3e3934'
        );
        // Sparse red/white danger stakes so Driver sees cliff edge when not blinded by mud
        if (i % 3 === 0) {
          guard.push(box([0.16, 0.85, 0.16], edge(a, RACE_SHOULDER - 0.15, 0.36), '#f0ece1'));
          guard.push(box([0.18, 0.24, 0.18], edge(a, RACE_SHOULDER - 0.15, 0.68), '#e63e2e'));
        }
      } else {
        // Solid mountain guardrail on non-cliff edges
        const guardColor = overBridge ? '#c8cfc5' : i % 4 < 2 ? '#b4beb5' : '#73807b';
        guard.push(rail(edge(a, RACE_SHOULDER, 0.58), edge(b, RACE_SHOULDER, 0.58), 0.16, guardColor));
        guard.push(box([0.19, 0.85, 0.19], edge(a, RACE_SHOULDER, 0.32), '#2b3438'));
        if (i % 2 === 0) {
          guard.push(box([0.2, 0.2, 0.2], edge(a, RACE_SHOULDER - 0.04, 0.74), side === ROAD_RIGHT ? '#f5a54a' : '#8ef0d0'));
        }
      }

      if (overBridge) {
        guard.push(rail(edge(a, 1.35, -0.45), edge(b, 1.35, -0.45), 0.68, '#a8afa0'));
        if (i % 2 === 0) {
          guard.push(box([1.2, 48, 1.4], edge(a, 0.2, -24.3), '#75827a'));
        }
      }

      // Outer-corner bright yellow/black rally chevron signs for intense speed & turn readability!
      if (i % 3 === 0 && Math.abs(bend) > 0.045 && Math.sign(-bend) === side) {
        const [cx, cy, cz] = edge(a, RACE_SHOULDER + 0.65, 1.45);
        guard.push(box([0.14, 1.85, 0.14], [cx, cy - 0.7, cz], '#252a2c'));
        guard.push(box([1.5, 0.78, 0.1], [cx, cy + 0.25, cz], i % 6 === 0 ? '#f7c52a' : '#1b1d1f', [0, a.yaw, 0]));
        guard.push(box([1.2, 0.26, 0.12], [cx, cy + 0.25, cz], i % 6 === 0 ? '#1b1d1f' : '#f7c52a', [0, a.yaw, 0]));
      }

      // Roadside speed-sense km marker stakes
      if (!isCliff && i % 4 === 1) {
        const [sx, sy, sz] = edge(a, RACE_SHOULDER + 2.2, 0.9);
        scenery.push(box([0.14, 2.2, 0.14], [sx, sy, sz], '#ece4cf'));
        scenery.push(box([0.18, 0.3, 0.18], [sx, sy + 0.78, sz], '#d9692b'));
      }

      // Pine trees & boulders on non-cliff mountain walls
      if (!isCliff && !overBridge && i % 6 === 2) {
        const spread = 8.5 + (i % 5) * 1.4;
        const [x, y, z] = edge(a, spread, -0.8);
        const h = 5.5 + (i % 4) * 1.4;
        scenery.push({ geometry: new THREE.CylinderGeometry(0.2, 0.32, h * 0.65, 6), at: [x, y + h * 0.3, z], color: '#534131' });
        for (const [layer, r] of [[0, 1.3], [1, 1.0], [2, 0.72]]) {
          scenery.push({
            geometry: new THREE.ConeGeometry((r * h) / 4.2, h * 0.56, 7),
            at: [x, y + h * (0.45 + layer * 0.19), z],
            color: layer === 2 ? '#3e6e54' : '#2f5442',
          });
        }
      }
      if (!isCliff && !overBridge && i % 8 === 5) {
        const [x, y, z] = edge(a, 7.2 + (i % 3) * 1.6, 0.2);
        const h = 3.6 + (i % 4) * 1.1;
        scenery.push({
          geometry: new THREE.DodecahedronGeometry(1),
          at: [x, y + h * 0.3, z],
          color: i % 2 ? '#596360' : '#6c736b',
          scale: [2.4 + (i % 3) * 0.7, h * 0.62, 2.2],
          rotation: [0.16, i * 0.42, 0.12],
        });
      }
    }
  }

  // Center dashed line
  for (let s = 38; s < RACE_LENGTH; s += 13) stripe(accents, s, s + 5.8, 0, 0.16, 0.028, '#d4cdb8');

  // Checkered Start / Finish line & 3 wide team grid boxes
  for (let row = 0; row < 2; row += 1) {
    for (let lane = -12; lane < 12; lane += 1) {
      stripe(accents, RACE_START + row * 0.9, RACE_START + (row + 1) * 0.9, lane + 0.5, 1, 0.036, (lane + row) % 2 === 0 ? '#f4ead2' : '#1b2429');
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const startD = RACE_START - i * 3.2;
    const laneX = (i - 1) * 4.2;
    stripe(accents, startD - 4.8, startD - 0.3, laneX - 1.55, 0.14, 0.032, '#f5c063');
    stripe(accents, startD - 4.8, startD - 0.3, laneX + 1.55, 0.14, 0.032, '#f5c063');
    stripe(accents, startD - 0.55, startD - 0.25, laneX, 3.24, 0.032, '#f5c063');
  }

  // Mud puddle 3D meshes!
  for (const zone of RACE_MUD_ZONES) {
    const center = zone.at * RACE_LENGTH;
    stripe(mud, center - zone.length / 2, center + zone.length / 2, zone.side, zone.width + 1.4, 0.024, mudEdge, 4);
    stripe(mud, center - zone.length / 2 + 2.5, center + zone.length / 2 - 2.5, zone.side, zone.width, 0.036, mudSurface, 4);
    // Mud tire-track streaks trailing out of the puddle
    stripe(mud, center + zone.length / 2, center + zone.length / 2 + 18, zone.side - 1.1, 0.55, 0.022, '#3d2817', 5);
    stripe(mud, center + zone.length / 2, center + zone.length / 2 + 18, zone.side + 1.1, 0.55, 0.022, '#3d2817', 5);
  }

  // Nitro boost strips
  for (const pad of RACE_PADS) {
    const start = pad.at * RACE_LENGTH;
    stripe(accents, start - RACE_PAD_LENGTH / 2, start + RACE_PAD_LENGTH / 2, pad.side, RACE_PAD_WIDTH, 0.032, '#136064', 4);
    for (let i = -3; i <= 3; i += 1) {
      const base = start + i * 2.0;
      const pL = raceAt(base, pad.side - 2.1);
      const pC = raceAt(base + 1.4, pad.side);
      const pR = raceAt(base, pad.side + 2.1);
      accents.triangle([pL.x, pL.y + 0.06, pL.z], [pC.x, pC.y + 0.06, pC.z], [pR.x, pR.y + 0.06, pR.z], signal);
    }
  }

  // Sharp corner apex red/white rally curbs
  for (let s = 32; s < RACE_LENGTH - 6; s += 4.6) {
    const here = raceAt(s);
    const turn = raceAngle(raceAt(s + 30).yaw - here.yaw);
    if (Math.abs(turn) < 0.28) continue;
    const side = Math.sign(turn);
    stripe(accents, s, s + 4.5, side * (here.half - 1.0), 0.72, 0.03, Math.floor(s / 4.6) % 2 === 0 ? '#d8472e' : '#f2ebd9', 2.4);
  }

  // Boulders with bright orange hazard cones
  for (const rock of RACE_BOULDERS) {
    scenery.push({
      geometry: new THREE.DodecahedronGeometry(1),
      at: [rock.x, rock.y + rock.radius * 0.36, rock.z],
      color: '#6b675e',
      scale: [rock.radius, rock.radius * 0.78, rock.radius],
      rotation: [0.16, rock.yaw, 0.2],
    });
    const roadPt = raceAt(rock.distance);
    for (const lead of [-8, 5]) {
      const marker = raceAt(rock.distance + lead, rock.side * (roadPt.half - 0.6));
      scenery.push({ geometry: new THREE.ConeGeometry(0.28, 0.85, 8), at: [marker.x, marker.y + 0.42, marker.z], color: '#ff7029' });
    }
  }

  // Cliff edge banner markers before each major chasm
  for (const cliff of RACE_CLIFFS) {
    const warn = raceAt(cliff.from - 14, cliff.side * (raceAt(cliff.from - 14).half + 0.9));
    guard.push(box([0.2, 2.5, 0.2], [warn.x, warn.y + 1.2, warn.z], '#1d2224'));
    guard.push(box([1.8, 0.8, 0.14], [warn.x, warn.y + 2.1, warn.z], '#e53d2d', [0, warn.yaw, 0]));
  }

  // Distant jagged mountain peaks framing the valley horizon
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    const x = RACE_ORIGIN.x + Math.cos(a) * (210 + (i % 3) * 20) * RACE_SCALE;
    const z = RACE_ORIGIN.z + Math.sin(a) * (162 + (i % 3) * 16) * RACE_SCALE;
    scenery.push({
      geometry: new THREE.ConeGeometry(1, 1, 5),
      at: [x, 12, z],
      scale: [(32 + (i % 4) * 9) * RACE_SCALE, 95 + (i % 5) * 28, 36 * RACE_SCALE],
      rotation: [0, a, 0],
      color: i % 2 ? '#4d5d63' : '#586d70',
    });
  }

  return {
    road: road.geometry(),
    accents: accents.geometry(),
    mud: mud.geometry(),
    ground: buildTerrain(),
    guard: mergeColoredParts(guard),
    scenery: mergeColoredParts(scenery),
  };
}

function CourseSign({ text, width, position, height = 1.1, back = false }: { text: string; width: number; position: Point3; height?: number; back?: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#142a2e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#f5a54a';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 752, 112);
      ctx.fillStyle = '#fff0d6';
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 384, 66, 710);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={[0, back ? Math.PI : 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

function Gantry({ start, width, title, signWidth, night = false }: { start: boolean; width: number; title: string; signWidth: number; night?: boolean }) {
  const color = start ? '#1f3338' : '#425052';
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width, 0, 0]}>
          <mesh position={[0, 2.35, 0]}><boxGeometry args={[0.5, 4.8, 0.6]} /><meshStandardMaterial color={color} roughness={0.72} /></mesh>
          <mesh position={[0, 0.34, 0]}><boxGeometry args={[0.88, 0.68, 0.96]} /><meshStandardMaterial color="#8f7f68" /></mesh>
          <mesh position={[0, 4.1, -0.35]}><boxGeometry args={[0.32, 0.18, 0.12]} /><meshBasicMaterial color={start ? gold : signal} /></mesh>
        </group>
      ))}
      <mesh position={[0, 4.45, 0]}><boxGeometry args={[width * 2 + 0.6, 0.48, 0.56]} /><meshStandardMaterial color={color} /></mesh>
      <mesh position={[0, 4.76, 0]}><boxGeometry args={[width * 2 + 0.72, 0.08, 0.74]} /><meshBasicMaterial color={start ? gold : '#9ee5d2'} /></mesh>
      <CourseSign text={title} width={signWidth} position={[0, 4.48, -0.3]} height={start ? 1.05 : 0.8} back />
      {night && <pointLight color="#ffe1ad" intensity={26} distance={11} position={[0, 3.8, -1.3]} />}
    </>
  );
}

const checkpoints = [
  { frac: 0.16, title: '1 / Vực Dốc Đông' },
  { frac: 0.28, title: '2 / Tay Áo Thượng' },
  { frac: 0.40, title: '3 / Sống Lưng Mây' },
  { frac: 0.52, title: '4 / Cầu Đá Trắng' },
  { frac: 0.66, title: '5 / Đèo Bắc' },
  { frac: 0.81, title: '6 / Chữ S Tử Thần' },
];

export function RaceCourse() {
  const models = useMemo(buildTrackModels, []);
  useEffect(() => () => Object.values(models).forEach((geometry) => geometry.dispose()), [models]);

  return (
    <group name="Deo May Rally 2P mountain course">
      <mesh geometry={models.ground}><meshStandardMaterial vertexColors roughness={0.96} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.road}><meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.mud}><meshStandardMaterial vertexColors roughness={0.28} metalness={0.08} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.accents}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.guard}><meshStandardMaterial vertexColors roughness={0.72} /></mesh>
      <mesh geometry={models.scenery}><meshStandardMaterial vertexColors roughness={0.92} /></mesh>
      {/* Misty canyon river far below the cliffs */}
      <mesh position={[RACE_ORIGIN.x, -23.5, RACE_ORIGIN.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[480 * RACE_SCALE, 380 * RACE_SCALE]} />
        <meshStandardMaterial color="#3c5659" roughness={0.38} metalness={0.18} />
      </mesh>
      {[{ distance: RACE_START + 0.5, title: `${RACE_NAME} Rally · 2 Người` }, ...checkpoints.map((c) => ({ distance: c.frac * RACE_LENGTH + RACE_START, title: c.title }))].map(({ distance, title }, index) => {
        const p = raceAt(distance);
        return (
          <group key={distance} position={[p.x, p.y, p.z]} rotation={[0, p.yaw, 0]}>
            <Gantry start={index === 0} width={p.half + 1.65} title={title} signWidth={index === 0 ? 9.4 : 6.4} />
          </group>
        );
      })}
    </group>
  );
}

export function RaceEntrance() {
  const y = getTerrainHeight(RACE_GATE.x, RACE_GATE.z);
  return (
    <group name="Deo May race entrance" position={[RACE_GATE.x, y, RACE_GATE.z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, -0.003, 0.67]}><boxGeometry args={[8.72, 0.082, 8.99]} /><meshStandardMaterial color={asphalt} roughness={0.91} /></mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 4.1, 0.05, 0.6]}><boxGeometry args={[0.11, 0.025, 8.77]} /><meshStandardMaterial color={rim} /></mesh>
      ))}
      <mesh position={[0, 0.048, -1.31]}><boxGeometry args={[7.8, 0.022, 0.33]} /><meshBasicMaterial color={signal} /></mesh>
      <Gantry start width={4.28} title="Đèo Mây Rally · 2P" signWidth={5.3} night />
    </group>
  );
}
