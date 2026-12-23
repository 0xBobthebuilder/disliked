import { Hono } from 'hono';
import {
  clearAdminSessionCookie,
  createAdminSessionToken,
  setAdminSessionCookie,
  verifyAdminPassword,
  verifyAdminSessionCookie,
} from './adminAuth';
import { fetchLiveExploreData, type ExplorePayload } from './exploreFetcher';
import { fetchTopInteractionsSnapshot } from './interactionsFetcher';
import { extractTweetId, fetchTweetMetadata, TweetFetchError } from './tweetFetcher';
import type {
  CachedInteractionRow,
  InteractionItemDTO,
  InteractionKind,
  LinkCard,
  MediaItem,
  ParentTweet,
  PostDTO,
  PostRow,
  QuotedTweet,
} from './types';
import {
  checkRateLimit,
  cleanupOldRateLimits,
  getClientIp,
  getUtcDayBucket,
  isValidDayBucket,
  resolveVoterIdentity,
  verifyTurnstileToken,
} from './voter';

interface AppEnv {
  Bindings: Env & {
    VOTER_SALT?: string;
    TURNSTILE_SECRET_KEY?: string;
    TWITTERAPI_IO_KEY?: string;
    ADMIN_TOKEN?: string;
  };
}

const app = new Hono<AppEnv>();

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data:",
  "media-src 'self' https:",
  "frame-src https://challenges.cloudflare.com",
  "connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

