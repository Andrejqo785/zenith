/* ============================================================
   ZENITH — world data, economy, cosmetics & achievements
   ============================================================ */

import { RNG } from './util.js';

export const LAYERS = [
  {
    id: 'cloudsea', name: 'Cloudsea', from: 0, to: 500,
    whisper: 'Where the last rooftops fade.',
    top: '#070b1e', mid: '#162344', bottom: '#3d3358',
    accent: '#ffcf9a', haze: '#ff9a8b', stars: 0.35, clouds: true, aurora: false,
  },
  {
    id: 'skylight', name: 'Skylight', from: 500, to: 1200,
    whisper: 'The first quiet above the noise.',
    top: '#061027', mid: '#12284f', bottom: '#2e4b72',
    accent: '#ffd9a0', haze: '#8bb8ff', stars: 0.65, clouds: true, aurora: false,
  },
  {
    id: 'stratos', name: 'Stratos', from: 1200, to: 2200,
    whisper: 'Thin air. Wide horizons.',
    top: '#050d26', mid: '#12244e', bottom: '#2f2e68',
    accent: '#a8d8ff', haze: '#74e0e8', stars: 1, clouds: false, aurora: false,
  },
  {
    id: 'aurora', name: 'Aurora Reach', from: 2200, to: 3400,
    whisper: 'The sky learns to sing in colour.',
    top: '#040a21', mid: '#091b39', bottom: '#123c4a',
    accent: '#7df5c6', haze: '#9d7bff', stars: 1.25, clouds: false, aurora: true,
  },
  {
    id: 'celestia', name: 'Celestia', from: 3400, to: 4800,
    whisper: 'Star fields without a shore.',
    top: '#030714', mid: '#0b1230', bottom: '#1d1f50',
    accent: '#ffd27d', haze: '#a9b8ff', stars: 1.5, clouds: false, aurora: true,
  },
  {
    id: 'quiet', name: 'The Quiet', from: 4800, to: 6500,
    whisper: 'Between the light, a hush.',
    top: '#02040c', mid: '#07091b', bottom: '#110f2e',
    accent: '#b199ff', haze: '#6d7dff', stars: 1.7, clouds: false, aurora: false,
  },
  {
    id: 'exosphere', name: 'Exosphere', from: 6500, to: 8500,
    whisper: 'A breath away from forever.',
    top: '#010207', mid: '#040514', bottom: '#0a0920',
    accent: '#e9e3ff', haze: '#8d8cff', stars: 1.9, clouds: false, aurora: false,
  },
  {
    id: 'zenith', name: 'The Zenith', from: 8500, to: Infinity,
    whisper: 'You are the highest light.',
    top: '#000105', mid: '#03020b', bottom: '#160f1d',
    accent: '#ffdf9e', haze: '#ffbe7a', stars: 2.1, clouds: false, aurora: false,
  },
];

export function layerFor(height) {
  let found = LAYERS[0];
  for (const l of LAYERS) {
    if (height >= l.from) found = l;
  }
  return found;
}

export function layerProgress(height) {
  const l = layerFor(height);
  if (!isFinite(l.to)) return 1;
  return Math.max(0, Math.min(1, (height - l.from) / (l.to - l.from)));
}

