import { Html } from '@react-three/drei';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { BULLETIN_BOARD } from '../../config/world';
import { useBulletinReport } from '../../hooks/useBulletinReport';
import type { GraphicsQuality } from '../../types';
import type { BulletinTab, HanoiReport, NewsReport } from '../../types/bulletin';

type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
const ink = '#f2e8d1';
const faded = '#acb5b0';
const gold = '#edbd82';
const aqua = '#a6d6cb';
const numbers = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Saigon', hour: '2-digit', minute: '2-digit' });

function texture(width: number, height: number, paint: Painter) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx, width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function write(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, bold = false) {
  ctx.font = `${bold ? 700 : 500} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, source: string, width: number, maxLines: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of source.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      if (lines.length === maxLines - 1) {
        while (line && ctx.measureText(`${line}…`).width > width) line = line.slice(0, -1);
        lines.push(`${line}…`);
        return lines;
      }
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function panel(ctx: CanvasRenderingContext2D, width: number, height: number, weather = false) {
  const shade = ctx.createLinearGradient(0, 0, width, height);
  shade.addColorStop(0, weather ? '#244450' : '#343730');
  shade.addColorStop(1, '#172229');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.lineWidth = 3;
  ctx.strokeStyle = weather ? '#5c8680' : '#937052';
  ctx.strokeRect(8, 8, width - 16, height - 16);
  ctx.fillStyle = weather ? '#53756f' : '#6c5746';
  ctx.fillRect(34, 89, width - 68, 2);
  ctx.fillRect(34, height - 62, width - 68, 2);
}

function boardHeader() {
  return texture(1024, 125, (ctx, width, height) => {
    const shade = ctx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, '#673e29');
    shade.addColorStop(1, '#36291f');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#c0915b';
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillStyle = '#f3c78b';
    ctx.fillText('BẢN TIN BÌNH NGUYÊN', width / 2, height / 2 + 5);
    ctx.fillRect(31, 59, 63, 4);
    ctx.fillRect(width - 94, 59, 63, 4);
  });
}

function newspaper(data: NewsReport | null, error: string) {
  return texture(720, 552, (ctx, width, height) => {
    panel(ctx, width, height);
    write(ctx, 'THỜI SỰ', 35, 63, 37, gold, true);
    if (data?.articles.length) {
      for (const [index, article] of data.articles.slice(0, 3).entries()) {
        const top = 123 + index * 117;
        write(ctx, `${article.source}  ·  ${clock.format(article.publishedAt)}`, 36, top, 21, gold, true);
        ctx.font = '700 30px Georgia, serif';
        ctx.fillStyle = ink;
        wrap(ctx, article.title, width - 76, 2).forEach((line, row) => ctx.fillText(line, 36, top + 36 + row * 35));
        if (index < 2) {
          ctx.fillStyle = '#c59c672d';
          ctx.fillRect(36, top + 92, width - 72, 2);
        }
      }
    } else {
      write(ctx, error ? 'Chưa tải được tin mới' : 'Đang nhận tin từ các báo…', 36, 151, 28, ink, true);
      write(ctx, 'VnExpress · VietNamNet', 36, 194, 23, faded);
    }
    write(ctx, 'Bấm để đọc báo', 36, height - 24, 24, gold, true);
    write(ctx, '→', width - 70, height - 24, 28, gold);
  });
}

function weatherSheet(data: HanoiReport | null, error: string) {
  return texture(600, 552, (ctx, width, height) => {
    panel(ctx, width, height, true);
    write(ctx, 'THỜI TIẾT HÀ NỘI', 36, 63, 35, aqua, true);
    const weather = data?.weather;
    const air = data?.air;
    if (weather || air) {
      write(ctx, weather?.temperature == null ? '—' : `${numbers.format(weather.temperature)}°C`, 34, 183, 77, ink, true);
      const humidity = weather?.humidity == null ? '—' : `${numbers.format(weather.humidity)}%`;
      const wind = weather?.wind == null ? '—' : `${numbers.format(weather.wind)} km/h`;
      write(ctx, `Độ ẩm ${humidity}  ·  Gió ${wind}`, 38, 225, 26, faded);
      ctx.fillStyle = '#0c1c2488';
      ctx.beginPath();
      ctx.roundRect(34, 260, width - 68, 137, 13);
      ctx.fill();
      write(ctx, 'US AQI', 54, 303, 25, aqua, true);
      write(ctx, air?.aqi == null ? '—' : String(Math.round(air.aqi)), 54, 371, 54, ink, true);
      write(ctx, `PM2.5   ${air?.pm25 == null ? '—' : numbers.format(air.pm25)} µg/m³`, 223, 312, 24, ink, true);
      write(ctx, `PM10    ${air?.pm10 == null ? '—' : numbers.format(air.pm10)} µg/m³`, 223, 356, 24, ink, true);
      const time = weather?.time ?? air?.time;
      write(ctx, `${time ? `${clock.format(time)}  ·  ` : ''}Open-Meteo / CAMS`, 36, 442, 21, faded);
    } else {
      write(ctx, error ? 'Chưa tải được số liệu' : 'Đang cập nhật số liệu…', 36, 155, 28, ink, true);
      write(ctx, 'Open-Meteo / CAMS', 36, 196, 22, faded);
    }
    write(ctx, 'Bấm để xem chi tiết', 36, height - 24, 24, aqua, true);
    write(ctx, '→', width - 70, height - 24, 28, aqua);
  });
}

interface Props { quality: GraphicsQuality; active: boolean; onOpen: (tab: BulletinTab) => void }

export function CabinBulletinBoard({ quality, active, onOpen }: Props) {
  const [hover, setHover] = useState<BulletinTab | null>(null);
  const news = useBulletinReport('news', active);
  const weather = useBulletinReport('weather', active);
  const header = useMemo(boardHeader, []);
  const newsMap = useMemo(() => newspaper(news.result, news.error), [news.result, news.error]);
  const weatherMap = useMemo(() => weatherSheet(weather.result, weather.error), [weather.result, weather.error]);

  useEffect(() => () => header.dispose(), [header]);
  useEffect(() => () => newsMap.dispose(), [newsMap]);
  useEffect(() => () => weatherMap.dispose(), [weatherMap]);
  useEffect(() => {
    if (!hover) return;
    document.body.style.cursor = 'pointer';
    return () => { document.body.style.cursor = ''; };
  }, [hover]);

  return (
    <group position={[BULLETIN_BOARD.x, 0, BULLETIN_BOARD.z]} rotation={[0, BULLETIN_BOARD.yaw, 0]}>
      {[-1.43, 1.43].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 1.18, -0.035]} castShadow={quality !== 'low'} receiveShadow>
            <boxGeometry args={[0.17, 2.36, 0.19]} />
            <meshStandardMaterial color="#563725" roughness={0.91} />
          </mesh>
          <mesh position={[0, 0.13, -0.035]}>
            <cylinderGeometry args={[0.14, 0.19, 0.26, 7]} />
            <meshStandardMaterial color="#625648" roughness={0.96} flatShading />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.57, 0]} castShadow={quality !== 'low'} receiveShadow>
        <boxGeometry args={[BULLETIN_BOARD.width, 1.73, 0.18]} />
        <meshStandardMaterial color="#765338" roughness={0.89} />
      </mesh>
      <mesh position={[0, 2.45, 0.06]} rotation={[-0.17, 0, 0]} castShadow={quality === 'high'}>
        <boxGeometry args={[3.59, 0.13, 0.65]} />
        <meshStandardMaterial color="#533324" roughness={0.82} />
      </mesh>
      <mesh position={[0, 2.39, 0.38]}>
        <boxGeometry args={[3.60, 0.045, 0.034]} />
        <meshStandardMaterial color="#be8950" roughness={0.64} />
      </mesh>
      <mesh position={[0, 2.19, 0.104]}>
        <planeGeometry args={[3.10, 0.34]} />
        <meshBasicMaterial map={header} toneMapped={false} />
      </mesh>

      {([
        { tab: 'news', x: -0.71, width: 1.66, map: newsMap },
        { tab: 'weather', x: 0.885, width: 1.32, map: weatherMap },
      ] as const).map(({ tab, x, width, map }) => (
        <group key={tab} position={[x, 1.40, 0.102]}>
          <mesh position={[0, 0, -0.004]}>
            <boxGeometry args={[width + 0.065, 1.31, 0.055]} />
            <meshStandardMaterial color={hover === tab ? '#d1a069' : '#3e3026'} emissive={hover === tab ? '#e1a05b' : '#000000'} emissiveIntensity={0.20} roughness={0.72} />
          </mesh>
          <mesh position={[0, 0, 0.027]}
            onPointerOver={(event) => { if (active) { event.stopPropagation(); setHover(tab); } }}
            onPointerOut={() => setHover(null)}
            onClick={(event) => {
              if (!active || event.delta > 4) return;
              event.stopPropagation();
              onOpen(tab);
            }}
          >
            <planeGeometry args={[width, 1.245]} />
            <meshBasicMaterial map={map} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {active && (
        <Html position={[0, 2.65, 0.16]} style={{ pointerEvents: 'none' }} center distanceFactor={7}>
          <div className="flex gap-1.5 whitespace-nowrap">
            <button type="button" className="sr-only focus:not-sr-only hearth-pill pointer-events-auto rounded-full px-2.5 py-1 text-xs" onClick={() => onOpen('news')}>Đọc thời sự ở bảng tin cạnh nhà</button>
            <button type="button" className="sr-only focus:not-sr-only hearth-pill pointer-events-auto rounded-full px-2.5 py-1 text-xs" onClick={() => onOpen('weather')}>Xem thời tiết Hà Nội ở bảng tin cạnh nhà</button>
          </div>
        </Html>
      )}
    </group>
  );
}