// Security headers + cache control + workers.dev noindex
app.use('*', async (c, next) => {
  await next();

  const url = new URL(c.req.url);
  const path = url.pathname;
  const headers = new Headers(c.res.headers);
  const contentType = headers.get('content-type') || '';

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

  if (url.protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (contentType.includes('text/html')) {
    headers.set('Content-Security-Policy', CSP_HEADER);
  }

  if (path === '/api/media/video') {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (path.startsWith('/api/') || path === '/admin' || path.startsWith('/admin/')) {
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (url.hostname.endsWith('.workers.dev')) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
});

// Strict same-origin CSRF check on all state-changing API routes
app.use('/api/*', async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const fetchSite = (c.req.header('sec-fetch-site') || '').toLowerCase();
    if (fetchSite === 'cross-site') {
      return c.json({ error: 'Cross-site requests are not allowed.' }, 403);
    }

    const origin = c.req.header('origin');
    if (origin) {
      const expectedOrigin = new URL(c.req.url).origin;
      if (origin !== expectedOrigin) {
        return c.json({ error: 'Cross-origin requests are not allowed.' }, 403);
      }
    }
  }

  await next();
});

function getSalt(env: AppEnv['Bindings']): string {
  return env.VOTER_SALT || 'disliked-local-dev-salt';
}

function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToDTO(row: PostRow, rank: number): PostDTO {
  return {
    tweetId: row.tweet_id,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    authorAvatar: row.author_avatar,
    authorVerified: Boolean(row.author_verified),
    text: row.text,
    media: parseJsonSafe<MediaItem[]>(row.media_json, []),
    quoted: parseJsonSafe<QuotedTweet | null>(row.quoted_json, null),
    parent: parseJsonSafe<ParentTweet | null>(row.parent_json, null),
    replyingToHandle: row.replying_to_handle || null,
    communityNote: row.community_note || null,
    linkCard: parseJsonSafe<LinkCard | null>(row.link_card_json, null),
    postedAt: row.posted_at,
    replyCount: row.reply_count,
    repostCount: row.repost_count,
    quoteCount: row.quote_count ?? 0,
    likeCount: row.like_count,
    bookmarkCount: row.bookmark_count ?? 0,
    viewCount: row.view_count,
    totalDislikes: row.total_dislikes,
    dayDislikes: row.day_dislikes ?? row.total_dislikes,
    hasDisliked: Boolean(row.has_disliked),
    source: row.source,
    isDeleted: Boolean(row.is_deleted),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    rank,
  };
}

function interactionRowToDTO(row: CachedInteractionRow): InteractionItemDTO {
  return {
    id: row.id,
    parentTweetId: row.parent_tweet_id,
    kind: row.kind,
    tweetId: row.item_tweet_id,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    authorAvatar: row.author_avatar,
    authorVerified: Boolean(row.author_verified),
    text: row.text,
    media: parseJsonSafe<MediaItem[]>(row.media_json, []),
    postedAt: row.posted_at,
    replyCount: row.reply_count,
    repostCount: row.repost_count,
    likeCount: row.like_count,
    viewCount: row.view_count,
  };
}

async function consumeDailyInteractionBudget(
  db: D1Database,
  dayBucket: string,
  maxDaily: number
): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO api_daily_budget (day_bucket, fetch_calls)
       VALUES (?, 1)
       ON CONFLICT(day_bucket)
       DO UPDATE SET fetch_calls = fetch_calls + 1
       WHERE fetch_calls < ?
       RETURNING fetch_calls`
    )
    .bind(dayBucket, maxDaily)
    .first<{ fetch_calls: number }>();

  return Boolean(row && row.fetch_calls <= maxDaily);
}

async function saveInteractionSnapshot(
  db: D1Database,
  tweetId: string,
  kind: InteractionKind,
  items: InteractionItemDTO[],
  fetchedAt: string
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db
      .prepare(`DELETE FROM cached_interactions WHERE parent_tweet_id = ? AND kind = ?`)
      .bind(tweetId, kind),
    db
      .prepare(
        `INSERT INTO interaction_fetches (parent_tweet_id, kind, fetched_at, item_count)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(parent_tweet_id, kind)
         DO UPDATE SET fetched_at = excluded.fetched_at, item_count = excluded.item_count`
      )
      .bind(tweetId, kind, fetchedAt, items.length),
  ];

  for (const item of items) {
    statements.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO cached_interactions (
            id, parent_tweet_id, kind, item_tweet_id,
            author_name, author_handle, author_avatar, author_verified,
            text, media_json, posted_at,
            reply_count, repost_count, like_count, view_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          item.id,
          tweetId,
          kind,
          item.tweetId,
          item.authorName,
          item.authorHandle,
          item.authorAvatar,
          item.authorVerified ? 1 : 0,
          item.text,
          JSON.stringify(item.media),
          item.postedAt,
          item.replyCount,
          item.repostCount,
          item.likeCount,
          item.viewCount
        )
    );
  }

  await db.batch(statements);
}

app.get('/api/health', (c) => {
  return c.json({ ok: true, utcDate: getUtcDayBucket() });
});

app.get('/api/media/video', async (c) => {
  const rawUrl = (c.req.query('url') || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return c.json({ error: 'Invalid video URL.' }, 400);
  }

  // Strictly pin proxy to X's public MP4 video CDN only (prevents SSRF)
  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname !== 'video.twimg.com' ||
    !/\.mp4$/i.test(parsed.pathname)
  ) {
    return c.json({ error: 'Unsupported video host.' }, 400);
  }

  const upstreamHeaders = new Headers({
    'User-Agent': 'Mozilla/5.0 (compatible; DislikedBot/1.0; +https://disliked.lol)',
  });
  const range = c.req.header('range');
  if (range && /^bytes=\d*-\d*$/.test(range.trim())) {
    upstreamHeaders.set('Range', range.trim());
  }

  let upstream: Response;
  try {
    upstream = await fetch(parsed.toString(), {
      headers: upstreamHeaders,
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return c.json({ error: 'Video temporarily unavailable.' }, 502);
  }

  if (!upstream.ok && upstream.status !== 206) {
    return c.json({ error: 'Video unavailable.' }, upstream.status === 404 ? 404 : 502);
  }

  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  if (!ct.startsWith('video/')) {
    return c.json({ error: 'Invalid upstream media type.' }, 502);
  }

  const outHeaders = new Headers();
  outHeaders.set('Content-Type', ct);
  outHeaders.set('Cache-Control', 'public, max-age=3600');
  outHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

  const contentLength = upstream.headers.get('content-length');
  if (contentLength) outHeaders.set('Content-Length', contentLength);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) outHeaders.set('Content-Range', contentRange);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
});

app.get('/api/config', (c) => {
  return c.json({
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || '',
    utcDate: getUtcDayBucket(),
  });
});

app.get('/api/explore', async (c) => {
  const CACHE_KEY = 'explore:us:v1';
  const TTL_MS = 20 * 60 * 1000;

  const cached = await c.env.DB.prepare(
    `SELECT payload_json, fetched_at FROM explore_cache WHERE cache_key = ?`
  )
    .bind(CACHE_KEY)
    .first<{ payload_json: string; fetched_at: string }>();

  let explore: ExplorePayload | null = null;
  if (cached) {
    const ageMs = Date.now() - new Date(cached.fetched_at).getTime();
    if (Number.isFinite(ageMs) && ageMs < TTL_MS) {
      explore = parseJsonSafe<ExplorePayload | null>(cached.payload_json, null);
    }
  }

  if (!explore) {
    try {
      explore = await fetchLiveExploreData();
      await c.env.DB.prepare(
        `INSERT INTO explore_cache (cache_key, payload_json, fetched_at)
         VALUES (?, ?, ?)
         ON CONFLICT(cache_key)
         DO UPDATE SET payload_json = excluded.payload_json, fetched_at = excluded.fetched_at`
      )
        .bind(CACHE_KEY, JSON.stringify(explore), explore.fetchedAt)
        .run();
    } catch {
      explore = cached
        ? parseJsonSafe<ExplorePayload | null>(cached.payload_json, null)
        : null;
    }
  }

  // Blend in today's top disliked accounts on Disliked at the top of What's Happening
  const today = getUtcDayBucket();
  const localTop = await c.env.DB.prepare(
    `SELECT p.author_handle, p.author_name, SUM(d.dislike_count) AS dislikes
     FROM daily_tallies d
     JOIN posts p ON p.tweet_id = d.tweet_id
     WHERE d.day_bucket = ? AND d.dislike_count > 0
     GROUP BY p.author_handle
     ORDER BY dislikes DESC
     LIMIT 2`
  )
    .bind(today)
    .all<{ author_handle: string; author_name: string; dislikes: number }>();

  const localTrends = (localTop.results ?? []).map((a) => ({
    id: `local-${a.author_handle}`,
    category: 'Disliked · Trending',
    title: `@${a.author_handle}`,
    subtitle: `${a.dislikes.toLocaleString()} ${a.dislikes === 1 ? 'dislike' : 'dislikes'} today`,
    query: a.author_handle,
    isLocal: true,
  }));

  const remoteTrends = explore?.trends ?? [];
  const mergedTrends = [...localTrends, ...remoteTrends].slice(0, 8);

  return c.json({
    news: explore?.news ?? [],
    trends: mergedTrends,
    fetchedAt: explore?.fetchedAt ?? new Date().toISOString(),
  });
});

app.get('/api/stats', async (c) => {
  const dateParam = c.req.query('date');
  const day = dateParam && isValidDayBucket(dateParam) ? dateParam : getUtcDayBucket();

  const [todayStats, globalStats, topAuthors, dates] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS posts_today, COALESCE(SUM(dislike_count), 0) AS dislikes_today
       FROM daily_tallies
       WHERE day_bucket = ? AND dislike_count > 0`
    )
      .bind(day)
      .first<{ posts_today: number; dislikes_today: number }>(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total_posts, COALESCE(SUM(total_dislikes), 0) AS total_dislikes
       FROM posts`
    ).first<{ total_posts: number; total_dislikes: number }>(),
    c.env.DB.prepare(
      `SELECT p.author_handle, p.author_name, p.author_avatar,
              COUNT(DISTINCT d.tweet_id) AS post_count,
              SUM(d.dislike_count) AS dislike_sum
       FROM daily_tallies d
       JOIN posts p ON p.tweet_id = d.tweet_id
       WHERE d.day_bucket = ? AND d.dislike_count > 0
       GROUP BY p.author_handle
       ORDER BY dislike_sum DESC, post_count DESC
       LIMIT 5`
    )
      .bind(day)
      .all<{
        author_handle: string;
        author_name: string;
        author_avatar: string | null;
        post_count: number;
        dislike_sum: number;
      }>(),
    c.env.DB.prepare(
      `SELECT day_bucket, SUM(dislike_count) AS dislikes
       FROM daily_tallies
       WHERE dislike_count > 0
       GROUP BY day_bucket
       ORDER BY day_bucket DESC
       LIMIT 7`
    ).all<{ day_bucket: string; dislikes: number }>(),
  ]);

  return c.json({
    day,
    todayUtc: getUtcDayBucket(),
    postsToday: todayStats?.posts_today ?? 0,
    dislikesToday: todayStats?.dislikes_today ?? 0,
    totalPosts: globalStats?.total_posts ?? 0,
    totalDislikes: globalStats?.total_dislikes ?? 0,
    topAuthorsToday: (topAuthors.results ?? []).map((a) => ({
      handle: a.author_handle,
      name: a.author_name,
      avatar: a.author_avatar,
      postCount: a.post_count,
      dislikes: a.dislike_sum,
    })),
    availableDates: (dates.results ?? []).map((d) => ({
      date: d.day_bucket,
      dislikes: d.dislikes,
    })),
  });
});

app.get('/api/posts', async (c) => {
  const tab = c.req.query('tab') || 'daily';
  const dateParam = c.req.query('date');
  const day = dateParam && isValidDayBucket(dateParam) ? dateParam : getUtcDayBucket();
  const rawSearch = (c.req.query('q') || '').trim().slice(0, 200);
  const searchTweetId = extractTweetId(rawSearch);
  const search = rawSearch.replace(/^@/, '').toLowerCase();
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 30) || 30, 1), 50);
  const offset = Math.max(Number(c.req.query('offset') || 0) || 0, 0);

  const { voterHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const likeSearch = search && !searchTweetId ? `%${escapeLikePattern(search)}%` : null;
  const fetchLimit = limit + 1;

  const searchClause = searchTweetId
    ? 'AND p.tweet_id = ?'
    : likeSearch
      ? "AND (LOWER(p.text) LIKE ? ESCAPE '\\' OR LOWER(p.author_handle) LIKE ? ESCAPE '\\' OR LOWER(p.author_name) LIKE ? ESCAPE '\\')"
      : '';
  const searchParams = searchTweetId
    ? [searchTweetId]
    : likeSearch
      ? [likeSearch, likeSearch, likeSearch]
      : [];

  let rows: PostRow[] = [];

  if (tab === 'daily') {
    const sql = `
      SELECT p.*,
             d.dislike_count AS day_dislikes,
             CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
      FROM daily_tallies d
      JOIN posts p ON p.tweet_id = d.tweet_id
      LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
      WHERE d.day_bucket = ? AND d.dislike_count > 0
        ${searchClause}
      ORDER BY d.dislike_count DESC, p.total_dislikes DESC, p.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const res = await c.env.DB.prepare(sql)
      .bind(voterHash, day, ...searchParams, fetchLimit, offset)
      .all<PostRow>();
    rows = res.results ?? [];
  } else if (tab === 'all') {
    const sql = `
      SELECT p.*,
             COALESCE(d.dislike_count, 0) AS day_dislikes,
             CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
      FROM posts p
      LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
      LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
      WHERE 1 = 1
        ${searchClause}
      ORDER BY p.total_dislikes DESC, p.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const res = await c.env.DB.prepare(sql)
      .bind(day, voterHash, ...searchParams, fetchLimit, offset)
      .all<PostRow>();
    rows = res.results ?? [];
  } else {
    const sql = `
      SELECT p.*,
             COALESCE(d.dislike_count, 0) AS day_dislikes,
             CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
      FROM posts p
      LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
      LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
      WHERE 1 = 1
        ${searchClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const res = await c.env.DB.prepare(sql)
      .bind(day, voterHash, ...searchParams, fetchLimit, offset)
      .all<PostRow>();
    rows = res.results ?? [];
  }

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const isRankedList = (tab === 'daily' || tab === 'all') && !rawSearch;

  return c.json({
    tab,
    day,
    hasMore,
    nextOffset: offset + pageRows.length,
    posts: pageRows.map((row, index) => rowToDTO(row, isRankedList ? offset + index + 1 : 0)),
  });
});

