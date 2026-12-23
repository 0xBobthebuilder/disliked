-- Comment voting (like / dislike) and Top sorting support

ALTER TABLE comments ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comments ADD COLUMN dislike_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE comments ADD COLUMN score INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS comment_votes (
  comment_id TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  vote_value INTEGER NOT NULL CHECK (vote_value IN (-1, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (comment_id, voter_hash),
  FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comment_votes_voter
  ON comment_votes (voter_hash);

CREATE INDEX IF NOT EXISTS idx_comments_tweet_top
  ON comments (tweet_id, score DESC, created_at DESC);
