/* ============================================================
   ZENITH — local-first save system
   ============================================================ */

import { CONFIG } from './config.js';
import { dateKey, weekKey } from './util.js';
import { DEFAULT_EQUIPPED, STARTER_OWNED, UPGRADES } from './data.js';

const nowIso = () => new Date().toISOString();

function freshMissions() {
  return {
    daily: { date: dateKey(), progress: {}, claimed: [] },
    weekly: { week: weekKey(), progress: {}, claimed: [] },
  };
}

function freshUpgrades() {
  const out = {};
  for (const u of UPGRADES) out[u.id] = 0;
  return out;
}

export function defaultSave() {
  return {
    v: CONFIG.saveVersion,
    created: nowIso(),
    updated: nowIso(),
    profile: { name: 'Skyfarer', title: null },
    currencies: { dust: 150, prisms: 1 },
    xp: 0,
    equipped: { ...DEFAULT_EQUIPPED },
    owned: [...STARTER_OWNED],
    upgrades: freshUpgrades(),
    records: {
      free: { score: 0, height: 0, date: null },
      daily: { score: 0, height: 0, date: null },
      zen: { score: 0, height: 0, date: null },
    },
    stats: {
      runs: 0,
      bestHeight: 0,
      totalStars: 0,
      totalPerfects: 0,
      constellations: 0,
      prismsFound: 0,
      zenSeconds: 0,
      dustCollected: 0,
      dustEarned: 0,
      dailyStreak: 0,
      bestStreak: 0,
      lastDailyDate: null,
      dailiesPlayed: 0,
      revives: 0,
      adsWatched: 0,
      playSeconds: 0,
      maxCombo: 0,
    },
    daily: {
      date: dateKey(),
      attempts: 0,
      bestHeight: 0,
      bestScore: 0,
      claimed: [],
      completed: false,
    },
    achievements: [],
    missions: freshMissions(),
    collections: { claimed: [] },
    friends: [],
    cloud: null,
    settings: {
      music: 0.55,
      sfx: 0.7,
      reducedMotion: false,
      highContrast: false,
      consent: null, // 'ads' | 'essential'
      hints: false,
      hintsChosen: false,
      haptics: true,
      ghost: true,
      community: true,
    },
    history: [],
    flags: {
      tutorialSeen: false,
      introSeen: false,
      shareHintSeen: false,
    },
  };
}

function isObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function mergeDefaults(target, source) {
  if (!isObject(source)) return target;
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (Array.isArray(val)) {
      target[key] = val.slice();
    } else if (isObject(val) && isObject(target[key])) {
      mergeDefaults(target[key], val);
    } else if (val !== undefined && val !== null) {
      target[key] = val;
    }
  }
  return target;
}

function clampSettings(s) {
  s.music = Math.max(0, Math.min(1, Number(s.music) || 0));
  s.sfx = Math.max(0, Math.min(1, Number(s.sfx) || 0));
  if (!['ads', 'essential', null].includes(s.consent)) s.consent = null;
  return s;
}

export class SaveStore {
  constructor() {
    this.key = CONFIG.saveKey;
    this.available = this._testStorage();
    this.data = this._load();
    this._listeners = new Set();
    this._saveTimer = null;
    this._memoryOnly = !this.available;
    this.ensureToday();
    this.flush();
  }

  _testStorage() {
    try {
      const k = '__zenith_test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (_) {
      return false;
    }
  }