app.get('/api/posts/lookup', async (c) => {
  const tweetId = extractTweetId(c.req.query('q') || c.req.query('id') || '');
  if (!tweetId) {
    return c.json({ found: false, post: null });
  }

  const { voterHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const today = getUtcDayBucket();

  const postRow = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, voterHash, tweetId)
    .first<PostRow>();

  if (!postRow) {
    return c.json({ found: false, post: null });
  }

  return c.json({ found: true, post: rowToDTO(postRow, 0) });
});

app.get('/api/posts/:id', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const { voterHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const today = getUtcDayBucket();

  const postRow = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, voterHash, tweetId)
    .first<PostRow>();

  if (!postRow) {
    return c.json({ error: 'Post not found.' }, 404);
  }

  return c.json({ post: rowToDTO(postRow, 0) });
});

app.get('/api/posts/:id/discover', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const limit = Math.min(Math.max(Number(c.req.query('limit') || 10) || 10, 1), 20);
  const { voterHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const today = getUtcDayBucket();

  const res = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
     WHERE p.tweet_id != ?
     ORDER BY COALESCE(d.dislike_count, 0) DESC, p.total_dislikes DESC, p.created_at DESC
     LIMIT ?`
  )
    .bind(today, voterHash, tweetId, limit)
    .all<PostRow>();

  const rows = res.results ?? [];

  return c.json({
    posts: rows.map((row) => rowToDTO(row, 0)),
  });
});

app.get('/api/posts/:id/interactions', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const kindParam = c.req.query('kind');
  const kind: InteractionKind = kindParam === 'quote' ? 'quote' : 'reply';
  const apiKey = (c.env.TWITTERAPI_IO_KEY || '').trim();
  const configured = Boolean(apiKey);

  const postExists = await c.env.DB.prepare(`SELECT tweet_id FROM posts WHERE tweet_id = ?`)
    .bind(tweetId)
    .first<{ tweet_id: string }>();

  if (!postExists) {
    return c.json({ error: 'Post not found.' }, 404);
  }

  const fetchRecord = await c.env.DB.prepare(
    `SELECT fetched_at, item_count FROM interaction_fetches WHERE parent_tweet_id = ? AND kind = ?`
  )
    .bind(tweetId, kind)
    .first<{ fetched_at: string; item_count: number }>();

  if (fetchRecord) {
    const cached = await c.env.DB.prepare(
      `SELECT * FROM cached_interactions
       WHERE parent_tweet_id = ? AND kind = ?
       ORDER BY like_count DESC, repost_count DESC, posted_at DESC
       LIMIT 20`
    )
      .bind(tweetId, kind)
      .all<CachedInteractionRow>();

    return c.json({
      kind,
      configured,
      fetched: true,
      fetchedAt: fetchRecord.fetched_at,
      budgetLimited: false,
      items: (cached.results ?? []).map(interactionRowToDTO),
    });
  }

  if (!configured) {
    return c.json({
      kind,
      configured: false,
      fetched: false,
      fetchedAt: null,
      budgetLimited: false,
      items: [],
    });
  }

  const maxDaily = Math.max(Number(c.env.MAX_DAILY_INTERACTION_FETCHES || 150) || 150, 1);
  const withinBudget = await consumeDailyInteractionBudget(c.env.DB, getUtcDayBucket(), maxDaily);
  if (!withinBudget) {
    return c.json({
      kind,
      configured: true,
      fetched: false,
      fetchedAt: null,
      budgetLimited: true,
      items: [],
    });
  }

  try {
    const items = await fetchTopInteractionsSnapshot(tweetId, kind, apiKey, 20);
    const fetchedAt = new Date().toISOString();
    await saveInteractionSnapshot(c.env.DB, tweetId, kind, items, fetchedAt);

    return c.json({
      kind,
      configured: true,
      fetched: true,
      fetchedAt,
      budgetLimited: false,
      items,
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'interaction_snapshot_failed',
        tweetId,
        kind,
        message: err instanceof Error ? err.message : 'Unknown error',
      })
    );
    return c.json({
      kind,
      configured: true,
      fetched: false,
      fetchedAt: null,
      budgetLimited: false,
      error: 'Could not load snapshot right now.',
      items: [],
    });
  }
});

app.post('/api/posts/:id/interactions/refresh', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const kindParam = c.req.query('kind');
  const kind: InteractionKind = kindParam === 'quote' ? 'quote' : 'reply';
  const apiKey = (c.env.TWITTERAPI_IO_KEY || '').trim();

  if (!apiKey) {
    return c.json({ error: 'Snapshots API key is not configured.' }, 503);
  }

  const { ipHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const allowed = await checkRateLimit(c.env.DB, ipHash, 'interaction_refresh', 6);
  if (!allowed) {
    return c.json({ error: 'Refresh rate limit reached. Try again later.' }, 429);
  }

  const fetchRecord = await c.env.DB.prepare(
    `SELECT fetched_at FROM interaction_fetches WHERE parent_tweet_id = ? AND kind = ?`
  )
    .bind(tweetId, kind)
    .first<{ fetched_at: string }>();

  if (fetchRecord) {
    const elapsedMs = Date.now() - new Date(fetchRecord.fetched_at).getTime();
    if (Number.isFinite(elapsedMs) && elapsedMs < 12 * 60 * 60 * 1000) {
      return c.json({ error: 'Snapshot refreshes are limited to once every 12 hours per post.' }, 429);
    }
  }

  const maxDaily = Math.max(Number(c.env.MAX_DAILY_INTERACTION_FETCHES || 150) || 150, 1);
  const withinBudget = await consumeDailyInteractionBudget(c.env.DB, getUtcDayBucket(), maxDaily);
  if (!withinBudget) {
    return c.json({ error: 'Daily snapshot budget reached. Try again tomorrow.' }, 429);
  }

  try {
    const items = await fetchTopInteractionsSnapshot(tweetId, kind, apiKey, 20);
    const fetchedAt = new Date().toISOString();
    await saveInteractionSnapshot(c.env.DB, tweetId, kind, items, fetchedAt);

    return c.json({
      kind,
      configured: true,
      fetched: true,
      fetchedAt,
      budgetLimited: false,
      items,
    });
  } catch {
    return c.json({ error: 'Could not refresh snapshot right now.' }, 502);
  }
});

app.post('/api/posts', async (c) => {
  let body: { url?: string; turnstileToken?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const tweetId = extractTweetId(body.url || '');
  if (!tweetId) {
    return c.json(
      { error: 'Enter a valid X/Twitter post URL (e.g. https://x.com/user/status/1234567890).' },
      400
    );
  }

  const { voterHash, ipHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const allowed = await checkRateLimit(c.env.DB, ipHash, 'submit', 15);
  if (!allowed) {
    return c.json({ error: 'Too many submissions in a minute. Wait a moment and try again.' }, 429);
  }

  const turnstile = await verifyTurnstileToken({
    token: body.turnstileToken,
    secretKey: c.env.TURNSTILE_SECRET_KEY,
    clientIp: getClientIp(c),
    expectedAction: 'add_post',
    allowedHostnamesCsv: c.env.TURNSTILE_HOSTNAMES,
  });
  if (!turnstile.ok) {
    return c.json({ error: turnstile.error || 'Verification failed.' }, 403);
  }

  const today = getUtcDayBucket();

  const existing = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, voterHash, tweetId)
    .first<PostRow>();

  if (existing) {
    if (!existing.has_disliked) {
      await c.env.DB.batch([
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO votes (tweet_id, voter_hash, day_bucket) VALUES (?, ?, ?)`
        ).bind(tweetId, voterHash, today),
        c.env.DB.prepare(
          `INSERT INTO daily_tallies (tweet_id, day_bucket, dislike_count)
           VALUES (?, ?, (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?))
           ON CONFLICT(tweet_id, day_bucket)
           DO UPDATE SET dislike_count = (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?)`
        ).bind(tweetId, today, tweetId, today, tweetId, today),
        c.env.DB.prepare(
          `UPDATE posts
           SET total_dislikes = (SELECT COUNT(*) FROM votes WHERE tweet_id = ?)
           WHERE tweet_id = ?`
        ).bind(tweetId, tweetId),
      ]);
    }

    const refreshedExisting = await c.env.DB.prepare(
      `SELECT p.*,
              COALESCE(d.dislike_count, 0) AS day_dislikes,
              CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
       FROM posts p
       LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
       LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
       WHERE p.tweet_id = ?`
    )
      .bind(today, voterHash, tweetId)
      .first<PostRow>();

    return c.json({
      alreadyExisted: true,
      post: rowToDTO(refreshedExisting || existing, 0),
    });
  }

  let fetched;
  try {
    fetched = await fetchTweetMetadata(tweetId);
  } catch (err) {
    if (err instanceof TweetFetchError) {
      return c.json({ error: err.message }, err.code === 'NOT_FOUND' ? 404 : 502);
    }
    return c.json({ error: 'Unable to fetch that post right now.' }, 502);
  }

  const now = new Date().toISOString();
  const mediaJson = JSON.stringify(fetched.media);
  const quotedJson = fetched.quoted ? JSON.stringify(fetched.quoted) : null;
  const parentJson = fetched.parent ? JSON.stringify(fetched.parent) : null;
  const linkCardJson = fetched.linkCard ? JSON.stringify(fetched.linkCard) : null;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO posts (
        tweet_id, author_name, author_handle, author_avatar, author_verified,
        text, media_json, quoted_json, parent_json, replying_to_handle,
        community_note, link_card_json, posted_at,
        reply_count, repost_count, quote_count, like_count, bookmark_count, view_count,
        total_dislikes, source, is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)`
    ).bind(
      fetched.tweetId,
      fetched.authorName,
      fetched.authorHandle,
      fetched.authorAvatar,
      fetched.authorVerified ? 1 : 0,
      fetched.text,
      mediaJson,
      quotedJson,
      parentJson,
      fetched.replyingToHandle,
      fetched.communityNote,
      linkCardJson,
      fetched.postedAt,
      fetched.replyCount,
      fetched.repostCount,
      fetched.quoteCount,
      fetched.likeCount,
      fetched.bookmarkCount,
      fetched.viewCount,
      fetched.source,
      now,
      now
    ),
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO votes (tweet_id, voter_hash, day_bucket) VALUES (?, ?, ?)`
    ).bind(fetched.tweetId, voterHash, today),
    c.env.DB.prepare(
      `INSERT INTO daily_tallies (tweet_id, day_bucket, dislike_count)
       VALUES (?, ?, (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?))
       ON CONFLICT(tweet_id, day_bucket)
       DO UPDATE SET dislike_count = (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?)`
    ).bind(fetched.tweetId, today, fetched.tweetId, today, fetched.tweetId, today),
    c.env.DB.prepare(
      `UPDATE posts
       SET total_dislikes = (SELECT COUNT(*) FROM votes WHERE tweet_id = ?)
       WHERE tweet_id = ?`
    ).bind(fetched.tweetId, fetched.tweetId),
  ]);

  c.executionCtx.waitUntil(cleanupOldRateLimits(c.env.DB));

  const created = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            1 AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, fetched.tweetId)
    .first<PostRow>();

  if (!created) {
    return c.json({ error: 'Failed to save post.' }, 500);
  }

  return c.json(
    {
      alreadyExisted: false,
      post: rowToDTO(created, 1),
    },
    201
  );
});

