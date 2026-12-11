/* ============================================================
   ZENITH — cosmetic previews & share postcards
   Canvas artwork shared by the store, home and share sheet.
   ============================================================ */

import { TRAILS, COMETS, SKIES, cosmeticByKey, layerFor } from './data.js';
import { clamp, TAU, RNG, dailyNumber } from './util.js';
import { starPath, drawFourPointSparkle } from './game-art-utils.js';

const FONT = '"Sora", "Inter", sans-serif';
const BODY = '"Inter", "Sora", sans-serif';

const rgba = (hex, a = 1) => {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width || canvas.width));
  const h = Math.max(1, Math.round(rect.height || canvas.height));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function paintSky(ctx, w, h, sky, t = 0) {
  const bg = sky.bg || ['#04060f', '#0b1228', '#231c3c', '#5e3a47'];
  const g = ctx.createLinearGradient(0, 0, w * 0.5, h);
  g.addColorStop(0, bg[0]);
  g.addColorStop(0.5, bg[1]);
  g.addColorStop(0.82, bg[2]);
  g.addColorStop(1, bg[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const horizon = ctx.createRadialGradient(w * 0.5, h * 1.04, 2, w * 0.5, h * 1.04, w * 0.8);
  horizon.addColorStop(0, rgba(sky.accent, 0.22));
  horizon.addColorStop(0.5, rgba(sky.accent2, 0.07));
  horizon.addColorStop(1, rgba(sky.accent2, 0));
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, w, h);

  if (sky.id === 'aurora' || sky.id === 'midnight' || sky.id === 'void') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      for (let x = -10; x <= w + 10; x += 8) {
        const y = h * (0.35 + i * 0.12) + Math.sin(x * 0.02 + t * 0.2 + i) * h * 0.08;
        if (x <= -10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, rgba(sky.accent2, 0));
      grad.addColorStop(0.45, rgba(sky.accent, 0.22));
      grad.addColorStop(0.7, rgba(sky.accent2, 0.18));
      grad.addColorStop(1, rgba(sky.accent2, 0));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 24 - i * 7;
      ctx.globalAlpha = 0.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  const rng = new RNG(`preview-${sky.id}`);
  ctx.save();
  for (let i = 0; i < 65; i++) {
    const x = rng.range(0, w);
    const y = rng.range(0, h * 0.82);
    const r = rng.range(0.4, 1.6);
    ctx.globalAlpha = rng.range(0.25, 0.85);
    ctx.fillStyle = rng.chance(0.2) ? sky.accent : '#edf3ff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (r > 1.35) drawFourPointSparkle(ctx, x, y, r * 4, sky.accent, 0.18);
  }
  ctx.restore();

  // the little planet
  const ob = h * 0.34;
  const ox = w * 0.82;
  const orbGlow = ctx.createRadialGradient(ox, ob, ob * 0.1, ox, ob, ob * 1.5);
  orbGlow.addColorStop(0, rgba(sky.accent, 0.2));
  orbGlow.addColorStop(1, rgba(sky.accent, 0));
  ctx.fillStyle = orbGlow;
  ctx.fillRect(ox - ob * 1.6, ob - ob * 1.6, ob * 3.2, ob * 3.2);
  const orb = ctx.createRadialGradient(ox - ob * 0.24, ob - ob * 0.26, 1, ox, ob, ob * 0.56);
  orb.addColorStop(0, sky.orb || '#ffe0b0');
  orb.addColorStop(0.62, sky.accent2 || '#ff9d86');
  orb.addColorStop(1, 'rgba(12,10,26,0.5)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(ox, ob, ob * 0.52, 0, TAU);
  ctx.fill();

  // horizon hills
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let i = 0; i <= 10; i++) {
    const x = (i / 10) * w;
    const y = h * 0.84 - Math.sin(i * 0.9 + 1.2) * h * 0.06;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  const hill = ctx.createLinearGradient(0, h * 0.8, 0, h);
  hill.addColorStop(0, 'rgba(7,8,20,0.5)');
  hill.addColorStop(1, 'rgba(2,3,9,0.9)');
  ctx.fillStyle = hill;
  ctx.fill();
  ctx.strokeStyle = rgba(sky.accent, 0.13);
  ctx.lineWidth = 1;
  ctx.stroke();
}

function paintTrail(ctx, w, h, trail, t = 0) {
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, 'rgba(8,10,24,0.3)');
  bg.addColorStop(1, 'rgba(4,5,14,0.65)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const colors = trail.colors;
  const style = trail.style || 'ribbon';
  const startX = w * 0.13;
  const startY = h * 0.8;
  const endX = w * 0.84;
  const endY = h * 0.26;
  const paths = 3;
  for (let p = 0; p < paths; p++) {
    const offset = (p - 1) * h * 0.045;
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const x = startX + (endX - startX) * k;
        const y = startY + (endY - startY) * k - Math.sin(k * Math.PI) * h * (0.24 + p * 0.02) + offset + Math.sin(k * 12 + t * 2 + p) * 2.5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      const base = style === 'prism' ? `hsl(${(t * 40 + p * 60) % 360},85%,70%)` : colors[(p + (pass === 0 ? 0 : 1)) % colors.length];
      grad.addColorStop(0, rgba(base, 0));
      grad.addColorStop(0.3, rgba(base, pass === 0 ? 0.16 : 0.5));
      grad.addColorStop(0.8, rgba(base, pass === 0 ? 0.35 : 0.95));
      grad.addColorStop(1, rgba(base, 0.9));
      ctx.strokeStyle = grad;
      ctx.lineCap = 'round';
      if (style === 'spark') {
        if (pass === 1) {
          for (let i = 2; i <= steps; i += 3) {
            const k = i / steps;
            const x = startX + (endX - startX) * k;
            const y = startY + (endY - startY) * k - Math.sin(k * Math.PI) * h * (0.24 + p * 0.02) + offset;
            ctx.globalAlpha = k * 0.8;
            ctx.fillStyle = base;
            ctx.beginPath();
            ctx.arc(x, y, 0.8 + k * 2, 0, TAU);
            ctx.fill();
          }
        }
        continue;
      }
      ctx.globalAlpha = pass === 0 ? 0.42 : 1;
      ctx.lineWidth = (pass === 0 ? 8 : 2.2) * (style === 'wisp' ? 0.8 : 1);
      ctx.shadowColor = base;
      ctx.shadowBlur = pass === 0 ? 18 : 7;
      ctx.stroke();
    }
  }
  // comet head
  const hx = endX;
  const hy = endY - h * 0.01;
  const glow = ctx.createRadialGradient(hx, hy, 1, hx, hy, 26);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.22, rgba(colors[0], 0.8));
  glow.addColorStop(1, rgba(colors[0], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(hx - 30, hy - 30, 60, 60);
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath();
  ctx.arc(hx, hy, 4.2, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const a = t * 0.8 + (i * TAU) / 3;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(hx + Math.cos(a) * 17, hy + Math.sin(a) * 17, 1.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function cometShape(ctx, r, shape, colors, t) {
  const c1 = colors[0] || '#fff3c4';
  const c2 = colors[1] || c1;
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 0.9;
  if (shape === 'star') {
    starPath(ctx, r, 0.42, 5, t * 0.2);
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.arc(r * 0.48, -r * 0.18, r * 0.92, 0, TAU, true);
    ctx.fill('evenodd');
  } else if (shape === 'crystal') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.2);
    ctx.lineTo(r * 0.8, -r * 0.1);
    ctx.lineTo(r * 0.35, r * 1.05);
    ctx.lineTo(-r * 0.35, r * 1.05);
    ctx.lineTo(-r * 0.8, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.2);
    ctx.lineTo(0, r * 1.05);
    ctx.moveTo(-r * 0.8, -r * 0.1);
    ctx.lineTo(r * 0.8, -r * 0.1);
    ctx.stroke();
  } else if (shape === 'bloom') {
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * TAU + t * 0.1);
      ctx.fillStyle = rgba(c1, 0.9);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.65, r * 0.3, r * 0.64, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    ctx.fill();
  } else if (shape === 'wing') {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.15);
    ctx.bezierCurveTo(-r * 0.7, -r * 0.3, -r * 1.25, r * 0.25, -r * 0.3, r * 0.7);
    ctx.bezierCurveTo(-r * 0.1, r * 0.4, 0, r * 0.2, 0, r * 0.15);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, r * 0.15);
    ctx.bezierCurveTo(r * 0.7, -r * 0.3, r * 1.25, r * 0.25, r * 0.3, r * 0.7);
    ctx.bezierCurveTo(r * 0.1, r * 0.4, 0, r * 0.2, 0, r * 0.15);
    ctx.fill();
    ctx.fillStyle = '#fff4cf';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, TAU);
    ctx.fill();
  } else if (shape === 'eye') {
    ctx.beginPath();
    ctx.moveTo(-r * 1.2, 0);
    ctx.quadraticCurveTo(0, -r, r * 1.2, 0);
    ctx.quadraticCurveTo(0, r, -r * 1.2, 0);
    ctx.closePath();
    ctx.fillStyle = '#f3f7ff';
    ctx.fill();
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0b0820';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-r * 0.15, -r * 0.16, r * 0.08, 0, TAU);
    ctx.fill();
  } else if (shape === 'halo') {
    ctx.fillStyle = '#fff6da';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.48, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = c1;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.62, -0.35, 0, TAU);
    ctx.stroke();
  } else if (shape === 'ascendant') {
    starPath(ctx, r * 1.1, 0.55, 8, -Math.PI / 2 + t * 0.1);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffd27d', 0.8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, TAU);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, TAU);
  ctx.fill();
}