  _load() {
    const base = defaultSave();
    if (!this.available) return base;
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      const merged = mergeDefaults(base, parsed);
      return this._sanitize(merged);
    } catch (err) {
      console.warn('ZENITH save could not be read, starting fresh.', err);
      return base;
    }
  }

  _sanitize(data) {
    data.v = CONFIG.saveVersion;
    data.currencies = data.currencies || { dust: 0, prisms: 0 };
    data.currencies.dust = Math.max(0, Math.floor(Number(data.currencies.dust) || 0));
    data.currencies.prisms = Math.max(0, Math.floor(Number(data.currencies.prisms) || 0));
    data.xp = Math.max(0, Math.floor(Number(data.xp) || 0));
    if (!Array.isArray(data.owned) || !data.owned.length) data.owned = [...STARTER_OWNED];
    for (const key of STARTER_OWNED) if (!data.owned.includes(key)) data.owned.push(key);
    data.achievements = Array.isArray(data.achievements) ? [...new Set(data.achievements)] : [];
    data.history = Array.isArray(data.history) ? data.history.slice(0, 40) : [];
    data.settings = clampSettings(data.settings || {});
    // The first flight teaches by itself. Guided arcs stay off afterwards
    // unless the player explicitly asks for them in Settings.
    if (!data.settings.hintsChosen) data.settings.hints = false;
    if (!data.daily || data.daily.date !== dateKey()) {
      data.daily = { date: dateKey(), attempts: 0, bestHeight: 0, bestScore: 0, claimed: [], completed: false };
    }
    const numbers = [
      'runs', 'bestHeight', 'totalStars', 'totalPerfects', 'constellations', 'prismsFound',
      'zenSeconds', 'dustCollected', 'dustEarned', 'dailyStreak', 'bestStreak', 'dailiesPlayed',
      'revives', 'adsWatched', 'playSeconds', 'maxCombo',
    ];
    for (const k of numbers) data.stats[k] = Math.max(0, Number(data.stats[k]) || 0);
    for (const u of UPGRADES) {
      data.upgrades[u.id] = Math.max(0, Math.min(u.max, Math.floor(Number(data.upgrades[u.id]) || 0)));
    }
    for (const slot of ['free', 'daily', 'zen']) {
      const r = data.records[slot] || (data.records[slot] = {});
      r.score = Math.max(0, Number(r.score) || 0);
      r.height = Math.max(0, Number(r.height) || 0);
      r.date = r.date || null;
    }
    // Season data from older builds is retired. Claimed cosmetics remain owned.
    if (Object.prototype.hasOwnProperty.call(data, 'pass')) delete data.pass;
    data.equipped = data.equipped || { ...DEFAULT_EQUIPPED };
    for (const slot of ['trail', 'comet', 'sky']) {
      if (!data.owned.includes(`${slot}:${data.equipped[slot]}`)) data.equipped[slot] = DEFAULT_EQUIPPED[slot];
    }
    data.profile = data.profile || { name: 'Skyfarer', title: null };
    if (typeof data.profile.name !== 'string' || !data.profile.name.trim()) data.profile.name = 'Skyfarer';
    data.profile.name = data.profile.name.slice(0, 18);
    if (typeof data.profile.title !== 'string' || !data.profile.title) data.profile.title = null;
    data.friends = Array.isArray(data.friends)
      ? [...new Set(data.friends.filter((id) => typeof id === 'string' && /^[a-f0-9]{10}$/.test(id)))].slice(0, 20)
      : [];
    data.collections = isObject(data.collections) ? data.collections : { claimed: [] };
    data.collections.claimed = Array.isArray(data.collections.claimed)
      ? [...new Set(data.collections.claimed.filter((id) => typeof id === 'string'))]
      : [];
    if (isObject(data.cloud) && typeof data.cloud.id === 'string' && /^[a-f0-9]{10}$/.test(data.cloud.id)
      && typeof data.cloud.token === 'string' && /^[a-f0-9]{48}$/.test(data.cloud.token)) {
      data.cloud = {
        id: data.cloud.id,
        token: data.cloud.token,
        name: typeof data.cloud.name === 'string' ? data.cloud.name.slice(0, 18) : data.profile.name,
        lastSync: Number(data.cloud.lastSync) || 0,
      };
    } else {
      data.cloud = null;
    }
    const missions = isObject(data.missions) ? data.missions : freshMissions();
    if (!isObject(missions.daily) || missions.daily.date !== dateKey()) {
      missions.daily = { date: dateKey(), progress: {}, claimed: [] };
    }
    if (!isObject(missions.weekly) || missions.weekly.week !== weekKey()) {
      missions.weekly = { week: weekKey(), progress: {}, claimed: [] };
    }
    for (const slot of ['daily', 'weekly']) {
      const entry = missions[slot];
      entry.progress = isObject(entry.progress) ? entry.progress : {};
      entry.claimed = Array.isArray(entry.claimed) ? [...new Set(entry.claimed)] : [];
    }
    data.missions = missions;
    data.settings.ghost = data.settings.ghost !== false;
    data.settings.community = data.settings.community !== false;
    data.flags = data.flags || {};
    data.updated = nowIso();
    return data;
  }

  ensureToday() {
    const today = dateKey();
    let changed = false;
    if (this.data.daily.date !== today) {
      this.data.daily = {
        date: today,
        attempts: 0,
        bestHeight: 0,
        bestScore: 0,
        claimed: [],
        completed: false,
      };
      changed = true;
    }
    if (!this.data.missions || this.data.missions.daily?.date !== today) {
      this.data.missions = this.data.missions || {};
      this.data.missions.daily = { date: today, progress: {}, claimed: [] };
      changed = true;
    }
    const week = weekKey();
    if (!this.data.missions.weekly || this.data.missions.weekly.week !== week) {
      this.data.missions = this.data.missions || {};
      this.data.missions.weekly = { week, progress: {}, claimed: [] };
      changed = true;
    }
    if (changed) this.changed();
  }

  changed() {
    this.data.updated = nowIso();
    for (const fn of this._listeners) fn(this.data);
    this.scheduleSave();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  scheduleSave() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.flush(), 160);
  }

  flush() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    if (!this.available) return false;
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
      return true;
    } catch (err) {
      this._memoryOnly = true;
      console.warn('ZENITH could not save to this browser.', err);
      return false;
    }
  }

  reset() {
    this.data = defaultSave();
    this.flush();
    for (const fn of this._listeners) fn(this.data);
  }

  exportCode() {
    const payload = JSON.stringify(this.data);
    const b64 = btoa(unescape(encodeURIComponent(payload)));
    return `ZEN1.${b64}`;
  }

  importCode(code) {
    try {
      const clean = String(code).trim();
      if (!clean.startsWith('ZEN1.')) throw new Error('Invalid code');
      const b64 = clean.slice(5);
      const json = decodeURIComponent(escape(atob(b64)));
      const parsed = JSON.parse(json);
      if (!isObject(parsed) || !parsed.stats || !parsed.currencies) throw new Error('Invalid save');
      const merged = this._sanitize(mergeDefaults(defaultSave(), parsed));
      this.data = merged;
      this.flush();
      for (const fn of this._listeners) fn(this.data);
      return true;
    } catch (err) {
      console.warn('Save import failed', err);
      return false;
    }
  }
}

export const save = new SaveStore();
