import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { DRIVE_ROUTES, RESERVED_PLOTS, WALK_ROUTES, WAYFINDING, type MapPoint } from '../../config/mapRoutes';
import { getWalkingHeight } from '../../config/world';
import { mergeColoredParts, type ColoredPart, type Point3 } from '../../utils/coloredGeometry';
import { box } from './LandmarkModels';

type Sample = { x: number; z: number; nx: number; nz: number };

function measure(points: readonly MapPoint[]) {
  const distance = [0];
  for (let i = 1; i < points.length; i += 1) {
    distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const length = distance[distance.length - 1];
  const raw = (at: number): MapPoint => {
    const d = THREE.MathUtils.clamp(at, 0, length);
    const i = Math.max(1, distance.findIndex((end, index) => index > 0 && end >= d));
    const t = (d - distance[i - 1]) / (distance[i] - distance[i - 1]);
    return [THREE.MathUtils.lerp(points[i - 1][0], points[i][0], t), THREE.MathUtils.lerp(points[i - 1][1], points[i][1], t)];
  };
  return {
    length,
    at(d: number): Sample {
      const [x, z] = raw(d);
      const a = raw(d - 0.14);
      const b = raw(d + 0.14);
      const tangent = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x, z, nx: (b[1] - a[1]) / tangent, nz: (a[0] - b[0]) / tangent };
    },
  };
}

class Paving {
  private positions: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();

  private point(x: number, z: number, height: number) {
    this.positions.push(x, getWalkingHeight(x, z) + height, z);
    this.colors.push(this.tint.r, this.tint.g, this.tint.b);
  }

  quad(a: MapPoint, b: MapPoint, c: MapPoint, d: MapPoint, height: number, color: string) {
    this.tint.set(color);
    for (const p of [a, b, c, a, c, d]) this.point(p[0], p[1], height);
  }

  strip(a: Sample, b: Sample, l: number, r: number, height: number, color: string) {
    const edge = (p: Sample, width: number): MapPoint => [p.x + p.nx * width, p.z + p.nz * width];
    this.quad(edge(a, l), edge(a, r), edge(b, r), edge(b, l), height, color);
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function roads(snow: boolean) {
  const paving = new Paving();
  const markings = new Paving();
  const pavers = snow ? ['#b8b7ae', '#c2bdb3', '#aaa99f'] : ['#a0927d', '#afa18a', '#9a8b77', '#a69a85'];
  const mortar = snow ? '#898e8b' : '#776e5f';
  const stone = snow ? '#c5c9bc' : '#c3ae8e';

  for (const [rank, route] of WALK_ROUTES.entries()) {
    const line = measure(route.points);
    const half = route.width / 2;
    const bed = 0.029 + rank * 0.004;
    for (let start = 0, i = 0; start < line.length; start += 0.42, i += 1) {
      const end = Math.min(line.length, start + 0.42);
      const a = line.at(start);
      const b = line.at(end);
      paving.strip(a, b, -half - 0.07, half + 0.07, bed, mortar);
      paving.strip(a, b, -half - 0.07, -half + 0.065, bed + 0.012, stone);
      paving.strip(a, b, half - 0.065, half + 0.07, bed + 0.012, stone);
      const from = line.at(Math.min(end, start + 0.014));
      const to = line.at(Math.max(start, end - 0.014));
      const seam = i % 2 === 0 ? -half * 0.24 : half * 0.24;
      paving.strip(from, to, -half + 0.08, seam - 0.013, bed + 0.012, pavers[i % pavers.length]);
      paving.strip(from, to, seam + 0.013, half - 0.08, bed + 0.012, pavers[(i + 2) % pavers.length]);
    }
  }

  for (const route of DRIVE_ROUTES) {
    const line = measure(route.points);
    const half = route.width / 2;
    const asphalt = snow ? '#545e61' : '#353e42';
    const top = route.id === 'race' ? 0.115 : 0.11;
    for (let start = 0; start < line.length; start += 0.37) {
      const a = line.at(start);
      const b = line.at(Math.min(line.length, start + 0.37));
      paving.strip(a, b, -half - 0.18, half + 0.18, 0.097, '#79786d');
      paving.strip(a, b, -half, half, top, asphalt);
      if (route.id === 'race' && start < 2.75) continue;
      for (const side of [-1, 1]) {
        markings.strip(a, b, side * (half - 0.12) - 0.031, side * (half - 0.12) + 0.031, top + 0.012, '#e1d9c0');
      }
    }
    for (let start = 2.4; start < line.length - 0.7; start += 1.83) {
      if (route.id === 'garage' && line.at(start).x > 9.45) continue;
      markings.strip(line.at(start), line.at(start + 0.74), -0.045, 0.045, top + 0.012, '#dbb67e');
    }
  }
  for (let z = 16.6; z <= 19.1; z += 0.41) {
    markings.quad([10.15, z], [10.92, z], [10.92, z + 0.21], [10.15, z + 0.21], 0.134, '#e6d5ac');
  }

  // Pavers fan out at the junction where the village paths meet.
  for (let ring = 0; ring < 5; ring += 1) {
    const r0 = ring * 0.39 + 0.016;
    const r1 = r0 + 0.369;
    const sectors = Math.max(8, ring * 8);
    for (let i = 0; i < sectors; i += 1) {
      const start = (i + (ring % 2) * 0.5) * Math.PI * 2 / sectors + 0.016;
      const end = start + Math.PI * 2 / sectors - 0.032;
      const corner = (radius: number, angle: number): MapPoint => [1.95 + Math.cos(angle) * radius, 6.65 + Math.sin(angle) * radius];
      paving.quad(corner(r0, start), corner(r1, start), corner(r1, end), corner(r0, end), 0.103, ring === 4 ? stone : pavers[(ring + i) % pavers.length]);
    }
  }
  return { paving: paving.geometry(), markings: markings.geometry() };
}

type SignRow = { label: string; arrow?: string };

function DirectionSign({ x, z, yaw, rows }: { x: number; z: number; yaw: number; rows: readonly SignRow[] }) {
  const height = rows.length * 0.24 + 0.08;
  const width = rows.length === 1 ? 1.28 : 1.82;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 42 + rows.length * 72;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#243c3e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#ad8d6b';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
      ctx.font = '600 33px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      rows.forEach(({ arrow, label }, index) => {
        const y = 57 + index * 72;
        ctx.fillStyle = '#ecd09b';
        if (arrow) ctx.fillText(arrow, 29, y);
        ctx.fillStyle = '#faf0d9';
        ctx.fillText(label, arrow ? 86 : 32, y, arrow ? 391 : 452);
        if (index < rows.length - 1) {
          ctx.fillStyle = '#536964';
          ctx.fillRect(28, y + 33, 456, 2);
        }
      });
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, [rows]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <group name={rows.map((row) => row.label).join(' / ')} position={[x, getWalkingHeight(x, z), z]} rotation={[0, yaw, 0]}>
    <mesh position={[0, 0.72, -0.086]}><boxGeometry args={[0.13, 1.44, 0.13]} /><meshStandardMaterial color="#544939" roughness={0.83} /></mesh>
    <mesh position={[0, 1.47, 0]}><boxGeometry args={[width + 0.047, height + 0.04, 0.078]} /><meshStandardMaterial color="#514631" /></mesh>
    <mesh position={[0, 1.47, 0.041]}><planeGeometry args={[width, height]} /><meshBasicMaterial map={texture} /></mesh>
  </group>;
}

