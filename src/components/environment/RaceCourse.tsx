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

// Hard-to-read wet forest earth colors that blend closely with dark mountain undergrowth!
const dirtA = '#3b2e22';
const dirtB = '#32261c';
const rutColor = '#281d14';
const shoulderColor = '#3f3827';
const gold = '#e5a452';
const signal = '#4cf0d6';
const mudSurface = '#2c190c';
const mudEdge = '#442c17';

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
  const n = 156;
  const m = 124;
  const points = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j): Point3 => {
      const lx = -240 + (i * 480) / n;
      const lz = -175 + (j * 345) / m;
      const x = RACE_ORIGIN.x + lx * RACE_SCALE;
      const z = RACE_ORIGIN.z + lz * RACE_SCALE;
      const near = projectRace(x, z);
      const cliff = raceCliffAt(near.distance, near.side);
      const oppCliff = raceCliffAt(near.distance, -near.side);
      const drop = Math.max(0, Math.min(1, (near.gap - near.half - 3.6) / 28));
      const valley = -14 + 10 * Math.sin(lx * 0.032 + lz * 0.021) ** 2 + 7 * Math.sin(lz * 0.062 - lx * 0.028);
      const bridgeGap = Math.max(0, Math.min(1, (near.distance - RACE_BRIDGE.from) / 16, (RACE_BRIDGE.to - near.distance) / 16));
      const ravine = bridgeGap * Math.max(0, Math.min(1, (near.half + 28 - near.gap) / 8));

      let y = (near.y - 0.45) * (1 - drop) + valley * drop;
      // Sheer cliff drop-offs plunging down into dark chasms!
      if (cliff && near.gap > near.half + 0.9) {
        const edgeDist = near.gap - near.half - 0.9;
        const plunge = Math.min(cliff.depth + 10, edgeDist * 2.35 + edgeDist * edgeDist * 0.06);
        y = Math.min(y, near.y - plunge);
      } else if (oppCliff && near.gap > near.half + 1.8 && near.gap < near.half + 24) {
        // Steep towering mountain wall rising opposite each cliff edge!
        const wallRise = Math.min(24, (near.gap - near.half - 1.8) * 1.45);
        y = Math.max(y, near.y + wallRise);
      }
      y = y * (1 - ravine) - 26 * ravine;
      return [x, y, z];
    })
  );

  // Dark mossy mountain-forest floor palette (blends with the muddy trail to reduce readability!)
  const moss = ['#283628', '#223025', '#2e3a27', '#253328', '#333d29'];
  const rock = ['#3e4240', '#333736', '#494943', '#38322c'];
  const chasm = ['#1b2123', '#161c1e', '#23282b'];

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < m; j += 1) {
      const a = points[i][j];
      const b = points[i][j + 1];
      const c = points[i + 1][j + 1];
      const d = points[i + 1][j];
      const slope = Math.abs(a[1] - c[1]) + Math.abs(b[1] - d[1]);
      const palette = a[1] < -4 ? chasm : slope > 3.2 || a[1] > 42 ? rock : moss;
      surface.triangle(a, b, c, palette[(i * 7 + j * 3) % palette.length]);
      surface.triangle(a, c, d, palette[(i * 7 + j * 3 + (i % 2)) % palette.length]);
    }
  }
  return surface.geometry();
}

