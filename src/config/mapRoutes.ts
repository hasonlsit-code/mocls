import { CAR_PARK_ROAD, roadDistance } from './mapRides.js';
import { RACE_ACCESS_ROAD, RACE_GATE } from './raceTrack.js';
import { VILLA_AVENUE_Z, VILLAS } from './villaDistrict.js';

export type MapPoint = readonly [x: number, z: number];

interface Route {
  id: string;
  width: number;
  points: readonly MapPoint[];
  corner?: number;
}

type BoundedRoute = Route & { bounds: readonly [number, number, number, number] };

function rounded(points: readonly MapPoint[], cornerRadius = 0.9): MapPoint[] {
  const result: MapPoint[] = [points[0]];
  const toward = (a: MapPoint, b: MapPoint): MapPoint => {
    const t = Math.min(0.32, cornerRadius / Math.hypot(b[0] - a[0], b[1] - a[1]));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  for (let i = 1; i < points.length - 1; i += 1) {
    const corner = points[i];
    const a = toward(corner, points[i - 1]);
    const b = toward(corner, points[i + 1]);
    for (let j = 0; j <= 5; j += 1) {
      const t = j / 5;
      const s = 1 - t;
      result.push([s * s * a[0] + 2 * s * t * corner[0] + t * t * b[0], s * s * a[1] + 2 * s * t * corner[1] + t * t * b[1]]);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

const routes = (entries: readonly Route[]): BoundedRoute[] => entries.map((entry) => {
  const points = rounded(entry.points, entry.corner);
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  return { ...entry, points, bounds: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
});

export const WALK_ROUTES = routes([
  { id: 'gate', width: 2.10, points: [[3.15, 20.2], [3.15, 11.05], [3.04, 9.05], [1.95, 6.65], [1.64, 4.56], [1.3, 3.42]] },
  { id: 'west', width: 1.82, points: [[1.95, 6.65], [-1.8, 6.45], [-4.3, 5.96], [-6.35, 4.22], [-10.34, 4.05]] },
  { id: 'mill', width: 1.31, points: [[-6.35, 4.22], [-7.88, 2.52], [-8.53, 0.16], [-9.20, -2.35], [-9.97, -5.08]] },
  { id: 'north', width: 1.23, points: [[-9.2, -2.35], [-7.15, -4.0], [-6.5, -7.08], [-7.25, -10.88]] },
  { id: 'swing', width: 1.17, points: [[-4.3, 5.96], [-4.59, 6.67], [-4.73, 7.53]] },
  { id: 'east', width: 1.72, points: [[1.95, 6.65], [4.02, 6.63], [4.65, 4.13], [6.42, 2.24], [9.14, 1.87], [11.91, 2.05], [12.84, 1.43]] },
  { id: 'pier', width: 1.24, points: [[9.14, 1.87], [10.35, 0.55], [10.35, -0.84]] },
  { id: 'range', width: 1.14, points: [[4.02, 6.63], [4.93, 7.12], [5.49, 7.79], [6.47, 7.66]] },
  { id: 'cabin', width: 1.29, points: [[1.64, 4.56], [3.78, 3.43], [4.07, 0.66], [3.83, -2.45], [2.23, -3.14], [0.22, -3.18]] },
  { id: 'bulletin', width: 1.20, points: [[-6.35, 4.22], [-5.73, 1.65], [-5.68, -1.50], [-5.2, -3.55]] },
  { id: 'tea', width: 1.38, points: [[3.15, 15.76], [1.77, 16.31], [-0.38, 15.63], [-2.81, 15.52], [-5.43, 15.36], [-7.95, 14.60]] },
  { id: 'cycle', width: 1.34, points: [[3.03, 9.5], [1.8, 9.83], [0.36, 10.31], [-2.6, 11.2], [-5.48, 12.1], [-6.68, 13.12], [-7.10, 14.46], [-7.12, 14.85]] },
  { id: 'garage-walk', width: 1.42, points: [[3.15, 15.76], [5.09, 15.47], [7.08, 15.72], [8.18, 16.34], [9.8, 17.55], [11.1, 17.9]] },
  { id: 'garage-panel', width: 1.13, points: [[10.51, 17.76], [10.51, 19.66], [10.67, 20.53], [11.06, 21.10]] },
  { id: 'east-lot', width: 1.22, points: [[11.91, 2.05], [12.06, 4.25], [14.37, 3.62], [16.15, 3.38], [17.33, 3.31]] },
  { id: 'villa-approach', width: 2.45, points: [[4.07, 0.66], [4.5, -3.55], [4.68, -9.6], [7.15, -13.8], [9.9, -18.2], [10.65, -22.4], [11.2, VILLA_AVENUE_Z + 3.78]] },
  ...VILLAS.map(({ seat, x, z, facing }): Route => ({
    id: `villa-${seat}`, width: 1.35, points: [[x, VILLA_AVENUE_Z - facing * 3.78], [x, z + facing * 3.36]],
  })),
]);

export const VILLA_TURNAROUND = { x: -29.7, z: VILLA_AVENUE_Z, radius: 4.55 } as const;
const villaRoad = routes([{
  id: 'villa-drive', width: 6.2, corner: 3.8,
  points: [[23.7, 5.9], [26.3, 3.3], [26.95, -1.2], [26.25, -7.35], [24.15, -12.3],
    [20.3, -16.5], [15.2, -20.9], [13.2, -24.6], [10.0, -27.2], [6.7, VILLA_AVENUE_Z],
    [VILLA_TURNAROUND.x, VILLA_AVENUE_Z]],
}]);

export const DRIVE_ROUTES = [
  ...routes([
    { id: 'garage', width: 3.85, points: CAR_PARK_ROAD },
    { id: 'race', width: 4.42, points: RACE_ACCESS_ROAD },
  ]),
  ...villaRoad,
];

export function villaTurnaroundEdge(x: number, z: number) {
  return Math.hypot(x - VILLA_TURNAROUND.x, z - VILLA_TURNAROUND.z) - VILLA_TURNAROUND.radius;
}

export function villaRoadEdge(x: number, z: number, limit: number) {
  return Math.min(villaTurnaroundEdge(x, z), routeDistance(x, z, villaRoad, limit));
}

export const RESERVED_PLOTS = [
  { name: 'Quỹ đất Tây', x: -10.75, z: 14.05, halfX: 2.9, halfZ: 2.65, height: 0.55, sign: { x: -8.14, z: 13.37, yaw: Math.PI / 2 } },
  { name: 'Quỹ đất Bắc', x: -7.24, z: -13.14, halfX: 3.23, halfZ: 2.47, height: -0.04, sign: { x: -6.16, z: -10.95, yaw: 0 } },
  { name: 'Quỹ đất Đông', x: 18.27, z: 1.30, halfX: 3.26, halfZ: 2.12, height: 0.56, sign: { x: 19.38, z: 3.23, yaw: 0 } },
] as const;

export const WAYFINDING = [
  { x: 5.05, z: 14.37, yaw: 0, rows: [{ label: 'Lửa trại · Anh Em Home', arrow: '↑' }, { label: 'Bãi xe đạp · Quầy trà', arrow: '←' }, { label: 'Gara · Đèo Mây', arrow: '→' }] },
  { x: 0.37, z: 7.77, yaw: 0.12, rows: [{ label: 'Lửa trại · Nhà gỗ', arrow: '↑' }, { label: 'Anh Em Home · Cối xay', arrow: '←' }, { label: 'Hồ cá · Sân bắn', arrow: '→' }] },
  { x: -6.8, z: 5.39, yaw: 1.57, rows: [{ label: 'Anh Em Home', arrow: '↑' }, { label: 'Bảng tin · Cối xay', arrow: '→' }] },
  { x: 8.63, z: 2.98, yaw: 1.21, rows: [{ label: 'Chòi ngắm thác', arrow: '↑' }, { label: 'Cầu gỗ · Hồ cá', arrow: '←' }] },
  { x: 11.16, z: 13.38, yaw: 0.5, rows: [{ label: 'Đèo Mây', arrow: '↑' }, { label: 'Gara Anh Em', arrow: '→' }] },
  { x: 2.01, z: 19.44, yaw: Math.PI, rows: [{ label: 'Lối ra cổng', arrow: '↑' }] },
  { x: 22.85, z: 9.1, yaw: -0.72, rows: [{ label: 'Khu biệt thự Anh Em', arrow: '↑' }, { label: 'Đèo Mây', arrow: '→' }] },
  { x: 29.6, z: -7.65, yaw: -0.47, rows: [{ label: 'Đại lộ biệt thự', arrow: '↑' }] },
  { x: 5.67, z: -8.80, yaw: 0, rows: [{ label: 'Khu biệt thự Anh Em', arrow: '↑' }] },
] as const;

export const MAP_DESTINATIONS = [
  { id: 'gate', name: 'Cổng Bình Nguyên', at: [3.15, 10.95], hint: 'Từ quảng trường, đi theo lối đất về phía nam.' },
  { id: 'fire', name: 'Lửa trại', at: [0, 0], hint: 'Qua cổng và đi thẳng theo lối đất.' },
  { id: 'lodge', name: 'Anh Em Home', at: [-13.9, 4.05], hint: 'Từ quảng trường, rẽ sang nhánh phía tây.' },
  { id: 'pond', name: 'Hồ cá và chòi ngắm thác', at: [11.5, 0.42], hint: 'Từ quảng trường, rẽ sang nhánh phía đông.' },
  { id: 'range', name: 'Sân bắn', at: [6.35, 5.15], hint: 'Đi nhánh phía đông và theo biển ở lối rẽ đầu tiên.' },
  { id: 'mill', name: 'Cối xay gió', at: [-10.35, -6.8], hint: 'Đi nhánh tây, rẽ về phía bắc trước Anh Em Home.' },
  { id: 'tea', name: 'Quầy trà và bãi xe đạp', at: [-2.65, 14.64], hint: 'Theo lối đất phía tây của cổng.' },
  { id: 'garage', name: 'Gara Anh Em', at: [17.5, 17.9], hint: 'Theo đường nhựa từ sân trước cổng đến cửa cuốn.' },
  { id: 'race', name: 'Đèo Mây', at: [RACE_GATE.x, RACE_GATE.z], hint: 'Từ gara, chạy theo đường nhựa vòng phía bắc.' },
  { id: 'villas', name: 'Khu biệt thự Anh Em', at: [-11.8, VILLA_AVENUE_Z], hint: 'Từ gara, theo đường hướng Đèo Mây rồi rẽ vào đại lộ biệt thự. Cuối đường có chỗ quay đầu. Đi bộ có thể theo lối đất phía đông nhà gỗ.' },
] as const;

export function routeDistance(x: number, z: number, network: readonly BoundedRoute[], limit = Infinity) {
  let nearest = limit;
  for (const { bounds: [minX, maxX, minZ, maxZ], points, width } of network) {
    const half = width / 2;
    const dx = Math.max(minX - x, x - maxX, 0);
    const dz = Math.max(minZ - z, z - maxZ, 0);
    if (Math.max(dx, dz) - half >= nearest) continue;
    nearest = Math.min(nearest, roadDistance(x, z, points) - half);
  }
  return nearest;
}
