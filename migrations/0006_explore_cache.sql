-- Cache live Today's News & What's Happening RSS snapshots in D1

CREATE TABLE IF NOT EXISTS explore_cache (
  cache_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
