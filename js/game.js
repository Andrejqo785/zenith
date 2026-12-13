/* ============================================================
   ZENITH — the ascent
   A one-input tether game played in a sky that sings.
   Core simulation. Visuals live in game-render.js.
   ============================================================ */

import { clamp, lerp, TAU, RNG, vibrate } from './util.js';
import { layerFor, upgradeBonuses, LAYERS } from './data.js';
import { renderMethods } from './game-render.js';

export const DESIGN_H = 860;
export const TETHER_REACH = 172;
const MAX_PARTICLES = 340;

export class ZenithGame {
  constructor(canvas, audio, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.audio = audio;
    this.hooks = hooks;
    this.state = 'idle';
    this.mode = 'free';
    this.dpr = 1;
    this.scale = 1;
    this.W = 1;
    this.H = 1;
    this.Wd = 480;
    this.visualTime = 0;
    this.time = 0;
    this._raf = null;
    this._last = 0;
    this._accum = 0;
    this._hudTimer = 0;
    this._hint = undefined;
    this._boundLoop = (t) => this._loop(t);
    this._onDown = (e) => this._handleDown(e);
    this._onUp = (e) => this._handleUp(e);
    this._onKeyDown = (e) => this._handleKeyDown(e);
    this._onKeyUp = (e) => this._handleKeyUp(e);
    this._onResize = () => this.resize();
    this._bind();
    this.resize();
  }

  _bind() {
    this.canvas.addEventListener('pointerdown', this._onDown, { passive: false });
    window.addEventListener('pointerup', this._onUp, { passive: true });
    window.addEventListener('pointercancel', this._onUp, { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('resize', this._onResize);
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.canvas);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, rect.height || this.canvas.clientHeight || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (Math.abs(w - this.W) < 0.5 && Math.abs(h - this.H) < 0.5 && dpr === this.dpr) return;
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.scale = h / DESIGN_H;
    this.Wd = w / this.scale;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.fieldW = Math.min(620, this.Wd - 28);
    this.fieldLeft = (this.Wd - this.fieldW) / 2;
    this.fieldRight = this.fieldLeft + this.fieldW;
    this.fieldCenter = this.Wd / 2;
    if (this.player) {
      this.player.x = clamp(this.player.x, this.fieldLeft + 18, this.fieldRight - 18);
    }
    this.ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
    this.artResize?.();
  }

  /* ------------------------------------------------------------------ */
  /* lifecycle                                                          */
  /* ------------------------------------------------------------------ */

  start(config = {}) {
    this.resize();
    this.config = config;
    this.mode = config.mode || 'free';
    this.modifier = config.modifier || null;
    this.settings = config.settings || {};
    this.tutorial = !!config.tutorial;
    this.bonuses = upgradeBonuses(config.upgrades || {});
    this.theme = config.sky || { accent: '#ffd27d', accent2: '#ff9d86', orb: '#ffe0b0' };
    this.trail = config.trail || { colors: ['#ffe3a0', '#ff9d7a'], style: 'ribbon' };
    this.trailColors = this.trail.colors?.length ? this.trail.colors : ['#ffe3a0', '#ff9d7a', '#fff3c4'];
    this.trailPoints = [];
    this.comet = config.comet || { shape: 'star', colors: ['#fff3c4', '#ffd27a'] };
    this.ghost = Array.isArray(config.ghost) && config.ghost.length > 1 ? config.ghost : null;
    this.ghostSamples = [];
    this.ghostSampleTimer = 0;
    this.challenge = config.challenge || null;
    this.seed = String(config.seed || Date.now());
    this.layoutRng = new RNG(this.seed);
    this.eventRng = new RNG(`${this.seed}-events`);
    this.launchMod = this.modifier?.launch || 1;
    this.gravityMod = this.modifier?.gravity || 1;
    this.dustMod = this.modifier?.dust || 1;
    this.scoreMod = this.modifier?.score || 1;
    this.hazardMod = this.modifier?.hazards || 1;
    this.reduced = !!(this.settings.reducedMotion);
    this.haptics = this.settings.haptics !== false;

    this.startY = this.bonuses.headstart * 4;
    this.gravity = 1450 * this.bonuses.gravity * this.gravityMod;
    this.maxLights = 2 + this.bonuses.extraLights;
    this.lights = this.maxLights;
    this.hops = 1;
    this.maxHops = 2;
    this.slowFall = 0;
    this.invuln = 0;
    this.waiting = true;
    this.started = false;
    this._hint = undefined;
    this.time = 0;
    this.elapsed = 0;
    this.visualTime = 0;
    this._accum = 0;
    this._last = 0;
    this._hudTimer = 0;
    this.state = 'running';
    this.maxWorldY = this.startY;
    this.score = 0;
    this.catches = 0;
    this.perfects = 0;
    this.constellations = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.chain = 0;
    this.supercharge = false;
    this.dust = 0;
    this.motesCollected = 0;
    this.prismsCollected = 0;
    this.revived = false;
    this.reason = null;
    this.result = null;
    this.stars = [];
    this.motes = [];
    this.pickups = [];
    this.hazards = [];
    this.meteors = [];
    this.particles = [];
    this.floaters = [];
    this.recentCatches = [];
    this.constellationShow = null;
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#ffffff';
    this.meteorTimer = 5;
    this.nextStarId = 1;
    this.targetStar = null;
    this.preview = null;
    this.lastCaughtStar = null;
    this.camBottom = this.startY - 300;
    this.camPeak = this.startY;
    this.player = {
      x: this.fieldCenter,
      y: this.startY + 60,
      vx: 0,
      vy: 0,
      attached: false,
      anchor: null,
      rope: 0,
      phase: Math.random() * TAU,
    };
    this.currentLayer = layerFor(this.startY * 0.25);
    this.artInit?.();
    this._spawnInitialStars();
    this._spawnAhead();
    this._setHint('start');
    this._emitHud();
    this.audio?.setScene?.(this.mode === 'zen' ? 'zen' : 'game');
    this.hooks.onStart?.(this.mode);
    this._startLoop();
    this.render();
  }

  stop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    this.state = 'idle';
  }