function paintComet(ctx, w, h, comet, t = 0) {
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w * 0.7);
  bg.addColorStop(0, rgba(comet.colors[0], 0.09));
  bg.addColorStop(0.55, 'rgba(10,10,26,0.25)');
  bg.addColorStop(1, 'rgba(4,5,14,0.7)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const rng = new RNG(`comet-${comet.id}`);
  ctx.save();
  for (let i = 0; i < 35; i++) {
    ctx.globalAlpha = rng.range(0.15, 0.6);
    ctx.fillStyle = rng.chance(0.25) ? comet.colors[1] : '#eef3ff';
    ctx.beginPath();
    ctx.arc(rng.range(0, w), rng.range(0, h), rng.range(0.4, 1.2), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  const r = Math.min(w, h) * 0.24;
  const cx = w / 2;
  const cy = h / 2 + Math.sin(t * 1.2) * 3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 3.2);
  glow.addColorStop(0, rgba(comet.colors[0], 0.34));
  glow.addColorStop(0.45, rgba(comet.colors[1], 0.1));
  glow.addColorStop(1, rgba(comet.colors[1], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 3.4, cy - r * 3.4, r * 6.8, r * 6.8);
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.2 + Math.sin(t * 0.5) * 0.08);
  cometShape(ctx, r, comet.shape, comet.colors, t);
  ctx.restore();
  // orbit sparks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const a = t * 0.7 + (i * TAU) / 3;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = comet.colors[i % comet.colors.length];
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 2.1, cy + Math.sin(a) * r * 1.25, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function paintCosmetic(canvas, key, t = 0) {
  const item = cosmeticByKey(key);
  if (!item) return;
  const { ctx, w, h } = fitCanvas(canvas);
  if (item.group === 'trail') paintTrail(ctx, w, h, item, t);
  else if (item.group === 'comet') paintComet(ctx, w, h, item, t);
  else paintSky(ctx, w, h, item, t);
}

export class PreviewStudio {
  constructor() {
    this.raf = null;
    this.t = 0;
    this.last = 0;
    this.canvases = [];
    this.featured = null;
    this.loop = (ts) => this.tick(ts);
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  start() {
    this.collect();
    if (!this.canvases.length && !this.featured) return;
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  collect() {
    this.canvases = Array.from(document.querySelectorAll('canvas[data-cosprev]'));
    this.featured = document.getElementById('featured-preview');
    this.paint();
  }

  tick(ts) {
    if (!this.raf) return;
    const dt = Math.min(0.05, Math.max(0, (ts - this.last) / 1000));
    this.last = ts;
    this.t += this.reduced ? 0 : dt;
    this.paint();
    this.raf = requestAnimationFrame(this.loop);
  }

  paint() {
    for (const c of this.canvases) {
      const key = c.dataset.cosprev;
      if (key) paintCosmetic(c, key, this.t);
    }
    if (this.featured) {
      const { ctx, w, h } = fitCanvas(this.featured);
      paintTrail(ctx, w, h, TRAILS.find((x) => x.id === 'aurora') || TRAILS[0], this.t * 0.6);
    }
  }
}

/* ------------------------------------------------------------------ */
/* share postcard                                                      */
/* ------------------------------------------------------------------ */

function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawShareCard(canvas, { save, result, mode = 'free' }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const skyItem = SKIES.find((s) => s.id === save?.equipped?.sky) || SKIES[0];
  const accent = skyItem.accent;
  const accent2 = skyItem.accent2;

  // sky
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  const stops = skyItem.bg;
  bg.addColorStop(0, stops[0]);
  bg.addColorStop(0.45, stops[1]);
  bg.addColorStop(0.8, stops[2]);
  bg.addColorStop(1, stops[3]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.76, H * 0.22, 20, W * 0.76, H * 0.22, W * 0.6);
  glow.addColorStop(0, rgba(accent, 0.16));
  glow.addColorStop(0.55, rgba(accent2, 0.05));
  glow.addColorStop(1, rgba(accent2, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // aurora
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 24) {
      const y = H * (0.2 + i * 0.1) + Math.sin(x * 0.004 + i * 1.4) * 46;
      if (x <= -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, rgba(accent2, 0));
    grad.addColorStop(0.4, rgba(accent2, 0.16));
    grad.addColorStop(0.68, rgba(accent, 0.12));
    grad.addColorStop(1, rgba(accent2, 0));
    ctx.strokeStyle = grad;
    ctx.lineWidth = 58 - i * 12;
    ctx.globalAlpha = 0.35;
    ctx.stroke();
  }
  ctx.restore();

  // stars
  const rng = new RNG(`share-${result?.seed || Date.now()}`);
  for (let i = 0; i < 110; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, H * 0.86);
    ctx.globalAlpha = rng.range(0.16, 0.75);
    ctx.fillStyle = rng.chance(0.18) ? accent : '#f0f4ff';
    ctx.beginPath();
    ctx.arc(x, y, rng.range(0.6, 2.1), 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the big arc / constellation on the right
  const cx = W * 0.79;
  const cy = H * 0.58;
  ctx.save();
  ctx.strokeStyle = rgba(accent, 0.5);
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 8]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, W * 0.18, H * 0.34, -0.35, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalCompositeOperation = 'lighter';
  const pts = [
    [W * 0.69, H * 0.32],
    [W * 0.77, H * 0.26],
    [W * 0.82, H * 0.4],
    [W * 0.9, H * 0.36],
    [W * 0.86, H * 0.55],
  ];
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.strokeStyle = rgba(accent, 0.65);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  for (const [x, y] of pts) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 42);
    g.addColorStop(0, rgba('#fff2c8', 0.9));
    g.addColorStop(0.25, rgba(accent, 0.4));
    g.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 45, y - 45, 90, 90);
    ctx.fillStyle = '#fff8e4';
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // planet
  const px = W * 0.91;
  const py = H * 0.16;
  const pr = 74;
  const planetGlow = ctx.createRadialGradient(px, py, 2, px, py, pr * 2.6);
  planetGlow.addColorStop(0, rgba(accent, 0.22));
  planetGlow.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = planetGlow;
  ctx.fillRect(px - pr * 2.7, py - pr * 2.7, pr * 5.4, pr * 5.4);
  const planet = ctx.createRadialGradient(px - 22, py - 24, 3, px, py, pr);
  planet.addColorStop(0, skyItem.orb);
  planet.addColorStop(0.6, accent2);
  planet.addColorStop(1, 'rgba(10,8,22,0.7)');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fill();

  // horizon
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i <= 12; i++) {
    const x = (i / 12) * W;
    const y = H * 0.88 - Math.sin(i * 0.85 + 0.7) * 42;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  const hills = ctx.createLinearGradient(0, H * 0.78, 0, H);
  hills.addColorStop(0, 'rgba(7,8,20,0.55)');
  hills.addColorStop(1, 'rgba(2,3,9,0.96)');
  ctx.fillStyle = hills;
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.16);
  ctx.lineWidth = 1;
  ctx.stroke();

  // text block
  const left = 72;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#eef2ff';
  ctx.font = `600 27px ${FONT}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('ZENITH', left, 76);
  ctx.letterSpacing = '0px';

  const modeName = mode === 'daily' ? `Daily Ascent · No. ${dailyNumber()}` : mode === 'zen' ? 'Zen Drift' : 'Free Climb';
  ctx.fillStyle = rgba(accent, 0.95);
  ctx.font = `500 20px ${BODY}`;
  ctx.fillText(modeName.toUpperCase(), left, 152);

  const height = Math.round(result?.height || 0);
  const gradient = ctx.createLinearGradient(left, 220, left + 500, 320);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.55, '#ffe7b8');
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.font = `500 150px ${FONT}`;
  ctx.letterSpacing = '-10px';
  ctx.fillText(height.toLocaleString('en-US'), left, 310);
  const hw = ctx.measureText(height.toLocaleString('en-US')).width;
  ctx.letterSpacing = '0px';
  ctx.fillStyle = rgba('#e6ebff', 0.5);
  ctx.font = `400 26px ${BODY}`;
  ctx.fillText('metres above the noise', left + hw + 18, 300);

  // score + stats
  ctx.fillStyle = rgba('#e6ebff', 0.72);
  ctx.font = `400 20px ${BODY}`;
  ctx.fillText(`Score ${Math.round(result?.score || 0).toLocaleString('en-US')}`, left, 358);

  const statY = 406;
  const stats = [
    [Math.round(result?.catches || 0), 'stars held'],
    [Math.round(result?.perfects || 0), 'perfect arcs'],
    [Math.round(result?.constellations || 0), 'constellations'],
  ];
  stats.forEach(([n, label], i) => {
    const x = left + i * 150;
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 30px ${FONT}`;
    ctx.fillText(String(n), x, statY);
    ctx.fillStyle = rgba('#c3cdec', 0.55);
    ctx.font = `400 14px ${BODY}`;
    ctx.fillText(label, x, statY + 22);
  });

  ctx.strokeStyle = rgba('#ffffff', 0.12);
  ctx.beginPath();
  ctx.moveTo(left, H - 96);
  ctx.lineTo(W - 72, H - 96);
  ctx.stroke();

  ctx.fillStyle = rgba('#dbe3ff', 0.75);
  ctx.font = `400 19px ${BODY}`;
  ctx.fillText('zenithic.app', left, H - 52);
  ctx.textAlign = 'right';
  ctx.fillStyle = rgba(accent, 0.75);
  ctx.font = `500 17px ${BODY}`;
  ctx.fillText('Swing between stars', W - 72, H - 52);
  ctx.restore();

  // inner border
  ctx.strokeStyle = rgba('#ffffff', 0.12);
  ctx.lineWidth = 1;
  rr(ctx, 18, 18, W - 36, H - 36, 26);
  ctx.stroke();
  ctx.restore?.();
}
