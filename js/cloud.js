/* ============================================================
   ZENITH — community client
   Optional cloud identity, leaderboards, ghosts, challenges
   and server-verified checkout. Every call fails soft: the
   local game must remain completely playable offline.
   ============================================================ */

import { save } from './save.js';
import { dateKey } from './util.js';

const BASE = '/api';
const DEFAULT_TIMEOUT = 9000;

let healthCache = null;
let healthAt = 0;

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || DEFAULT_TIMEOUT);
  try {
    const headers = { accept: 'application/json', ...(options.headers || {}) };
    if (options.body != null) headers['content-type'] = 'application/json';
    const token = save.data.cloud?.token;
    if (options.auth !== false && token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body != null ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
    const type = response.headers.get('content-type') || '';
    if (!type.includes('application/json')) {
      return { ok: false, offline: true, status: response.status, error: 'offline' };
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: data?.error || 'request_failed',
        data,
      };
    }
    return { ok: true, status: response.status, data };
  } catch (error) {
    return {
      ok: false,
      offline: true,
      error: error?.name === 'AbortError' ? 'timeout' : 'offline',
    };
  } finally {
    clearTimeout(timer);
  }
}

function communityEnabled() {
  return save.data.settings.community !== false;
}

async function health(force = false) {
  if (!force && healthCache && Date.now() - healthAt < 60000) return healthCache;
  const result = await request('/health', { timeout: 5000, auth: false });
  healthCache = result.ok ? { ...result.data, ok: true } : { ok: false, offline: true };
  healthAt = Date.now();
  return healthCache;
}

async function ensurePlayer() {
  const data = save.data;
  if (data.cloud?.id && data.cloud?.token) return data.cloud;
  // A Sky ID is also required for a verified purchase. Creating one here does
  // not submit any run: board sharing stays gated by the community setting.
  const result = await request('/player', {
    method: 'POST',
    auth: false,
    body: { name: data.profile.name, title: data.profile.title || undefined },
  });
  if (!result.ok || !result.data?.token) return null;
  data.cloud = {
    id: result.data.id,
    token: result.data.token,
    name: result.data.name,
    lastSync: Date.now(),
  };
  save.changed();
  return data.cloud;
}

function playerTitle() {
  // Kept in the caller to avoid a circular import with data.js.
  return save.data.profile?.title || undefined;
}

async function updateIdentity(name, title) {
  const data = save.data;
  const cleanName = String(name || data.profile.name || 'Skyfarer').slice(0, 18);
  const nextTitle = title || playerTitle();
  if (!data.cloud) return false;
  const result = await request('/player', {
    method: 'PATCH',
    body: { name: cleanName, title: nextTitle },
  });
  if (!result.ok) return false;
  data.cloud.name = result.data.name;
  data.cloud.lastSync = Date.now();
  return true;
}

async function submitRun(result, extra = {}) {
  if (!communityEnabled()) return { skipped: 'community_off' };
  const player = await ensurePlayer();
  if (!player) return { skipped: 'offline' };
  if (extra.title) {
    // Fire-and-forget: keep the public title in step with the local profile.
    updateIdentity(save.data.profile.name, extra.title).catch(() => {});
  }
  const run = {
    mode: result.mode,
    score: result.score,
    height: result.height,
    duration: result.duration,
    catches: result.catches,
    perfects: result.perfects,
    constellations: result.constellations,
    maxCombo: result.maxCombo,
    date: extra.date || result.date || dateKey(),
    seed: result.seed,
    modifier: result.modifier,
  };
  const response = await request('/runs', {
    method: 'POST',
    body: {
      run,
      ghost: extra.ghost || null,
      challenge: Boolean(extra.challenge),
    },
  });
  if (!response.ok) return { skipped: response.offline ? 'offline' : response.error };
  const data = response.data;
  if (data?.rank) {
    save.data.cloud.lastRank = { ...data.rank, at: Date.now(), date: run.date };
  }
  return data;
}

async function leaderboards(opts = {}) {
  const board = ['daily', 'weekly', 'alltime'].includes(opts.board) ? opts.board : 'daily';
  const params = new URLSearchParams({
    board,
    date: opts.date || dateKey(),
    limit: String(opts.limit || 50),
  });
  if (opts.friends) {
    const ids = [...(save.data.friends || [])];
    if (save.data.cloud?.id) ids.unshift(save.data.cloud.id);
    params.set('friends', [...new Set(ids)].join(','));
  }
  const response = await request(`/leaderboards?${params.toString()}`);
  if (!response.ok) {
    return {
      ok: false,
      offline: Boolean(response.offline),
      error: response.error,
      board,
    };
  }
  return { ok: true, ...response.data };
}