app.post('/api/posts/:id/dislike', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const { voterHash, ipHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const allowed = await checkRateLimit(c.env.DB, ipHash, 'vote', 45);
  if (!allowed) {
    return c.json({ error: 'Slow down — too many votes in a minute.' }, 429);
  }

  const post = await c.env.DB.prepare(`SELECT tweet_id, total_dislikes FROM posts WHERE tweet_id = ?`)
    .bind(tweetId)
    .first<{ tweet_id: string; total_dislikes: number }>();

  if (!post) {
    return c.json({ error: 'Post not found.' }, 404);
  }

  const today = getUtcDayBucket();
  const existingVote = await c.env.DB.prepare(
    `SELECT day_bucket FROM votes WHERE tweet_id = ? AND voter_hash = ?`
  )
    .bind(tweetId, voterHash)
    .first<{ day_bucket: string }>();

  let disliked: boolean;

  if (existingVote) {
    disliked = false;
    await c.env.DB.batch([
      c.env.DB.prepare(`DELETE FROM votes WHERE tweet_id = ? AND voter_hash = ?`).bind(
        tweetId,
        voterHash
      ),
      c.env.DB.prepare(
        `UPDATE daily_tallies
         SET dislike_count = (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?)
         WHERE tweet_id = ? AND day_bucket = ?`
      ).bind(tweetId, existingVote.day_bucket, tweetId, existingVote.day_bucket),
      c.env.DB.prepare(
        `UPDATE posts
         SET total_dislikes = (SELECT COUNT(*) FROM votes WHERE tweet_id = ?)
         WHERE tweet_id = ?`
      ).bind(tweetId, tweetId),
    ]);
  } else {
    disliked = true;
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO votes (tweet_id, voter_hash, day_bucket) VALUES (?, ?, ?)`
      ).bind(tweetId, voterHash, today),
      c.env.DB.prepare(
        `INSERT INTO daily_tallies (tweet_id, day_bucket, dislike_count)
         VALUES (?, ?, (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?))
         ON CONFLICT(tweet_id, day_bucket)
         DO UPDATE SET dislike_count = (SELECT COUNT(*) FROM votes WHERE tweet_id = ? AND day_bucket = ?)`
      ).bind(tweetId, today, tweetId, today, tweetId, today),
      c.env.DB.prepare(
        `UPDATE posts
         SET total_dislikes = (SELECT COUNT(*) FROM votes WHERE tweet_id = ?)
         WHERE tweet_id = ?`
      ).bind(tweetId, tweetId),
    ]);
  }

  const updated = await c.env.DB.prepare(
    `SELECT p.total_dislikes, COALESCE(d.dislike_count, 0) AS day_dislikes
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, tweetId)
    .first<{ total_dislikes: number; day_dislikes: number }>();

  return c.json({
    tweetId,
    disliked,
    totalDislikes: updated?.total_dislikes ?? 0,
    dayDislikes: updated?.day_dislikes ?? 0,
  });
});

