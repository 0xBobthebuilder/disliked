-- Downbird initial D1 schema

CREATE TABLE IF NOT EXISTS posts (
  tweet_id TEXT PRIMARY KEY,
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  author_avatar TEXT,
  author_verified INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL,
  media_json TEXT,
  quoted_json TEXT,
  posted_at TEXT,
  reply_count INTEGER NOT NULL DEFAULT 0,
  repost_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  total_dislikes INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'fxtwitter',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS daily_tallies (
  tweet_id TEXT NOT NULL,
  day_bucket TEXT NOT NULL,
  dislike_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tweet_id, day_bucket),
  FOREIGN KEY (tweet_id) REFERENCES posts(tweet_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_tallies_day_rank
  ON daily_tallies (day_bucket, dislike_count DESC, tweet_id);

CREATE TABLE IF NOT EXISTS votes (
  tweet_id TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  day_bucket TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (tweet_id, voter_hash),
  FOREIGN KEY (tweet_id) REFERENCES posts(tweet_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_votes_voter_hash
  ON votes (voter_hash);

CREATE INDEX IF NOT EXISTS idx_posts_total_dislikes
  ON posts (total_dislikes DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_posts_created_at
  ON posts (created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash TEXT NOT NULL,
  window_bucket TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, window_bucket)
);