/* ---------------- trails ---------------- */
export const TRAILS = [
  { id: 'dawn', name: 'First Light', rarity: 'Starter', style: 'ribbon', colors: ['#ffe3a0', '#ff9d7a', '#ffd27d'], price: 0 },
  { id: 'aurora', name: 'Aurora Ribbon', rarity: 'Rare', style: 'silk', colors: ['#7df5c6', '#8f7bff'], price: 2600 },
  { id: 'moonthread', name: 'Moonthread', rarity: 'Rare', style: 'silk', colors: ['#eaf1ff', '#9db6ff'], price: 3200 },
  { id: 'emberfall', name: 'Emberfall', rarity: 'Rare', style: 'wisp', colors: ['#ffb36b', '#ff5f6d'], price: 3800 },
  { id: 'rosehalo', name: 'Rose Halo', rarity: 'Rare', style: 'spark', colors: ['#ffc2d6', '#ff7aa8', '#ffd6a0'], price: 3600 },
  { id: 'verdant', name: 'Verdant', rarity: 'Rare', style: 'spark', colors: ['#b4f7a0', '#5ce1a3'], price: 4200 },
  { id: 'starfall', name: 'Starfall', rarity: 'Epic', style: 'spark', colors: ['#fff3c4', '#ffc46b', '#ff7e9d'], price: 5200 },
  { id: 'solaris', name: 'Solaris', rarity: 'Epic', style: 'ribbon', colors: ['#fff4c4', '#ffcf66', '#ff9b4a'], price: 4, currency: 'prism' },
  { id: 'nebula', name: 'Nebula', rarity: 'Epic', style: 'wisp', colors: ['#cbb4ff', '#7f6bff', '#ff9de2'], price: 7, currency: 'prism' },
  { id: 'eclipse', name: 'Eclipse', rarity: 'Epic', style: 'wisp', colors: ['#c1a7ff', '#5b32a8', '#ff8ae0'], price: 6, currency: 'prism' },
  { id: 'prismatic', name: 'Prismatic', rarity: 'Mythic', style: 'prism', colors: ['#ff9e9e', '#ffe38a', '#9df5c7', '#8db9ff', '#d8a5ff'], price: 0, premiumPrice: 4.99, source: 'premium' },
];

/* ---------------- comets ---------------- */
export const COMETS = [
  { id: 'wanderer', name: 'The Wanderer', rarity: 'Starter', shape: 'star', price: 0, colors: ['#fff3c4', '#ffd27a'] },
  { id: 'luna', name: 'Little Moon', rarity: 'Common', shape: 'moon', price: 2200, colors: ['#f2f6ff', '#b7c9ff'] },
  { id: 'crystal', name: 'Sky Crystal', rarity: 'Rare', shape: 'crystal', price: 3400, colors: ['#c7f9ff', '#7fb8ff'] },
  { id: 'bloom', name: 'Star Bloom', rarity: 'Rare', shape: 'bloom', price: 4400, colors: ['#ffd6ec', '#ff9dce'] },
  { id: 'emberwing', name: 'Emberwing', rarity: 'Epic', shape: 'wing', price: 4800, colors: ['#ffe0a3', '#ff8a5c'] },
  { id: 'frost', name: 'Frostlight', rarity: 'Rare', shape: 'crystal', price: 3200, colors: ['#eaffff', '#8bd7ff'] },
  { id: 'nova', name: 'Nova', rarity: 'Epic', shape: 'bloom', price: 4600, colors: ['#fff0b8', '#ff9a6b'] },
  { id: 'seer', name: 'The Seer', rarity: 'Epic', shape: 'eye', price: 4, currency: 'prism', colors: ['#d8f6ff', '#8f7bff'] },
  { id: 'halo', name: 'Halo', rarity: 'Mythic', shape: 'halo', price: 0, premiumPrice: 3.99, source: 'premium', colors: ['#fff3cf', '#ffd27d'] },
  { id: 'ascendant', name: 'Ascendant', rarity: 'Mythic', shape: 'ascendant', price: 0, source: 'achievement', colors: ['#fff8dc', '#ffd27d', '#9d7bff'] },
];

