import type { FetchedTweet, LinkCard, MediaItem, ParentTweet, QuotedTweet } from './types';

const STATUS_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/(?:i\/web\/status|[^/\s]+\/status(?:es)?)\/(\d{1,22})/i;
const BARE_ID_REGEX = /^(\d{1,22})$/;

export function extractTweetId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const bareMatch = trimmed.match(BARE_ID_REGEX);
  if (bareMatch) return bareMatch[1];

  const urlMatch = trimmed.match(STATUS_URL_REGEX);
  if (urlMatch) return urlMatch[1];

  return null;
}

export class TweetFetchError extends Error {
  readonly code: 'NOT_FOUND' | 'UPSTREAM_ERROR';
  constructor(code: 'NOT_FOUND' | 'UPSTREAM_ERROR', message: string) {
    super(message);
    this.code = code;
  }
}

function safeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function toIsoDate(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function syndicationToken(tweetId: string): string {
  return ((Number(tweetId) / 1e15) * Math.PI)
    .toString(36)
    .replace(/(0+|\.)/g, '');
}

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchJsonWithLimit<T>(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 10_000
): Promise<{ status: number; data: T | null }> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'DislikedBot/1.0 (+https://disliked.lol)',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    return { status: response.status, data: null };
  }

  const contentLength = Number(response.headers.get('content-length') ?? '0');
  if (contentLength > 1_000_000) {
    throw new TweetFetchError('UPSTREAM_ERROR', 'Upstream response too large');
  }

  const data = (await response.json()) as T;
  return { status: response.status, data };
}

interface FxAuthor {
  name?: string;
  screen_name?: string;
  avatar_url?: string;
}

interface FxMediaItem {
  type?: string;
  url?: string;
  thumbnail_url?: string;
  altText?: string;
  width?: number;
  height?: number;
}

interface FxTweetPayload {
  id?: string;
  text?: string;
  author?: FxAuthor;
  created_at?: string;
  created_timestamp?: number;
  replies?: number;
  retweets?: number;
  quotes?: number;
  likes?: number;
  bookmarks?: number;
  views?: number;
  replying_to?: string | null;
  replying_to_status?: string | null;
  community_note?: {
    text?: string;
  } | null;
  twitter_card?: string | null;
  media?: {
    all?: FxMediaItem[];
    photos?: FxMediaItem[];
    videos?: FxMediaItem[];
    external?: {
      url?: string;
      title?: string;
      description?: string;
      thumbnail_url?: string;
    };
  };
  quote?: FxTweetPayload;
}

interface FxApiResponse {
  code?: number;
  tweet?: FxTweetPayload;
}

function extractDomain(urlStr: string): string | undefined {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '');
  } catch {
    return undefined;
  }
}

async function fetchParentSummary(parentId: string): Promise<ParentTweet | null> {
  try {
    const { data } = await fetchJsonWithLimit<FxApiResponse>(
      `https://api.fxtwitter.com/i/status/${encodeURIComponent(parentId)}`,
      {},
      5000
    );
    const t = data?.tweet;
    if (!t || !t.author?.screen_name) return null;
    return {
      tweetId: String(t.id || parentId),
      authorName: t.author.name || t.author.screen_name,
      authorHandle: t.author.screen_name,
      authorAvatar: safeHttpUrl(t.author.avatar_url),
      authorVerified: false,
      text: (t.text || '').trim(),
      postedAt: toIsoDate(t.created_timestamp ?? t.created_at),
    };
  } catch {
    return null;
  }
}

