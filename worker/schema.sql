-- ZENITH community backend (Cloudflare D1)
-- Run with:
--   npx wrangler d1 execute zenith-db --remote --file=worker/schema.sql
--   npx wrangler d1 execute zenith-db --local  --file=worker/schema.sql

CREATE TABLE IF NOT EXISTS players (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL DEFAULT 'Skyfarer',
  title       TEXT NOT NULL DEFAULT 'drifter',
  created_at  INTEGER NOT NULL,
  last_seen   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
  player_id      TEXT NOT NULL,
  board          TEXT NOT NULL,
  mode           TEXT NOT NULL,
  score          INTEGER NOT NULL,
  height         INTEGER NOT NULL,
  duration       REAL NOT NULL DEFAULT 0,
  catches        INTEGER NOT NULL DEFAULT 0,
  perfects       INTEGER NOT NULL DEFAULT 0,
  constellations INTEGER NOT NULL DEFAULT 0,
  max_combo      INTEGER NOT NULL DEFAULT 0,
  seed           TEXT,
  modifier       TEXT,
  ghost          TEXT,
  created_at     INTEGER NOT NULL,
  PRIMARY KEY (player_id, board),
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scores_board ON scores (board, score DESC, height DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_scores_player ON scores (player_id);

CREATE TABLE IF NOT EXISTS challenges (
  id          TEXT PRIMARY KEY,
  player_id   TEXT NOT NULL,
  mode        TEXT NOT NULL,
  seed        TEXT NOT NULL,
  score       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  duration    REAL NOT NULL DEFAULT 0,
  catches     INTEGER NOT NULL DEFAULT 0,
  perfects    INTEGER NOT NULL DEFAULT 0,
  constellations INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_challenges_created ON challenges (created_at DESC);

CREATE TABLE IF NOT EXISTS entitlements (
  player_id   TEXT NOT NULL,
  sku         TEXT NOT NULL,
  source      TEXT NOT NULL DEFAULT 'stripe',
  session_id  TEXT,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (player_id, sku),
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS checkout_sessions (
  id          TEXT PRIMARY KEY,
  player_id   TEXT NOT NULL,
  sku         TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_checkout_player ON checkout_sessions (player_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key       TEXT PRIMARY KEY,
  count     INTEGER NOT NULL,
  reset_at  INTEGER NOT NULL
);