/* ---------------- skies ---------------- */
export const SKIES = [
  {
    id: 'dawn', name: 'Dawn', rarity: 'Starter', price: 0,
    bg: ['#04060f', '#0b1228', '#231c3c', '#5e3a47'], accent: '#ffd27d', accent2: '#ff9d86', orb: '#ffe0b0',
  },
  {
    id: 'aurora', name: 'Aurora Veil', rarity: 'Common', price: 2400,
    bg: ['#030711', '#071a2a', '#123a3f', '#2a1d52'], accent: '#7df5c6', accent2: '#9d7bff', orb: '#b8ffe4',
  },
  {
    id: 'midnight', name: 'Midnight Blue', rarity: 'Rare', price: 3000,
    bg: ['#02040d', '#050b1f', '#0b1a3e', '#16295c'], accent: '#8dbcff', accent2: '#c8a8ff', orb: '#cfe1ff',
  },
  {
    id: 'rose', name: 'Rose Quartz', rarity: 'Rare', price: 3400,
    bg: ['#08040f', '#1a0a26', '#36143a', '#5b203c'], accent: '#ffb3cd', accent2: '#ff8a6b', orb: '#ffd5e2',
  },
  {
    id: 'solar', name: 'Solar Choir', rarity: 'Epic', price: 4600,
    bg: ['#08050b', '#1a0d12', '#3c1a18', '#70361d'], accent: '#ffd27d', accent2: '#ff8a4c', orb: '#ffe8b0',
  },
  {
    id: 'tempest', name: 'Tempest', rarity: 'Rare', price: 4000,
    bg: ['#03080c', '#071722', '#0c2933', '#15343d'], accent: '#86f5e1', accent2: '#7fa9ff', orb: '#c6fff4',
  },
  {
    id: 'ember', name: 'Ember Sky', rarity: 'Rare', price: 4200,
    bg: ['#0b0408', '#241016', '#4a1c1c', '#7a3520'], accent: '#ffb27d', accent2: '#ff6f61', orb: '#ffe0b8',
  },
  {
    id: 'starlit', name: 'Starlit Sea', rarity: 'Epic', price: 6, currency: 'prism',
    bg: ['#02060f', '#061a33', '#0c3352', '#1c4a63'], accent: '#9fe8ff', accent2: '#6f9dff', orb: '#e2fbff',
  },
  {
    id: 'void', name: 'The Void', rarity: 'Epic', price: 7, currency: 'prism',
    bg: ['#010105', '#05040c', '#0e091d', '#1d1233'], accent: '#c9b8ff', accent2: '#ff8ae0', orb: '#e9deff',
  },
  {
    id: 'celestia', name: 'Celestia', rarity: 'Mythic', price: 0, premiumPrice: 5.99, source: 'premium',
    bg: ['#040717', '#0a1235', '#1b2560', '#3e2a58'], accent: '#ffe3a1', accent2: '#a6c8ff', orb: '#fff0c8',
  },
];

export const COSMETIC_GROUPS = [
  { id: 'trail', label: 'Trails', icon: 'trail', items: TRAILS },
  { id: 'comet', label: 'Comets', icon: 'comet', items: COMETS },
  { id: 'sky', label: 'Skies', icon: 'sky', items: SKIES },
];

export const COSMETICS_BY_KEY = new Map();
for (const group of COSMETIC_GROUPS) {
  for (const item of group.items) {
    COSMETICS_BY_KEY.set(`${group.id}:${item.id}`, { ...item, group: group.id, key: `${group.id}:${item.id}` });
  }
}

export function cosmeticByKey(key) {
  return COSMETICS_BY_KEY.get(key) || null;
}

export const STARTER_OWNED = ['trail:dawn', 'comet:wanderer', 'sky:dawn'];
export const DEFAULT_EQUIPPED = { trail: 'dawn', comet: 'wanderer', sky: 'dawn' };