async function fetchFromFxTwitter(
  tweetId: string,
  includeParent = true
): Promise<{ tweet: FetchedTweet | null; notFound: boolean }> {
  try {
    const { status, data } = await fetchJsonWithLimit<FxApiResponse>(
      `https://api.fxtwitter.com/i/status/${encodeURIComponent(tweetId)}`,
      {},
      10_000
    );

    if (status === 404 || data?.code === 404) {
      return { tweet: null, notFound: true };
    }

    const t = data?.tweet;
    if (!t || !t.author?.screen_name) {
      return { tweet: null, notFound: false };
    }

    const rawMedia = t.media?.all ?? [...(t.media?.photos ?? []), ...(t.media?.videos ?? [])];
    const media: MediaItem[] = rawMedia
      .slice(0, 4)
      .map((m): MediaItem | null => {
        const type: MediaItem['type'] =
          m.type === 'gif' ? 'gif' : m.type === 'video' ? 'video' : 'photo';
        const url = safeHttpUrl(m.url) || safeHttpUrl(m.thumbnail_url);
        if (!url) return null;
        return {
          type,
          url,
          thumbnailUrl: safeHttpUrl(m.thumbnail_url) || (type === 'photo' ? url : undefined),
          alt: m.altText || undefined,
          width: m.width,
          height: m.height,
        };
      })
      .filter((item): item is MediaItem => item !== null);

    let quoted: QuotedTweet | null = null;
    if (t.quote?.id && t.quote.author?.screen_name) {
      quoted = {
        tweetId: String(t.quote.id),
        authorName: t.quote.author.name || t.quote.author.screen_name,
        authorHandle: t.quote.author.screen_name,
        authorAvatar: safeHttpUrl(t.quote.author.avatar_url),
        text: t.quote.text || '',
        postedAt: toIsoDate(t.quote.created_timestamp ?? t.quote.created_at),
      };
    }

    let linkCard: LinkCard | null = null;
    const ext = t.media?.external;
    const safeExtUrl = safeHttpUrl(ext?.url);
    if (safeExtUrl && ext?.title) {
      linkCard = {
        url: safeExtUrl,
        title: ext.title,
        description: ext.description || undefined,
        domain: extractDomain(safeExtUrl),
        image: safeHttpUrl(ext.thumbnail_url) || undefined,
      };
    }

    let parent: ParentTweet | null = null;
    if (includeParent && t.replying_to_status && /^\d{1,22}$/.test(String(t.replying_to_status))) {
      parent = await fetchParentSummary(String(t.replying_to_status));
    }

    const communityNote = t.community_note?.text?.trim() || null;

    return {
      notFound: false,
      tweet: {
        tweetId,
        authorName: t.author.name || t.author.screen_name,
        authorHandle: t.author.screen_name,
        authorAvatar: safeHttpUrl(t.author.avatar_url),
        authorVerified: false,
        text: (t.text || '').trim(),
        media,
        quoted,
        parent,
        replyingToHandle: t.replying_to ? String(t.replying_to).replace(/^@/, '') : null,
        communityNote,
        linkCard,
        postedAt: toIsoDate(t.created_timestamp ?? t.created_at),
        replyCount: safeInt(t.replies),
        repostCount: safeInt(t.retweets),
        quoteCount: safeInt(t.quotes),
        likeCount: safeInt(t.likes),
        bookmarkCount: safeInt(t.bookmarks),
        viewCount: safeInt(t.views),
        source: 'fxtwitter',
      },
    };
  } catch {
    return { tweet: null, notFound: false };
  }
}

interface VxMediaExtended {
  type?: string;
  url?: string;
  thumbnail_url?: string;
  altText?: string | null;
  size?: { width?: number; height?: number };
}

interface VxTweetResponse {
  tweetID?: string;
  text?: string;
  user_name?: string;
  user_screen_name?: string;
  user_profile_image_url?: string;
  date_epoch?: number;
  date?: string;
  replies?: number;
  retweets?: number;
  likes?: number;
  media_extended?: VxMediaExtended[];
  qrt?: VxTweetResponse | null;
  replyingTo?: string | null;
  communityNote?: { text?: string } | null;
}