app.post('/api/posts/:id/refresh', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const { voterHash, ipHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const allowed = await checkRateLimit(c.env.DB, ipHash, 'refresh', 10);
  if (!allowed) {
    return c.json({ error: 'Refresh rate limit reached. Try again shortly.' }, 429);
  }

  const existing = await c.env.DB.prepare(`SELECT updated_at FROM posts WHERE tweet_id = ?`)
    .bind(tweetId)
    .first<{ updated_at: string }>();

  if (!existing) {
    return c.json({ error: 'Post not found.' }, 404);
  }

  const elapsedMs = Date.now() - new Date(existing.updated_at).getTime();
  if (Number.isFinite(elapsedMs) && elapsedMs < 5 * 60 * 1000) {
    return c.json({ error: 'Metrics were refreshed recently. Try again in a few minutes.' }, 429);
  }

  const now = new Date().toISOString();
  const today = getUtcDayBucket();

  try {
    const fetched = await fetchTweetMetadata(tweetId);
    await c.env.DB.prepare(
      `UPDATE posts
       SET author_name = ?, author_avatar = ?, text = ?,
           media_json = ?, quoted_json = ?, parent_json = ?,
           replying_to_handle = ?, community_note = ?, link_card_json = ?,
           posted_at = COALESCE(?, posted_at),
           reply_count = ?, repost_count = ?, quote_count = ?,
           like_count = ?, bookmark_count = ?, view_count = ?,
           source = ?, is_deleted = 0, updated_at = ?
       WHERE tweet_id = ?`
    )
      .bind(
        fetched.authorName,
        fetched.authorAvatar,
        fetched.text,
        JSON.stringify(fetched.media),
        fetched.quoted ? JSON.stringify(fetched.quoted) : null,
        fetched.parent ? JSON.stringify(fetched.parent) : null,
        fetched.replyingToHandle,
        fetched.communityNote,
        fetched.linkCard ? JSON.stringify(fetched.linkCard) : null,
        fetched.postedAt,
        fetched.replyCount,
        fetched.repostCount,
        fetched.quoteCount,
        fetched.likeCount,
        fetched.bookmarkCount,
        fetched.viewCount,
        fetched.source,
        now,
        tweetId
      )
      .run();
  } catch (err) {
    if (err instanceof TweetFetchError && err.code === 'NOT_FOUND') {
      await c.env.DB.prepare(`UPDATE posts SET is_deleted = 1, updated_at = ? WHERE tweet_id = ?`)
        .bind(now, tweetId)
        .run();
    } else {
      return c.json({ error: 'Could not refresh metrics right now.' }, 502);
    }
  }

  const refreshed = await c.env.DB.prepare(
    `SELECT p.*,
            COALESCE(d.dislike_count, 0) AS day_dislikes,
            CASE WHEN v.tweet_id IS NOT NULL THEN 1 ELSE 0 END AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     LEFT JOIN votes v ON v.tweet_id = p.tweet_id AND v.voter_hash = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, voterHash, tweetId)
    .first<PostRow>();

  if (!refreshed) {
    return c.json({ error: 'Post not found.' }, 404);
  }

  return c.json({ post: rowToDTO(refreshed, 1) });
});

/* ====================== Admin Moderation API ====================== */

app.get('/api/admin/session', async (c) => {
  const configured = Boolean(c.env.ADMIN_TOKEN);
  const authenticated = configured
    ? await verifyAdminSessionCookie(c, c.env.ADMIN_TOKEN)
    : false;
  return c.json({ configured, authenticated });
});

app.post('/api/admin/login', async (c) => {
  if (!c.env.ADMIN_TOKEN) {
    return c.json({ error: 'Admin access is not configured.' }, 503);
  }

  const { ipHash } = await resolveVoterIdentity(c, getSalt(c.env));
  const allowed = await checkRateLimit(c.env.DB, ipHash, 'admin_login', 5);
  if (!allowed) {
    return c.json({ error: 'Too many login attempts. Wait a minute and try again.' }, 429);
  }

  let body: { token?: string };
  try {
    body = await c.req.json<{ token?: string }>();
  } catch {
    return c.json({ error: 'Invalid request body.' }, 400);
  }

  const valid = await verifyAdminPassword(body.token?.trim() || '', c.env.ADMIN_TOKEN);
  if (!valid) {
    return c.json({ error: 'Invalid admin password.' }, 401);
  }

  const sessionToken = await createAdminSessionToken(c.env.ADMIN_TOKEN);
  setAdminSessionCookie(c, sessionToken);
  return c.json({ ok: true });
});

app.post('/api/admin/logout', (c) => {
  clearAdminSessionCookie(c);
  return c.json({ ok: true });
});

app.use('/api/admin/*', async (c, next) => {
  const path = c.req.path;
  if (
    path === '/api/admin/session' ||
    path === '/api/admin/login' ||
    path === '/api/admin/logout'
  ) {
    await next();
    return;
  }

  if (!c.env.ADMIN_TOKEN) {
    return c.json({ error: 'Admin access is not configured.' }, 503);
  }
  const authed = await verifyAdminSessionCookie(c, c.env.ADMIN_TOKEN);
  if (!authed) {
    return c.json({ error: 'Unauthorized.' }, 401);
  }
  await next();
});

app.get('/api/admin/overview', async (c) => {
  const today = getUtcDayBucket();
  const q = (c.req.query('q') || '').trim().slice(0, 200);
  const sort = (c.req.query('sort') || 'newest').toLowerCase();
  const limitRaw = Number(c.req.query('limit') || '40');
  const offsetRaw = Number(c.req.query('offset') || '0');
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 40;
  const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;

  const [totals, todayCounts, deletedRow, apiBudgetRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total_posts, COALESCE(SUM(total_dislikes), 0) AS total_dislikes FROM posts`
    ).first<{ total_posts: number; total_dislikes: number }>(),
    c.env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM posts WHERE substr(created_at, 1, 10) = ?) AS posts_today,
         (SELECT COALESCE(SUM(dislike_count), 0) FROM daily_tallies WHERE day_bucket = ?) AS dislikes_today`
    )
      .bind(today, today)
      .first<{ posts_today: number; dislikes_today: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM posts WHERE is_deleted = 1`).first<{
      cnt: number;
    }>(),
    c.env.DB.prepare(`SELECT fetch_calls FROM api_daily_budget WHERE day_bucket = ?`)
      .bind(today)
      .first<{ fetch_calls: number }>(),
  ]);

  const whereParts: string[] = [];
  const binds: Array<string | number> = [today];

  if (sort === 'deleted') {
    whereParts.push(`p.is_deleted = 1`);
  }

  if (q) {
    const cleanQ = q.replace(/^@/, '');
    const escapedLike = `%${escapeLikePattern(cleanQ.toLowerCase())}%`;
    const extracted = extractTweetId(q);
    if (extracted) {
      whereParts.push(
        `(p.tweet_id = ? OR LOWER(p.author_handle) LIKE ? ESCAPE '\\' OR LOWER(p.text) LIKE ? ESCAPE '\\')`
      );
      binds.push(extracted, escapedLike, escapedLike);
    } else {
      whereParts.push(
        `(LOWER(p.author_handle) LIKE ? ESCAPE '\\' OR LOWER(p.author_name) LIKE ? ESCAPE '\\' OR LOWER(p.text) LIKE ? ESCAPE '\\' OR p.tweet_id LIKE ? ESCAPE '\\')`
      );
      binds.push(escapedLike, escapedLike, escapedLike, `%${escapeLikePattern(cleanQ)}%`);
    }
  }

  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
  const orderSql =
    sort === 'dislikes'
      ? `ORDER BY p.total_dislikes DESC, p.created_at DESC`
      : `ORDER BY p.created_at DESC`;

  const result = await c.env.DB.prepare(
    `SELECT p.*, COALESCE(d.dislike_count, 0) AS day_dislikes, 0 AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     ${whereSql}
     ${orderSql}
     LIMIT ? OFFSET ?`
  )
    .bind(...binds, limit + 1, offset)
    .all<PostRow>();

  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const maxDailyApiCalls = Number(c.env.MAX_DAILY_INTERACTION_FETCHES || '150') || 150;

  return c.json({
    stats: {
      totalPosts: totals?.total_posts ?? 0,
      totalDislikes: totals?.total_dislikes ?? 0,
      postsToday: todayCounts?.posts_today ?? 0,
      dislikesToday: todayCounts?.dislikes_today ?? 0,
      deletedCount: deletedRow?.cnt ?? 0,
      apiCallsToday: apiBudgetRow?.fetch_calls ?? 0,
      maxDailyApiCalls,
    },
    posts: pageRows.map((row) => rowToDTO(row, 0)),
    hasMore,
    nextOffset: offset + pageRows.length,
  });
});