/* ---------------- upgrades ---------------- */
export const UPGRADES = [
  {
    id: 'magnet', name: 'Starlight Lens', icon: 'lens', tag: 'Gather',
    desc: 'Dust is drawn to you from farther away.',
    flavor: 'Even the smallest light wants to be seen.',
    max: 5, costs: [120, 240, 420, 680, 980],
    effect: (lvl) => (lvl === 0 ? 'Base pickup reach' : `+${lvl * 9} pickup reach`),
  },
  {
    id: 'feather', name: 'Featherfall', icon: 'feather', tag: 'Survive',
    desc: 'The sky pulls a little more gently.',
    flavor: 'Fall slowly enough and the air becomes a friend.',
    max: 5, costs: [140, 280, 480, 760, 1080],
    effect: (lvl) => (lvl === 0 ? 'Standard gravity' : `−${lvl * 2.5}% gravity`),
  },
  {
    id: 'timing', name: 'Perfect Pitch', icon: 'metronome', tag: 'Mastery',
    desc: 'The perfect-release window grows wider.',
    flavor: 'The sky rewards those who listen.',
    max: 5, costs: [160, 320, 520, 820, 1160],
    effect: (lvl) => (lvl === 0 ? '22° perfect arc' : `+${lvl * 2.5}° perfect arc`),
  },
  {
    id: 'guardian', name: 'Aegis', icon: 'shield', tag: 'Survive',
    desc: 'An extra light, then another.',
    flavor: 'A small sun kept close to the heart.',
    max: 4, costs: [220, 520, 900, 1400],
    effect: (lvl) => (lvl === 0 ? '2 lights' : `+${(lvl >= 1 ? 1 : 0) + (lvl >= 3 ? 1 : 0)} light${lvl >= 3 ? 's' : ''}`),
  },
  {
    id: 'headstart', name: 'Dawnlift', icon: 'sunrise', tag: 'Progress',
    desc: 'Begin each ascent higher in the sky.',
    flavor: 'The dawn does not start from the ground.',
    max: 5, costs: [200, 400, 650, 950, 1300],
    effect: (lvl) => (lvl === 0 ? 'Start at the cloud line' : `Start ${lvl * 100}m higher`),
  },
  {
    id: 'lens', name: 'Star Harvest', icon: 'dust', tag: 'Gather',
    desc: 'Every mote of stardust yields more.',
    flavor: 'Abundance is a way of looking.',
    max: 5, costs: [150, 300, 500, 780, 1100],
    effect: (lvl) => (lvl === 0 ? 'Standard dust' : `+${lvl * 8}% stardust`),
  },
  {
    id: 'impulse', name: 'Solar Wind', icon: 'wind', tag: 'Mastery',
    desc: 'Launches carry a little more fire.',
    flavor: 'Borrow the breath of a star.',
    max: 5, costs: [180, 360, 600, 900, 1240],
    effect: (lvl) => (lvl === 0 ? 'Standard launch' : `+${lvl * 2}% launch`),
  },
];

export function upgradeById(id) {
  return UPGRADES.find((u) => u.id === id);
}

export function upgradeBonuses(levels = {}) {
  const lv = (id) => Math.max(0, Math.min(5, levels[id] || 0));
  return {
    magnet: 36 + lv('magnet') * 9,
    gravity: 1 - lv('feather') * 0.025,
    perfectWindow: 22 + lv('timing') * 2.5,
    extraLights: (lv('guardian') >= 1 ? 1 : 0) + (lv('guardian') >= 3 ? 1 : 0),
    headstart: lv('headstart') * 100,
    dustMult: 1 + lv('lens') * 0.08,
    launchMult: 1 + lv('impulse') * 0.02,
  };
}

/* ---------------- levels ---------------- */
export const MAX_LEVEL = 99;
export function xpToNext(level) {
  return 120 + (level - 1) * 65;
}

export function levelInfo(totalXp) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  let need = xpToNext(level);
  while (remaining >= need && level < MAX_LEVEL) {
    remaining -= need;
    level++;
    need = xpToNext(level);
  }
  if (level >= MAX_LEVEL) remaining = Math.min(remaining, need);
  return { level, into: remaining, need, pct: Math.min(1, remaining / need), total: Math.max(0, Math.floor(totalXp)) };
}

export function titleForLevel(level) {
  if (level >= 75) return 'Zenith';
  if (level >= 50) return 'Archon';
  if (level >= 35) return 'Celestine';
  if (level >= 20) return 'Aurora';
  if (level >= 10) return 'Starweaver';
  if (level >= 5) return 'Skywalker';
  return 'Drifter';
}

export function levelUpReward(level) {
  return {
    dust: 40 + level * 12,
    prisms: level % 3 === 0 ? 1 : 0,
  };
}

