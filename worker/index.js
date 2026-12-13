/* ============================================================
   ZENITH — community & checkout API
   Cloudflare Worker with D1. Static files are served by the
   assets binding; only /api/* runs this script.

   Endpoints
     GET    /api/health
     POST   /api/player
     PATCH  /api/player
     GET    /api/me
     GET    /api/players/:id
     POST   /api/runs
     GET    /api/leaderboards
     GET    /api/ghost
     POST   /api/challenges
     GET    /api/challenges/:id
     GET    /api/entitlements
     DELETE /api/me/community
     POST   /api/checkout
     GET    /api/checkout/verify
     GET    /api/checkout/sync
     POST   /api/stripe/webhook
   ============================================================ */

const SKU_PRICE_ENV = {
  'trail:prismatic': 'STRIPE_PRICE_PRISMATIC',
  'comet:halo': 'STRIPE_PRICE_HALO',
  'sky:celestia': 'STRIPE_PRICE_CELESTIA',
  'bundle:dawnlight': 'STRIPE_PRICE_DAWNLIGHT',
  'bundle:celestial': 'STRIPE_PRICE_CELESTIAL',
};

// Payment Links keep the Worker free of a long-lived Stripe API key.
// checkout.session.completed is verified with STRIPE_WEBHOOK_SECRET and
// grants the entitlement in D1. The API-key flow below remains as a fallback.
const SKU_LINK_ENV = {
  'trail:prismatic': 'STRIPE_LINK_PRISMATIC',
  'comet:halo': 'STRIPE_LINK_HALO',
  'sky:celestia': 'STRIPE_LINK_CELESTIA',
  'bundle:dawnlight': 'STRIPE_LINK_DAWNLIGHT',
  'bundle:celestial': 'STRIPE_LINK_CELESTIAL',
};

const TITLES = new Set([
  'drifter', 'skywalker', 'starweaver', 'aurora', 'celestine',
  'archon', 'zenith', 'dawnkeeper', 'weaver', 'curator', 'collector',
]);

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });

const clampInt = (value, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
};

const clampNum = (value, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
};

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanText(value, max = 80) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanName(value) {
  return cleanText(value, 18) || 'Skyfarer';
}

function cleanTitle(value) {
  return TITLES.has(value) ? value : 'drifter';
}

function cleanSeed(value) {
  return cleanText(value, 120);
}

function cleanDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return value;
}

