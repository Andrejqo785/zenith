/* ============================================================
   ZENITH — the quiet sky behind the menu
   A small animated backdrop: stars, aurora, a far planet.
   ============================================================ */

import { clamp, TAU } from './util.js';

export class Backdrop {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.t = 0;
    this.last = 0;
    this.raf = null;
    this.paused = false;
    this.reduced = false;
    this.sky = null;
    this.shooting = [];
    this.nextShoot = 6;
    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    this._visibility = () => this.sync();
    document.addEventListener('visibilitychange', this._visibility);
    this.resize();
    this._initStars();
    this._loop = (ts) => this.loop(ts);
    this.raf = requestAnimationFrame(this._loop);
  }

  setTheme(sky) {
    this.sky = sky || null;
    this.bgKey = null;
  }

  setReduced(on) {
    this.reduced = !!on;
  }

  setPaused(on) {
    this.paused = !!on;
    this.sync();
  }

  sync() {
    const hidden = document.visibilityState === 'hidden' || this.paused;
    if (hidden) {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
    } else if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this._loop);
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(1.6, window.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bgKey = null;
    this._initStars();
  }

  _initStars() {
    const count = clamp(Math.round((this.w * this.h) / 9000), 80, 190);
    this.stars = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.25 + Math.random() * 0.9,
      r: 0.4 + Math.random() * 1.4,
      phase: Math.random() * TAU,
      warm: Math.random() < 0.2,
      hero: Math.random() < 0.05,
    }));
    this.dust = Array.from({ length: 26 }, () => ({
      x: Math.random(),
      y: Math.random(),
      v: 0.2 + Math.random() * 0.6,
      r: 0.5 + Math.random() * 1.2,
      phase: Math.random() * TAU,
    }));
  }

  loop(ts) {
    if (!this.raf) return;
    if (document.visibilityState === 'visible' && !this.paused) {
      const dt = Math.min(0.05, Math.max(0, (ts - this.last) / 1000));
      this.last = ts;
      this.t += this.reduced ? dt * 0.18 : dt;
      this.draw();
    }
    this.raf = requestAnimationFrame(this._loop);
  }

  draw() {
    const { ctx, w, h, t } = this;
    if (!ctx) return;
    const sky = this.sky || {};
    const bg = sky.bg || ['#04060f', '#0b1228', '#231c3c', '#5e3a47'];
    const accent = sky.accent || '#ffd27d';
    const accent2 = sky.accent2 || '#ff9d86';

    if (!this.bgKey) {
      const g = ctx.createLinearGradient(0, 0, w * 0.35, h);
      g.addColorStop(0, bg[0] || '#04060f');
      g.addColorStop(0.45, bg[1] || '#0b1228');
      g.addColorStop(0.78, bg[2] || '#231c3c');
      g.addColorStop(1, bg[3] || '#5e3a47');
      this.bgGrad = g;
      this.bgKey = sky.id || 'default';
    }
    ctx.fillStyle = this.bgGrad;
    ctx.fillRect(0, 0, w, h);

    // warm glow at the horizon
    const horizon = ctx.createRadialGradient(w * 0.5, h * 1.02, 10, w * 0.5, h * 1.02, Math.max(w, h) * 0.6);
    horizon.addColorStop(0, this.rgba(accent, 0.16));
    horizon.addColorStop(0.45, this.rgba(accent2, 0.06));
    horizon.addColorStop(1, this.rgba(accent2, 0));
    ctx.fillStyle = horizon;
    ctx.fillRect(0, 0, w, h);

    // broad aurora ribbons
    if (!this.reduced) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let r = 0; r < 2; r++) {
        const base = h * (0.22 + r * 0.12);
        ctx.beginPath();
        for (let x = -30; x <= w + 30; x += 30) {
          const y = base + Math.sin(x * 0.004 + t * 0.12 + r * 1.8) * 42 + Math.sin(x * 0.013 - t * 0.08) * 16;
          if (x <= -30) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, this.rgba(accent2, 0));
        grad.addColorStop(0.28, this.rgba(accent2, 0.09));
        grad.addColorStop(0.55, this.rgba(accent, 0.05));
        grad.addColorStop(0.8, this.rgba(accent2, 0.08));
        grad.addColorStop(1, this.rgba(accent2, 0));
        ctx.strokeStyle = grad;
        ctx.lineWidth = 90 - r * 25;
        ctx.globalAlpha = r === 0 ? 0.5 : 0.34;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }

    // far planet with a soft ring
    this.drawPlanet(ctx, w, h, accent, accent2);

    // stars
    ctx.save();
    for (const s of this.stars) {
      const x = ((s.x * w + Math.sin(t * 0.05 + s.phase) * 4) % (w + 20) + w + 20) % (w + 20) - 10;
      const y = ((s.y * h - t * (2 + s.z * 4)) % (h + 20) + h + 20) % (h + 20) - 10;
      const twinkle = 0.45 + 0.55 * Math.sin(t * (0.5 + s.z) + s.phase);
      ctx.globalAlpha = (0.18 + twinkle * 0.55) * (0.5 + s.z * 0.4);
      ctx.fillStyle = s.warm ? '#ffe3bd' : '#e6eeff';
      ctx.beginPath();
      ctx.arc(x, y, s.r * (0.8 + s.z * 0.5), 0, TAU);
      ctx.fill();
      if (s.hero) {
        ctx.globalAlpha = 0.32;
        ctx.strokeStyle = this.rgba('#ffffff', 0.5);
        ctx.lineWidth = 0.7;
        const rr = 4 + s.r * 4;
        ctx.beginPath();
        ctx.moveTo(x - rr, y);
        ctx.lineTo(x + rr, y);
        ctx.moveTo(x, y - rr);
        ctx.lineTo(x, y + rr);
        ctx.stroke();
      }
    }
    ctx.restore();

    // drifting dust
    if (!this.reduced) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const d of this.dust) {
        const x = ((d.x * w + Math.sin(t * 0.2 + d.phase) * 16) % w + w) % w;
        const y = ((d.y * h - t * d.v * 10) % (h + 30) + h + 30) % (h + 30) - 15;
        ctx.globalAlpha = 0.06 + 0.1 * (0.5 + 0.5 * Math.sin(t + d.phase));
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x, y, d.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    this.drawShooting(ctx, w, h);
    this.drawHorizon(ctx, w, h, accent);

    // gentle vignette to keep content readable
    const vignette = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.22, w / 2, h * 0.45, Math.max(w, h) * 0.78);
    vignette.addColorStop(0, 'rgba(3,4,10,0)');
    vignette.addColorStop(0.65, 'rgba(3,4,10,0.16)');
    vignette.addColorStop(1, 'rgba(3,4,10,0.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  drawPlanet(ctx, w, h, accent, accent2) {
    const size = Math.min(340, w * 0.38);
    const x = w * 0.82;
    const y = h * 0.2;
    const glow = ctx.createRadialGradient(x, y, size * 0.1, x, y, size * 0.7);
    glow.addColorStop(0, this.rgba(accent, 0.1));
    glow.addColorStop(1, this.rgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
    const body = ctx.createRadialGradient(x - size * 0.1, y - size * 0.12, size * 0.02, x, y, size * 0.3);
    body.addColorStop(0, this.rgba('#ffe8c0', 0.32));
    body.addColorStop(0.55, this.rgba(accent2, 0.16));
    body.addColorStop(1, this.rgba('#141127', 0.08));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = this.rgba(accent, 0.12);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.3, 0, TAU);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.strokeStyle = this.rgba(accent, 0.09);
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.46, size * 0.11, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  drawShooting(ctx, w, h) {
    if (this.reduced) return;
    if (this.t > this.nextShoot) {
      this.nextShoot = this.t + 8 + Math.random() * 10;
      this.shooting.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * (0.08 + Math.random() * 0.3),
        vx: (Math.random() < 0.5 ? 1 : -1) * (120 + Math.random() * 160),
        vy: 60 + Math.random() * 90,
        born: this.t,
        life: 1 + Math.random() * 0.8,
      });
    }
    this.shooting = this.shooting.filter((s) => this.t - s.born < s.life);
    for (const s of this.shooting) {
      const p = (this.t - s.born) / s.life;
      const alpha = Math.sin(p * Math.PI) * 0.55;
      const x = s.x + s.vx * (this.t - s.born);
      const y = s.y + s.vy * (this.t - s.born);
      const tx = x - s.vx * 0.5;
      const ty = y - s.vy * 0.5;
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, `rgba(255,255,255,${alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }

  drawHorizon(ctx, w, h, accent) {
    const base = h * 1.03;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * w;
      const hill = base - 20 - Math.sin(i * 0.9 + 1.2) * 34 - Math.sin(i * 2.3) * 11;
      ctx.lineTo(x, hill);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, base - 80, 0, h);
    grad.addColorStop(0, 'rgba(9, 10, 24, 0.5)');
    grad.addColorStop(1, 'rgba(2, 3, 9, 0.92)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = this.rgba(accent, 0.08);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  rgba(hex, a) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return `rgba(255,255,255,${a})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    window.removeEventListener('resize', this._resize);
    document.removeEventListener('visibilitychange', this._visibility);
  }
}