async function ghostFor(date = dateKey()) {
  const response = await request(`/ghost?date=${encodeURIComponent(date)}`, { timeout: 6000 });
  if (!response.ok) return null;
  return response.data?.ghost || null;
}

async function createChallenge(result) {
  const player = await ensurePlayer();
  if (!player) return null;
  const response = await request('/challenges', {
    method: 'POST',
    body: {
      run: {
        mode: result.mode,
        score: result.score,
        height: result.height,
        duration: result.duration,
        catches: result.catches,
        perfects: result.perfects,
        constellations: result.constellations,
        maxCombo: result.maxCombo,
        date: dateKey(),
        seed: result.seed,
        modifier: result.modifier,
      },
    },
  });
  if (!response.ok) return null;
  return response.data;
}

async function getChallenge(id) {
  if (!/^[a-f0-9]{10}$/.test(String(id || ''))) return null;
  const response = await request(`/challenges/${id}`, { timeout: 8000 });
  if (!response.ok) return null;
  return response.data?.challenge || null;
}

async function lookupPlayer(id) {
  if (!/^[a-f0-9]{10}$/.test(String(id || ''))) return null;
  const response = await request(`/players/${id}`, { timeout: 7000 });
  if (!response.ok) return null;
  return response.data;
}

async function syncEntitlements() {
  if (!save.data.cloud) return { ok: false, skus: [] };
  const response = await request('/entitlements');
  if (!response.ok) return { ok: false, skus: [] };
  return { ok: true, skus: response.data?.skus || [] };
}

async function syncPurchases() {
  const player = await ensurePlayer();
  if (!player) return { ok: false, offline: true, error: 'offline' };
  const response = await request('/checkout/sync', { timeout: 20000 });
  if (!response.ok) {
    return {
      ok: false,
      offline: Boolean(response.offline),
      error: response.data?.error || response.error,
      status: response.status,
    };
  }
  return { ok: true, ...response.data };
}

async function eraseCommunity() {
  if (!save.data.cloud) return { ok: false, error: 'no_identity' };
  const response = await request('/me/community', { method: 'DELETE', timeout: 15000 });
  if (!response.ok) {
    return {
      ok: false,
      offline: Boolean(response.offline),
      error: response.data?.error || response.error,
      status: response.status,
    };
  }
  return { ok: true };
}

async function checkout(sku) {
  const player = await ensurePlayer();
  if (!player) return { ok: false, error: 'offline' };
  const response = await request('/checkout', { method: 'POST', body: { sku } });
  if (!response.ok) {
    return {
      ok: false,
      error: response.data?.error || response.error,
      status: response.status,
      offline: Boolean(response.offline),
    };
  }
  return { ok: true, ...response.data };
}

async function verifyCheckout(sessionId) {
  const player = await ensurePlayer();
  if (!player) return { ok: false, error: 'offline' };
  const response = await request(`/checkout/verify?session_id=${encodeURIComponent(sessionId)}`, {
    timeout: 15000,
  });
  if (!response.ok) {
    return {
      ok: false,
      error: response.data?.error || response.error,
      status: response.status,
      offline: Boolean(response.offline),
    };
  }
  return { ok: true, ...response.data };
}

function addFriend(id) {
  const clean = String(id || '').trim().toLowerCase();
  if (!/^[a-f0-9]{10}$/.test(clean)) return { ok: false, error: 'invalid_code' };
  if (clean === save.data.cloud?.id) return { ok: false, error: 'self' };
  if (save.data.friends.includes(clean)) return { ok: false, error: 'already' };
  save.data.friends.push(clean);
  save.data.friends = save.data.friends.slice(0, 20);
  save.changed();
  return { ok: true };
}

function removeFriend(id) {
  const before = save.data.friends.length;
  save.data.friends = save.data.friends.filter((friend) => friend !== id);
  if (save.data.friends.length === before) return false;
  save.changed();
  return true;
}

export const cloud = {
  health,
  ensurePlayer,
  updateIdentity,
  submitRun,
  leaderboards,
  ghostFor,
  createChallenge,
  getChallenge,
  lookupPlayer,
  syncEntitlements,
  syncPurchases,
  eraseCommunity,
  checkout,
  verifyCheckout,
  addFriend,
  removeFriend,
  get enabled() {
    return communityEnabled();
  },
};