const lamps: readonly MapPoint[] = [[2.02, 17.93], [4.68, 11.96], [-1.68, 7.56], [-8.98, 4.99], [6.96, 3.29], [9.98, 12.26], [22.38, 6.99]];

function streetscape() {
  const posts: ColoredPart[] = [];
  const bulbs: ColoredPart[] = [];
  for (const [x, z] of lamps) {
    const y = getWalkingHeight(x, z);
    posts.push(box([0.24, 0.13, 0.24], [x, y + 0.07, z], '#938476'));
    posts.push(box([0.09, 1.98, 0.09], [x, y + 0.99, z], '#32413b'));
    posts.push(box([0.34, 0.08, 0.30], [x + 0.11, y + 1.99, z], '#38423a'));
    bulbs.push(box([0.25, 0.052, 0.23], [x + 0.11, y + 1.929, z], '#ffd192'));
  }
  for (const plot of RESERVED_PLOTS) {
    for (const dx of [-plot.halfX, plot.halfX]) for (const dz of [-plot.halfZ, plot.halfZ]) {
      const x = plot.x + dx;
      const z = plot.z + dz;
      const ground = getWalkingHeight(x, z);
      posts.push(box([0.095, 0.37, 0.095], [x, ground + 0.185, z], '#7a634a'));
      bulbs.push(box([0.119, 0.054, 0.119], [x, ground + 0.38, z], '#d6aa76'));
    }
  }
  return { posts: mergeColoredParts(posts), bulbs: mergeColoredParts(bulbs) };
}

export function MapRoads({ snow, night }: { snow: boolean; night: boolean }) {
  const surfaces = useMemo(() => roads(snow), [snow]);
  const details = useMemo(streetscape, []);
  useEffect(() => () => Object.values(surfaces).forEach((mesh) => mesh.dispose()), [surfaces]);
  useEffect(() => () => Object.values(details).forEach((mesh) => mesh.dispose()), [details]);
  return <group name="Bình Nguyên road network">
    <mesh geometry={surfaces.paving} receiveShadow><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.93} /></mesh>
    <mesh geometry={surfaces.markings}><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.77} /></mesh>
    <mesh geometry={details.posts} receiveShadow><meshStandardMaterial vertexColors roughness={0.83} /></mesh>
    <mesh geometry={details.bulbs}><meshStandardMaterial vertexColors emissive="#f4ae58" emissiveIntensity={night ? 0.84 : 0.08} /></mesh>
    {night && [lamps[0], lamps[2], lamps[5]].map(([x, z]) => {
      const position: Point3 = [x, getWalkingHeight(x, z) + 1.7, z];
      return <pointLight key={x} position={position} color="#ffcf93" intensity={5.2} distance={4.5} />;
    })}
    {WAYFINDING.map((sign) => <DirectionSign key={sign.x} {...sign} />)}
    {RESERVED_PLOTS.map((plot) => (
      <DirectionSign key={plot.name} {...plot.sign} rows={[{ label: plot.name }]} />
    ))}
  </group>;
}