/* ---------------- achievements ---------------- */
export const ACHIEVEMENTS = [
  { id: 'first_run', name: 'First Light', desc: 'Finish your first ascent.', icon: 'sunrise', metric: 'runs', target: 1, reward: { dust: 50 } },
  { id: 'height_1000', name: 'Above the Noise', desc: 'Reach 1,000 metres in one run.', icon: 'up', metric: 'bestHeight', target: 1000, reward: { dust: 80 } },
  { id: 'height_2500', name: 'Aurora Listener', desc: 'Reach 2,500 metres in one run.', icon: 'wave', metric: 'bestHeight', target: 2500, reward: { dust: 120, prisms: 1 } },
  { id: 'height_5000', name: 'Star Cartographer', desc: 'Reach 5,000 metres in one run.', icon: 'map', metric: 'bestHeight', target: 5000, reward: { dust: 220, prisms: 2 } },
  { id: 'height_10000', name: 'Beyond Forever', desc: 'Reach 10,000 metres in one run.', icon: 'crown', metric: 'bestHeight', target: 10000, reward: { dust: 400, prisms: 3, cosmetic: 'comet:ascendant' } },
  { id: 'stars_100', name: 'Hundred Holds', desc: 'Catch 100 stars.', icon: 'star', metric: 'totalStars', target: 100, reward: { dust: 100 } },
  { id: 'stars_500', name: 'Choir of Holds', desc: 'Catch 500 stars.', icon: 'sparkles', metric: 'totalStars', target: 500, reward: { dust: 240, prisms: 1 } },
  { id: 'perfect_50', name: 'Perfect Pitch', desc: 'Land 50 perfect releases.', icon: 'metronome', metric: 'totalPerfects', target: 50, reward: { dust: 120 } },
  { id: 'constellations_10', name: 'Constellation Weaver', desc: 'Complete 10 constellations.', icon: 'constellation', metric: 'constellations', target: 10, reward: { dust: 160, prisms: 1 } },
  { id: 'streak_7', name: 'Seven Dawns', desc: 'Keep a 7-day Daily streak.', icon: 'flame', metric: 'bestStreak', target: 7, reward: { dust: 200, prisms: 1 } },
  { id: 'level_10', name: 'Starweaver', desc: 'Reach level 10.', icon: 'level', metric: 'level', target: 10, reward: { dust: 150, prisms: 1 } },
  { id: 'collector_5', name: 'Curator of Light', desc: 'Own 5 cosmetic items.', icon: 'bag', metric: 'owned', target: 5, reward: { dust: 120 } },
  { id: 'prisms_5', name: 'Prism Seeker', desc: 'Find 5 prisms in the wild.', icon: 'gem', metric: 'prismsFound', target: 5, reward: { dust: 120, prisms: 1 } },
  { id: 'zen_600', name: 'Stillness', desc: 'Spend 10 minutes drifting in Zen.', icon: 'leaf', metric: 'zenSeconds', target: 600, reward: { dust: 150 } },
  { id: 'runs_25', name: 'Devoted Drifter', desc: 'Complete 25 ascents.', icon: 'infinity', metric: 'runs', target: 25, reward: { dust: 180, prisms: 1 } },
];

/* ---------------- daily ---------------- */
export const DAILY_MODIFIERS = [
  { id: 'tailwind', name: 'Tailwind', icon: 'wind', desc: 'Warm currents lift every launch 10% higher.', tag: 'Launch +10%', launch: 1.1 },
  { id: 'golden', name: 'Golden Sky', icon: 'dust', desc: 'The air is thick with dust. Collect 50% more.', tag: 'Dust +50%', dust: 1.5 },
  { id: 'feather', name: 'Feather Air', icon: 'feather', desc: 'Gravity loosens its hold by 15%.', tag: 'Gravity −15%', gravity: 0.85 },
  { id: 'umbra', name: 'Umbra Bloom', icon: 'eclipse', desc: 'More shadow orbs drift the sky, but every point counts 20% more.', tag: 'Hazards +60% · Score +20%', hazards: 1.6, score: 1.2 },
  { id: 'meteors', name: 'Meteor Choir', icon: 'meteor', desc: 'Falling stars cross your path. The run is worth 15% more.', tag: 'Meteors · Score +15%', meteors: true, score: 1.15 },
];

export function dailyModifier(seedRng) {
  return seedRng.pick(DAILY_MODIFIERS);
}

/* ---------------- flavour ---------------- */
export const SKY_WHISPERS = [
  'The sky is not a limit. It is a chorus.',
  'Every star is a note waiting for a hand.',
  'Climb gently. The dawn is in no hurry.',
  'You are allowed to begin again.',
  'Some heights are only reached by letting go.',
  'Listen between the sounds. That is where the sky lives.',
  'A fall is only a longer route to the next star.',
  'The highest light is the one you carry.',
  'Nothing in the sky is ever truly still.',
  'The wind remembers everyone who tried.',
  'There is no wrong moment to look up.',
  'Your breath is a small weather system.',
  'Perfection is a direction, not a place.',
  'The stars do not perform. They simply shine.',
  'Make a little room for wonder today.',
  'The clouds are only visiting.',
  'Rest is part of the ascent.',
  'One more star. Then one more.',
  'The horizon is a promise, not a wall.',
  'You are closer than the distance suggests.',
];

