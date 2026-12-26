CREATE TABLE IF NOT EXISTS auth_users (id TEXT PRIMARY KEY, email TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT, created_at INTEGER, expires_at INTEGER);
CREATE TABLE IF NOT EXISTS auth_states (id TEXT PRIMARY KEY, created_at INTEGER);
CREATE TABLE IF NOT EXISTS plans (user_id TEXT PRIMARY KEY, tier_id TEXT, tier TEXT, batch_images_max INTEGER, expires_at INTEGER, source TEXT, order_id TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT, tier_id TEXT, tier TEXT, status TEXT, stripe_session_id TEXT, stripe_customer_id TEXT, amount_usd INTEGER, amount_paid_usd INTEGER, currency TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, email TEXT, message TEXT, ip TEXT, created_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_contact_rate ON shipsite_contact_messages (ip, created_at);
