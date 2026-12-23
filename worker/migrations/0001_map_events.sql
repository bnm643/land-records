-- Anonymous first-party map interaction events. No IP addresses, names, or raw queries.
CREATE TABLE IF NOT EXISTS map_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  event TEXT NOT NULL,
  session_id TEXT NOT NULL,
  state TEXT,
  layer TEXT,
  meta TEXT,
  country TEXT,
  region TEXT,
  asn INTEGER,
  as_org TEXT,
  referrer TEXT,
  ua_class TEXT NOT NULL,
  is_bot INTEGER NOT NULL DEFAULT 0,
  is_own INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_map_events_ts ON map_events (ts);
CREATE INDEX IF NOT EXISTS idx_map_events_session ON map_events (session_id);
CREATE INDEX IF NOT EXISTS idx_map_events_human ON map_events (ts, is_bot, is_own);