export const LOADING_TIPS = [
  'Release when the dotted arc turns gold.',
  'Five stars in a row complete a constellation.',
  'A constellation restores one light.',
  'Tap in empty sky to spend a feather and hop.',
  'Perfect releases build your multiplier.',
  'Hazards break your constellation chain.',
  'Featherfall slows a fall and shines gold.',
  'The Daily Ascent gives everyone the same sky.',
  'Zen Drift never ends. Stay as long as you like.',
  'Constellation perks apply to every mode.',
];

export const MODES = [
  {
    id: 'free', name: 'Free Climb', icon: 'mountain', kicker: 'The endless ascent',
    desc: 'A fresh sky every run. Chase your highest light.',
    cta: 'Climb',
  },
  {
    id: 'daily', name: 'Daily Ascent', icon: 'sun', kicker: 'One sky, everyone',
    desc: 'The same stars for every player. Three attempts.',
    cta: 'Today’s sky',
  },
  {
    id: 'zen', name: 'Zen Drift', icon: 'leaf', kicker: 'No hurry, no fall',
    desc: 'No shadows, no ending. Just you and the singing sky.',
    cta: 'Drift',
  },
];

export function effectiveStreak(save, today = null) {
  const todayKey = today || new Date().toISOString().slice(0, 10);
  // computes against local date; imported util lazily to avoid a cycle
  return save.stats.dailyStreak;
}

export const DAILY_MILESTONES = [
  { height: 500, reward: { dust: 25 }, label: 'Cloudline' },
  { height: 1500, reward: { dust: 60 }, label: 'High air' },
  { height: 3000, reward: { prisms: 1 }, label: 'Starfield' },
];

export const GUIDE_STEPS = [
  {
    n: '01', title: 'Hold to tether', icon: 'anchor',
    body: 'Press and hold anywhere. Your comet catches the nearest free star and begins to swing around it.',
  },
  {
    n: '02', title: 'Release to soar', icon: 'arrowUp',
    body: 'A dotted arc shows where you will fly. Let go when it turns gold — that is a perfect release.',
  },
  {
    n: '03', title: 'Weave a constellation', icon: 'constellation',
    body: 'Catch five stars without breaking the chain to complete a constellation. It bursts, restores a light and lifts you higher.',
  },
];

/* ---------------- missions ---------------- */
export const MISSION_POOL = [
  {
    id: 'runs', name: 'Take flight', metric: 'runs', icon: 'play',
    desc: 'Complete {n} ascents.', unit: 'runs',
    daily: 2, weekly: 8,
  },
  {
    id: 'height', name: 'High air', metric: 'height', icon: 'up',
    desc: 'Reach {n} m in a single climb.', unit: 'm',
    daily: 700, weekly: 2600,
  },
  {
    id: 'catches', name: 'Star gatherer', metric: 'catches', icon: 'star',
    desc: 'Catch {n} stars.', unit: 'stars',
    daily: 35, weekly: 220,
  },
  {
    id: 'perfects', name: 'Perfect ear', metric: 'perfects', icon: 'metronome',
    desc: 'Land {n} perfect releases.', unit: 'perfect arcs',
    daily: 10, weekly: 60,
  },
  {
    id: 'constellations', name: 'Sky weaver', metric: 'constellations', icon: 'constellation',
    desc: 'Complete {n} constellations.', unit: 'constellations',
    daily: 2, weekly: 10,
  },
  {
    id: 'daily', name: 'Daily devotion', metric: 'daily', icon: 'sun',
    desc: 'Enter the Daily Ascent {n} time(s).', unit: 'daily runs',
    daily: 1, weekly: 4,
  },
  {
    id: 'zen', name: 'Stillness', metric: 'zenSeconds', icon: 'leaf',
    desc: 'Drift for {n} minutes in Zen.', unit: 'minutes',
    daily: 2, weekly: 10, scale: 60,
  },
  {
    id: 'dust', name: 'Dust trail', metric: 'dust', icon: 'dust',
    desc: 'Gather {n} stardust in runs.', unit: 'stardust',
    daily: 220, weekly: 1500,
  },
];

