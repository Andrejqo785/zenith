/* ZENITH — the living sky (background art) */

import { clamp, lerp, smoothstep, TAU } from './util.js';
import { layerFor, LAYERS } from './data.js';
import { rgba, makeCanvas, drawFourPointSparkle, mod } from './game-art-utils.js';

const H = 860;

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const backgroundMethods = {
  artInit() {
    if (!this._spriteCache) this._spriteCache = new Map();
    if (!this._nebulaCache) this._nebulaCache = new Map();
    const r = Math.random;
    this._bgStars = Array.from({ length: 170 }, () => ({
      x: r(),
      y: r(),
      size: 0.5 + r() * 1.9,
      z: 0.25 + r() * 0.9,
      phase: r() * TAU,
      warm: r() < 0.22,
      hero: r() < 0.055,
    }));
    this._clouds = Array.from({ length: 9 }, (_, i) => ({
      x: r(),
      y: r() * 1400,
      scale: 0.55 + r() * 1.35,
      drift: 4 + r() * 9,
      depth: 0.4 + r() * 0.7,
      alpha: 0.06 + r() * 0.08,
    }));
    this._shootings = [];
    this._nextShoot = this.visualTime + 3.5;
    this._planetSprite = this._makePlanet();
    this._cloudSprite = this._makeCloud();
    this._bgKey = null;
    this._vignette = null;
    this.artResize(true);
  },

  artResize(force = false) {
    if (!this.Wd || !this.W) return;
    this._bgKey = null;
    this._vignette = null;
    const rand = lcg(Math.round(this.Wd * 13 + H));
    this._ridgeFar = Array.from({ length: 15 }, (_, i) => ({
      x: i / 14,
      peak: 70 + rand() * 150 + Math.sin(i * 0.9) * 34,
    }));
    this._ridgeNear = Array.from({ length: 19 }, (_, i) => ({
      x: i / 18,
      peak: 22 + rand() * 104 + Math.sin(i * 1.4 + 2) * 22,
    }));
  },

  _sprite(color) {
    if (!this._spriteCache) this._spriteCache = new Map();
    if (this._spriteCache.has(color)) return this._spriteCache.get(color);
    const c = makeCanvas(128, 128);
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.1, rgba(color, 0.9));
    grad.addColorStop(0.3, rgba(color, 0.34));
    grad.addColorStop(0.65, rgba(color, 0.08));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    this._spriteCache.set(color, c);
    return c;
  },

  _nebula(color) {
    if (!this._nebulaCache) this._nebulaCache = new Map();
    if (this._nebulaCache.has(color)) return this._nebulaCache.get(color);
    const c = makeCanvas(320, 320);
    const g = c.getContext('2d');
    const puffs = [
      [160, 160, 150, 0.55], [110, 135, 110, 0.4], [220, 190, 125, 0.34], [175, 220, 90, 0.3],
    ];
    for (const [x, y, r, a] of puffs) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, rgba(color, a));
      grad.addColorStop(0.5, rgba(color, a * 0.32));
      grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 320, 320);
    }
    this._nebulaCache.set(color, c);
    return c;
  },

  _makeCloud() {
    const c = makeCanvas(360, 180);
    const g = c.getContext('2d');
    const puffs = [
      [90, 120, 76, 0.55], [150, 95, 96, 0.65], [225, 115, 82, 0.5],
      [275, 132, 58, 0.38], [180, 138, 78, 0.5], [120, 142, 54, 0.35],
    ];
    for (const [x, y, r, a] of puffs) {
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, `rgba(222,234,255,${a})`);
      grad.addColorStop(0.55, `rgba(190,210,255,${a * 0.42})`);
      grad.addColorStop(1, 'rgba(170,195,255,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  },

  _makePlanet() {
    const c = makeCanvas(260, 260);
    const g = c.getContext('2d');
    const orb = this.theme?.orb || '#ffe0b0';
    const accent2 = this.theme?.accent2 || '#ff9d86';
    const glow = g.createRadialGradient(130, 130, 30, 130, 130, 128);
    glow.addColorStop(0, rgba(orb, 0.2));
    glow.addColorStop(0.7, rgba(accent2, 0.06));
    glow.addColorStop(1, rgba(accent2, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, 260, 260);
    const body = g.createRadialGradient(103, 103, 8, 130, 130, 84);
    body.addColorStop(0, rgba(orb, 0.95));
    body.addColorStop(0.55, rgba(accent2, 0.72));
    body.addColorStop(1, 'rgba(20,18,38,0.92)');
    g.fillStyle = body;
    g.beginPath();
    g.arc(130, 130, 78, 0, TAU);
    g.fill();
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(6,7,18,0.35)';
    g.beginPath();
    g.arc(165, 108, 72, 0, TAU);
    g.fill();
    g.restore();
    g.strokeStyle = rgba(orb, 0.35);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(130, 130, 78, 0, TAU);
    g.stroke();
    return c;
  },

  _drawBackground() {
    const ctx = this.ctx;
    const W = this.Wd;
    const height = this.heightM || 0;
    const layer = layerFor(height);
    const theme = this.theme || {};
    const bgKey = `${layer.id}-${W.toFixed(0)}-${this.dpr}`;
    if (this._bgKey !== bgKey) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, layer.top);
      g.addColorStop(0.55, layer.mid);
      g.addColorStop(1, layer.bottom);
      this._bgGrad = g;
      this._bgKey = bgKey;
    }
    ctx.fillStyle = this._bgGrad;
    ctx.fillRect(0, 0, W, H);

    const t = this.visualTime;

    // Soft colour fields, borrowed from the equipped sky.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this._sprite(theme.accent2 || '#ff9d86'), -W * 0.25, H * 0.34, W * 1.1, H * 1.1);
    ctx.globalAlpha = 0.24;
    ctx.drawImage(this._sprite(theme.accent || '#ffd27d'), W * 0.35, -H * 0.3, W * 0.9, W * 0.9);
    ctx.restore();

    // Drifting nebulae.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const blobs = [
      [0.22, 0.5, 1.15, (t * 3 + this.camBottom * 0.045) % 1400],
      [0.78, 0.25, 0.9, (t * -1.7 + this.camBottom * 0.03 + 600) % 1400],
      [0.55, 0.8, 1.3, (t * 2.2 + this.camBottom * 0.02 + 900) % 1400],
    ];
    blobs.forEach(([x, y, scale, off], i) => {
      const color = i % 2 === 0 ? theme.accent : theme.accent2;
      ctx.globalAlpha = (i === 1 ? 0.16 : 0.12) * (0.7 + 0.3 * Math.sin(t * 0.1 + i));
      const size = 720 * scale;
      ctx.drawImage(this._nebula(color || '#ffd27d'), x * W - size / 2, ((y * H - off) % 1400) - 270, size, size);
    });
    ctx.restore();

    // A far planet keeps you company.
    if (this._planetSprite) {
      const alpha = clamp(0.62 - height / 16000, 0.22, 0.62);
      ctx.save();
      ctx.globalAlpha = alpha;
      const ps = 250;
      ctx.drawImage(this._planetSprite, W * 0.79 - ps / 2, 120 - ps / 2 + Math.sin(t * 0.12) * 5, ps, ps);
      ctx.restore();
    }

    this._drawBgStars(t, layer, W);
    this._drawAurora(t, layer, height, W);
    this._drawMountains(W);
    this._drawClouds(t, height, W);
    this._drawShootingStars(t, W);
  },

  _drawBgStars(t, layer, W) {
    const ctx = this.ctx;
    const accent = this.theme?.accent || '#ffd27d';
    const density = clamp(layer.stars / 2, 0.25, 1);
    const count = Math.floor(this._bgStars.length * (0.68 + density * 0.32));
    const baseAlpha = 0.55 + density * 0.35;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const s = this._bgStars[i];
      const y = mod(s.y * 980 + this.camBottom * (0.1 + s.z * 0.18) + t * (1.1 + s.z * 2.4), 980) - 60;
      const x = mod(s.x * W + Math.sin(t * 0.1 + s.phase) * 4, W);
      const tw = 0.55 + 0.45 * Math.sin(t * (0.7 + s.z) + s.phase);
      ctx.globalAlpha = baseAlpha * (0.25 + tw * 0.75);
      ctx.fillStyle = s.warm ? '#ffe8c2' : s.z > 0.8 ? '#dce8ff' : '#f4f7ff';
      const size = s.size * (0.7 + s.z * 0.45);
      ctx.fillRect(x, y, size, size);
      if (s.hero) {
        drawFourPointSparkle(ctx, x, y, 6 + s.size * 2.4, s.warm ? accent : '#dce8ff', 0.35);
      }
    }
    ctx.restore();
  },

  _drawAurora(t, layer, height, W) {
    if (this.reduced) return;
    const strength = this._auroraStrength(layer, height);
    if (strength <= 0.01) return;
    const ctx = this.ctx;
    const a1 = this.theme?.accent || '#7df5c6';
    const a2 = this.theme?.accent2 || '#9d7bff';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 3; r++) {
      const baseY = 190 + r * 84 + Math.sin(t * 0.18 + r) * 16;
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 36) {
        const y = baseY + Math.sin(x * 0.0085 + t * 0.42 + r * 1.7) * 44 + Math.sin(x * 0.023 - t * 0.3) * 18;
        if (x <= -40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, rgba(a1, 0));
      grad.addColorStop(0.3, rgba(a1, 0.5 * strength));
      grad.addColorStop(0.55, rgba(a2, 0.35 * strength));
      grad.addColorStop(0.8, rgba(a2, 0.45 * strength));
      grad.addColorStop(1, rgba(a2, 0));
      ctx.strokeStyle = grad;
      ctx.lineCap = 'round';
      ctx.lineWidth = 74 - r * 14;
      ctx.globalAlpha = 0.055 + r * 0.017;
      ctx.stroke();
      ctx.lineWidth = 22 - r * 4;
      ctx.globalAlpha = 0.09;
      ctx.stroke();
    }
    ctx.restore();
  },

  _auroraStrength(layer, height) {
    let s = 0;
    if (layer.aurora) s = 1;
    const next = LAYERS[LAYERS.indexOf(layer) + 1];
    const prev = LAYERS[LAYERS.indexOf(layer) - 1];
    if (!layer.aurora && next?.aurora) s = Math.max(s, clamp((height - (layer.to - 220)) / 220, 0, 1) * 0.7);
    if (!layer.aurora && prev?.aurora) s = Math.max(s, clamp((layer.from + 180 - height) / 180, 0, 1) * 0.7);
    return clamp(s, 0, 1);
  },

  _drawMountains(W) {
    const base = H + this.camBottom;
    if (base < -80 || base > H + 420) return;
    const ctx = this.ctx;
    const drawRidge = (points, color, rim, lift) => {
      ctx.beginPath();
      ctx.moveTo(-10, H + 10);
      for (const p of points) {
        const x = p.x * (W + 20) - 10;
        const y = base - p.peak * lift;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 10, H + 10);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, base - 240, 0, H);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'rgba(3,4,12,0.96)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = points[i].x * (W + 20) - 10;
        const y = base - points[i].peak * lift;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    ctx.save();
    const accent = this.theme?.accent || '#ffd27d';
    const fade = clamp(1 - (this.camBottom + 300) / 1900, 0.1, 1);
    ctx.globalAlpha = fade;
    drawRidge(this._ridgeFar || [], 'rgba(24,25,54,0.72)', rgba(accent, 0.16), 1);
    drawRidge(this._ridgeNear || [], 'rgba(8,9,23,0.94)', rgba(accent, 0.1), 1);
    // warm horizon breath
    const glow = ctx.createRadialGradient(W * 0.5, base, 0, W * 0.5, base, W * 0.6);
    glow.addColorStop(0, rgba(accent, 0.11));
    glow.addColorStop(1, rgba(accent, 0));
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = glow;
    ctx.fillRect(0, base - 320, W, 500);
    ctx.restore();
  },

  _drawClouds(t, height, W) {
    if (!this._cloudSprite) return;
    const fade = clamp(1 - height / 2100, 0, 1);
    if (fade <= 0.01) return;
    const ctx = this.ctx;
    ctx.save();
    for (const c of this._clouds) {
      const y = mod(c.y + this.camBottom * (0.25 + c.depth * 0.32) + t * c.drift, 1500) - 330;
      const x = mod(c.x * W + Math.sin(t * 0.02 + c.y) * 18, W + 320) - 160;
      const w = 330 * c.scale;
      const h = w * 0.5;
      ctx.globalAlpha = c.alpha * fade * 1.7;
      ctx.drawImage(this._cloudSprite, x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();
  },

  _drawShootingStars(t, W) {
    if (this.reduced) return;
    const ctx = this.ctx;
    if (t >= this._nextShoot) {
      this._nextShoot = t + 5 + Math.random() * 9;
      const dir = Math.random() < 0.5 ? 1 : -1;
      this._shootings.push({
        x: W * (0.15 + Math.random() * 0.7),
        y: 60 + Math.random() * 300,
        vx: dir * (260 + Math.random() * 260),
        vy: 120 + Math.random() * 120,
        born: t,
        life: 0.7 + Math.random() * 0.5,
      });
    }
    this._shootings = this._shootings.filter((s) => t - s.born < s.life);
    for (const s of this._shootings) {
      const age = t - s.born;
      const p = age / s.life;
      const alpha = Math.sin(p * Math.PI) * 0.8;
      const x = s.x + s.vx * age;
      const y = s.y + s.vy * age;
      const tailX = x - s.vx * 0.28;
      const tailY = y - s.vy * 0.28;
      const grad = ctx.createLinearGradient(tailX, tailY, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(255,255,255,${alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.globalAlpha = 1;
    }
  },

  _drawScreenOverlay() {
    const ctx = this.ctx;
    const W = this.Wd;
    if (!this._vignette) {
      const g = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.28, W / 2, H * 0.48, Math.max(W, H) * 0.8);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.72, 'rgba(0,0,0,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0.52)');
      this._vignette = g;
    }
    ctx.fillStyle = this._vignette;
    ctx.fillRect(0, 0, W, H);

    if (this.supercharge) {
      const g = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.66);
      g.addColorStop(0, 'rgba(255,214,125,0)');
      g.addColorStop(1, `rgba(255,214,125,${0.1 + Math.sin(this.visualTime * 4) * 0.03})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.slowFall > 0) {
      const g = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(140,235,255,0)');
      g.addColorStop(1, 'rgba(140,235,255,0.09)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(this.flash, 0, 1) * 0.28;
      ctx.fillStyle = this.flashColor || '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  },
};
