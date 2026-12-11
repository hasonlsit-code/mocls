import { SHOOTING_HEIGHT, SHOOTING_WIDTH, rangeState, type ShootingImpact } from '../../config/shooting';

const W = SHOOTING_WIDTH;
const H = SHOOTING_HEIGHT;

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
}

export function makeRangeBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const night = ctx.createLinearGradient(0, 0, 0, H);
  night.addColorStop(0, '#101d31');
  night.addColorStop(0.63, '#31555c');
  night.addColorStop(1, '#15282c');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, W, H);

  const moon = ctx.createRadialGradient(760, 65, 6, 760, 65, 94);
  moon.addColorStop(0, '#faeac5');
  moon.addColorStop(0.20, '#f5d9a4');
  moon.addColorStop(0.22, '#bfb88b3b');
  moon.addColorStop(1, '#c2bcb000');
  ctx.fillStyle = moon;
  ctx.fillRect(666, 0, 188, 160);
  for (let i = 0; i < 60; i += 1) {
    ctx.fillStyle = i % 5 ? '#d8ecdd56' : '#f4ddb88e';
    ctx.fillRect((i * 197 + 51) % W, (i * 37 + 9) % 240, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  }

  const ridges = [
    { level: 309, color: '#35505b', phase: 12, height: 69 },
    { level: 363, color: '#28434a', phase: 36, height: 55 },
    { level: 407, color: '#1c3439', phase: 63, height: 29 },
  ];
  for (const { level, color, phase, height } of ridges) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      ctx.lineTo(x, level - Math.abs(Math.sin((x + phase) * 0.013)) * height - Math.sin((x + phase) * 0.029) * 16);
    }
    ctx.lineTo(W, H);
    ctx.fill();
  }

  for (let i = 0; i < 22; i += 1) {
    const side = i < 11 ? -1 : 1;
    const x = W / 2 + side * (260 + (i % 11) * 27);
    const base = 419 + (i % 4) * 8;
    const height = 82 + (i * 27) % 114;
    ctx.fillStyle = i % 2 ? '#172c30' : '#1e3639';
    for (let tier = 0; tier < 3; tier += 1) {
      ctx.beginPath();
      ctx.moveTo(x, base - height + tier * height * 0.2);
      ctx.lineTo(x + 18 + tier * 7, base - height * 0.44 + tier * height * 0.16);
      ctx.lineTo(x - 18 - tier * 7, base - height * 0.44 + tier * height * 0.16);
      ctx.fill();
    }
    ctx.fillRect(x - 3, base - 52, 6, 52);
  }

  const floor = ctx.createLinearGradient(0, 380, 0, H);
  floor.addColorStop(0, '#435451');
  floor.addColorStop(1, '#172b30');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(336, 387); ctx.lineTo(624, 387); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  for (const marker of [-2, -1, 0, 1, 2]) {
    ctx.strokeStyle = marker % 2 ? '#a5dbcd35' : '#a5dbcd57';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 + marker * 44, 390); ctx.lineTo(W / 2 + marker * 182, H); ctx.stroke();
  }
  for (let i = 0; i < 4; i += 1) {
    const y = 399 + i * i * 8;
    const spread = 154 + i * i * 22;
    for (const side of [-1, 1]) {
      const x = W / 2 + spread * side;
      ctx.fillStyle = '#14282f'; ctx.fillRect(x - 4, y - 5, 8, 17);
      ctx.fillStyle = '#8dddc9'; ctx.fillRect(x - 3, y - 5, 6, 3);
    }
  }
  return canvas;
}

interface Frame {
  seed: number;
  elapsed: number;
  aim: [number, number];
  impacts: ShootingImpact[];
  reducedMotion: boolean;
}

export function paintRange(ctx: CanvasRenderingContext2D, backdrop: HTMLCanvasElement, frame: Frame) {
  ctx.drawImage(backdrop, 0, 0);
  const { seed, elapsed, aim, impacts, reducedMotion } = frame;
  const t = Math.max(0, elapsed);
  const targets = rangeState(seed, t);
  const previous = reducedMotion ? targets : rangeState(seed, t - 38);

  targets.forEach(({ x, y, radius, color }, index) => {
    const trail = previous[index];
    ctx.strokeStyle = color + '55';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(trail.x, trail.y); ctx.lineTo(x, y); ctx.stroke();
    circle(ctx, x, y, radius);
    ctx.fillStyle = '#14272e'; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    circle(ctx, x, y, radius * 0.62);
    ctx.strokeStyle = color + '99'; ctx.lineWidth = 1; ctx.stroke();
    circle(ctx, x, y, radius * 0.28);
    ctx.fillStyle = color; ctx.fill();
    ctx.fillRect(x - radius - 4, y - 1, 3, 2);
    ctx.fillRect(x + radius + 1, y - 1, 3, 2);
  });

  const muzzle = W / 2 + (aim[0] - W / 2) * 0.34;
  for (const hit of impacts) {
    if (t < hit.at) {
      const progress = Math.max(0, (t - hit.launchedAt) / (hit.at - hit.launchedAt));
      if (reducedMotion) continue;
      const x = muzzle + (hit.x - muzzle) * progress;
      const y = H - 36 + (hit.y - (H - 36)) * progress;
      ctx.strokeStyle = '#b4f6e9'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x - (hit.x - muzzle) * 0.12, y - (hit.y - H + 36) * 0.12); ctx.lineTo(x, y); ctx.stroke();
      continue;
    }
    const life = Math.max(0, 1 - (t - hit.at) / 640);
    ctx.globalAlpha = life;
    circle(ctx, hit.x, hit.y, hit.points ? 6 + (reducedMotion ? 0 : (1 - life) * 15) : 3);
    ctx.strokeStyle = hit.color; ctx.lineWidth = 1.6; ctx.stroke();
    if (hit.points) {
      ctx.fillStyle = hit.color; ctx.textAlign = 'center'; ctx.font = '700 21px system-ui, sans-serif';
      ctx.fillText(`+${hit.points}`, hit.x, hit.y - 19 - (reducedMotion ? 0 : (1 - life) * 20));
    }
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = '#0f2128';
  ctx.beginPath();
  ctx.moveTo(muzzle - 32, H); ctx.lineTo(muzzle - 14, H - 42); ctx.lineTo(muzzle + 14, H - 42); ctx.lineTo(muzzle + 32, H); ctx.fill();
  ctx.fillStyle = '#8ee6d5'; ctx.fillRect(muzzle - 9, H - 43, 18, 3);

  const [x, y] = aim;
  ctx.strokeStyle = '#edfffa'; ctx.lineWidth = 1.4;
  circle(ctx, x, y, 5.5); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 15, y); ctx.lineTo(x - 8, y);
  ctx.moveTo(x + 8, y); ctx.lineTo(x + 15, y);
  ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 8);
  ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 15);
  ctx.stroke();
}
