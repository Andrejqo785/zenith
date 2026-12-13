/* ZENITH — world rendering: stars, comet, tether, particles, light */

import { clamp, TAU } from './util.js';
import { rgba, starPath, heartPath, featherPath, drawFourPointSparkle, mod } from './game-art-utils.js';

const H = 860;

export const drawMethods = {
  render() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, 0, 0);
    ctx.clearRect(0, 0, this.Wd, H);
    this._drawBackground();
    ctx.save();
    if (this.shake > 0 && !this.reduced) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this._drawConstellationChain();
    this._drawObjects();
    this._drawGhost();
    this._drawTether();
    this._drawParticles();
    this._drawPlayer();
    this._drawConstellationShow();
    this._drawFloaters();
    this._drawWaiting();
    ctx.restore();
    this._drawScreenOverlay();
  },

  _screenY(worldY) {
    return H - (worldY - this.camBottom);
  },

  _drawObjects() {
    for (const m of this.motes) this._drawMote(m);
    for (const p of this.pickups) this._drawPickup(p);
    for (const h of this.hazards) this._drawHazard(h);
    for (const m of this.meteors) this._drawMeteor(m);
    for (const s of this.stars) this._drawStar(s);
  },

  _drawGhost() {
    const path = this.ghost;
    if (!path || !path.length || this.mode !== 'daily' || this.settings.ghost === false) return;
    const t = this.elapsed;
    if (t > path[path.length - 1][0]) return;
    let i = 1;
    while (i < path.length - 1 && path[i][0] < t) i++;
    const a = path[i - 1];
    const b = path[i];
    const span = Math.max(0.001, b[0] - a[0]);
    const k = clamp((t - a[0]) / span, 0, 1);
    const x = a[1] + (b[1] - a[1]) * k;
    const worldY = a[2] + (b[2] - a[2]) * k;
    const y = this._screenY(worldY);
    if (!this._visible(y, 70)) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = this.theme.accent2 || '#9da8ff';
    ctx.fillStyle = this.theme.accent2 || '#9da8ff';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.55;
    ctx.translate(x, y);
    starPath(ctx, 5, 0.46, 4, this.visualTime * 0.6);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.font = '600 8px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GHOST', 0, 26);
    ctx.restore();
  },

  _visible(y, pad = 80) {
    return y > -pad && y < H + pad;
  },

  _drawStar(s) {
    const x = s.x;
    const y = this._screenY(s.y);
    if (!this._visible(y, 90)) return;
    const ctx = this.ctx;
    const t = this.visualTime;
    const color = s.gold ? '#ffd27d' : this.theme?.accent || '#ffd27d';
    const tw = 0.78 + 0.22 * Math.sin(t * 2.1 + s.phase);
    if (s.state === 'spent') {
      if (s.fade <= 0) return;
      ctx.save();
      ctx.globalAlpha = s.fade * 0.28;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }
    const active = s.state === 'active';
    const pulse = 1 + Math.sin(t * 2.6 + s.phase) * 0.08;
    const glowSize = (active ? 96 : 66) * pulse;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = active ? 0.95 : 0.8 * tw;
    const glow = this._sprite(color);
    ctx.drawImage(glow, x - glowSize / 2, y - glowSize / 2, glowSize, glowSize);
    if (s.gold) {
      const halo = this._sprite('#ffb45e');
      ctx.globalAlpha = 0.5;
      ctx.drawImage(halo, x - glowSize * 0.9, y - glowSize * 0.9, glowSize * 1.8, glowSize * 1.8);
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = s.gold ? '#fff5cf' : '#ffffff';
    drawFourPointSparkle(ctx, x, y, s.size * (active ? 2.6 : 2.1) * tw, s.gold ? '#ffe3a0' : '#ffffff', 0.95);
    ctx.fillStyle = s.gold ? '#ffd27d' : color;
    ctx.beginPath();
    ctx.arc(x, y, s.size * 0.55, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (s.gold && !active) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(t * 3 + s.phase) * 0.2;
      ctx.strokeStyle = '#ffd27d';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, s.size + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    if (this.targetStar === s && !this.waiting) this._drawTargetReticle(s, x, y);
    if (this.waiting && s === this._firstStar) {
      const p = mod(this.visualTime * 0.75, 1);
      ctx.save();
      ctx.strokeStyle = rgba('#ffd27d', (1 - p) * 0.7);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 16 + p * 44, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  },

  _drawTargetReticle(s, x, y) {
    const ctx = this.ctx;
    const perfect = this.player?.attached && this.preview?.perfect;
    const color = perfect ? '#ffd27d' : this.theme?.accent || '#8de7ff';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.visualTime * 0.6);
    ctx.strokeStyle = rgba(color, perfect ? 0.9 : 0.5);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a) * 33, Math.sin(a) * 33);
      ctx.stroke();
    }
    ctx.restore();
    // little breath above the star
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = color;
    const by = y - 40 + Math.sin(this.visualTime * 2.5) * 3;
    ctx.beginPath();
    ctx.moveTo(x, by + 6);
    ctx.lineTo(x - 4, by);
    ctx.lineTo(x + 4, by);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  _drawMote(m) {
    const y = this._screenY(m.y);
    if (!this._visible(y, 20)) return;
    const ctx = this.ctx;
    const tw = 0.6 + 0.4 * Math.sin(this.visualTime * 3 + m.phase);
    const x = m.x + Math.sin(this.visualTime * 1.4 + m.phase) * 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 * tw;
    const g = this._sprite('#ffe6a8');
    ctx.drawImage(g, x - 12, y - 12, 24, 24);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#fff1c9';
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  },

  _drawPickup(item) {
    const y = this._screenY(item.y) + Math.sin(this.visualTime * 2 + item.phase) * 4;
    if (!this._visible(y, 40)) return;
    const ctx = this.ctx;
    const x = item.x;
    let color = '#c6b8ff';
    if (item.kind === 'feather') color = '#bff7ff';
    if (item.kind === 'heart') color = '#ff9db8';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    const glow = this._sprite(color);
    ctx.drawImage(glow, x - 42, y - 42, 84, 84);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.95;
    if (item.kind === 'prism') {
      ctx.rotate(this.visualTime * 0.8 + item.phase);
      const grad = ctx.createLinearGradient(-12, -12, 12, 12);
      grad.addColorStop(0, '#ffb3d9');
      grad.addColorStop(0.45, '#c6b8ff');
      grad.addColorStop(1, '#8ff5e0');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.fillStyle = 'rgba(20,16,48,0.8)';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(0, 13);
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
    } else if (item.kind === 'feather') {
      ctx.fillStyle = '#d8fdff';
      featherPath(ctx, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,240,255,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffd3df';
      heartPath(ctx, 11);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(-3, -3, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawHazard(h) {
    const y = this._screenY(h.y);
    if (!this._visible(y, 60)) return;
    const ctx = this.ctx;
    const x = h.x;
    const r = h.r * (1 + Math.sin(this.visualTime * 2 + h.phase) * 0.04);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.4;
    const glow = this._sprite('#9e6bff');
    ctx.drawImage(glow, x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    const core = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 1, 0, 0, r);
    core.addColorStop(0, '#231535');
    core.addColorStop(0.55, '#0b0614');
    core.addColorStop(1, '#050208');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(177,133,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
    ctx.rotate(this.visualTime * h.spin);
    ctx.strokeStyle = 'rgba(255,135,190,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 4 + i * 3, i * 2.1 + this.visualTime * 0.15, i * 2.1 + 1.5 + this.visualTime * 0.15);
      ctx.stroke();
    }
    ctx.restore();
  },

  _drawMeteor(m) {
    const y = this._screenY(m.y);
    if (!this._visible(y, 120)) return;
    const ctx = this.ctx;
    const x = m.x;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createLinearGradient(x - m.vx * 0.15, y - m.vy * 0.15, x, y);
    grad.addColorStop(0, 'rgba(255,140,60,0)');
    grad.addColorStop(1, 'rgba(255,185,110,0.7)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - m.vx * 0.15, y - m.vy * 0.15);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    const glow = this._sprite('#ff9b57');
    ctx.drawImage(glow, x - m.r * 2.2, y - m.r * 2.2, m.r * 4.4, m.r * 4.4);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(m.rot);
    ctx.fillStyle = '#3a1e18';
    ctx.strokeStyle = 'rgba(255,170,100,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const rr = m.r * (0.72 + (i % 3) * 0.16);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },

  _drawTether() {
    const p = this.player;
    if (!p?.attached || !p.anchor) return;
    const ctx = this.ctx;
    const ax = p.anchor.x;
    const ay = this._screenY(p.anchor.y);
    const px = p.x;
    const py = this._screenY(p.y);
    const colors = this.trailColors;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // orbit guide
    ctx.strokeStyle = rgba(colors[0], 0.16);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 9]);
    ctx.beginPath();
    ctx.arc(ax, ay, p.rope, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // rope glow
    const grad = ctx.createLinearGradient(ax, ay, px, py);
    grad.addColorStop(0, rgba(colors[0], 0.16));
    grad.addColorStop(0.5, rgba(colors[0], 0.55));
    grad.addColorStop(1, rgba(colors[1] || colors[0], 0.95));
    ctx.strokeStyle = grad;
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(px, py);
    ctx.stroke();
    // travelling light beads
    for (let i = 0; i < 3; i++) {
      const t = mod(this.visualTime * 0.55 + i / 3, 1);
      const bx = ax + (px - ax) * t;
      const by = ay + (py - ay) * t;
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.8;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 1.7, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    if (this.preview) this._drawPreview(this.preview);
  },

  _drawPreview(solution) {
    if (!solution?.path?.length || !this.player.attached) return;
    const ctx = this.ctx;
    const color = solution.perfect ? '#ffd27d' : solution.willHit ? (this.theme?.accent || '#8de7ff') : '#7f8ab0';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const n = solution.path.length;
    for (let i = 0; i < n; i++) {
      const pt = solution.path[i];
      const y = this._screenY(pt.y);
      const a = (1 - i / n) * (solution.perfect ? 0.9 : 0.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.x, y, solution.perfect ? 2.2 : 1.7, 0, TAU);
      ctx.fill();
    }
    const last = solution.path[solution.path.length - 1];
    if (last && solution.target) {
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(last.x, this._screenY(last.y), 12, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    if (solution.perfect) {
      const p = this.player;
      const py = this._screenY(p.y);
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(this.visualTime * 5) * 0.2;
      ctx.strokeStyle = '#ffd27d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, py, 28, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  },

  _drawPlayer() {
    const p = this.player;
    if (!p) return;
    const ctx = this.ctx;
    const bob = this.waiting ? Math.sin(this.visualTime * 2.2) * 4 : 0;
    const py = this._screenY(p.y) + bob;
    const px = p.x;
    const t = this.visualTime;
    const colors = this.trailColors;
    if (!this.waiting) {
      const last = this.trailPoints[this.trailPoints.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1.6 || t - last.t > 0.04) {
        this.trailPoints.push({ x: p.x, y: p.y, t });
      }
      while (this.trailPoints.length > 40) this.trailPoints.shift();
      while (this.trailPoints.length && t - this.trailPoints[0].t > 0.85) this.trailPoints.shift();
      this._drawTrail(px, py, colors);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aura = this.supercharge ? 110 : 72;
    ctx.globalAlpha = 0.75;
    const glow = this._sprite(this.supercharge ? '#ffd27d' : colors[0]);
    ctx.drawImage(glow, px - aura / 2, py - aura / 2, aura, aura);
    if (this.supercharge) {
      ctx.globalAlpha = 0.25 + Math.sin(t * 4) * 0.06;
      ctx.strokeStyle = '#ffd27d';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.arc(px, py, 34 + Math.sin(t * 3) * 3, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    const speed = Math.hypot(p.vx, p.vy);
    let angle = speed > 20 ? Math.atan2(-p.vy, p.vx) + Math.PI / 2 : t * 0.3;
    if (this.waiting) angle = t * 0.2;
    const blink = this.invuln > 0 ? 0.55 + Math.sin(t * 20) * 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(px, py);
    ctx.rotate(angle);
    this._drawCometShape(ctx, 14.5, colors);
    ctx.restore();

    // orbiting sparks
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      const a = t * (1.1 + i * 0.4) + i * Math.PI;
      const rr = 24 + Math.sin(t * 2 + i) * 3;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = i === 0 ? colors[0] : colors[1] || colors[0];
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * rr, py + Math.sin(a) * rr, 1.1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawTrail(px, py, colors) {
    const ctx = this.ctx;
    const pts = this.trailPoints;
    if (pts.length < 2) return;
    const style = this.trail.style || 'ribbon';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const colorFor = (i) => {
      if (style === 'prism') return `hsl(${mod(this.visualTime * 60 + i * 16, 360)}, 90%, 72%)`;
      return colors[i % colors.length];
    };
    if (style === 'spark') {
      for (let i = 1; i < pts.length; i += 2) {
        const a = i / pts.length;
        const y = this._screenY(pts[i].y);
        ctx.globalAlpha = a * 0.75;
        ctx.fillStyle = colorFor(i);
        ctx.beginPath();
        ctx.arc(pts[i].x, y, 1.2 + a * 2.2, 0, TAU);
        ctx.fill();
      }
    } else {
      const n = pts.length;
      const maxW = style === 'wisp' ? 9 : 13;
      // soft underglow
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < n; i++) {
          const a = i / n;
          const p0 = pts[i - 1];
          const p1 = pts[i];
          const y0 = this._screenY(p0.y);
          const y1 = this._screenY(p1.y);
          const wob = style === 'wisp' ? Math.sin(i * 1.7 + this.visualTime * 8) * 4 * a : 0;
          ctx.globalAlpha = (pass === 0 ? 0.09 : 0.75) * a;
          ctx.strokeStyle = colorFor(i);
          ctx.lineWidth = (pass === 0 ? 3 : 1) + a * maxW * (pass === 0 ? 1.5 : 1);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, y0);
          ctx.lineTo(p1.x + wob, y1);
          ctx.stroke();
        }
      }
    }
    // a last bright wisp at the head
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = colors[0];
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, TAU);
    ctx.fill();
    ctx.restore();
  },

  _drawCometShape(ctx, r, colors) {
    const c1 = colors[0] || '#fff3c4';
    const c2 = colors[1] || colors[0] || '#ffd27a';
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    const shape = this.comet?.shape || 'star';
    if (shape === 'star') {
      starPath(ctx, r, 0.42, 5, this.visualTime * 0.25);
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
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(0, r * 1.05);
      ctx.moveTo(-r * 0.8, -r * 0.1);
      ctx.lineTo(r * 0.8, -r * 0.1);
      ctx.stroke();
    } else if (shape === 'bloom') {
      ctx.fillStyle = rgba(c1, 0.9);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * TAU + this.visualTime * 0.15);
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
      ctx.strokeStyle = rgba(c2, 0.8);
      ctx.stroke();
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
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15, r * 0.62, -0.35, 0, TAU);
      ctx.stroke();
    } else if (shape === 'ascendant') {
      starPath(ctx, r * 1.1, 0.55, 8, -Math.PI / 2 + this.visualTime * 0.12);
      ctx.fill();
      ctx.strokeStyle = rgba('#ffd27d', 0.8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0, TAU);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
    }
    // hot core
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, TAU);
    ctx.fill();
  },

  _drawParticles() {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const y = this._screenY(p.y);
      if (!this._visible(y, 100)) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'ring') {
        const prog = 1 - a;
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6 * a + 0.4;
        ctx.beginPath();
        ctx.arc(p.x, y, p.size * (0.25 + prog * 0.95), 0, TAU);
        ctx.stroke();
      } else {
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, y, Math.max(0.5, p.size * a), 0, TAU);
        ctx.fill();
        if (p.size > 2.2 && a > 0.4) {
          drawFourPointSparkle(ctx, p.x, y, p.size * a * 2, p.color, a * 0.5);
        }
      }
    }
    ctx.restore();
  },

  _drawConstellationChain() {
    if (!this.recentCatches || this.recentCatches.length < 2) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,228,170,0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    for (let i = 0; i < this.recentCatches.length; i++) {
      const p = this.recentCatches[i];
      const y = this._screenY(p.y);
      if (i === 0) ctx.moveTo(p.x, y);
      else ctx.lineTo(p.x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of this.recentCatches) {
      const y = this._screenY(p.y);
      if (!this._visible(y, 30)) continue;
      ctx.fillStyle = 'rgba(255,235,180,0.6)';
      ctx.beginPath();
      ctx.arc(p.x, y, 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawConstellationShow() {
    if (!this.constellationShow) return;
    const { points, t } = this.constellationShow;
    if (!points?.length) return;
    const ctx = this.ctx;
    const alpha = clamp(t / 2.3, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,228,160,${0.35 + alpha * 0.5})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const y = this._screenY(points[i].y);
      if (i === 0) ctx.moveTo(points[i].x, y);
      else ctx.lineTo(points[i].x, y);
    }
    ctx.stroke();
    for (const pt of points) {
      const y = this._screenY(pt.y);
      const glow = this._sprite('#ffd27d');
      ctx.globalAlpha = 0.7 * alpha;
      ctx.drawImage(glow, pt.x - 36, y - 36, 72, 72);
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(pt.x, y, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawFloaters() {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      const y = this._screenY(f.y);
      if (!this._visible(y, 80)) continue;
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.font = `600 ${f.size}px Sora, Inter, sans-serif`;
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.fillText(f.text, f.x, y);
    }
    ctx.restore();
  },

  _drawWaiting() {
    if (!this.waiting || !this.player) return;
    const ctx = this.ctx;
    const p = this.player;
    const py = this._screenY(p.y) + Math.sin(this.visualTime * 2.2) * 4;
    const pulse = mod(this.visualTime * 0.8, 1);
    ctx.save();
    ctx.strokeStyle = `rgba(255,210,125,${(1 - pulse) * 0.5})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, py, 20 + pulse * 38, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(p.x, py, 19, 0, TAU);
    ctx.stroke();
    ctx.restore();
  },
};