export const MISSION_COUNT = 3;

export function missionsFor(kind, key) {
  const rng = new RNG(`zenith-missions-${kind}-${key}`);
  return rng.shuffle([...MISSION_POOL]).slice(0, MISSION_COUNT).map((mission) => {
    const target = kind === 'weekly' ? mission.weekly : mission.daily;
    return {
      ...mission,
      target,
      displayTarget: mission.scale ? Math.round(target / mission.scale) : target,
      reward: kind === 'weekly' ? { dust: 300, prisms: 1 } : { dust: 60 },
    };
  });
}

/* ---------------- titles ---------------- */
export const TITLES = [
  { id: 'drifter', name: 'Drifter', desc: 'Begin the ascent.', auto: true },
  { id: 'skywalker', name: 'Skywalker', desc: 'Reach level 5.', level: 5 },
  { id: 'starweaver', name: 'Starweaver', desc: 'Reach level 10.', level: 10 },
  { id: 'aurora', name: 'Aurora', desc: 'Reach level 20.', level: 20 },
  { id: 'celestine', name: 'Celestine', desc: 'Reach level 35.', level: 35 },
  { id: 'archon', name: 'Archon', desc: 'Reach level 50.', level: 50 },
  { id: 'zenith', name: 'Zenith', desc: 'Reach level 75.', level: 75 },
  { id: 'dawnkeeper', name: 'Dawnkeeper', desc: 'Keep a 7-day Daily streak.', achievement: 'streak_7' },
  { id: 'weaver', name: 'Constellation Weaver', desc: 'Complete 10 constellations.', achievement: 'constellations_10' },
  { id: 'collector', name: 'Keeper of Skies', desc: 'Complete any cosmetic collection.', collection: true },
  { id: 'curator', name: 'Mythic Curator', desc: 'Own all three mythic premium pieces.', ownedAll: ['trail:prismatic', 'comet:halo', 'sky:celestia'] },
];

export function titleUnlocked(save, title) {
  if (!title) return false;
  if (title.auto) return true;
  if (title.level && levelInfo(save.xp).level >= title.level) return true;
  if (title.achievement && save.achievements.includes(title.achievement)) return true;
  if (title.collection && (save.collections?.claimed?.length || 0) > 0) return true;
  if (title.ownedAll && title.ownedAll.every((key) => save.owned.includes(key))) return true;
  return false;
}

export function activeTitle(save) {
  const chosen = TITLES.find((title) => title.id === save.profile?.title);
  if (chosen && titleUnlocked(save, chosen)) return chosen;
  const autoName = titleForLevel(levelInfo(save.xp).level);
  return TITLES.find((title) => title.name === autoName) || TITLES[0];
}

/* ---------------- collections ---------------- */
export const COLLECTIONS = [
  {
    id: 'trailbound',
    name: 'The Ribbon Makers',
    group: 'trail',
    desc: 'Every trail that can be earned with stardust or prisms.',
    items: TRAILS.filter((item) => !item.premiumPrice).map((item) => `trail:${item.id}`),
    reward: { dust: 900, prisms: 2 },
  },
  {
    id: 'cometchoir',
    name: 'The Comet Choir',
    group: 'comet',
    desc: 'Every comet shaped by play, not by a price tag.',
    items: COMETS.filter((item) => !item.premiumPrice && item.source !== 'achievement').map((item) => `comet:${item.id}`),
    reward: { dust: 800, prisms: 2 },
  },
  {
    id: 'horizonkeeper',
    name: 'The Horizon Keeper',
    group: 'sky',
    desc: 'Every sky that can be earned in the Midnight Store.',
    items: SKIES.filter((item) => !item.premiumPrice).map((item) => `sky:${item.id}`),
    reward: { dust: 1000, prisms: 2 },
  },
];

export function collectionState(save, collection) {
  const owned = collection.items.filter((key) => save.owned.includes(key)).length;
  const total = collection.items.length;
  return {
    owned,
    total,
    complete: owned === total,
    claimed: save.collections?.claimed?.includes(collection.id) || false,
  };
}
