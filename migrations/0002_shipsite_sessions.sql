-- Standard auth session/identity tables, matching lib/shipsite-auth.mjs,
-- so the site's own /api/auth/me and /api/auth/logout work even before the
-- broker module has served its first request (it creates these lazily too).
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsites_auth_identities_email ON shipsite_auth_identities(email);
-- Cross-path fulfillment dedupe (webhook + relay), keyed by Stripe event id.
CREATE TABLE IF NOT EXISTS shipsite_fulfilled_events (
  id TEXT PRIMARY KEY,
  created_at INTEGER
);
