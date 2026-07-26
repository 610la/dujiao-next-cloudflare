ALTER TABLE payments ADD COLUMN gateway_order_no TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_payments_gateway_order_no
  ON payments(gateway_order_no);

ALTER TABLE channel_clients ADD COLUMN bot_token TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS telegram_oidc_states (
  state_hash TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  intent TEXT NOT NULL,
  user_id INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_telegram_oidc_states_expires
  ON telegram_oidc_states(expires_at);

CREATE TABLE IF NOT EXISTS telegram_auth_replays (
  replay_hash TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_telegram_auth_replays_expires
  ON telegram_auth_replays(expires_at);
