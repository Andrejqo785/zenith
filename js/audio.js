/* ============================================================
   ZENITH — generative sky orchestra (Web Audio, no assets)
   Every star you catch is a note. The sky plays itself.
   ============================================================ */

import { clamp } from './util.js';

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// D major / B minor colours — warm, open, endless.
const CHORDS = [
  [50, 57, 62, 66, 69, 73], // Dmaj9
  [47, 54, 59, 62, 66, 69], // Bm11
  [43, 50, 55, 59, 62, 66], // Gmaj9
  [45, 52, 57, 61, 64, 69], // A6/9
];

const PENTATONIC = [0, 2, 4, 7, 9];

export class AudioEngine {
  constructor(settings = {}) {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.reverbSend = null;
    this.musicVol = settings.music ?? 0.55;
    this.sfxVol = settings.sfx ?? 0.7;
    this.scene = 'menu';
    this.intensity = 0;
    this._started = false;
    this._chordIndex = 0;
    this._noteIndex = 0;
    this._nextChord = 0;
    this._nextArp = 0;
    this._nextSparkle = 0;
    this._scheduler = null;
    this._noiseBuffer = null;
    this._lastCatch = 0;
    this.enabled = true;
    this._hidden = false;
  }

  get ready() {
    return !!this.ctx;
  }

  async unlock() {
    if (this._started) {
      if (this.ctx?.state === 'suspended') await this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
      this._buildGraph();
      this._started = true;
      this._applyGains(true);
      this.setScene(this.scene, true);
      this._scheduler = setInterval(() => this._tick(), 220);
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
    } catch (err) {
      console.warn('Audio unavailable', err);
      this.ctx = null;
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);

    // A generated hall. Soft, wide, a little impossible.
    const seconds = 3.2;
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (1 - t * 0.15);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.32;
    this.reverbSend.connect(convolver).connect(this.master);

    const noiseLen = Math.floor(ctx.sampleRate * 2);
    const noise = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
    this._noiseBuffer = noise;

    this._applyGains(false);
  }

  setMusicVolume(v) {
    this.musicVol = clamp(Number(v) || 0, 0, 1);
    this._applyGains();
  }

  setSfxVolume(v) {
    this.sfxVol = clamp(Number(v) || 0, 0, 1);
    this._applyGains();
  }

  setEnabled(on) {
    this.enabled = !!on;
    this._applyGains();
  }

  _applyGains(instant = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sceneFactor = this.scene === 'pause' ? 0.35 : this.scene === 'gameover' ? 0.7 : 1;
    const musicTarget = this.enabled ? this.musicVol * 0.5 * sceneFactor : 0;
    const sfxTarget = this.enabled ? this.sfxVol * 0.75 : 0;
    for (const [param, target] of [
      [this.musicBus.gain, musicTarget],
      [this.sfxBus.gain, sfxTarget],
    ]) {
      param.cancelScheduledValues(t);
      if (instant) param.setValueAtTime(target, t);
      else param.setTargetAtTime(target, t, 0.25);
    }
  }

  setScene(scene, instant = false) {
    if (!this.ctx) {
      this.scene = scene;
      return;
    }
    const changed = scene !== this.scene;
    this.scene = scene;
    this._applyGains(instant);
    if (changed) {
      const now = this.ctx.currentTime;
      this._nextChord = now + 0.2;
      this._nextArp = now + 0.5;
      this._nextSparkle = now + 2.2;
      if (scene === 'game' || scene === 'zen') this._chordIndex = 0;
    }
  }

  setIntensity(v) {
    this.intensity = clamp(Number(v) || 0, 0, 1);
  }

  setHidden(hidden) {
    this._hidden = hidden;
    if (!this.ctx) return;
    if (hidden) {
      this.ctx.suspend().catch(() => {});
    } else if (this._started) {
      this.ctx.resume().catch(() => {});
    }
  }

  _tick() {
    if (!this.ctx || !this.enabled || this._hidden) return;
    if (this.ctx.state !== 'running') return;
    if (this.musicVol <= 0.001) return;
    const now = this.ctx.currentTime;
    const scene = this.scene;
    const active = scene === 'menu' || scene === 'game' || scene === 'zen' || scene === 'gameover';
    if (!active) return;

    if (now + 0.3 >= this._nextChord) {
      this._scheduleChord(this._nextChord, scene === 'gameover' ? 0.55 : 1);
      this._nextChord += scene === 'zen' ? 9.5 : 8.2;
      this._chordIndex++;
      if (this._nextChord < now) this._nextChord = now + 0.5;
    }

    if (scene === 'game' || scene === 'zen') {
      const interval = scene === 'zen' ? 0.82 : 0.56 - this.intensity * 0.1;
      let guard = 0;
      while (this._nextArp < now + 0.45 && guard++ < 8) {
        this._scheduleArp(this._nextArp, scene, false);
        this._nextArp += interval;
      }
      if (this._nextArp < now - 2) this._nextArp = now + 0.2;
    } else if (scene === 'menu') {
      if (now >= this._nextSparkle) {
        this._scheduleMenuSparkle(now);
        this._nextSparkle = now + 2.8 + Math.random() * 4.5;
      }
    }
  }

