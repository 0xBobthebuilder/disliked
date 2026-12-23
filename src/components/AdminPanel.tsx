import { useCallback, useEffect, useState } from 'react';
import {
  adminAddPost,
  adminClearExploreCache,
  adminDeletePost,
  adminFetchOverview,
  adminFetchSession,
  adminLogin,
  adminLogout,
  adminRefreshPost,
  type AdminOverviewResponse,
  type AdminSort,
} from '../api';
import type { PostItem } from '../types';
import { formatCompact, formatRelativeTime, getInitials } from '../utils/format';
import { DislikedLogo } from './DislikedLogo';
import {
  XBackArrowIcon,
  XCloseIcon,
  XDislikeIcon,
  XExternalIcon,
  XRefreshIcon,
  XSearchIcon,
  XSpinnerIcon,
} from './Icons';

interface AdminPanelProps {
  onExitAdmin: () => void;
  onOpenPost: (tweetId: string) => void;
}

export function AdminPanel({ onExitAdmin, onOpenPost }: AdminPanelProps) {
  const [checkingSession, setCheckingSession] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState<AdminSort>('newest');

  const [addUrl, setAddUrl] = useState('');
  const [addingPost, setAddingPost] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const flashStatus = useCallback((text: string, isError = false) => {
    setStatusMsg({ text, isError });
  }, []);

  useEffect(() => {
    if (!statusMsg) return;
    const id = window.setTimeout(() => setStatusMsg(null), 4000);
    return () => window.clearTimeout(id);
  }, [statusMsg]);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    let active = true;
    adminFetchSession()
      .then((res) => {
        if (!active) return;
        setConfigured(res.configured);
        setAuthenticated(res.authenticated);
      })
      .catch(() => {
        if (!active) return;
        setAuthenticated(false);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!authenticated) return;
    setLoadingPosts(true);
    try {
      const res = await adminFetchOverview({
        q: debouncedQuery,
        sort,
        limit: 40,
        offset: 0,
      });
      setOverview(res);
      setPosts(res.posts);
      setHasMore(res.hasMore);
      setNextOffset(res.nextOffset);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load admin data.';
      if (msg.toLowerCase().includes('unauthorized')) {
        setAuthenticated(false);
      } else {
        flashStatus(msg, true);
      }
    } finally {
      setLoadingPosts(false);
    }
  }, [authenticated, debouncedQuery, sort, flashStatus]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim() || loginBusy) return;
    setLoginBusy(true);
    setLoginError(null);
    try {
      await adminLogin(password.trim());
      setPassword('');
      setAuthenticated(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await adminLogout();
    } finally {
      setAuthenticated(false);
      setOverview(null);
      setPosts([]);
    }
  }

  async function handleAddPost(e: React.FormEvent) {
    e.preventDefault();
    if (!addUrl.trim() || addingPost) return;
    setAddingPost(true);
    try {
      const res = await adminAddPost(addUrl.trim());
      setAddUrl('');
      flashStatus(
        res.alreadyExisted
          ? `Post #${res.post.tweetId} was already in the database.`
          : `Added @${res.post.authorHandle} (#${res.post.tweetId}).`
      );
      void loadOverview();
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Could not add post.', true);
    } finally {
      setAddingPost(false);
    }
  }

  async function handleDelete(tweetId: string) {
    setBusyPostId(tweetId);
    try {
      await adminDeletePost(tweetId);
      setPosts((prev) => prev.filter((p) => p.tweetId !== tweetId));
      setConfirmDeleteId(null);
      flashStatus(`Deleted post #${tweetId}.`);
      void loadOverview();
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Delete failed.', true);
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleRefresh(tweetId: string) {
    setBusyPostId(tweetId);
    try {
      const res = await adminRefreshPost(tweetId);
      setPosts((prev) => prev.map((p) => (p.tweetId === tweetId ? res.post : p)));
      flashStatus(`Refreshed @${res.post.authorHandle}.`);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Refresh failed.', true);
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleClearExplore() {
    setClearingCache(true);
    try {
      await adminClearExploreCache();
      flashStatus('Cleared Today’s News & What’s happening cache.');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Could not clear cache.', true);
    } finally {
      setClearingCache(false);
    }
  }

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await adminFetchOverview({
        q: debouncedQuery,
        sort,
        limit: 40,
        offset: nextOffset,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.tweetId));
        return [...prev, ...res.posts.filter((p) => !seen.has(p.tweetId))];
      });
      setHasMore(res.hasMore);
      setNextOffset(res.nextOffset);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'Could not load more posts.', true);
    } finally {
      setLoadingMore(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="admin-shell">
        <div className="admin-center-card">
          <XSpinnerIcon size={24} />
          <span>Checking admin session…</span>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="admin-shell">
        <div className="admin-login-card">
          <div className="admin-login-head">
            <DislikedLogo size={30} />
            <div>
              <h1>Disliked Admin</h1>
              <p>Moderation console for disliked.lol</p>
            </div>
          </div>

          {!configured ? (
            <div className="composer-feedback is-error">
              Admin access is not configured. Set the <code>ADMIN_TOKEN</code> Worker secret first.
            </div>
          ) : (
            <form onSubmit={handleLogin} className="admin-login-form">
              <label htmlFor="admin-password" className="admin-field-label">
                Admin password
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin token"
                autoComplete="current-password"
                autoFocus
                className="admin-input"
                disabled={loginBusy}
              />
              {loginError && (
                <div className="composer-feedback is-error" role="alert">
                  {loginError}
                </div>
              )}
              <button
                type="submit"
                className="x-pill-white admin-submit-btn"
                disabled={loginBusy || !password.trim()}
              >
                {loginBusy ? (
                  <>
                    <XSpinnerIcon size={15} />
                    <span>Signing in…</span>
                  </>
                ) : (
                  'Sign in'
                )}
              </button>
            </form>
          )}

          <button type="button" className="admin-back-link" onClick={onExitAdmin}>
            <XBackArrowIcon size={16} />
            <span>Back to Disliked</span>
          </button>
        </div>
      </div>
    );
  }

  const stats = overview?.stats;

  return (
    <div className="admin-shell">
      <div className="admin-container">
        <header className="admin-topbar">
          <div className="admin-brand">
            <DislikedLogo size={26} />
            <h1>Disliked</h1>
            <span className="admin-badge">Admin</span>
          </div>

          <div className="admin-topbar-actions">
            <button
              type="button"
              className="x-pill-outline-x"
              onClick={() => void handleClearExplore()}
              disabled={clearingCache}
            >
              {clearingCache ? <XSpinnerIcon size={14} /> : <XRefreshIcon size={14} />}
              <span>Clear Explore Cache</span>
            </button>
            <button type="button" className="x-pill-outline-x" onClick={onExitAdmin}>
              <XBackArrowIcon size={15} />
              <span>Live Site</span>
            </button>
            <button type="button" className="x-pill-secondary" onClick={() => void handleLogout()}>
              Sign out
            </button>
          </div>
        </header>

        {statusMsg && (
          <div
            className={`composer-feedback ${statusMsg.isError ? 'is-error' : 'is-success'}`}
            role="status"
          >
            {statusMsg.text}
          </div>
        )}

        <section className="admin-stats-grid" aria-label="Board overview">
          <div className="admin-stat-card">
            <span className="admin-stat-label">Total Posts</span>
            <strong className="admin-stat-value">{formatCompact(stats?.totalPosts ?? 0)}</strong>
            <span className="admin-stat-sub">
              {formatCompact(stats?.postsToday ?? 0)} added today
            </span>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">Total Dislikes</span>
            <strong className="admin-stat-value">{formatCompact(stats?.totalDislikes ?? 0)}</strong>
            <span className="admin-stat-sub">
              {formatCompact(stats?.dislikesToday ?? 0)} cast today (UTC)
            </span>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">Deleted on X</span>
            <strong className="admin-stat-value">{formatCompact(stats?.deletedCount ?? 0)}</strong>
            <span className="admin-stat-sub">Cached posts removed upstream</span>
          </div>
          <div className="admin-stat-card">
            <span className="admin-stat-label">API Snapshot Budget</span>
            <strong className="admin-stat-value">
              {stats?.apiCallsToday ?? 0} / {stats?.maxDailyApiCalls ?? 150}
            </strong>
            <span className="admin-stat-sub">Optional twitterapi.io calls today</span>
          </div>
        </section>

        <section className="admin-add-card" aria-label="Add post directly">
          <form onSubmit={handleAddPost} className="admin-add-form">
            <input
              type="text"
              value={addUrl}
              onChange={(e) => setAddUrl(e.target.value)}
              placeholder="Paste any public x.com post URL to add directly (no Turnstile needed)…"
              className="admin-input"
              disabled={addingPost}
            />
            <button
              type="submit"
              className="x-pill-crimson"
              disabled={addingPost || !addUrl.trim()}
            >
              {addingPost ? (
                <>
                  <XSpinnerIcon size={15} />
                  <span>Adding…</span>
                </>
              ) : (
                <>
                  <XDislikeIcon size={15} filled />
                  <span>Add Post</span>
                </>
              )}
            </button>
          </form>
        </section>

        <section className="admin-toolbar">
          <div className="admin-search-box">
            <XSearchIcon size={16} className="x-search-icon" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by text, @handle, or post ID…"
              className="admin-search-input"
            />
            {query && (
              <button
                type="button"
                className="x-search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <XCloseIcon size={12} />
              </button>
            )}
          </div>

          <div className="admin-sort-group" role="tablist" aria-label="Sort posts">
            {(
              [
                ['newest', 'Newest'],
                ['dislikes', 'Most Disliked'],
                ['deleted', 'Deleted on X'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={sort === key}
                className={`admin-sort-btn ${sort === key ? 'is-active' : ''}`}
                onClick={() => setSort(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="admin-posts-list" aria-label="Tracked posts">
          {loadingPosts ? (
            <div className="stream-state">
              <XSpinnerIcon size={22} />
              <span>Loading posts…</span>
            </div>
          ) : posts.length === 0 ? (
            <div className="stream-state">
              <span>No posts matched this filter.</span>
            </div>
          ) : (
            <>
              {posts.map((post) => {
                const isBusy = busyPostId === post.tweetId;
                const confirming = confirmDeleteId === post.tweetId;
                const xUrl = `https://x.com/${encodeURIComponent(post.authorHandle)}/status/${post.tweetId}`;

                return (
                  <article key={post.tweetId} className="admin-post-row">
                    <div className="admin-post-main">
                      <div className="admin-post-head">
                        {post.authorAvatar ? (
                          <img
                            src={post.authorAvatar}
                            alt=""
                            className="admin-post-avatar"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="admin-post-avatar is-fallback">
                            {getInitials(post.authorName)}
                          </span>
                        )}
                        <div className="admin-post-author">
                          <strong>{post.authorName}</strong>
                          <span>
                            @{post.authorHandle} · #{post.tweetId} · added{' '}
                            {formatRelativeTime(post.createdAt)} ago
                          </span>
                        </div>
                        {post.isDeleted && <span className="admin-deleted-pill">Deleted on X</span>}
                      </div>

                      <p className="admin-post-text">{post.text || '(No text — media only)'}</p>

                      <div className="admin-post-metrics">
                        <span className="admin-metric-dislike">
                          <XDislikeIcon size={14} filled />
                          {formatCompact(post.totalDislikes)} total ({formatCompact(post.dayDislikes)}{' '}
                          today)
                        </span>
                        <span>{formatCompact(post.likeCount)} likes</span>
                        <span>{formatCompact(post.replyCount)} replies</span>
                        <span>{formatCompact(post.viewCount)} views</span>
                        <span>via {post.source}</span>
                      </div>
                    </div>

                    <div className="admin-post-actions">
                      <button
                        type="button"
                        className="admin-action-btn"
                        onClick={() => onOpenPost(post.tweetId)}
                        disabled={isBusy}
                      >
                        View
                      </button>
                      <a
                        href={xUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-action-btn"
                      >
                        <span>X</span>
                        <XExternalIcon size={12} />
                      </a>
                      <button
                        type="button"
                        className="admin-action-btn"
                        onClick={() => void handleRefresh(post.tweetId)}
                        disabled={isBusy}
                        title="Force refresh metrics from X"
                      >
                        {isBusy ? <XSpinnerIcon size={13} /> : <XRefreshIcon size={13} />}
                        <span>Sync</span>
                      </button>

                      {confirming ? (
                        <div className="admin-confirm-group">
                          <button
                            type="button"
                            className="admin-action-btn is-danger"
                            onClick={() => void handleDelete(post.tweetId)}
                            disabled={isBusy}
                          >
                            {isBusy ? 'Deleting…' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isBusy}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="admin-action-btn is-danger-outline"
                          onClick={() => setConfirmDeleteId(post.tweetId)}
                          disabled={isBusy}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}

              {hasMore && (
                <div className="load-more-wrap">
                  <button
                    type="button"
                    className="load-more-btn"
                    onClick={() => void handleLoadMore()}
                    disabled={loadingMore}
                  >
                    {loadingMore ? (
                      <>
                        <XSpinnerIcon size={15} />
                        <span>Loading more…</span>
                      </>
                    ) : (
                      <span>Load more posts</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