app.post('/api/admin/posts', async (c) => {
  let body: { url?: string };
  try {
    body = await c.req.json<{ url?: string }>();
  } catch {
    return c.json({ error: 'Invalid JSON body.' }, 400);
  }

  const tweetId = extractTweetId(body.url || '');
  if (!tweetId) {
    return c.json({ error: 'Please paste a valid x.com or twitter.com post URL.' }, 400);
  }

  const today = getUtcDayBucket();
  const now = new Date().toISOString();

  const existing = await c.env.DB.prepare(
    `SELECT p.*, COALESCE(d.dislike_count, 0) AS day_dislikes, 0 AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, tweetId)
    .first<PostRow>();

  if (existing) {
    return c.json({ alreadyExisted: true, post: rowToDTO(existing, 0) });
  }

  let fetched;
  try {
    fetched = await fetchTweetMetadata(tweetId);
  } catch (err) {
    if (err instanceof TweetFetchError) {
      const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'INVALID_URL' ? 400 : 502;
      return c.json({ error: err.message }, status);
    }
    return c.json({ error: 'Could not fetch this X post.' }, 502);
  }

  const adminVoterHash = `admin:${tweetId}`;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO posts (
        tweet_id, author_name, author_handle, author_avatar, author_verified,
        text, media_json, quoted_json, parent_json, replying_to_handle,
        community_note, link_card_json, posted_at,
        reply_count, repost_count, quote_count, like_count, bookmark_count, view_count,
        total_dislikes, source, is_deleted, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)`
    ).bind(
      fetched.tweetId,
      fetched.authorName,
      fetched.authorHandle,
      fetched.authorAvatar,
      fetched.authorVerified ? 1 : 0,
      fetched.text,
      JSON.stringify(fetched.media),
      fetched.quoted ? JSON.stringify(fetched.quoted) : null,
      fetched.parent ? JSON.stringify(fetched.parent) : null,
      fetched.replyingToHandle,
      fetched.communityNote,
      fetched.linkCard ? JSON.stringify(fetched.linkCard) : null,
      fetched.postedAt,
      fetched.replyCount,
      fetched.repostCount,
      fetched.quoteCount,
      fetched.likeCount,
      fetched.bookmarkCount,
      fetched.viewCount,
      fetched.source,
      now,
      now
    ),
    c.env.DB.prepare(
      `INSERT INTO votes (tweet_id, voter_hash, day_bucket, created_at) VALUES (?, ?, ?, ?)`
    ).bind(fetched.tweetId, adminVoterHash, today, now),
    c.env.DB.prepare(
      `INSERT INTO daily_tallies (tweet_id, day_bucket, dislike_count)
       VALUES (?, ?, 1)
       ON CONFLICT(tweet_id, day_bucket)
       DO UPDATE SET dislike_count = dislike_count + 1`
    ).bind(fetched.tweetId, today),
  ]);

  const created = await c.env.DB.prepare(
    `SELECT p.*, COALESCE(d.dislike_count, 0) AS day_dislikes, 0 AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, fetched.tweetId)
    .first<PostRow>();

  return c.json({
    alreadyExisted: false,
    post: created ? rowToDTO(created, 0) : null,
  });
});

app.post('/api/admin/posts/:id/refresh', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  const today = getUtcDayBucket();
  const now = new Date().toISOString();

  try {
    const fetched = await fetchTweetMetadata(tweetId);
    await c.env.DB.prepare(
      `UPDATE posts
       SET author_name = ?, author_avatar = ?, text = ?,
           media_json = ?, quoted_json = ?, parent_json = ?,
           replying_to_handle = ?, community_note = ?, link_card_json = ?,
           posted_at = COALESCE(?, posted_at),
           reply_count = ?, repost_count = ?, quote_count = ?,
           like_count = ?, bookmark_count = ?, view_count = ?,
           source = ?, is_deleted = 0, updated_at = ?
       WHERE tweet_id = ?`
    )
      .bind(
        fetched.authorName,
        fetched.authorAvatar,
        fetched.text,
        JSON.stringify(fetched.media),
        fetched.quoted ? JSON.stringify(fetched.quoted) : null,
        fetched.parent ? JSON.stringify(fetched.parent) : null,
        fetched.replyingToHandle,
        fetched.communityNote,
        fetched.linkCard ? JSON.stringify(fetched.linkCard) : null,
        fetched.postedAt,
        fetched.replyCount,
        fetched.repostCount,
        fetched.quoteCount,
        fetched.likeCount,
        fetched.bookmarkCount,
        fetched.viewCount,
        fetched.source,
        now,
        tweetId
      )
      .run();
  } catch (err) {
    if (err instanceof TweetFetchError && err.code === 'NOT_FOUND') {
      await c.env.DB.prepare(`UPDATE posts SET is_deleted = 1, updated_at = ? WHERE tweet_id = ?`)
        .bind(now, tweetId)
        .run();
    } else {
      return c.json({ error: 'Could not refresh metrics right now.' }, 502);
    }
  }

  const refreshed = await c.env.DB.prepare(
    `SELECT p.*, COALESCE(d.dislike_count, 0) AS day_dislikes, 0 AS has_disliked
     FROM posts p
     LEFT JOIN daily_tallies d ON d.tweet_id = p.tweet_id AND d.day_bucket = ?
     WHERE p.tweet_id = ?`
  )
    .bind(today, tweetId)
    .first<PostRow>();

  if (!refreshed) {
    return c.json({ error: 'Post not found.' }, 404);
  }
  return c.json({ post: rowToDTO(refreshed, 0) });
});

app.delete('/api/admin/posts/:id', async (c) => {
  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return c.json({ error: 'Invalid post ID.' }, 400);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM cached_interactions WHERE parent_tweet_id = ?`).bind(tweetId),
    c.env.DB.prepare(`DELETE FROM interaction_fetches WHERE parent_tweet_id = ?`).bind(tweetId),
    c.env.DB.prepare(`DELETE FROM votes WHERE tweet_id = ?`).bind(tweetId),
    c.env.DB.prepare(`DELETE FROM daily_tallies WHERE tweet_id = ?`).bind(tweetId),
    c.env.DB.prepare(`DELETE FROM posts WHERE tweet_id = ?`).bind(tweetId),
  ]);

  return c.json({ ok: true, deletedTweetId: tweetId });
});