  _scheduleChord(when, gainScale = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const chord = CHORDS[this._chordIndex % CHORDS.length];
    const scene = this.scene;
    const dur = scene === 'zen' ? 9.4 : 8.4;
    const t = Math.max(when, ctx.currentTime + 0.05);
    const level = (scene === 'game' ? 0.1 : scene === 'gameover' ? 0.1 : 0.085) * gainScale;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(scene === 'zen' ? 900 : 1150, t);
    filter.frequency.linearRampToValueAtTime(scene === 'zen' ? 1500 : 1900, t + dur * 0.5);
    filter.Q.value = 0.6;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, t);
    bus.gain.linearRampToValueAtTime(level, t + 1.8);
    bus.gain.setValueAtTime(level, t + dur * 0.55);
    bus.gain.linearRampToValueAtTime(0.0001, t + dur);
    filter.connect(bus);
    bus.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.3;
    bus.connect(send).connect(this.reverbSend);

    const notes = chord.slice(0, scene === 'game' ? 4 : 5);
    for (const midi of notes) {
      for (const detune of [-5, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = 0.14 / notes.length;
        osc.connect(g).connect(filter);
        osc.start(t);
        osc.stop(t + dur + 0.05);
        osc.onended = () => {
          try { osc.disconnect(); g.disconnect(); } catch (_) {}
        };
      }
    }
    // root, an octave below the choir
    const bass = ctx.createOscillator();
    bass.type = 'sine';
    bass.frequency.value = midiToFreq(chord[0] - 12);
    const bg = ctx.createGain();
    bg.gain.value = 0.18;
    bass.connect(bg).connect(bus);
    bass.start(t);
    bass.stop(t + dur + 0.05);
    bass.onended = () => {
      try { bass.disconnect(); bg.disconnect(); } catch (_) {}
    };
    setTimeout(() => {
      try { bus.disconnect(); filter.disconnect(); } catch (_) {}
    }, (t - ctx.currentTime + dur + 1) * 1000);
  }

  _scheduleArp(when, scene, accent) {
    const ctx = this.ctx;
    if (!ctx) return;
    const chord = CHORDS[this._chordIndex % CHORDS.length];
    const notes = chord.slice(2);
    const step = this._noteIndex++;
    const midi = notes[step % notes.length] + 12 + (step % 8 >= 4 ? 12 : 0);
    const gain = scene === 'zen' ? 0.035 : 0.045 + this.intensity * 0.02;
    this._pluck(midiToFreq(midi), {
      when: when + 0.02,
      gain: accent ? gain * 1.6 : gain,
      decay: scene === 'zen' ? 1.8 : 1.1,
      pan: Math.sin(step * 1.7) * 0.35,
      type: 'sine',
      send: 0.36,
    });
  }

  _scheduleMenuSparkle(when) {
    const ctx = this.ctx;
    if (!ctx) return;
    const chord = CHORDS[this._chordIndex % CHORDS.length];
    const midi = chord[2 + Math.floor(Math.random() * 3)] + 24;
    this._pluck(midiToFreq(midi), {
      when,
      gain: 0.028,
      decay: 2.6,
      pan: (Math.random() * 1.4) - 0.7,
      type: 'sine',
      send: 0.5,
    });
  }

