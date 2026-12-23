-- One-time cached top replies & quotes snapshots + daily API spend cap

CREATE TABLE IF NOT EXISTS cached_interactions (
  id TEXT PRIMARY KEY,
  parent_tweet_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('reply', 'quote')),
  item_tweet_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  author_avatar TEXT,
  author_verified INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  media_json TEXT,
  posted_at TEXT,
  reply_count INTEGER NOT NULL DEFAULT 0,
  repost_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (parent_tweet_id) REFERENCES posts(tweet_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cached_interactions_lookup
  ON cached_interactions (parent_tweet_id, kind, like_count DESC, posted_at DESC);

CREATE TABLE IF NOT EXISTS interaction_fetches (
  parent_tweet_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('reply', 'quote')),
  fetched_at TEXT NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (parent_tweet_id, kind),
  FOREIGN KEY (parent_tweet_id) REFERENCES posts(tweet_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS api_daily_budget (
  day_bucket TEXT PRIMARY KEY,
  fetch_calls INTEGER NOT NULL DEFAULT 0
);
