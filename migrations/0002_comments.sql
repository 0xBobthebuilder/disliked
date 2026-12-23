-- Add local anonymous comments support

ALTER TABLE posts ADD COLUMN comment_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  tweet_id TEXT NOT NULL,
  author_alias TEXT NOT NULL,
  body TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (tweet_id) REFERENCES posts(tweet_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comments_tweet_created
  ON comments (tweet_id, created_at DESC);