app.post('/api/admin/cache/explore/clear', async (c) => {
  await c.env.DB.prepare(`DELETE FROM explore_cache`).run();
  return c.json({ ok: true });
});

app.get('/admin', async (c) => {
  if (!c.env.ASSETS) return c.notFound();
  const assetUrl = new URL('/index.html', c.req.url);
  const baseRes = await c.env.ASSETS.fetch(new Request(assetUrl.toString()));
  if (!baseRes.ok) return baseRes;

  return new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent('Admin — Disliked');
      },
    })
    .on('head', {
      element(el) {
        el.append('<meta name="robots" content="noindex, nofollow" />', { html: true });
      },
    })
    .transform(baseRes);
});

app.get('/admin/*', async (c) => {
  return c.redirect('/admin', 302);
});

app.get('/post/:id', async (c) => {
  if (!c.env.ASSETS) {
    return c.notFound();
  }

  const assetUrl = new URL('/index.html', c.req.url);
  const baseRes = await c.env.ASSETS.fetch(new Request(assetUrl.toString()));
  if (!baseRes.ok) {
    return baseRes;
  }

  const tweetId = extractTweetId(c.req.param('id') || '');
  if (!tweetId) {
    return baseRes;
  }

  const row = await c.env.DB.prepare(
    `SELECT author_name, author_handle, author_avatar, text, media_json, total_dislikes
     FROM posts
     WHERE tweet_id = ?`
  )
    .bind(tweetId)
    .first<{
      author_name: string;
      author_handle: string;
      author_avatar: string | null;
      text: string;
      media_json: string | null;
      total_dislikes: number;
    }>();

  if (!row) {
    return baseRes;
  }

  const dislikeLabel = `${row.total_dislikes.toLocaleString()} ${row.total_dislikes === 1 ? 'dislike' : 'dislikes'}`;
  const ogTitle = `${row.author_name} (@${row.author_handle}) · ${dislikeLabel}`;
  const pageTitle = `${ogTitle} — Disliked`;
  const cleanText = row.text.replace(/\s+/g, ' ').trim();
  const snippet = cleanText.length > 160 ? `${cleanText.slice(0, 157)}…` : cleanText;
  const ogDesc = snippet ? `${snippet} — ${dislikeLabel} on Disliked.` : `${dislikeLabel} on Disliked.`;

  const media = parseJsonSafe<MediaItem[]>(row.media_json, []);
  const firstPhoto = media.find((m) => m.thumbnailUrl || m.url);
  const ogImage = firstPhoto?.thumbnailUrl || firstPhoto?.url || row.author_avatar || '';
  const cardType = firstPhoto || !ogImage ? 'summary_large_image' : 'summary';

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(pageTitle);
      },
    })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', ogDesc);
      },
    })
    .on('meta[property="og:title"], meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', ogTitle);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', c.req.url);
      },
    })
    .on('meta[name="twitter:card"]', {
      element(el) {
        el.setAttribute('content', cardType);
      },
    });

  if (ogImage) {
    rewriter.on('meta[property="og:image"], meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', ogImage);
      },
    });
  }

  return rewriter.transform(baseRes);
});

app.all('*', async (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.notFound();
});

app.onError((err, c) => {
  console.error(JSON.stringify({ level: 'error', message: err.message, path: c.req.path }));
  return c.json({ error: 'Internal server error.' }, 500);
});

export default app;