async function fetchFromVxTwitter(
  tweetId: string
): Promise<{ tweet: FetchedTweet | null; notFound: boolean }> {
  try {
    const { status, data } = await fetchJsonWithLimit<VxTweetResponse>(
      `https://api.vxtwitter.com/Twitter/status/${encodeURIComponent(tweetId)}`,
      {},
      9_000
    );

    if (status === 404) {
      return { tweet: null, notFound: true };
    }
    if (!data || !data.user_screen_name) {
      return { tweet: null, notFound: false };
    }

    const media: MediaItem[] = (data.media_extended ?? [])
      .slice(0, 4)
      .map((m): MediaItem | null => {
        const type: MediaItem['type'] =
          m.type === 'gif' ? 'gif' : m.type === 'video' ? 'video' : 'photo';
        const url = safeHttpUrl(m.url) || safeHttpUrl(m.thumbnail_url);
        if (!url) return null;
        return {
          type,
          url,
          thumbnailUrl: safeHttpUrl(m.thumbnail_url) || (type === 'photo' ? url : undefined),
          alt: m.altText || undefined,
          width: m.size?.width,
          height: m.size?.height,
        };
      })
      .filter((item): item is MediaItem => item !== null);

    let quoted: QuotedTweet | null = null;
    if (data.qrt?.tweetID && data.qrt.user_screen_name) {
      quoted = {
        tweetId: String(data.qrt.tweetID),
        authorName: data.qrt.user_name || data.qrt.user_screen_name,
        authorHandle: data.qrt.user_screen_name,
        authorAvatar: safeHttpUrl(data.qrt.user_profile_image_url),
        text: data.qrt.text || '',
        postedAt: toIsoDate(data.qrt.date_epoch ?? data.qrt.date),
      };
    }

    return {
      notFound: false,
      tweet: {
        tweetId,
        authorName: data.user_name || data.user_screen_name,
        authorHandle: data.user_screen_name,
        authorAvatar: safeHttpUrl(data.user_profile_image_url),
        authorVerified: false,
        text: (data.text || '').trim(),
        media,
        quoted,
        parent: null,
        replyingToHandle: data.replyingTo ? String(data.replyingTo).replace(/^@/, '') : null,
        communityNote: data.communityNote?.text?.trim() || null,
        linkCard: null,
        postedAt: toIsoDate(data.date_epoch ?? data.date),
        replyCount: safeInt(data.replies),
        repostCount: safeInt(data.retweets),
        quoteCount: 0,
        likeCount: safeInt(data.likes),
        bookmarkCount: 0,
        viewCount: 0,
        source: 'fxtwitter',
      },
    };
  } catch {
    return { tweet: null, notFound: false };
  }
}

interface SyndicationMediaDetail {
  type?: string;
  media_url_https?: string;
  ext_alt_text?: string;
  original_info?: { width?: number; height?: number };
  video_info?: {
    variants?: Array<{
      bitrate?: number;
      content_type?: string;
      url?: string;
    }>;
  };
}

interface SyndicationTweet {
  id_str?: string;
  text?: string;
  created_at?: string;
  conversation_count?: number;
  retweet_count?: number;
  favorite_count?: number;
  in_reply_to_screen_name?: string;
  user?: {
    name?: string;
    screen_name?: string;
    profile_image_url_https?: string;
    verified?: boolean;
    is_blue_verified?: boolean;
  };
  mediaDetails?: SyndicationMediaDetail[];
  quoted_tweet?: SyndicationTweet;
  parent?: SyndicationTweet;
}