  _pluck(freq, { when, gain = 0.08, decay = 0.7, pan = 0, type = 'triangle', send = 0.25, attack = 0.008, filterHz = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = Math.max(when || ctx.currentTime, ctx.currentTime);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let node = osc;
    if (filterHz > 0) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterHz;
      node.connect(f);
      node = f;
      setTimeout(() => { try { f.disconnect(); } catch (_) {} }, (t - ctx.currentTime + decay + 0.2) * 1000);
    }
    let out = g;
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -0.9, 0.9);
      g.connect(p);
      out = p;
      setTimeout(() => { try { p.disconnect(); } catch (_) {} }, (t - ctx.currentTime + decay + 0.2) * 1000);
    }
    node.connect(g);
    g.connect(this.musicBus);
    if (send > 0) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.reverbSend);
      setTimeout(() => { try { s.disconnect(); } catch (_) {} }, (t - ctx.currentTime + decay + 0.2) * 1000);
    }
    osc.start(t);
    osc.stop(t + decay + 0.05);
    osc.onended = () => {
      try { osc.disconnect(); g.disconnect(); } catch (_) {}
    };
  }

  /* ---------------- game sounds ---------------- */

  catchStar(count = 0, pan = 0, perfect = false) {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this._lastCatch < 55) return;
    this._lastCatch = now;
    const scaleStep = count % 7;
    const octave = Math.min(2, Math.floor(count / 7));
    const midi = 62 + 12 * (octave - 1) + PENTATONIC[scaleStep % 5] + (scaleStep >= 5 ? 12 : 0);
    const t = this.ctx.currentTime;
    this._sfxPluck(midiToFreq(midi + 12), t, perfect ? 0.09 : 0.07, 0.55, pan);
    if (perfect) {
      this._sfxPluck(midiToFreq(midi + 19), t + 0.055, 0.055, 0.7, pan);
      this._sfxPluck(midiToFreq(midi + 24), t + 0.11, 0.03, 0.9, pan);
    }
  }

  whoosh(power = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._sweep(t, 0.34, 900 + power * 1400, 0.032 * Math.min(1.5, power));
  }

  perfect() {
    if (!this.ctx) return;
    this._bell(1046, 0.05, 0.6);
    this._bell(1568, 0.11, 0.5);
  }

  constellation() {
    if (!this.ctx) return;
    const chord = [62, 66, 69, 74, 78, 81];
    const t = this.ctx.currentTime;
    chord.forEach((m, i) => this._sfxPluck(midiToFreq(m + 12), t + i * 0.07, 0.06, 1.2, -0.4 + i * 0.15));
    this._sweep(t, 0.8, 2600, 0.05);
    this._bell(2093, 0.05, 1.5);
  }

  hazard() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(f).connect(g).connect(this.sfxBus);
    const send = ctx.createGain();
    send.gain.value = 0.25;
    g.connect(send).connect(this.reverbSend);
    src.start(t, Math.random());
    src.stop(t + 0.5);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.6);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.12, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    osc.connect(og).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.72);
    osc.onended = () => { try { osc.disconnect(); og.disconnect(); } catch (_) {} };
    setTimeout(() => { try { src.disconnect(); f.disconnect(); g.disconnect(); send.disconnect(); } catch (_) {} }, 900);
  }

  pickup(kind = 'dust') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (kind === 'dust') this._bell(1318 + Math.random() * 220, 0.02, 0.22);
    if (kind === 'feather') {
      this._sweep(t, 0.5, 2400, 0.035);
      this._bell(1568, 0.05, 1.1);
    }
    if (kind === 'heart') {
      this._bell(784, 0.02, 0.7);
      this._bell(1046, 0.08, 0.7);
    }
    if (kind === 'prism') {
      [1046, 1318, 1568, 2093].forEach((f, i) => this._bell(f, i * 0.06, 1.2, 0.035));
    }
  }

  ui() {
    if (!this.ctx) return;
    this._bell(740, 0.0, 0.08, 0.022);
  }

  layer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._bell(523, 0, 1.4, 0.035);
    this._bell(784, 0.12, 1.4, 0.025);
    this._sweep(t, 0.9, 1800, 0.02);
  }

  revive() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) this._bell(440 * Math.pow(2, i / 4), i * 0.09, 1.1, 0.045);
    this._sweep(t, 1.1, 3200, 0.05);
  }

  gameOver() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._sfxPluck(midiToFreq(50), t, 0.1, 2.4, 0);
    this._sfxPluck(midiToFreq(62), t + 0.18, 0.07, 2.6, 0);
    this._sweep(t, 1.4, 700, 0.03);
  }

  levelUp() {
    if (!this.ctx) return;
    [523, 659, 784, 1046].forEach((f, i) => this._bell(f, i * 0.09, 1.1, 0.045));
  }

  _bell(freq, delay = 0, decay = 0.7, gain = 0.04) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this._pluck(freq, { when: t, gain, decay, send: 0.55, type: 'sine' });
  }

  _sfxPluck(freq, when, gain, decay, pan) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = Math.max(when, ctx.currentTime);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    let out = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -0.8, 0.8);
      g.connect(p);
      out = p;
      setTimeout(() => { try { p.disconnect(); } catch (_) {} }, (t - ctx.currentTime + decay + 0.2) * 1000);
    }
    osc.connect(g);
    out.connect(this.sfxBus);
    const s = ctx.createGain();
    s.gain.value = 0.3;
    g.connect(s).connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + decay + 0.05);
    osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
    setTimeout(() => { try { s.disconnect(); } catch (_) {} }, (t - ctx.currentTime + decay + 0.3) * 1000);
  }

  _sweep(when, duration, freqEnd, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = Math.max(when, ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(350, t);
    f.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + duration * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random());
    src.stop(t + duration + 0.05);
    src.onended = () => { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {} };
  }
}
