import type { InteractionItemDTO, InteractionKind, MediaItem } from './types';

interface TwitterApiIoAuthor {
  name?: string;
  userName?: string;
  screen_name?: string;
  profilePicture?: string;
  avatar?: string;
  isBlueVerified?: boolean;
  isVerified?: boolean;
}

interface TwitterApiIoMedia {
  type?: string;
  media_url_https?: string;
  url?: string;
  ext_alt_text?: string;
  video_info?: {
    variants?: Array<{
      bitrate?: number;
      content_type?: string;
      url?: string;
    }>;
  };
}

interface TwitterApiIoTweet {
  id?: string;
  text?: string;
  createdAt?: string;
  replyCount?: number;
  retweetCount?: number;
  likeCount?: number;
  viewCount?: number;
  author?: TwitterApiIoAuthor;
  extendedEntities?: {
    media?: TwitterApiIoMedia[];
  };
}

interface TwitterApiIoResponse {
  status?: string;
  msg?: string;
  tweets?: TwitterApiIoTweet[];
  quotes?: TwitterApiIoTweet[];
  replies?: TwitterApiIoTweet[];
}

function safeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function toIsoDate(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function parseMedia(raw: TwitterApiIoMedia[] | undefined): MediaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 4)
    .map((m): MediaItem | null => {
      const thumb = m.media_url_https || m.url;
      if (!thumb) return null;
      const type: MediaItem['type'] =
        m.type === 'animated_gif' ? 'gif' : m.type === 'video' ? 'video' : 'photo';

      let playableUrl = thumb;
      if (type === 'video' || type === 'gif') {
        const mp4 = (m.video_info?.variants ?? [])
          .filter((v) => v.content_type === 'video/mp4' && Boolean(v.url))
          .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
        if (mp4[0]?.url) playableUrl = mp4[0].url;
      }

      return {
        type,
        url: playableUrl,
        thumbnailUrl: thumb,
        alt: m.ext_alt_text || undefined,
      };
    })
    .filter((item): item is MediaItem => item !== null);
}

/**
 * Fetches a single snapshot page (up to 20 items) of top/relevant replies or quotes
 * from twitterapi.io and returns them sorted by popularity (likeCount desc).
 */
export async function fetchTopInteractionsSnapshot(
  parentTweetId: string,
  kind: InteractionKind,
  apiKey: string,
  maxItems = 20
): Promise<InteractionItemDTO[]> {
  const endpoint =
    kind === 'reply'
      ? `https://api.twitterapi.io/twitter/tweet/replies/v2?tweetId=${encodeURIComponent(parentTweetId)}&queryType=Relevance`
      : `https://api.twitterapi.io/twitter/tweet/quotes?tweetId=${encodeURIComponent(parentTweetId)}`;

  const res = await fetch(endpoint, {
    headers: {
      Accept: 'application/json',
      'X-API-Key': apiKey,
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Upstream provider returned HTTP ${res.status}`);
  }

  const contentLength = Number(res.headers.get('content-length') ?? '0');
  if (contentLength > 2_000_000) {
    throw new Error('Upstream response exceeded size limit');
  }

  const payload = (await res.json()) as TwitterApiIoResponse;
  if (payload.status && payload.status !== 'success') {
    throw new Error(payload.msg || 'Upstream provider returned an error');
  }

  const list = payload.tweets ?? payload.quotes ?? payload.replies ?? [];
  const seen = new Set<string>();
  const normalized: InteractionItemDTO[] = [];

  for (const item of list) {
    const id = item.id ? String(item.id) : '';
    const handle = item.author?.userName || item.author?.screen_name || '';
    if (!id || !handle || id === parentTweetId || seen.has(id)) continue;
    seen.add(id);

    normalized.push({
      id: `${kind}:${parentTweetId}:${id}`,
      parentTweetId,
      kind,
      tweetId: id,
      authorName: item.author?.name || handle,
      authorHandle: handle,
      authorAvatar: item.author?.profilePicture || item.author?.avatar || null,
      authorVerified: Boolean(item.author?.isBlueVerified || item.author?.isVerified),
      text: (item.text || '').trim(),
      media: parseMedia(item.extendedEntities?.media),
      postedAt: toIsoDate(item.createdAt),
      replyCount: safeInt(item.replyCount),
      repostCount: safeInt(item.retweetCount),
      likeCount: safeInt(item.likeCount),
      viewCount: safeInt(item.viewCount),
    });
  }

  normalized.sort((a, b) => b.likeCount - a.likeCount || b.repostCount - a.repostCount);
  return normalized.slice(0, maxItems);
}
