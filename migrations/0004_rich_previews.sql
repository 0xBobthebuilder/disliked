-- Switch to pure dislike index with rich X previews (parent context, Community Notes, link cards)

DROP TABLE IF EXISTS comment_votes;
DROP TABLE IF EXISTS comments;

ALTER TABLE posts ADD COLUMN quote_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN bookmark_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE posts ADD COLUMN replying_to_handle TEXT;
ALTER TABLE posts ADD COLUMN parent_json TEXT;
ALTER TABLE posts ADD COLUMN community_note TEXT;
ALTER TABLE posts ADD COLUMN link_card_json TEXT;