async function fetchFromSyndication(tweetId: string): Promise<{ tweet: FetchedTweet | null; notFound: boolean }> {
  try {
    const token = syndicationToken(tweetId);
    const { status, data } = await fetchJsonWithLimit<SyndicationTweet>(
      `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(tweetId)}&lang=en&token=${encodeURIComponent(token)}`,
      {}
    );

    if (status === 404) {
      return { tweet: null, notFound: true };
    }

    if (!data || !data.user?.screen_name) {
      return { tweet: null, notFound: false };
    }

    const media: MediaItem[] = (data.mediaDetails ?? [])
      .slice(0, 4)
      .map((m): MediaItem | null => {
        if (!m.media_url_https) return null;
        const type: MediaItem['type'] =
          m.type === 'animated_gif' ? 'gif' : m.type === 'video' ? 'video' : 'photo';

        let playableUrl = m.media_url_https;
        if (type === 'video' || type === 'gif') {
          const mp4Variants = (m.video_info?.variants ?? [])
            .filter((v) => v.content_type === 'video/mp4' && Boolean(v.url))
            .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
          if (mp4Variants[0]?.url) {
            playableUrl = mp4Variants[0].url;
          }
        }

        return {
          type,
          url: playableUrl,
          thumbnailUrl: m.media_url_https,
          alt: m.ext_alt_text || undefined,
          width: m.original_info?.width,
          height: m.original_info?.height,
        };
      })
      .filter((item): item is MediaItem => item !== null);

    let quoted: QuotedTweet | null = null;
    if (data.quoted_tweet?.id_str && data.quoted_tweet.user?.screen_name) {
      quoted = {
        tweetId: data.quoted_tweet.id_str,
        authorName: data.quoted_tweet.user.name || data.quoted_tweet.user.screen_name,
        authorHandle: data.quoted_tweet.user.screen_name,
        authorAvatar: data.quoted_tweet.user.profile_image_url_https || null,
        text: data.quoted_tweet.text || '',
        postedAt: toIsoDate(data.quoted_tweet.created_at),
      };
    }

    let parent: ParentTweet | null = null;
    if (data.parent?.id_str && data.parent.user?.screen_name) {
      parent = {
        tweetId: data.parent.id_str,
        authorName: data.parent.user.name || data.parent.user.screen_name,
        authorHandle: data.parent.user.screen_name,
        authorAvatar: data.parent.user.profile_image_url_https || null,
        authorVerified: Boolean(data.parent.user.verified || data.parent.user.is_blue_verified),
        text: data.parent.text || '',
        postedAt: toIsoDate(data.parent.created_at),
      };
    }

    return {
      notFound: false,
      tweet: {
        tweetId,
        authorName: data.user.name || data.user.screen_name,
        authorHandle: data.user.screen_name,
        authorAvatar: data.user.profile_image_url_https || null,
        authorVerified: Boolean(data.user.verified || data.user.is_blue_verified),
        text: (data.text || '').trim(),
        media,
        quoted,
        parent,
        replyingToHandle: data.in_reply_to_screen_name || parent?.authorHandle || null,
        communityNote: null,
        linkCard: null,
        postedAt: toIsoDate(data.created_at),
        replyCount: safeInt(data.conversation_count),
        repostCount: safeInt(data.retweet_count),
        quoteCount: 0,
        likeCount: safeInt(data.favorite_count),
        bookmarkCount: 0,
        viewCount: 0,
        source: 'syndication',
      },
    };
  } catch {
    return { tweet: null, notFound: false };
  }
}

interface OEmbedResponse {
  author_name?: string;
  author_url?: string;
  html?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ');
}

async function fetchFromOEmbed(tweetId: string): Promise<{ tweet: FetchedTweet | null; notFound: boolean }> {
  try {
    const target = `https://x.com/i/status/${tweetId}`;
    const { status, data } = await fetchJsonWithLimit<OEmbedResponse>(
      `https://publish.twitter.com/oembed?url=${encodeURIComponent(target)}&omit_script=true`,
      {}
    );

    if (status === 404 || status === 403) {
      return { tweet: null, notFound: true };
    }

    if (!data?.author_name || !data.html) {
      return { tweet: null, notFound: false };
    }

    const handleMatch = data.author_url?.match(/(?:twitter\.com|x\.com)\/([^/?#]+)/i);
    const authorHandle = handleMatch?.[1] || 'unknown';
    const pMatch = data.html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const rawText = pMatch ? pMatch[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '') : '';
    const text = decodeHtmlEntities(rawText).trim();

    return {
      notFound: false,
      tweet: {
        tweetId,
        authorName: data.author_name,
        authorHandle,
        authorAvatar: null,
        authorVerified: false,
        text: text || '(Embedded post)',
        media: [],
        quoted: null,
        parent: null,
        replyingToHandle: null,
        communityNote: null,
        linkCard: null,
        postedAt: null,
        replyCount: 0,
        repostCount: 0,
        quoteCount: 0,
        likeCount: 0,
        bookmarkCount: 0,
        viewCount: 0,
        source: 'oembed',
      },
    };
  } catch {
    return { tweet: null, notFound: false };
  }
}

export async function fetchTweetMetadata(tweetId: string): Promise<FetchedTweet> {
  const fx = await fetchFromFxTwitter(tweetId, true);
  if (fx.tweet) return fx.tweet;

  const vx = await fetchFromVxTwitter(tweetId);
  if (vx.tweet) return vx.tweet;

  const syn = await fetchFromSyndication(tweetId);
  if (syn.tweet) return syn.tweet;

  const oembed = await fetchFromOEmbed(tweetId);
  if (oembed.tweet) return oembed.tweet;

  if (fx.notFound || vx.notFound || syn.notFound || oembed.notFound) {
    throw new TweetFetchError(
      'NOT_FOUND',
      'That post could not be found. It may be deleted, suspended, or from a protected account.'
    );
  }

  throw new TweetFetchError(
    'UPSTREAM_ERROR',
    'Could not fetch that post preview right now. Try again in a moment.'
  );
}