function utcDateKey(dt = new Date()) {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function runDate(value) {
  const key = cleanDateKey(value);
  if (!key) return utcDateKey();
  const [y, m, d] = key.split('-').map(Number);
  const stamp = Date.UTC(y, m - 1, d);
  if (Math.abs(stamp - Date.now()) > 3 * 86400000) return utcDateKey();
  return key;
}

function isoWeekKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function boardKeys(dateKey) {
  return {
    daily: `daily:${dateKey}`,
    weekly: `weekly:${isoWeekKey(dateKey)}`,
    alltime: 'alltime',
  };
}

function cleanGhost(value) {
  if (!Array.isArray(value)) return null;
  const out = [];
  for (const point of value.slice(0, 140)) {
    if (!Array.isArray(point) || point.length < 3) continue;
    const t = Number(point[0]);
    const x = Number(point[1]);
    const y = Number(point[2]);
    if (!Number.isFinite(t) || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (t < 0 || t > 7200 || x < 0 || x > 900 || y < 0 || y > 90000) continue;
    out.push([Math.round(t * 100) / 100, Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  }
  if (out.length < 2) return null;
  const encoded = JSON.stringify(out);
  return encoded.length <= 24000 ? encoded : null;
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > 64000) throw new HttpError(413, 'payload_too_large');
  try {
    return text ? JSON.parse(text) : {};
  } catch (_) {
    throw new HttpError(400, 'invalid_json');
  }
}

async function rateLimit(env, key, limit, windowSeconds) {
  const now = Date.now();
  const reset = now + windowSeconds * 1000;
  await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= ? THEN ? ELSE rate_limits.reset_at END`
  ).bind(key, reset, now, now, reset).run();
  const row = await env.DB.prepare('SELECT count FROM rate_limits WHERE key = ?').bind(key).first();
  return Number(row?.count || 0) <= limit;
}

async function auth(request, env, { touch = false } = {}) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const player = await env.DB.prepare('SELECT * FROM players WHERE token_hash = ?').bind(tokenHash).first();
  if (!player) return null;
  if (touch && Date.now() - Number(player.last_seen || 0) > 3600000) {
    await env.DB.prepare('UPDATE players SET last_seen = ? WHERE id = ?').bind(Date.now(), player.id).run();
  }
  return player;
}

async function requireAuth(request, env) {
  const player = await auth(request, env, { touch: true });
  if (!player) throw new HttpError(401, 'unauthorized');
  return player;
}

async function optionalAuth(request, env) {
  return auth(request, env, { touch: false });
}

/* ------------------------------------------------------------------ */
/* scores                                                             */
/* ------------------------------------------------------------------ */

function cleanRun(body) {
  const raw = body?.run && typeof body.run === 'object' ? body.run : body || {};
  const mode = raw.mode === 'daily' ? 'daily' : 'free';
  const duration = clampNum(raw.duration, 0, 7200);
  const height = clampInt(raw.height, 0, 90000);
  const score = clampInt(raw.score, 0, 3000000);
  const catches = clampInt(raw.catches, 0, 20000);
  const perfects = clampInt(raw.perfects, 0, 20000);
  const constellations = clampInt(raw.constellations, 0, 5000);
  const maxCombo = clampInt(raw.maxCombo, 0, 10000);
  const date = runDate(raw.date);
  const seed = cleanSeed(raw.seed);
  const modifier = raw.modifier ? cleanText(raw.modifier, 32) : null;

  if (duration < 1.5) return null;
  // Generous plausibility ceiling. It blocks absurd forged values while
  // never touching a real run (the simulation averages far below this).
  if (height > 100 + duration * 160) return null;
  if (catches > duration * 10 + 8) return null;
  if (perfects > catches + 2) return null;
  if (constellations > catches / 4 + 1) return null;
  if (score > height * 3 + catches * 40 + perfects * 40 + constellations * 300 + maxCombo * 20 + 5000) return null;

  return {
    mode, duration, height, score, catches, perfects, constellations, maxCombo,
    date, seed, modifier,
    challenge: Boolean(body?.challenge || raw.challenge),
    ghost: cleanGhost(body?.ghost ?? raw.ghost),
  };
}

async function storeScore(env, playerId, board, run) {
  const existing = await env.DB.prepare(
    'SELECT score, height FROM scores WHERE player_id = ? AND board = ?'
  ).bind(playerId, board).first();
  const isBetter = !existing ||
    run.score > Number(existing.score) ||
    (run.score === Number(existing.score) && run.height > Number(existing.height));
  if (!isBetter) return false;

  const ghost = board.startsWith('daily:') ? run.ghost : null;
  await env.DB.prepare(
    `INSERT INTO scores
       (player_id, board, mode, score, height, duration, catches, perfects,
        constellations, max_combo, seed, modifier, ghost, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(player_id, board) DO UPDATE SET
       mode = excluded.mode,
       score = excluded.score,
       height = excluded.height,
       duration = excluded.duration,
       catches = excluded.catches,
       perfects = excluded.perfects,
       constellations = excluded.constellations,
       max_combo = excluded.max_combo,
       seed = excluded.seed,
       modifier = excluded.modifier,
       ghost = excluded.ghost,
       created_at = excluded.created_at`
  ).bind(
    playerId, board, run.mode, run.score, run.height, run.duration, run.catches,
    run.perfects, run.constellations, run.maxCombo, run.seed || null,
    run.modifier, ghost, Date.now()
  ).run();
  return true;
}

function placeholders(n) {
  return Array.from({ length: n }, () => '?').join(',');
}

async function boardRank(env, board, playerId, friendIds = null) {
  const mine = await env.DB.prepare(
    'SELECT score, height, created_at FROM scores WHERE player_id = ? AND board = ?'
  ).bind(playerId, board).first();
  if (!mine) return null;

  let filter = '';
  const extra = [];
  if (friendIds) {
    if (!friendIds.length) return null;
    filter = ` AND player_id IN (${placeholders(friendIds.length)})`;
    extra.push(...friendIds);
  }

  // Match the exact ordering used by boardEntries: score, height, then the
  // earlier verified run, then player id. Without the tie-breakers the list
  // could show #3 while "your standing" claimed #2 for the same run.
  const above = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM scores
     WHERE board = ? AND (
       score > ? OR
       (score = ? AND height > ?) OR
       (score = ? AND height = ? AND created_at < ?) OR
       (score = ? AND height = ? AND created_at = ? AND player_id < ?)
     )${filter}`
  ).bind(
    board,
    mine.score, mine.score, mine.height,
    mine.score, mine.height, mine.created_at,
    mine.score, mine.height, mine.created_at, playerId,
    ...extra,
  ).first();

  const total = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM scores WHERE board = ?${filter}`
  ).bind(board, ...extra).first();

  return {
    rank: Number(above?.c || 0) + 1,
    total: Number(total?.c || 0),
    score: Number(mine.score),
    height: Number(mine.height),
  };
}

async function boardEntries(env, board, limit, friendIds = null) {
  let filter = '';
  const extra = [];
  if (friendIds) {
    if (!friendIds.length) return [];
    filter = ` AND s.player_id IN (${placeholders(friendIds.length)})`;
    extra.push(...friendIds);
  }
  const rows = await env.DB.prepare(
    `SELECT s.player_id, s.mode, s.score, s.height, s.created_at,
            p.name, p.title
     FROM scores s JOIN players p ON p.id = s.player_id
     WHERE s.board = ?${filter}
     ORDER BY s.score DESC, s.height DESC, s.created_at ASC, s.player_id ASC
     LIMIT ?`
  ).bind(board, ...extra, limit).all();
  return (rows.results || []).map((row, i) => ({
    rank: i + 1,
    id: row.player_id,
    name: row.name,
    title: row.title,
    mode: row.mode,
    score: Number(row.score),
    height: Number(row.height),
    at: Number(row.created_at),
  }));
}

function friendList(url, me) {
  const raw = url.searchParams.get('friends');
  const list = [];
  if (raw) {
    for (const id of raw.split(',').slice(0, 20)) {
      if (/^[a-f0-9]{10}$/.test(id)) list.push(id);
    }
  }
  if (me?.id && !list.includes(me.id)) list.unshift(me.id);
  return [...new Set(list)];
}

/* ------------------------------------------------------------------ */
/* Stripe                                                             */
/* ------------------------------------------------------------------ */

const knownSku = (sku) => Object.prototype.hasOwnProperty.call(SKU_PRICE_ENV, sku);

function checkoutMode(env) {
  const hasLink = Object.values(SKU_LINK_ENV).some((name) => Boolean(env[name]));
  if (hasLink && env.STRIPE_WEBHOOK_SECRET) return 'link';
  const hasApiPrice = Object.values(SKU_PRICE_ENV).some((name) => Boolean(env[name]));
  if (hasApiPrice && env.STRIPE_SECRET_KEY) return 'api';
  return null;
}

function configuredSkus(env) {
  const mode = checkoutMode(env);
  const map = mode === 'link' ? SKU_LINK_ENV : mode === 'api' ? SKU_PRICE_ENV : null;
  if (!map) return [];
  return Object.keys(map).filter((sku) => Boolean(env[map[sku]]));
}

async function stripeRequest(env, path, params = null, method = 'POST') {
  if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'checkout_not_configured');
  const options = {
    method,
    headers: {
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
  };
  if (params) options.body = new URLSearchParams(params).toString();
  const response = await fetch(`https://api.stripe.com/v1/${path}`, options);
  let data = null;
  try {
    data = await response.json();
  } catch (_) {}
  if (!response.ok) {
    console.warn('Stripe error', response.status, data?.error?.type || '');
    throw new HttpError(502, data?.error?.message || 'stripe_error');
  }
  return data;
}

function skuFromSession(env, session) {
  const meta = session?.metadata?.sku;
  if (typeof meta === 'string' && knownSku(meta)) return meta;
  const prices = new Set(
    (session?.line_items?.data || []).map((item) => item?.price?.id).filter(Boolean)
  );
  for (const [sku, envName] of Object.entries(SKU_PRICE_ENV)) {
    if (env[envName] && prices.has(env[envName])) return sku;
  }
  return null;
}

async function entitlementSkus(env, playerId) {
  const rows = await env.DB.prepare(
    'SELECT sku FROM entitlements WHERE player_id = ? ORDER BY created_at ASC'
  ).bind(playerId).all();
  return (rows.results || []).map((row) => row.sku).filter(knownSku);
}

async function grantEntitlement(env, playerId, sku, sessionId) {
  await env.DB.prepare(
    `INSERT INTO entitlements (player_id, sku, source, session_id, created_at)
     VALUES (?, ?, 'stripe', ?, ?)
     ON CONFLICT(player_id, sku) DO UPDATE SET
       source = 'stripe', session_id = excluded.session_id`
  ).bind(playerId, sku, sessionId, Date.now()).run();
}

async function grantCheckout(env, playerId, sku, sessionId, createdSeconds) {
  const created = Number(createdSeconds) > 0 ? Number(createdSeconds) * 1000 : Date.now();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO entitlements (player_id, sku, source, session_id, created_at)
       VALUES (?, ?, 'stripe', ?, ?)
       ON CONFLICT(player_id, sku) DO UPDATE SET
         source = 'stripe', session_id = excluded.session_id`
    ).bind(playerId, sku, sessionId, created),
    env.DB.prepare(
      `INSERT INTO checkout_sessions (id, player_id, sku, status, created_at, updated_at)
       VALUES (?, ?, ?, 'granted', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         player_id = excluded.player_id, sku = excluded.sku,
         status = 'granted', updated_at = excluded.updated_at`
    ).bind(sessionId, playerId, sku, created, created),
  ]);
}

async function markCheckoutSession(env, sessionId, status) {
  await env.DB.prepare(
    'UPDATE checkout_sessions SET status = ?, updated_at = ? WHERE id = ?'
  ).bind(status, Date.now(), sessionId).run();
}

function hexFromBuffer(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return hexFromBuffer(signature);
}

async function verifyStripeSignature(payload, header, secret) {
  if (!payload || !header || !secret) return false;
  let timestamp = 0;
  const signatures = [];
  for (const part of String(header).split(',')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === 't') timestamp = Number(value);
    if (key === 'v1' && value) signatures.push(value);
  }
  if (!Number.isFinite(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = await hmacSha256Hex(secret, `${timestamp}.${payload}`);
  return signatures.some((signature) => constantTimeEqual(expected, signature));
}

async function handleStripeEvent(env, event) {
  const type = String(event?.type || '');
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(type)) {
    return json({ ok: true, ignored: type || 'unknown_event' });
  }
  const session = event?.data?.object || {};
  if (!['paid', 'no_payment_required'].includes(session.payment_status)) {
    return json({ ok: true, ignored: 'payment_not_complete' });
  }
  const playerId = String(session.client_reference_id || session.metadata?.player_id || '');
  if (!/^[a-f0-9]{10}$/.test(playerId)) return json({ ok: true, ignored: 'no_player' });
  const player = await env.DB.prepare('SELECT id FROM players WHERE id = ?').bind(playerId).first();
  if (!player) return json({ ok: true, ignored: 'unknown_player' });
  const sku = skuFromSession(env, session);
  if (!sku) return json({ ok: true, ignored: 'unknown_sku' });
  const sessionId = String(session.id || '');
  if (!/^cs_[A-Za-z0-9_]{8,200}$/.test(sessionId)) return json({ ok: true, ignored: 'invalid_session' });
  await grantCheckout(env, player.id, sku, sessionId, event.created);
  return json({ ok: true, granted: [sku] });
}

/* ------------------------------------------------------------------ */
/* router                                                             */
/* ------------------------------------------------------------------ */

async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/api';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': url.origin,
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
        'access-control-max-age': '86400',
      },
    });
  }

  if (path === '/api/health' && method === 'GET') {
    const skus = configuredSkus(env);
    return json({
      ok: true,
      service: 'zenith',
      version: 1,
      boards: true,
      ghosts: true,
      challenges: true,
      checkout: skus.length > 0,
      checkoutMode: checkoutMode(env) || 'off',
      skus,
      time: Date.now(),
    });
  }

  if (path === '/api/stripe/webhook' && method === 'POST') {
    if (!env.STRIPE_WEBHOOK_SECRET) throw new HttpError(503, 'webhook_not_configured');
    const raw = await request.text();
    if (raw.length > 200000) throw new HttpError(413, 'payload_too_large');
    if (!(await verifyStripeSignature(raw, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET))) {
      throw new HttpError(400, 'invalid_signature');
    }
    let event = null;
    try {
      event = JSON.parse(raw);
    } catch (_) {
      throw new HttpError(400, 'invalid_payload');
    }
    return handleStripeEvent(env, event);
  }

  /* ----- player identity ----- */
  if (path === '/api/player' && method === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const ipHash = (await sha256(`${ip}|${env.RATE_SALT || 'zenith-rate'}`)).slice(0, 24);
    const hour = Math.floor(Date.now() / 3600000);
    if (!(await rateLimit(env, `player:${ipHash}:${hour}`, 12, 3600))) {
      throw new HttpError(429, 'too_many_attempts');
    }
    const body = await readJson(request);
    const name = cleanName(body.name);
    const title = cleanTitle(body.title);
    const token = randomHex(24);
    const tokenHash = await sha256(token);
    let id = null;
    for (let i = 0; i < 4 && !id; i++) {
      const candidate = randomHex(5);
      const exists = await env.DB.prepare('SELECT 1 AS x FROM players WHERE id = ?').bind(candidate).first();
      if (!exists) id = candidate;
    }
    if (!id) throw new HttpError(500, 'could_not_create_player');
    const now = Date.now();
    await env.DB.prepare(
      'INSERT INTO players (id, token_hash, name, title, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, tokenHash, name, title, now, now).run();
    return json({ id, token, name, title }, 201);
  }

  if (path === '/api/player' && method === 'PATCH') {
    const player = await requireAuth(request, env);
    const body = await readJson(request);
    const name = body.name != null ? cleanName(body.name) : player.name;
    const title = body.title != null ? cleanTitle(body.title) : player.title;
    await env.DB.prepare('UPDATE players SET name = ?, title = ?, last_seen = ? WHERE id = ?')
      .bind(name, title, Date.now(), player.id).run();
    return json({ id: player.id, name, title });
  }

  if (path === '/api/me' && method === 'GET') {
    const player = await requireAuth(request, env);
    const [skus, best] = await Promise.all([
      entitlementSkus(env, player.id),
      env.DB.prepare(
        `SELECT board, score, height FROM scores
         WHERE player_id = ? AND board IN ('alltime', ?)`
      ).bind(player.id, `daily:${utcDateKey()}`).all(),
    ]);
    return json({
      id: player.id,
      name: player.name,
      title: player.title,
      skus,
      scores: best.results || [],
    });
  }

  const playerMatch = path.match(/^\/api\/players\/([a-f0-9]{10})$/);
  if (playerMatch && method === 'GET') {
    const row = await env.DB.prepare(
      'SELECT id, name, title, created_at FROM players WHERE id = ?'
    ).bind(playerMatch[1]).first();
    if (!row) throw new HttpError(404, 'player_not_found');
    return json(row);
  }

  /* ----- runs & boards ----- */
  if (path === '/api/runs' && method === 'POST') {
    const player = await requireAuth(request, env);
    const body = await readJson(request);
    const run = cleanRun(body);
    if (!run) throw new HttpError(422, 'run_not_plausible');
    if (run.challenge) {
      return json({ accepted: false, reason: 'challenge_run', rank: null });
    }
    const hour = Math.floor(Date.now() / 3600000);
    if (!(await rateLimit(env, `run:${player.id}:${hour}`, 90, 3600))) {
      throw new HttpError(429, 'too_many_runs');
    }

    const keys = boardKeys(run.date);
    const stored = {};
    if (run.mode === 'daily') stored.daily = await storeScore(env, player.id, keys.daily, run);
    stored.weekly = await storeScore(env, player.id, keys.weekly, run);
    stored.alltime = await storeScore(env, player.id, keys.alltime, run);

    const [daily, weekly, alltime] = await Promise.all([
      run.mode === 'daily' ? boardRank(env, keys.daily, player.id) : null,
      boardRank(env, keys.weekly, player.id),
      boardRank(env, keys.alltime, player.id),
    ]);
    return json({
      accepted: true,
      stored,
      rank: { daily, weekly, alltime },
      board: keys,
      date: run.date,
    });
  }

  if (path === '/api/leaderboards' && method === 'GET') {
    const kind = ['daily', 'weekly', 'alltime'].includes(url.searchParams.get('board'))
      ? url.searchParams.get('board')
      : 'daily';
    const date = runDate(url.searchParams.get('date'));
    const limit = clampInt(url.searchParams.get('limit') || 50, 3, 100);
    const keys = boardKeys(date);
    const board = keys[kind];
    const me = await optionalAuth(request, env);
    const friendsOnly = url.searchParams.get('friends') != null;
    const ids = friendsOnly ? friendList(url, me) : null;
    const [entries, mine] = await Promise.all([
      boardEntries(env, board, limit, ids),
      me && !friendsOnly ? boardRank(env, board, me.id) : me && friendsOnly ? boardRank(env, board, me.id, ids) : null,
    ]);
    return json({
      ok: true,
      board: kind,
      key: board,
      date,
      week: isoWeekKey(date),
      friends: friendsOnly,
      entries,
      me: mine,
      updatedAt: Date.now(),
    });
  }

  if (path === '/api/ghost' && method === 'GET') {
    const date = runDate(url.searchParams.get('date'));
    const board = `daily:${date}`;
    const row = await env.DB.prepare(
      `SELECT s.ghost, s.height, s.score, p.name, p.title
       FROM scores s JOIN players p ON p.id = s.player_id
       WHERE s.board = ? AND s.ghost IS NOT NULL
       ORDER BY s.score DESC, s.height DESC, s.created_at ASC
       LIMIT 1`
    ).bind(board).first();
    if (!row?.ghost) return json({ ok: true, ghost: null });
    let path = null;
    try {
      path = JSON.parse(row.ghost);
    } catch (_) {}
    return json({
      ok: true,
      ghost: path ? {
        name: row.name,
        title: row.title,
        height: Number(row.height),
        score: Number(row.score),
        path,
      } : null,
    });
  }

  /* ----- challenges ----- */
  if (path === '/api/challenges' && method === 'POST') {
    const player = await requireAuth(request, env);
    const body = await readJson(request);
    const run = cleanRun(body);
    if (!run) throw new HttpError(422, 'run_not_plausible');
    const hour = Math.floor(Date.now() / 3600000);
    if (!(await rateLimit(env, `challenge:${player.id}:${hour}`, 20, 3600))) {
      throw new HttpError(429, 'too_many_challenges');
    }
    let id = null;
    for (let i = 0; i < 4 && !id; i++) {
      const candidate = randomHex(5);
      const exists = await env.DB.prepare('SELECT 1 AS x FROM challenges WHERE id = ?').bind(candidate).first();
      if (!exists) id = candidate;
    }
    if (!id) throw new HttpError(500, 'could_not_create_challenge');
    await env.DB.prepare(
      `INSERT INTO challenges
        (id, player_id, mode, seed, score, height, duration, catches,
         perfects, constellations, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, player.id, run.mode, run.seed || '', run.score, run.height, run.duration,
      run.catches, run.perfects, run.constellations, Date.now()
    ).run();
    return json({ id, url: `${url.origin}/?challenge=${id}` }, 201);
  }

  const challengeMatch = path.match(/^\/api\/challenges\/([a-f0-9]{10})$/);
  if (challengeMatch && method === 'GET') {
    const row = await env.DB.prepare(
      `SELECT c.id, c.mode, c.seed, c.score, c.height, c.duration, c.catches,
              c.perfects, c.constellations, c.created_at,
              p.name, p.title
       FROM challenges c JOIN players p ON p.id = c.player_id
       WHERE c.id = ?`
    ).bind(challengeMatch[1]).first();
    if (!row) throw new HttpError(404, 'challenge_not_found');
    return json({
      ok: true,
      challenge: {
        id: row.id,
        name: row.name,
        title: row.title,
        mode: row.mode,
        seed: row.seed,
        score: Number(row.score),
        height: Number(row.height),
        duration: Number(row.duration),
        catches: Number(row.catches),
        perfects: Number(row.perfects),
        constellations: Number(row.constellations),
        at: Number(row.created_at),
      },
    });
  }

  /* ----- purchases ----- */
  if (path === '/api/me/community' && method === 'DELETE') {
    const player = await requireAuth(request, env);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM scores WHERE player_id = ?').bind(player.id),
      env.DB.prepare('DELETE FROM challenges WHERE player_id = ?').bind(player.id),
      env.DB.prepare(
        "UPDATE players SET name = 'Skyfarer', title = 'drifter', last_seen = ? WHERE id = ?"
      ).bind(Date.now(), player.id),
    ]);
    return json({ ok: true, erased: ['scores', 'challenges', 'display_name'] });
  }

  if (path === '/api/entitlements' && method === 'GET') {
    const player = await requireAuth(request, env);
    return json({ ok: true, skus: await entitlementSkus(env, player.id) });
  }

  if (path === '/api/checkout' && method === 'POST') {
    const player = await requireAuth(request, env);
    const body = await readJson(request);
    const sku = String(body.sku || '');
    if (!knownSku(sku)) throw new HttpError(400, 'unknown_sku');
    const mode = checkoutMode(env);

    if (mode === 'link') {
      const rawLink = env[SKU_LINK_ENV[sku]];
      if (!rawLink) throw new HttpError(503, 'checkout_not_configured');
      let link = null;
      try {
        link = new URL(rawLink);
      } catch (_) {
        throw new HttpError(502, 'checkout_link_invalid');
      }
      if (!/^https:$/.test(link.protocol) || !/stripe\.com$/i.test(link.hostname)) {
        throw new HttpError(502, 'checkout_link_invalid');
      }
      link.searchParams.set('client_reference_id', player.id);
      return json({ ok: true, url: link.toString(), mode: 'link' });
    }

    if (mode === 'api') {
      const price = env[SKU_PRICE_ENV[sku]];
      if (!env.STRIPE_SECRET_KEY || !price) throw new HttpError(503, 'checkout_not_configured');

      const origin = new URL(request.url).origin;
      const session = await stripeRequest(env, 'checkout/sessions', {
        mode: 'payment',
        'line_items[0][price]': price,
        'line_items[0][quantity]': '1',
        success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?checkout=cancel#store`,
        client_reference_id: player.id,
        'metadata[sku]': sku,
        'metadata[player_id]': player.id,
        'payment_intent_data[metadata][sku]': sku,
        'payment_intent_data[metadata][player_id]': player.id,
        allow_promotion_codes: 'false',
      });
      if (!session?.url) throw new HttpError(502, 'stripe_session_failed');
      await env.DB.prepare(
        `INSERT INTO checkout_sessions (id, player_id, sku, status, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?)
         ON CONFLICT(id) DO UPDATE SET status = 'pending', updated_at = excluded.updated_at`
      ).bind(session.id, player.id, sku, Date.now(), Date.now()).run();
      return json({ ok: true, url: session.url, id: session.id, mode: 'api' });
    }

    throw new HttpError(503, 'checkout_not_configured');
  }

  if (path === '/api/checkout/verify' && method === 'GET') {
    const player = await requireAuth(request, env);
    const sessionId = url.searchParams.get('session_id') || '';
    if (!/^cs_[A-Za-z0-9_]{8,200}$/.test(sessionId)) throw new HttpError(400, 'invalid_session');
    const mode = checkoutMode(env);

    if (mode === 'link') {
      const row = await env.DB.prepare(
        'SELECT player_id, sku, status FROM checkout_sessions WHERE id = ?'
      ).bind(sessionId).first();
      if (!row) {
        // The webhook may arrive a moment after the redirect. Never report an
        // unverified session as complete; the client can retry shortly.
        return json({ ok: true, pending: true, paymentStatus: 'pending' });
      }
      if (row.player_id !== player.id) throw new HttpError(403, 'session_not_yours');
      const skus = await entitlementSkus(env, player.id);
      return json({
        ok: true,
        granted: row.status === 'granted' && skus.includes(row.sku) ? [row.sku] : [],
        pending: row.status !== 'granted',
        skus,
      });
    }

    if (mode !== 'api') throw new HttpError(503, 'checkout_not_configured');
    if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'checkout_not_configured');

    const session = await stripeRequest(
      env,
      `checkout/sessions/${encodeURIComponent(sessionId)}?expand%5B%5D=line_items`,
      null,
      'GET'
    );
    const owner = session?.client_reference_id || session?.metadata?.player_id;
    if (owner !== player.id) throw new HttpError(403, 'session_not_yours');
    if (!['paid', 'no_payment_required'].includes(session.payment_status)) {
      return json({ ok: true, pending: true, paymentStatus: session.payment_status });
    }
    const sku = skuFromSession(env, session);
    if (!sku) throw new HttpError(422, 'session_sku_unknown');
    await grantEntitlement(env, player.id, sku, session.id);
    await markCheckoutSession(env, session.id, 'granted');
    return json({ ok: true, granted: [sku], skus: await entitlementSkus(env, player.id) });
  }

  if (path === '/api/checkout/sync' && method === 'GET') {
    const player = await requireAuth(request, env);
    const mode = checkoutMode(env);
    if (mode === 'link') {
      return json({
        ok: true,
        granted: [],
        pending: 0,
        skus: await entitlementSkus(env, player.id),
      });
    }
    if (mode !== 'api') throw new HttpError(503, 'checkout_not_configured');
    if (!env.STRIPE_SECRET_KEY) throw new HttpError(503, 'checkout_not_configured');
    const hour = Math.floor(Date.now() / 3600000);
    if (!(await rateLimit(env, `sync:${player.id}:${hour}`, 12, 3600))) {
      throw new HttpError(429, 'too_many_syncs');
    }
    const rows = await env.DB.prepare(
      `SELECT id FROM checkout_sessions
       WHERE player_id = ? AND status = 'pending'
       ORDER BY created_at DESC LIMIT 8`
    ).bind(player.id).all();
    const granted = [];
    let pending = 0;
    for (const row of rows.results || []) {
      let session = null;
      try {
        session = await stripeRequest(
          env,
          `checkout/sessions/${encodeURIComponent(row.id)}?expand%5B%5D=line_items`,
          null,
          'GET'
        );
      } catch (_) {
        pending++;
        continue;
      }
      if (['paid', 'no_payment_required'].includes(session?.payment_status)) {
        const sku = skuFromSession(env, session);
        if (!sku) {
          pending++;
          continue;
        }
        await grantEntitlement(env, player.id, sku, session.id);
        await markCheckoutSession(env, session.id, 'granted');
        granted.push(sku);
      } else if (session?.status === 'expired') {
        await markCheckoutSession(env, session.id, 'expired');
      } else {
        pending++;
      }
    }
    return json({
      ok: true,
      granted,
      pending,
      skus: await entitlementSkus(env, player.id),
    });
  }

  throw new HttpError(404, 'not_found');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not found', { status: 404 });
    }
    try {
      return await handleApi(request, env, url);
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ error: error.message, ...error.extra }, error.status);
      }
      console.error('ZENITH API error', error?.stack || error);
      return json({ error: 'internal_error' }, 500);
    }
  },
};
