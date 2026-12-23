import type {
  AppConfig,
  BoardStats,
  ExploreData,
  FeedTab,
  InteractionKind,
  InteractionsResponse,
  PostItem,
} from './types';

async function parseApiResponse<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  return payload;
}

export async function fetchConfig(): Promise<AppConfig> {
  const res = await fetch('/api/config', { credentials: 'same-origin' });
  return parseApiResponse<AppConfig>(res);
}

export async function fetchStats(date?: string): Promise<BoardStats> {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  const qs = params.toString();
  const res = await fetch(`/api/stats${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
  return parseApiResponse<BoardStats>(res);
}

export async function fetchExplore(): Promise<ExploreData> {
  const res = await fetch('/api/explore', { credentials: 'same-origin' });
  return parseApiResponse<ExploreData>(res);
}

export async function fetchPosts(opts: {
  tab: FeedTab;
  date: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  tab: FeedTab;
  day: string;
  hasMore: boolean;
  nextOffset: number;
  posts: PostItem[];
}> {
  const params = new URLSearchParams({
    tab: opts.tab,
    date: opts.date,
    limit: String(opts.limit ?? 30),
    offset: String(opts.offset ?? 0),
  });
  if (opts.q?.trim()) {
    params.set('q', opts.q.trim());
  }
  const res = await fetch(`/api/posts?${params.toString()}`, { credentials: 'same-origin' });
  return parseApiResponse<{
    tab: FeedTab;
    day: string;
    hasMore: boolean;
    nextOffset: number;
    posts: PostItem[];
  }>(res);
}

export async function fetchPostDetail(tweetId: string): Promise<{ post: PostItem }> {
  const res = await fetch(`/api/posts/${encodeURIComponent(tweetId)}`, {
    credentials: 'same-origin',
  });
  return parseApiResponse<{ post: PostItem }>(res);
}

export async function lookupPostByUrl(
  query: string
): Promise<{ found: boolean; post: PostItem | null }> {
  const res = await fetch(`/api/posts/lookup?q=${encodeURIComponent(query)}`, {
    credentials: 'same-origin',
  });
  return parseApiResponse<{ found: boolean; post: PostItem | null }>(res);
}

export async function fetchDiscoverPosts(
  tweetId: string,
  limit = 10
): Promise<{ posts: PostItem[] }> {
  const res = await fetch(
    `/api/posts/${encodeURIComponent(tweetId)}/discover?limit=${encodeURIComponent(String(limit))}`,
    { credentials: 'same-origin' }
  );
  return parseApiResponse<{ posts: PostItem[] }>(res);
}

export async function fetchPostInteractions(
  tweetId: string,
  kind: InteractionKind
): Promise<InteractionsResponse> {
  const res = await fetch(
    `/api/posts/${encodeURIComponent(tweetId)}/interactions?kind=${encodeURIComponent(kind)}`,
    { credentials: 'same-origin' }
  );
  return parseApiResponse<InteractionsResponse>(res);
}

export async function refreshPostInteractions(
  tweetId: string,
  kind: InteractionKind
): Promise<InteractionsResponse> {
  const res = await fetch(
    `/api/posts/${encodeURIComponent(tweetId)}/interactions/refresh?kind=${encodeURIComponent(kind)}`,
    { method: 'POST', credentials: 'same-origin' }
  );
  return parseApiResponse<InteractionsResponse>(res);
}

export async function submitPostUrl(
  url: string,
  turnstileToken?: string
): Promise<{ alreadyExisted: boolean; post: PostItem }> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, turnstileToken }),
  });
  return parseApiResponse<{ alreadyExisted: boolean; post: PostItem }>(res);
}

export async function toggleDislike(
  tweetId: string
): Promise<{ tweetId: string; disliked: boolean; totalDislikes: number; dayDislikes: number }> {
  const res = await fetch(`/api/posts/${encodeURIComponent(tweetId)}/dislike`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return parseApiResponse<{
    tweetId: string;
    disliked: boolean;
    totalDislikes: number;
    dayDislikes: number;
  }>(res);
}

export async function refreshPostMetrics(tweetId: string): Promise<{ post: PostItem }> {
  const res = await fetch(`/api/posts/${encodeURIComponent(tweetId)}/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return parseApiResponse<{ post: PostItem }>(res);
}

/* ====================== Admin API ====================== */

export type AdminSort = 'newest' | 'dislikes' | 'deleted';

export interface AdminOverviewResponse {
  stats: {
    totalPosts: number;
    totalDislikes: number;
    postsToday: number;
    dislikesToday: number;
    deletedCount: number;
    apiCallsToday: number;
    maxDailyApiCalls: number;
  };
  posts: PostItem[];
  hasMore: boolean;
  nextOffset: number;
}

export async function adminFetchSession(): Promise<{
  configured: boolean;
  authenticated: boolean;
}> {
  const res = await fetch('/api/admin/session', { credentials: 'same-origin' });
  return parseApiResponse<{ configured: boolean; authenticated: boolean }>(res);
}

export async function adminLogin(token: string): Promise<{ ok: boolean }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return parseApiResponse<{ ok: boolean }>(res);
}

export async function adminLogout(): Promise<{ ok: boolean }> {
  const res = await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
  return parseApiResponse<{ ok: boolean }>(res);
}

export async function adminFetchOverview(opts: {
  q?: string;
  sort?: AdminSort;
  limit?: number;
  offset?: number;
}): Promise<AdminOverviewResponse> {
  const params = new URLSearchParams({
    sort: opts.sort || 'newest',
    limit: String(opts.limit ?? 40),
    offset: String(opts.offset ?? 0),
  });
  if (opts.q?.trim()) params.set('q', opts.q.trim());
  const res = await fetch(`/api/admin/overview?${params.toString()}`, {
    credentials: 'same-origin',
  });
  return parseApiResponse<AdminOverviewResponse>(res);
}

export async function adminAddPost(
  url: string
): Promise<{ alreadyExisted: boolean; post: PostItem }> {
  const res = await fetch('/api/admin/posts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return parseApiResponse<{ alreadyExisted: boolean; post: PostItem }>(res);
}

export async function adminRefreshPost(tweetId: string): Promise<{ post: PostItem }> {
  const res = await fetch(`/api/admin/posts/${encodeURIComponent(tweetId)}/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return parseApiResponse<{ post: PostItem }>(res);
}

export async function adminDeletePost(
  tweetId: string
): Promise<{ ok: boolean; deletedTweetId: string }> {
  const res = await fetch(`/api/admin/posts/${encodeURIComponent(tweetId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return parseApiResponse<{ ok: boolean; deletedTweetId: string }>(res);
}

export async function adminClearExploreCache(): Promise<{ ok: boolean }> {
  const res = await fetch('/api/admin/cache/explore/clear', {
    method: 'POST',
    credentials: 'same-origin',
  });
  return parseApiResponse<{ ok: boolean }>(res);
}
