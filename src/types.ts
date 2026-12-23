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

export interface PostItem {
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

export type FeedTab = 'daily' | 'all' | 'latest';

export interface TopAuthor {
  handle: string;
  name: string;
  avatar: string | null;
  postCount: number;
  dislikes: number;
}

export interface DateSummary {
  date: string;
  dislikes: number;
}

export interface BoardStats {
  day: string;
  todayUtc: string;
  postsToday: number;
  dislikesToday: number;
  totalPosts: number;
  totalDislikes: number;
  topAuthorsToday: TopAuthor[];
  availableDates: DateSummary[];
}

export interface AppConfig {
  turnstileSiteKey: string;
  utcDate: string;
}

export interface LightboxState {
  photos: MediaItem[];
  index: number;
  postUrl: string;
}

export type InteractionKind = 'reply' | 'quote';

export interface InteractionItem {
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

export interface InteractionsResponse {
  kind: InteractionKind;
  configured: boolean;
  fetched: boolean;
  fetchedAt: string | null;
  budgetLimited: boolean;
  error?: string;
  items: InteractionItem[];
}

export interface ExploreNewsItem {
  id: string;
  title: string;
  url: string;
  xSearchUrl: string;
  publishedAt: string | null;
  category: string;
  traffic: string;
  source: string;
  thumbnails: string[];
}

export interface ExploreTrendItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  query: string;
  isLocal: boolean;
}

export interface ExploreData {
  news: ExploreNewsItem[];
  trends: ExploreTrendItem[];
  fetchedAt: string;
}