  destroy() {
    this.stop();
    this.canvas.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
    this._ro?.disconnect();
  }

  _startLoop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._boundLoop);
  }

  _loop(ts) {
    const raw = Math.min(0.05, Math.max(0, (ts - this._last) / 1000));
    this._last = ts;
    this.visualTime += raw;
    if (this.state === 'running') {
      this._accum += raw;
      let steps = 0;
      const fixed = 1 / 60;
      while (this._accum >= fixed && steps < 4) {
        this._update(fixed);
        this._accum -= fixed;
        steps++;
      }
      if (steps === 4) this._accum = 0;
      this.time += raw;
    }
    try {
      this.render();
    } catch (err) {
      console.error('Render error', err);
    }
    this._raf = requestAnimationFrame(this._boundLoop);
  }

  pause() {
    if (this.state !== 'running') return false;
    this.state = 'paused';
    this.audio?.setScene?.('pause');
    return true;
  }

  resume() {
    if (this.state !== 'paused') return false;
    this.state = 'running';
    this._last = performance.now();
    this.audio?.setScene?.(this.mode === 'zen' ? 'zen' : 'game');
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* input                                                              */
  /* ------------------------------------------------------------------ */

  _eventPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / this.scale,
      y: (e.clientY - rect.top) / this.scale,
    };
  }

  _handleDown(e) {
    if (this.state !== 'running') return;
    e.preventDefault?.();
    const point = e.clientX != null ? this._eventPoint(e) : null;
    this.audio?.unlock?.();
    if (this.waiting) this._begin();
    if (this.player.attached) return;
    const star = this._findCatchStar(point);
    if (star) this._attach(star);
    else this._hop();
  }

  _handleUp() {
    if (this.state !== 'running') return;
    if (this.player.attached) this._release();
  }

  _handleKeyDown(e) {
    if (e.code !== 'Space') return;
    if (this.state !== 'running') return;
    e.preventDefault();
    if (e.repeat || this._spaceHeld) return;
    this._spaceHeld = true;
    this._handleDown({ clientX: null });
  }

  _handleKeyUp(e) {
    if (e.code !== 'Space') return;
    this._spaceHeld = false;
    this._handleUp();
  }

  _begin() {
    if (!this.waiting) return;
    this.waiting = false;
    this.started = true;
  }

  /* ------------------------------------------------------------------ */
  /* stars & spawning                                                   */
  /* ------------------------------------------------------------------ */

  _newStar(x, y, opts = {}) {
    const star = {
      id: this.nextStarId++,
      x: clamp(x, this.fieldLeft + 42, this.fieldRight - 42),
      y,
      state: 'idle',
      active: false,
      gold: !!opts.gold,
      extra: !!opts.extra,
      phase: this.layoutRng.range(0, TAU),
      size: this.layoutRng.range(5.4, 7.4),
      cool: 0,
      fade: 1,
    };
    this.stars.push(star);
    return star;
  }

  _spawnInitialStars() {
    const p = this.player;
    const tut = this.tutorial;
    const jitter = tut ? 24 : 46;
    const cx = clamp(this.fieldCenter + this.layoutRng.range(-jitter, jitter), this.fieldLeft + 70, this.fieldRight - 70);
    const s1 = this._newStar(cx, p.y + (tut ? 132 : 142), { first: true });
    const s2 = this._newStar(
      clamp(s1.x + this.layoutRng.range(-90, 90), this.fieldLeft + 60, this.fieldRight - 60),
      s1.y + this.layoutRng.range(165, 195),
    );
    const s3 = this._newStar(
      clamp(s2.x + this.layoutRng.range(-120, 120), this.fieldLeft + 60, this.fieldRight - 60),
      s2.y + this.layoutRng.range(175, 210),
    );
    this.routeX = s3.x;
    this.prevRouteStar = s3;
    this.nextBandY = s3.y + this.layoutRng.range(190, 230);
    this._addDustTrail(s1, s2);
    this._addDustTrail(s2, s3);
    this._firstStar = s1;
    this.targetStar = s1;
  }

  _addDustTrail(from, to, count = 4) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const bend = this.layoutRng.range(-24, 24);
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const off = Math.sin(t * Math.PI) * bend;
      this.motes.push({
        x: from.x + dx * t + nx * off + this.layoutRng.range(-6, 6),
        y: from.y + dy * t + ny * off + this.layoutRng.range(-6, 6),
        phase: this.layoutRng.range(0, TAU),
        dead: false,
        value: 1,
      });
    }
  }

  _spawnBand() {
    const lr = this.layoutRng;
    const height = this.nextBandY * 0.25;
    const progress = clamp(height / 9000, 0, 1);
    const gap = lr.range(190, 245) + progress * 36;
    const bandY = this.nextBandY;
    this.routeX = clamp(
      this.routeX + lr.range(-165, 165) + (lr.chance(0.25) ? lr.range(-70, 70) : 0),
      this.fieldLeft + 65,
      this.fieldRight - 65,
    );
    const main = this._newStar(this.routeX + lr.range(-18, 18), bandY, { gold: lr.chance(0.075) });
    const extras = lr.chance(0.28 + progress * 0.3) ? 1 + (lr.chance(0.18 + progress * 0.25) ? 1 : 0) : 0;
    for (let i = 0; i < extras; i++) {
      const side = lr.chance(0.5) ? -1 : 1;
      const x = clamp(main.x + side * lr.range(115, 225), this.fieldLeft + 45, this.fieldRight - 45);
      const y = main.y + lr.range(-34, 56);
      if (Math.hypot(x - main.x, y - main.y) > 92) this._newStar(x, y, { extra: true, gold: lr.chance(0.04) });
    }
    if (this.prevRouteStar) this._addDustTrail(this.prevRouteStar, main, lr.int(3, 5));

    // A single gift per band at most.
    const gift = lr.next();
    let giftPlaced = false;
    if (gift < 0.075 + progress * 0.02) {
      const px = clamp(main.x + lr.range(-100, 100), this.fieldLeft + 40, this.fieldRight - 40);
      const py = main.y + lr.range(40, 115);
      const r = lr.next();
      if (r < 0.38) this._addPickup('prism', px, py);
      else if (r < 0.72) this._addPickup('feather', px, py);
      else this._addPickup('heart', px, py);
      giftPlaced = true;
    }

    const hazardChance = (0.13 + progress * 0.22) * this.hazardMod;
    if (height > 360 && !giftPlaced && lr.chance(hazardChance)) {
      const side = lr.chance(0.5) ? -1 : 1;
      const hx = clamp(main.x + side * lr.range(95, 230), this.fieldLeft + 40, this.fieldRight - 40);
      if (Math.abs(hx - main.x) > 82) {
        this.hazards.push({
          x: hx, baseX: hx, y: bandY + lr.range(-20, 60),
          amp: lr.range(10, 42), speed: lr.range(0.35, 0.9), phase: lr.range(0, TAU),
          r: lr.range(17, 24), dead: false, spin: lr.range(-0.7, 0.7),
        });
      }
    }

    this.prevRouteStar = main;
    this.nextBandY += gap;
    if (height > 2500 && lr.chance(0.12 * this.hazardMod)) {
      const x = lr.chance(0.5) ? this.fieldLeft + 50 : this.fieldRight - 50;
      this.hazards.push({
        x, baseX: x, y: bandY + 70, amp: lr.range(20, 60), speed: lr.range(0.3, 0.6),
        phase: lr.range(0, TAU), r: lr.range(15, 22), dead: false, spin: lr.range(-1, 1),
      });
    }
  }

  _spawnAhead() {
    let guard = 0;
    while (this.nextBandY < this.camBottom + 2100 && guard++ < 24) this._spawnBand();
  }

  _addPickup(kind, x, y) {
    this.pickups.push({
      kind,
      x: clamp(x, this.fieldLeft + 30, this.fieldRight - 30),
      y,
      phase: this.layoutRng.range(0, TAU),
      dead: false,
    });
  }

  _spawnMeteor() {
    if (this.mode === 'zen' || !this.modifier?.meteors) return;
    const rng = this.eventRng;
    const fromLeft = rng.chance(0.5);
    const x = fromLeft ? this.fieldLeft + rng.range(20, 220) : this.fieldRight - rng.range(20, 220);
    this.meteors.push({
      x,
      y: this.camBottom + 1100,
      vx: (fromLeft ? 1 : -1) * rng.range(60, 160),
      vy: -rng.range(330, 500),
      r: rng.range(13, 23),
      rot: rng.range(0, TAU),
      spin: rng.range(-2, 2),
      dead: false,
    });
  }

  /* ------------------------------------------------------------------ */
  /* the swing                                                          */
  /* ------------------------------------------------------------------ */

  _findCatchStar(point = null) {
    const p = this.player;
    let best = null;
    let bestScore = Infinity;
    const pointWorldY = point ? this.camBottom + (DESIGN_H - point.y) : null;
    for (const s of this.stars) {
      if (s.state !== 'idle' || s.cool > 0) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d > TETHER_REACH) continue;
      let score = d;
      if (s.y < p.y - 25) score += 95;
      if (s.y > p.y) score -= 16;
      if (point) score += Math.hypot(s.x - point.x, s.y - pointWorldY) * 0.42;
      if (s.first) score -= 30;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  _findTargetStar() {
    const p = this.player;
    let best = null;
    let bestScore = Infinity;
    for (const s of this.stars) {
      if (s.state !== 'idle') continue;
      const dy = s.y - p.y;
      if (dy < 45 || dy > 560) continue;
      const dx = s.x - p.x;
      let score = dy * 0.52 + Math.abs(dx) * 0.9;
      if (s.extra) score += 24;
      if (s.gold) score -= 8;
      if (s.y > p.y + 430) score += 50;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  _attach(star) {
    const p = this.player;
    if (!star || star.state !== 'idle') return;
    if (this.waiting) this._begin();
    const dx = p.x - star.x;
    const dy = p.y - star.y;
    const d = Math.hypot(dx, dy) || 1;
    p.attached = true;
    p.anchor = star;
    p.rope = clamp(d, 52, 148);
    p.x = star.x + (dx / d) * p.rope;
    p.y = star.y + (dy / d) * p.rope;
    star.state = 'active';
    star.active = true;
    this.targetStar = this._findTargetStar();
    this.lastCaughtStar = star;
    this.catches++;
    this.chain++;
    this.recentCatches.push({ x: star.x, y: star.y, gold: star.gold });
    if (this.recentCatches.length > 5) this.recentCatches.shift();
    if (this.catches % 2 === 0 && this.hops < this.maxHops) {
      this.hops++;
      this._float('+1 feather', p.x, p.y + 34, '#bff7ff', 0.9);
    }
    this._burst(star.x, star.y, star.gold ? '#ffd27d' : this.theme.accent, star.gold ? 18 : 12, 150, 0.65, 2.6);
    this._ring(star.x, star.y, star.gold ? '#ffd27d' : this.theme.accent, 0.7, 52);
    if (star.gold) {
      this.dust += 2;
      this._float('gold star', star.x, star.y + 24, '#ffd27d', 0.9);
    }
    this.audio?.catchStar?.(this.catches - 1, clamp((star.x - this.fieldCenter) / 300, -0.8, 0.8), false);
    if (this.haptics) vibrate(8);
    if (this.chain >= 5) this._completeConstellation();
    this._emitHud();
    this._setHint('release');
  }

  _release() {
    const p = this.player;
    if (!p.attached) return;
    const star = p.anchor;
    const solution = this._launchSolution();
    p.attached = false;
    p.anchor = null;
    if (star) {
      star.state = 'spent';
      star.active = false;
      star.fade = 1;
    }
    p.vx = solution.vx;
    p.vy = solution.vy;
    this.preview = null;
    if (solution.perfect) {
      this.perfects++;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.audio?.perfect?.();
      this._float('PERFECT', p.x, p.y + 42, '#ffd27d', 1.1, 22);
      this._burst(p.x, p.y, '#ffd27d', 16, 190, 0.75, 2.4);
      if (this.haptics) vibrate(12);
    } else {
      this.combo = 0;
    }
    if (this.supercharge) {
      this.supercharge = false;
      this._burst(p.x, p.y, this.trail.colors[0] || '#fff3c4', 30, 260, 1.1, 3);
      this._ring(p.x, p.y, '#fff3c4', 1.2, 120);
      this.audio?.whoosh?.(1.3);
    } else {
      this.audio?.whoosh?.(0.8);
    }
    this.targetStar = solution.target || this._findTargetStar();
    this._emitHud();
    this._setHint(this.catches < 7 ? 'catch' : null);
  }

  _hop() {
    const p = this.player;
    if (this.hops <= 0) {
      this._float('no star in reach', p.x, p.y + 30, '#ffd0d8', 0.8, 12);
      if (this.haptics) vibrate([6, 30, 6]);
      return;
    }
    this.hops--;
    p.vy = Math.max(p.vy, 570);
    p.vx *= 0.55;
    this._burst(p.x, p.y - 10, '#bff7ff', 14, 160, 0.7, 2.2);
    this._ring(p.x, p.y, '#bff7ff', 0.5, 60);
    this.audio?.pickup?.('feather');
    if (this.haptics) vibrate(10);
    this._emitHud();
  }

  _angleDiff(a, b) {
    let d = ((b - a + Math.PI * 3) % TAU) - Math.PI;
    return d;
  }

  _launchSolution() {
    const p = this.player;
    const target = this.targetStar || this._findTargetStar();
    let vx = p.vx;
    let vy = p.vy;
    let perfect = false;
    let willHit = false;
    let path = [];
    const preSpeed = Math.hypot(vx, vy);
    const preAngle = Math.atan2(vy, vx);
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      const tof = clamp(dist / Math.max(preSpeed, 480), 0.42, 1.12);
      const desiredVx = dx / tof;
      const desiredVy = (dy + 0.5 * this.gravity * tof * tof) / tof;
      const ascending = vy > 25;
      const blend = ascending ? 0.68 : vy > -70 ? 0.4 : 0.1;
      vx = lerp(vx, desiredVx, blend);
      vy = lerp(vy, desiredVy, blend);
      if (vy < 110) vy = 110;
      let speed = Math.hypot(vx, vy);
      if (speed < 450) {
        const k = 450 / Math.max(1, speed);
        vx *= k;
        vy *= k;
      }
      const power = 1.045 * this.bonuses.launchMult * this.launchMod * (this.supercharge ? 1.2 : 1);
      vx *= power;
      vy *= power;
      speed = Math.hypot(vx, vy);
      if (speed > 1500) {
        vx = (vx / speed) * 1500;
        vy = (vy / speed) * 1500;
      }
      const pred = this._predict(vx, vy, target);
      willHit = pred.hit;
      path = pred.path;
      const targetAngle = Math.atan2(dy, dx);
      const diff = Math.abs(this._angleDiff(preAngle, targetAngle)) * (180 / Math.PI);
      perfect = willHit && ascending && diff <= this.bonuses.perfectWindow;
    }
    return { vx, vy, target, perfect, willHit, path };
  }

  _predict(vx, vy, target, maxTime = 1.35) {
    const g = this.gravity;
    let x = this.player.x;
    let y = this.player.y;
    let dx = vx;
    let dy = vy;
    const dt = 1 / 45;
    const path = [];
    let minDist = Infinity;
    let hit = false;
    for (let i = 0, steps = Math.ceil(maxTime / dt); i < steps; i++) {
      dy -= g * dt;
      x += dx * dt;
      y += dy * dt;
      if (target) {
        const d = Math.hypot(x - target.x, y - target.y);
        if (d < minDist) minDist = d;
        if (d < 46) {
          hit = true;
          path.push({ x, y });
          break;
        }
      }
      if (i % 4 === 0) path.push({ x, y });
    }
    return { path, hit, minDist };
  }

  /* ------------------------------------------------------------------ */
  /* update                                                             */
  /* ------------------------------------------------------------------ */

  _update(dt) {
    if (!this.started) {
      return;
    }
    this.elapsed += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.slowFall = Math.max(0, this.slowFall - dt);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    if (this.constellationShow) {
      this.constellationShow.t -= dt;
      if (this.constellationShow.t <= 0) this.constellationShow = null;
    }
    for (const s of this.stars) if (s.cool > 0) s.cool = Math.max(0, s.cool - dt);
    this._stepPlayer(dt);
    this._updateCamera(dt);
    this._spawnAhead();
    this._updateObjects(dt);
    this._checkCollisions();
    this._checkDeath();
    this._layerCheck();
    this.ghostSampleTimer += dt;
    if (this.mode === 'daily' && this.ghostSampleTimer >= 0.3 && this.ghostSamples.length < 140) {
      this.ghostSampleTimer = 0;
      this.ghostSamples.push([
        Math.round(this.elapsed * 100) / 100,
        Math.round(this.player.x * 10) / 10,
        Math.round(this.player.y * 10) / 10,
      ]);
    }
    if (this.modifier?.meteors) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = this.eventRng.range(3.4, 6.6);
        this._spawnMeteor();
      }
    }
    this._hudTimer += dt;
    if (this._hudTimer > 0.08) {
      this._hudTimer = 0;
      this._emitHud();
    }
    if (this.player.attached) {
      this.preview = this._launchSolution();
      this._setHint(this.preview.perfect ? 'lock' : 'release');
    }
  }

  _stepPlayer(dt) {
    const p = this.player;
    const grace = !p.attached && this.elapsed < 0.9 ? 0.4 : 1;
    const slow = this.slowFall > 0 ? 0.52 : 1;
    const g = this.gravity * grace * slow;
    p.phase += dt;
    if (p.attached && p.anchor) {
      const a = p.anchor;
      let dx = p.x - a.x;
      let dy = p.y - a.y;
      let d = Math.hypot(dx, dy) || 0.001;
      const R = p.rope;
      // Smooth orbital pump: keep the pendulum alive, never runaway.
      const tangentX = -dy / d;
      const tangentY = dx / d;
      const omega = (dx * p.vy - dy * p.vx) / (d * d);
      const direction = omega >= 0 ? 1 : -1;
      if (Math.abs(omega) < 3.1) {
        const pump = Math.abs(omega) < 1.3 ? 285 : 170;
        p.vx += tangentX * direction * pump * dt;
        p.vy += tangentY * direction * pump * dt;
      }
      p.vy -= g * dt;
      const drag = Math.pow(0.9992, dt * 60);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      dx = p.x - a.x;
      dy = p.y - a.y;
      d = Math.hypot(dx, dy) || 0.001;
      const nx = dx / d;
      const ny = dy / d;
      p.x = a.x + nx * R;
      p.y = a.y + ny * R;
      const radial = p.vx * nx + p.vy * ny;
      p.vx -= radial * nx;
      p.vy -= radial * ny;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 980) {
        p.vx = (p.vx / speed) * 980;
        p.vy = (p.vy / speed) * 980;
      }
      if (this.targetStar && this.targetStar.state !== 'idle') this.targetStar = this._findTargetStar();
      if (Math.random() < 0.25) {
        const ang = Math.atan2(p.y - a.y, p.x - a.x);
        const rr = R + (Math.random() - 0.5) * 6;
        this._particle(a.x + Math.cos(ang) * rr, a.y + Math.sin(ang) * rr, 10, 0, 0, 0.5, 1.2, this.trail.colors[0] || '#fff', 0.8);
      }
    } else {
      p.vy -= g * dt;
      const drag = Math.pow(0.9997, dt * 60);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < this.fieldLeft + 14) {
        p.x = this.fieldLeft + 14;
        p.vx = Math.abs(p.vx) * 0.46;
        this._burst(p.x, p.y, this.theme.accent, 4, 70, 0.4, 1.4);
      } else if (p.x > this.fieldRight - 14) {
        p.x = this.fieldRight - 14;
        p.vx = -Math.abs(p.vx) * 0.46;
        this._burst(p.x, p.y, this.theme.accent, 4, 70, 0.4, 1.4);
      }
      if (p.vy < -40 && Math.random() < 0.35) {
        const c = this.trailColors[Math.floor(Math.random() * this.trailColors.length)] || '#fff';
        this._particle(p.x + (Math.random() - 0.5) * 8, p.y + (Math.random() - 0.5) * 8, 0, 0, 0, 0.4, 1.1, c, 1.2);
      }
    }
    this.maxWorldY = Math.max(this.maxWorldY, p.y);
    const height = Math.floor(this.maxWorldY * 0.25);
    this.heightM = height;
    this.score = Math.floor((height + this.catches * 15 + this.perfects * 25 + this.constellations * 250 + this.maxCombo * 10) * this.scoreMod);
    this.audio?.setIntensity?.(clamp(height / 6000 + this.combo * 0.02, 0, 1));
  }

  _updateCamera(dt) {
    const p = this.player;
    const target = p.y - 350;
    if (target > this.camBottom) {
      this.camBottom = lerp(this.camBottom, target, 1 - Math.exp(-4.5 * dt));
    }
    this.camBottom = Math.max(this.camBottom, p.y - 780);
    this.camPeak = Math.max(this.camPeak, this.camBottom);
  }

  _updateObjects(dt) {
    const pruneY = this.camBottom - 420;
    for (const s of this.stars) {
      if (s.state === 'spent') s.fade = Math.max(0, s.fade - dt * 0.55);
    }
    this.stars = this.stars.filter((s) => s.y > pruneY || s.state === 'active');
    for (const m of this.motes) {
      if (m.dead) continue;
      m.phase += dt * 2;
      const d = Math.hypot(m.x - this.player.x, m.y - this.player.y);
      const magnet = this.bonuses.magnet;
      if (d < magnet * 2.4) {
        const k = (1 - d / (magnet * 2.4)) * 520 * dt;
        m.x += ((this.player.x - m.x) / (d || 1)) * k;
        m.y += ((this.player.y - m.y) / (d || 1)) * k;
      }
    }
    this.motes = this.motes.filter((m) => !m.dead && m.y > pruneY);
    for (const p of this.pickups) p.phase += dt * 1.4;
    this.pickups = this.pickups.filter((p) => !p.dead && p.y > pruneY);
    for (const h of this.hazards) {
      h.phase += dt * h.speed;
      h.x = h.baseX + Math.sin(h.phase) * h.amp;
    }
    this.hazards = this.hazards.filter((h) => !h.dead && h.y > pruneY);
    for (const m of this.meteors) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.rot += m.spin * dt;
      if (!this.reduced && Math.random() < 0.6) {
        this._particle(m.x, m.y, -m.vx * 0.15, -m.vy * 0.15, 0, 0.5, 1.6, '#ffb060', 1.3);
      }
    }
    this.meteors = this.meteors.filter((m) => !m.dead && m.y > pruneY - 200);
    this._updateParticles(dt);
    this._updateFloaters(dt);
    if (this.targetStar && this.targetStar.state !== 'idle') this.targetStar = this._findTargetStar();
    if (!this.player.attached && !this.targetStar) this.targetStar = this._findTargetStar();
  }

  _checkCollisions() {
    const p = this.player;
    const magnet = this.bonuses.magnet;
    for (const m of this.motes) {
      if (m.dead) continue;
      if (Math.hypot(m.x - p.x, m.y - p.y) < magnet) {
        m.dead = true;
        this.motesCollected++;
        this.dust += 1 * (1 + this.combo * 0.08);
        this.score += 2;
        if (this.motesCollected % 2 === 0) this.audio?.pickup?.('dust');
        if (!this.reduced && this.motesCollected % 2 === 0) {
          this._particle(m.x, m.y, 0, 0, 0, 0.35, 2, '#ffe3a0', 1.4);
        }
      }
    }
    for (const item of this.pickups) {
      if (item.dead) continue;
      if (Math.hypot(item.x - p.x, item.y - p.y) > 34) continue;
      item.dead = true;
      if (item.kind === 'feather') {
        this.slowFall = 5;
        if (this.hops < this.maxHops) this.hops++;
        this._float('featherfall', item.x, item.y + 24, '#bff7ff', 1.1);
        this.audio?.pickup?.('feather');
      } else if (item.kind === 'heart') {
        this.lights = Math.min(this.maxLights, this.lights + 1);
        this._float('light restored', item.x, item.y + 24, '#ffb3c8', 1.1);
        this.audio?.pickup?.('heart');
      } else {
        this.prismsCollected++;
        this._float('+1 prism', item.x, item.y + 24, '#c6b8ff', 1.2);
        this._burst(item.x, item.y, '#c6b8ff', 18, 180, 1, 2.2);
        this.audio?.pickup?.('prism');
      }
      this._burst(item.x, item.y, '#ffffff', 8, 100, 0.6, 1.8);
      this._emitHud();
    }
    if (this.mode !== 'zen') {
      for (const h of this.hazards) {
        if (h.dead) continue;
        if (Math.hypot(h.x - p.x, h.y - p.y) < h.r + 11) {
          h.dead = true;
          this._hitHazard(h);
        }
      }
      for (const m of this.meteors) {
        if (m.dead) continue;
        if (Math.hypot(m.x - p.x, m.y - p.y) < m.r + 10) {
          m.dead = true;
          this._hitHazard(m);
        }
      }
    }
  }

  _hitHazard(h) {
    if (this.invuln > 0) return;
    const p = this.player;
    this.lights--;
    this.invuln = 1.9;
    this.combo = 0;
    this.chain = 0;
    this.recentCatches = [];
    this.supercharge = false;
    this.flash = 0.65;
    this.flashColor = '#ff6b8a';
    this.shake = this.reduced ? 0 : 16;
    const ang = Math.atan2(p.y - h.y, p.x - h.x);
    p.vx += Math.cos(ang) * 260;
    p.vy += Math.sin(ang) * 260 + 80;
    if (p.attached) {
      if (p.anchor) {
        p.anchor.state = 'idle';
        p.anchor.active = false;
        p.anchor.cool = 0.9;
      }
      p.attached = false;
      p.anchor = null;
    }
    this._burst(h.x, h.y, '#ff8ab5', 24, 300, 1.1, 3);
    this._ring(h.x, h.y, '#ff8ab5', 0.8, 100);
    this._float('LIGHT LOST', p.x, p.y + 36, '#ff9db8', 1.2, 18);
    this.audio?.hazard?.();
    if (this.haptics) vibrate([20, 40, 20]);
    this._emitHud();
    if (this.lights <= 0) this._finish('faded');
  }

  _completeConstellation() {
    this.constellations++;
    this.chain = 0;
    this.supercharge = true;
    this.lights = Math.min(this.maxLights, this.lights + 1);
    this.score += 250;
    this.flash = 0.5;
    this.flashColor = '#ffe5a8';
    this.shake = this.reduced ? 0 : 8;
    const points = this.recentCatches.slice(-5).map((c) => ({ ...c }));
    this.constellationShow = { points, t: 2.3 };
    this.recentCatches = [];
    for (const h of this.hazards) {
      if (!h.dead && Math.hypot(h.x - this.player.x, h.y - this.player.y) < 300) {
        h.dead = true;
        this._burst(h.x, h.y, '#ffd27d', 14, 160, 0.9, 2);
      }
    }
    for (let i = 0; i < 5; i++) {
      const pt = points[i] || this.player;
      this._burst(pt.x, pt.y, '#ffe5a8', 8, 120, 0.9, 2);
    }
    this._float('CONSTELLATION', this.player.x, this.player.y + 54, '#ffe5a8', 1.7, 22);
    this.audio?.constellation?.();
    this.hooks.onConstellation?.({ count: this.constellations });
    if (this.haptics) vibrate([10, 30, 10, 30, 20]);
    this._emitHud();
  }

  _layerCheck() {
    const layer = layerFor(this.heightM || 0);
    if (layer.id !== this.currentLayer?.id) {
      this.currentLayer = layer;
      this.audio?.layer?.();
      this.hooks.onLayer?.(layer);
      this._emitHud();
    }
  }

  _checkDeath() {
    const p = this.player;
    const screenY = DESIGN_H - (p.y - this.camBottom);
    if (this.mode === 'zen') {
      if (screenY > 1040) {
        p.x = clamp(p.x, this.fieldLeft + 40, this.fieldRight - 40);
        p.y = this.camBottom + 420;
        p.vx = 0;
        p.vy = 430;
        p.attached = false;
        p.anchor = null;
        this.combo = 0;
        this.chain = 0;
        this.recentCatches = [];
        this._ring(p.x, p.y, '#bff7ff', 1.2, 120);
        this._float('the sky catches you', p.x, p.y + 46, '#bff7ff', 1.5);
        this.audio?.revive?.();
      }
      return;
    }
    if (screenY > 990) this._finish('fell');
  }

  _finish(reason, opts = {}) {
    if (this.state !== 'running') return;
    const quit = !!opts.quit;
    const zenEnd = !!opts.zenEnd;
    this.state = 'over';
    this.reason = reason;
    this.player.attached = false;
    this.player.anchor = null;
    this.targetStar = null;
    this.preview = null;
    this._setHint(null);
    const height = Math.floor(this.heightM || 0);
    const score = Math.floor((height + this.catches * 15 + this.perfects * 25 + this.constellations * 250 + this.maxCombo * 10) * this.scoreMod);
    const dust = Math.max(0, Math.round(this.dust * this.bonuses.dustMult * this.dustMod * (this.mode === 'zen' ? 0.5 : 1)));
    const result = {
      mode: this.mode,
      seed: this.seed,
      quit,
      zenEnd,
      reason,
      height,
      score,
      catches: this.catches,
      perfects: this.perfects,
      constellations: this.constellations,
      maxCombo: this.maxCombo,
      dust,
      prisms: this.prismsCollected,
      duration: this.elapsed,
      lights: this.lights,
      modifier: this.modifier?.id || null,
      canRevive: !quit && !zenEnd && this.mode !== 'zen' && !this.revived,
      revived: this.revived,
      layer: layerFor(height).name,
      ghost: this.ghostSamples.length > 1 ? this.ghostSamples : null,
      challenge: this.challenge?.id || null,
    };
    this.result = result;
    this.score = score;
    this.audio?.setScene?.(quit ? 'menu' : 'gameover');
    if (!quit && !zenEnd) this.audio?.gameOver?.();
    this.hooks.onGameOver?.(result);
    this._emitHud();
  }

  finishZen() {
    if (this.mode !== 'zen' || this.state !== 'running') return;
    this._finish('zen-end', { zenEnd: true });
  }

  quit() {
    if (this.state === 'running' || this.state === 'paused') {
      this.state = 'running';
      this._finish('quit', { quit: true });
    }
  }

  revive() {
    if (this.state !== 'over' || !this.result?.canRevive) return false;
    this.state = 'running';
    this.revived = true;
    this.result.canRevive = false;
    this.lights = Math.max(2, this.maxLights);
    this.invuln = 2.8;
    this.combo = 0;
    this.chain = 0;
    this.recentCatches = [];
    this.supercharge = true;
    const p = this.player;
    p.attached = false;
    p.anchor = null;
    p.x = this.fieldCenter;
    p.y = this.camBottom + 390;
    p.vx = 0;
    p.vy = 260;
    // A rescue star, always within reach.
    const rescue = this._newStar(p.x, p.y + 140);
    for (const s of this.stars) {
      if (s !== rescue && s.state === 'idle' && Math.hypot(s.x - p.x, s.y - p.y) < 240) s.cool = 0;
    }
    for (const h of this.hazards) {
      if (Math.hypot(h.x - p.x, h.y - p.y) < 320) h.dead = true;
    }
    this.targetStar = rescue;
    this._burst(p.x, p.y, '#ffe5a8', 26, 230, 1.2, 3);
    this._ring(p.x, p.y, '#ffe5a8', 1.4, 150);
    this._setHint('catch');
    this.audio?.setScene?.(this.mode === 'zen' ? 'zen' : 'game');
    this.audio?.revive?.();
    this.hooks.onRevive?.();
    this._emitHud();
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* particles, hud, state                                              */
  /* ------------------------------------------------------------------ */

  _particle(x, y, vx, vy, gravity, life, size, color, drag = 0, kind = 'dot') {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      x, y, vx, vy, gravity, life, maxLife: life, size, color, drag, kind,
      rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 6,
    });
  }

  _burst(x, y, color, count = 12, speed = 160, life = 0.8, size = 2) {
    const n = this.reduced ? Math.ceil(count * 0.4) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.8);
      this._particle(x, y, Math.cos(a) * v, Math.sin(a) * v, 90, life * (0.6 + Math.random() * 0.7), size * (0.5 + Math.random()), color, 1.2);
    }
  }

  _ring(x, y, color, life = 0.7, size = 60) {
    if (this.reduced) return;
    this.particles.push({ x, y, vx: 0, vy: 0, gravity: 0, life, maxLife: life, size, color, drag: 0, kind: 'ring', rot: 0, spin: 0 });
  }

  _float(text, x, y, color = '#fff', life = 1.1, size = 15) {
    this.floaters.push({ text, x, y, vy: 46, life, maxLife: life, color, size });
  }

  _updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      if (p.kind === 'ring') continue;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag) {
        const d = Math.pow(1 - Math.min(0.9, p.drag * dt), 1);
        p.vx *= d;
        p.vy *= d;
      }
      p.rot += p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  _updateFloaters(dt) {
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.97;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  _setHint(state) {
    // Hints belong to the guided first flight. Afterwards they stay silent
    // unless the player turns Guided arcs back on in Settings.
    if (!this.tutorial && !this.settings?.hints) state = null;
    if (this._hint === state) return;
    this._hint = state;
    this.hooks.onHint?.({ state });
  }

  _emitHud() {
    if (!this.hooks.onHud) return;
    const layer = layerFor(this.heightM || 0);
    const progress = isFinite(layer.to) ? clamp(((this.heightM || 0) - layer.from) / (layer.to - layer.from), 0, 1) : 1;
    this.hooks.onHud({
      mode: this.mode,
      score: this.score || 0,
      height: Math.floor(this.heightM || 0),
      lights: this.lights,
      maxLights: this.maxLights,
      hops: this.hops,
      maxHops: this.maxHops,
      dust: Math.floor(this.dust),
      prisms: this.prismsCollected,
      combo: this.combo,
      multiplier: +(1 + this.combo * 0.1).toFixed(1),
      chain: this.chain,
      supercharge: this.supercharge,
      layer: layer.name,
      layerId: layer.id,
      layerProgress: progress,
      nextLayer: isFinite(layer.to) ? (LNAME(layer.to)) : 'The endless sky',
      waiting: this.waiting,
      slowFall: this.slowFall,
    });
  }

  debugSnapshot() {
    return {
      state: this.state,
      mode: this.mode,
      started: this.started,
      height: this.heightM,
      catches: this.catches,
      perfects: this.perfects,
      lights: this.lights,
      attached: this.player?.attached,
      player: this.player ? { x: this.player.x, y: this.player.y, vx: this.player.vx, vy: this.player.vy } : null,
      stars: this.stars.length,
      target: this.targetStar?.id || null,
      camBottom: this.camBottom,
      result: this.result,
    };
  }
}

function LNAME(meters) {
  const next = LAYERS.find((l) => l.from === meters);
  return next ? next.name : 'The endless sky';
}

// Visual methods live in their own file to keep this one readable.
Object.assign(ZenithGame.prototype, renderMethods);
