import { useEffect, useRef } from 'react';
import { rallyMud } from '../../stores/useRaceStore';

function drawOrganicBlob(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, rx: number, ry: number, rot: number, lobes: number[], color: string, alpha: number, smeared: number, drip: number) {
  ctx.save();
  ctx.globalAlpha = alpha * (smeared > 0.5 ? 0.56 : 0.94);
  ctx.translate(x * w, y * h);
  ctx.rotate(rot);

  const px = rx * Math.min(w, h);
  const py = ry * Math.min(w, h);

  ctx.beginPath();
  const count = lobes.length;
  for (let i = 0; i <= count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const rMod = lobes[i % count];
    const ex = Math.cos(a) * px * rMod;
    const ey = Math.sin(a) * py * rMod;
    if (i === 0) ctx.moveTo(ex, ey);
    else {
      const pa = ((i - 0.5) / count) * Math.PI * 2;
      const pm = (lobes[(i - 1) % count] + rMod) * 0.52;
      ctx.quadraticCurveTo(Math.cos(pa) * px * pm * 1.12, Math.sin(pa) * py * pm * 1.12, ex, ey);
    }
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();

  // Wet specular mud highlight
  if (smeared < 0.65) {
    ctx.beginPath();
    ctx.ellipse(-px * 0.22, -py * 0.22, px * 0.34, py * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(182, 138, 92, 0.22)';
    ctx.fill();
  }
  ctx.restore();

  // Slow gravity mud drip trail
  if (drip > 0.006 && smeared < 0.85) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, px * 0.18);
    ctx.beginPath();
    ctx.moveTo(x * w, y * h);
    ctx.lineTo(x * w, (y + drip) * h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x * w, (y + drip) * h, Math.max(2.5, px * 0.13), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
}

function drawWiperBlade(ctx: CanvasRenderingContext2D, pivotX: number, pivotY: number, length: number, angle: number) {
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angle);
  // Arm
  ctx.strokeStyle = '#1b1d1f';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -length * 0.56);
  ctx.stroke();
  // Rubber blade
  ctx.strokeStyle = '#0e1011';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, -length * 0.38);
  ctx.lineTo(0, -length);
  ctx.stroke();
  // Metallic sheen
  ctx.strokeStyle = 'rgba(205, 220, 225, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2, -length * 0.4);
  ctx.lineTo(-2, -length * 0.96);
  ctx.stroke();
  ctx.restore();
}

export function MudWindshield({ subtle = false }: { subtle?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    const render = () => {
      const canvas = ref.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(1, Math.floor(window.innerWidth * dpr));
        const h = Math.max(1, Math.floor(window.innerHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const now = performance.now();
          const opacityScale = subtle ? 0.42 : 1;

          // Smeared muddy film vignette across glass
          if (rallyMud.filmAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha = rallyMud.filmAlpha * opacityScale;
            const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.14, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
            grad.addColorStop(0, 'rgba(92, 60, 31, 0.48)');
            grad.addColorStop(0.65, 'rgba(68, 42, 20, 0.72)');
            grad.addColorStop(1, 'rgba(42, 24, 10, 0.88)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
          }

          // Organic chunky mud globs & splatter droplets
          for (const blob of rallyMud.blobs) {
            drawOrganicBlob(ctx, w, h, blob.x, blob.y, blob.rx, blob.ry, blob.rot, blob.lobes, blob.color, blob.alpha * opacityScale, blob.smeared, blob.drip);
            ctx.save();
            ctx.globalAlpha = blob.alpha * opacityScale * 0.88;
            ctx.fillStyle = blob.color;
            const unit = Math.min(w, h);
            for (const drop of blob.drops) {
              ctx.beginPath();
              ctx.arc(blob.x * w + drop.dx * unit, blob.y * h + drop.dy * unit, Math.max(1.5, drop.r * unit), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Active Navigator pressurized water foam jets!
          const washElapsed = now - rallyMud.washerAt;
          if (rallyMud.washerAt > 0 && washElapsed >= 0 && washElapsed < rallyMud.washerDuration) {
            const p = washElapsed / rallyMud.washerDuration;
            const foamAlpha = p < 0.7 ? 0.55 * (1 - Math.abs(p - 0.35)) : (1 - p) * 0.5;
            ctx.save();
            ctx.globalAlpha = Math.max(0, foamAlpha);
            const g1 = ctx.createLinearGradient(0, h, w * 0.5, 0);
            g1.addColorStop(0, 'rgba(180, 240, 255, 0.85)');
            g1.addColorStop(0.5, 'rgba(235, 252, 255, 0.55)');
            g1.addColorStop(1, 'rgba(145, 224, 255, 0)');
            ctx.fillStyle = g1;
            ctx.fillRect(0, 0, w, h);

            // Spray streaks
            ctx.strokeStyle = 'rgba(235, 252, 255, 0.82)';
            ctx.lineWidth = 4 * dpr;
            for (let i = 0; i < 14; i += 1) {
              const bx = (0.15 + (i / 14) * 0.7) * w;
              const startY = h - ((p * 2.2 + i * 0.13) % 1) * h * 0.85;
              ctx.beginPath();
              ctx.moveTo(w * (i < 7 ? 0.32 : 0.68), h * 0.96);
              ctx.lineTo(bx, startY);
              ctx.stroke();
            }
            ctx.restore();
          }

          // Twin swinging wiper blades (slow sweep for Driver wiper, double fast sweep for Navigator washer)
          let wiperProgress = -1;
          if (rallyMud.wiperAt > 0 && now - rallyMud.wiperAt < rallyMud.wiperDuration) {
            wiperProgress = (now - rallyMud.wiperAt) / rallyMud.wiperDuration;
          } else if (rallyMud.washerAt > 0 && washElapsed < rallyMud.washerDuration) {
            wiperProgress = ((washElapsed / rallyMud.washerDuration) * 2) % 1;
          }
          if (wiperProgress >= 0) {
            const sweep = Math.sin(wiperProgress * Math.PI); // 0 -> 1 -> 0
            const angleL = -1.18 + sweep * 2.02;
            const angleR = -1.18 + sweep * 2.02;
            const bladeLen = Math.min(w * 0.44, h * 0.78);
            drawWiperBlade(ctx, w * 0.28, h * 1.03, bladeLen, angleL);
            drawWiperBlade(ctx, w * 0.72, h * 1.03, bladeLen, angleR);
          }
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [subtle]);

  return <canvas ref={ref} className={`rally-mud-canvas${subtle ? ' is-subtle' : ''}`} aria-hidden="true" />;
}