function isClearOfRoad(x: number, z: number, minPad = 2.4) {
  const proj = projectRace(x, z);
  return proj.gap > proj.half + minPad;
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
    const overBridge = a.distance > RACE_BRIDGE.from && a.distance < RACE_BRIDGE.to;
    const baseRoad = overBridge ? '#4a3827' : i % 3 === 0 ? dirtA : dirtB;
    road.quad(offset(a, -a.half, 0), offset(b, -b.half, 0), offset(b, b.half, 0), offset(a, a.half, 0), baseRoad);

    // Subtle dark muddy wheel ruts instead of bright center lines!
    if (!overBridge) {
      road.quad(offset(a, -1.65, 0.012), offset(b, -1.65, 0.012), offset(b, -0.75, 0.012), offset(a, -0.75, 0.012), rutColor);
      road.quad(offset(a, 0.75, 0.012), offset(b, 0.75, 0.012), offset(b, 1.65, 0.012), offset(a, 1.65, 0.012), rutColor);
    }

    const bend = raceAngle(b.yaw - a.yaw);

    for (const side of [ROAD_RIGHT, ROAD_LEFT]) {
      const edge = (p: RacePoint, swell: number, y: number) => offset(p, side * (p.half + swell), y);
      const isCliff = Boolean(raceCliffAt(a.distance, side));

      // Mossy dirt shoulder blending straight into the forest floor
      road.quad(edge(a, 0, -0.002), edge(b, 0, -0.002), edge(b, RACE_SHOULDER, -0.15), edge(a, RACE_SHOULDER, -0.15), isCliff ? '#4d3624' : shoulderColor);

      if (isCliff) {
        // Sheer dark rock face under cliff edge (NO guardrail!)
        road.quad(edge(a, RACE_SHOULDER, -0.15), edge(b, RACE_SHOULDER, -0.15), edge(b, RACE_SHOULDER + 2.6, -20), edge(a, RACE_SHOULDER + 2.6, -20), '#2b2621');
        // Sparse red/white wooden cliff stakes (only visible close up in the mist!)
        if (i % 4 === 0) {
          guard.push(box([0.14, 0.82, 0.14], edge(a, RACE_SHOULDER - 0.12, 0.34), '#d8cfc0'));
          guard.push(box([0.16, 0.24, 0.16], edge(a, RACE_SHOULDER - 0.12, 0.64), '#c93828'));
        }
      } else if (overBridge) {
        // Rustic timber bridge railing & piers
        guard.push(rail(edge(a, RACE_SHOULDER, 0.62), edge(b, RACE_SHOULDER, 0.62), 0.18, '#6e5239'));
        guard.push(box([0.24, 1.0, 0.24], edge(a, RACE_SHOULDER, 0.4), '#4f3a27'));
        if (i % 2 === 0) guard.push(box([1.1, 52, 1.2], edge(a, 0.2, -26.2), '#46382b'));
      } else {
        // Low rustic log bank on forest sides (blends in naturally!)
        if (i % 2 === 0) {
          guard.push(rail(edge(a, RACE_SHOULDER, 0.36), edge(b, RACE_SHOULDER, 0.36), 0.2, '#473628'));
        }
        // Subtle weathered guide post every ~60m
        if (i % 8 === 0) {
          guard.push(box([0.13, 0.88, 0.13], edge(a, RACE_SHOULDER - 0.08, 0.4), '#695c48'));
          guard.push(box([0.15, 0.14, 0.15], edge(a, RACE_SHOULDER - 0.08, 0.78), '#d9c08c'));
        }
      }

      // Small weathered hairpin chevron markers ONLY on the sharpest corners (hidden until close in fog)
      if (i % 4 === 0 && Math.abs(bend) > 0.085 && Math.sign(-bend) === side) {
        const [cx, cy, cz] = edge(a, RACE_SHOULDER + 0.55, 1.25);
        guard.push(box([0.12, 1.65, 0.12], [cx, cy - 0.6, cz], '#252420'));
        guard.push(box([1.15, 0.58, 0.09], [cx, cy + 0.2, cz], '#24221d', [0, a.yaw, 0]));
        guard.push(box([0.85, 0.2, 0.11], [cx, cy + 0.2, cz], '#d99e26', [0, a.yaw, 0]));
      }

      // Dense towering pine trees & gnarled forest canopy right along non-cliff edges!
      if (!isCliff && !overBridge && i % 2 === 0) {
        const spread = 3.2 + (i % 5) * 1.45;
        const [tx, ty, tz] = edge(a, spread, -0.4);
        if (isClearOfRoad(tx, tz, 2.5)) {
          const h = 7.5 + (i % 5) * 2.2;
          scenery.push({ geometry: new THREE.CylinderGeometry(0.24, 0.42, h * 0.62, 6), at: [tx, ty + h * 0.28, tz], color: '#3b2c1f' });
          for (const [layer, r] of [[0, 1.6], [1, 1.25], [2, 0.88]]) {
            scenery.push({
              geometry: new THREE.ConeGeometry((r * h) / 4.3, h * 0.55, 6),
              at: [tx, ty + h * (0.42 + layer * 0.19), tz],
              color: layer === 2 ? '#254230' : layer === 1 ? '#1c3627' : '#162b1f',
            });
          }
        }
      }

      // Second deeper row of giant mountain pines to make switchbacks genuinely blind!
      if (!isCliff && !overBridge && i % 3 === 1) {
        const spread2 = 9.8 + (i % 4) * 3.1;
        const [tx, ty, tz] = edge(a, spread2, -0.6);
        if (isClearOfRoad(tx, tz, 2.8)) {
          const h = 11 + (i % 4) * 2.8;
          scenery.push({ geometry: new THREE.CylinderGeometry(0.32, 0.52, h * 0.6, 6), at: [tx, ty + h * 0.26, tz], color: '#33251a' });
          for (const [layer, r] of [[0, 1.75], [1, 1.32]]) {
            scenery.push({
              geometry: new THREE.ConeGeometry((r * h) / 4.2, h * 0.58, 6),
              at: [tx, ty + h * (0.44 + layer * 0.22), tz],
              color: layer === 1 ? '#1e3829' : '#14261c',
            });
          }
        }
      }

      // Thick dark forest fern/undergrowth bushes hugging the trail edge
      if (!isCliff && !overBridge && i % 3 === 0) {
        const [bx, by, bz] = edge(a, 2.3 + (i % 2) * 0.7, -0.1);
        if (isClearOfRoad(bx, bz, 2.1)) {
          scenery.push({
            geometry: new THREE.DodecahedronGeometry(1),
            at: [bx, by + 0.55, bz],
            color: i % 2 === 0 ? '#243b24' : '#2e4026',
            scale: [1.3 + (i % 3) * 0.3, 0.9, 1.4],
            rotation: [0.1, i * 0.6, 0.12],
          });
        }
      }

      // Steep mossy cliffside boulders on non-cliff walls
      if (!isCliff && !overBridge && i % 5 === 2) {
        const [rx, ry, rz] = edge(a, 5.2 + (i % 3) * 1.4, 0.4);
        if (isClearOfRoad(rx, rz, 2.6)) {
          const h = 4.2 + (i % 4) * 1.6;
          scenery.push({
            geometry: new THREE.DodecahedronGeometry(1),
            at: [rx, ry + h * 0.32, rz],
            color: i % 2 ? '#434640' : '#4f4a3f',
            scale: [2.6 + (i % 3) * 0.8, h * 0.68, 2.4],
            rotation: [0.2, i * 0.44, 0.14],
          });
        }
      }
    }

    // Occasional overarching forest canopy arch blocking overhead light!
    if (!overBridge && i % 16 === 8 && !raceCliffAt(a.distance, ROAD_LEFT) && !raceCliffAt(a.distance, ROAD_RIGHT)) {
      const [ax, ay, az] = offset(a, 0, 5.2);
      scenery.push(box([a.half * 2.1, 1.25, 2.6], [ax, ay, az], '#1c3323', [0.06, a.yaw, 0.04]));
    }
  }

  // Checkered Start / Finish line & 3 grid boxes
  for (let row = 0; row < 2; row += 1) {
    for (let lane = -9; lane < 9; lane += 1) {
      stripe(accents, RACE_START + row * 0.9, RACE_START + (row + 1) * 0.9, lane + 0.5, 1, 0.036, (lane + row) % 2 === 0 ? '#e6dbc0' : '#24201c');
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const startD = RACE_START - i * 3.8;
    const laneX = (i - 1) * 3.5;
    stripe(accents, startD - 4.8, startD - 0.3, laneX - 1.4, 0.12, 0.032, '#e8ae54');
    stripe(accents, startD - 4.8, startD - 0.3, laneX + 1.4, 0.12, 0.032, '#e8ae54');
    stripe(accents, startD - 0.55, startD - 0.25, laneX, 2.9, 0.032, '#e8ae54');
  }

  // 18 Thick muddy forest bogs
  for (const zone of RACE_MUD_ZONES) {
    const center = zone.at * RACE_LENGTH;
    stripe(mud, center - zone.length / 2, center + zone.length / 2, zone.side, zone.width + 1.2, 0.022, mudEdge, 4);
    stripe(mud, center - zone.length / 2 + 2.2, center + zone.length / 2 - 2.2, zone.side, zone.width, 0.034, mudSurface, 4);
  }

  // Nitro boost strips (dimmer teal glow so they pop cleanly inside headlights!)
  for (const pad of RACE_PADS) {
    const start = pad.at * RACE_LENGTH;
    stripe(accents, start - RACE_PAD_LENGTH / 2, start + RACE_PAD_LENGTH / 2, pad.side, RACE_PAD_WIDTH, 0.03, '#0e4c4f', 4);
    for (let i = -3; i <= 3; i += 1) {
      const base = start + i * 2.0;
      const pL = raceAt(base, pad.side - 1.85);
      const pC = raceAt(base + 1.4, pad.side);
      const pR = raceAt(base, pad.side + 1.85);
      accents.triangle([pL.x, pL.y + 0.056, pL.z], [pC.x, pC.y + 0.056, pC.z], [pR.x, pR.y + 0.056, pR.z], signal);
    }
  }

  // Fallen mossy boulders on track shoulders
  for (const rock of RACE_BOULDERS) {
    scenery.push({
      geometry: new THREE.DodecahedronGeometry(1),
      at: [rock.x, rock.y + rock.radius * 0.36, rock.z],
      color: '#524f44',
      scale: [rock.radius, rock.radius * 0.78, rock.radius],
      rotation: [0.16, rock.yaw, 0.2],
    });
  }

  // Small dark warning signs near cliff openings
  for (const cliff of RACE_CLIFFS) {
    const warn = raceAt(cliff.from - 10, cliff.side * (raceAt(cliff.from - 10).half + 0.85));
    guard.push(box([0.16, 2.0, 0.16], [warn.x, warn.y + 0.95, warn.z], '#1d1c19'));
    guard.push(box([1.25, 0.6, 0.1], [warn.x, warn.y + 1.75, warn.z], '#b83226', [0, warn.yaw, 0]));
  }

  // Dark jagged misty mountain peaks ringing the entire forest horizon
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const x = RACE_ORIGIN.x + Math.cos(a) * (235 + (i % 3) * 20) * RACE_SCALE;
    const z = RACE_ORIGIN.z + Math.sin(a) * (175 + (i % 3) * 18) * RACE_SCALE;
    scenery.push({
      geometry: new THREE.ConeGeometry(1, 1, 5),
      at: [x, 10, z],
      scale: [(36 + (i % 4) * 10) * RACE_SCALE, 120 + (i % 5) * 32, 42 * RACE_SCALE],
      rotation: [0, a, 0],
      color: i % 2 ? '#293433' : '#313d3b',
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
      ctx.fillStyle = '#182420';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#e5a452';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 752, 112);
      ctx.fillStyle = '#f5e8cf';
      ctx.font = 'bold 52px system-ui, sans-serif';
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
  const color = start ? '#242f2a' : '#353d38';
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width, 0, 0]}>
          <mesh position={[0, 2.35, 0]}><boxGeometry args={[0.5, 4.8, 0.6]} /><meshStandardMaterial color={color} roughness={0.82} /></mesh>
          <mesh position={[0, 0.34, 0]}><boxGeometry args={[0.88, 0.68, 0.96]} /><meshStandardMaterial color="#615847" /></mesh>
          <mesh position={[0, 4.1, -0.35]}><boxGeometry args={[0.32, 0.18, 0.12]} /><meshBasicMaterial color={start ? gold : signal} /></mesh>
        </group>
      ))}
      <mesh position={[0, 4.45, 0]}><boxGeometry args={[width * 2 + 0.6, 0.48, 0.56]} /><meshStandardMaterial color={color} /></mesh>
      <mesh position={[0, 4.76, 0]}><boxGeometry args={[width * 2 + 0.72, 0.08, 0.74]} /><meshBasicMaterial color={start ? gold : '#7ec2af'} /></mesh>
      <CourseSign text={title} width={signWidth} position={[0, 4.48, -0.3]} height={start ? 1.05 : 0.8} back />
      {night && <pointLight color="#ffe1ad" intensity={26} distance={11} position={[0, 3.8, -1.3]} />}
    </>
  );
}

