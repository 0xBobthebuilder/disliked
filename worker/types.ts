export interface MediaItem {
  type: 'photo' | 'video' | 'gif';
  url: string;
  thumbnailUrl?: string;
  alt?: string;
  width?: number;
  height?: number;
}

export interface QuotedTweet {
  tweetId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  text: string;
  postedAt: string | null;
}

export interface ParentTweet {
  tweetId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  authorVerified: boolean;
  text: string;
  postedAt: string | null;
}

export interface LinkCard {
  url: string;
  title: string;
  description?: string;
  domain?: string;
  image?: string;
}

export interface FetchedTweet {
  tweetId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  authorVerified: boolean;
  text: string;
  media: MediaItem[];
  quoted: QuotedTweet | null;
  parent: ParentTweet | null;
  replyingToHandle: string | null;
  communityNote: string | null;
  linkCard: LinkCard | null;
  postedAt: string | null;
  replyCount: number;
  repostCount: number;
  quoteCount: number;
  likeCount: number;
  bookmarkCount: number;
  viewCount: number;
  source: 'fxtwitter' | 'syndication' | 'oembed';
}

export interface PostRow {
  tweet_id: string;
  author_name: string;
  author_handle: string;
  author_avatar: string | null;
  author_verified: number;
  text: string;
  media_json: string | null;
  quoted_json: string | null;
  parent_json: string | null;
  replying_to_handle: string | null;
  community_note: string | null;
  link_card_json: string | null;
  posted_at: string | null;
  reply_count: number;
  repost_count: number;
  quote_count: number;
  like_count: number;
  bookmark_count: number;
  view_count: number;
  total_dislikes: number;
  source: string;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  day_dislikes?: number;
  has_disliked?: number;
}

export interface PostDTO {
  tweetId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  authorVerified: boolean;
  text: string;
  media: MediaItem[];
  quoted: QuotedTweet | null;
  parent: ParentTweet | null;
  replyingToHandle: string | null;
  communityNote: string | null;
  linkCard: LinkCard | null;
  postedAt: string | null;
  replyCount: number;
  repostCount: number;
  quoteCount: number;
  likeCount: number;
  bookmarkCount: number;
  viewCount: number;
  totalDislikes: number;
  dayDislikes: number;
  hasDisliked: boolean;
  source: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  rank: number;
}

export type InteractionKind = 'reply' | 'quote';

export interface CachedInteractionRow {
  id: string;
  parent_tweet_id: string;
  kind: InteractionKind;
  item_tweet_id: string;
  author_name: string;
  author_handle: string;
  author_avatar: string | null;
  author_verified: number;
  text: string;
  media_json: string | null;
  posted_at: string | null;
  reply_count: number;
  repost_count: number;
  like_count: number;
  view_count: number;
  created_at: string;
}

export interface InteractionItemDTO {
  id: string;
  parentTweetId: string;
  kind: InteractionKind;
  tweetId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string | null;
  authorVerified: boolean;
  text: string;
  media: MediaItem[];
  postedAt: string | null;
  replyCount: number;
  repostCount: number;
  likeCount: number;
  viewCount: number;
}
