CREATE TABLE IF NOT EXISTS bs_deals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  corridor TEXT NOT NULL,
  client_name TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  asset TEXT NOT NULL DEFAULT 'CKB',
  amount_units BIGINT NOT NULL,
  usd_estimate NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'LOCKED',
  payment_hash TEXT NOT NULL,
  payment_preimage TEXT NOT NULL,
  preimage_revealed BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_address TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  delivery_title TEXT NOT NULL DEFAULT '',
  delivery_notes TEXT NOT NULL DEFAULT '',
  delivery_palette TEXT NOT NULL DEFAULT '#10b981,#0f172a',
  fiber_mode TEXT NOT NULL DEFAULT 'hosted-htlc-sandbox',
  settlement_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bs_events (
  id SERIAL PRIMARY KEY,
  deal_id TEXT NOT NULL REFERENCES bs_deals(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  rpc_method TEXT NOT NULL,
  actor TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