const checkpoints = [
  { frac: 0.15, title: '1 / Dốc Mù' },
  { frac: 0.28, title: '2 / Đỉnh Sương' },
  { frac: 0.515, title: '3 / Cầu Gỗ Khe Sâu' },
  { frac: 0.68, title: '4 / Rừng Thông Đen' },
  { frac: 0.84, title: '5 / Suối Đen' },
];

export function RaceCourse() {
  const models = useMemo(buildTrackModels, []);
  useEffect(() => () => Object.values(models).forEach((geometry) => geometry.dispose()), [models]);

  return (
    <group name="Deo Rung Mu forest mountain course">
      <mesh geometry={models.ground}><meshStandardMaterial vertexColors roughness={0.97} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.road}><meshStandardMaterial vertexColors roughness={0.94} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.mud}><meshStandardMaterial vertexColors roughness={0.22} metalness={0.12} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.accents}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>
      <mesh geometry={models.guard}><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
      <mesh geometry={models.scenery}><meshStandardMaterial vertexColors roughness={0.95} /></mesh>
      {/* Dark misty river deep inside the forest chasm */}
      <mesh position={[RACE_ORIGIN.x, -25.5, RACE_ORIGIN.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[520 * RACE_SCALE, 420 * RACE_SCALE]} />
        <meshStandardMaterial color="#233436" roughness={0.32} metalness={0.22} />
      </mesh>
      {[{ distance: RACE_START + 0.5, title: `${RACE_NAME} · Rally 2P` }, ...checkpoints.map((c) => ({ distance: c.frac * RACE_LENGTH + RACE_START, title: c.title }))].map(({ distance, title }, index) => {
        const p = raceAt(distance);
        return (
          <group key={distance} position={[p.x, p.y, p.z]} rotation={[0, p.yaw, 0]}>
            <Gantry start={index === 0} width={p.half + 1.5} title={title} signWidth={index === 0 ? 8.8 : 6.0} />
          </group>
        );
      })}
    </group>
  );
}

export function RaceEntrance() {
  const y = getTerrainHeight(RACE_GATE.x, RACE_GATE.z);
  return (
    <group name="Deo Rung Mu race entrance" position={[RACE_GATE.x, y, RACE_GATE.z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, -0.003, 0.67]}><boxGeometry args={[8.72, 0.082, 8.99]} /><meshStandardMaterial color={dirtA} roughness={0.92} /></mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 4.1, 0.05, 0.6]}><boxGeometry args={[0.11, 0.025, 8.77]} /><meshStandardMaterial color="#c9bda3" /></mesh>
      ))}
      <mesh position={[0, 0.048, -1.31]}><boxGeometry args={[7.8, 0.022, 0.33]} /><meshBasicMaterial color={signal} /></mesh>
      <Gantry start width={4.28} title="Đèo Rừng Mù · Rally 2P" signWidth={5.4} night />
    </group>
  );
}
