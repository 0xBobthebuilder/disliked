import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchConfig,
  fetchExplore,
  fetchPosts,
  fetchStats,
  refreshPostMetrics,
  submitPostUrl,
  toggleDislike,
} from './api';
import { AdminPanel } from './components/AdminPanel';
import {
  XChevronUpIcon,
  XCloseIcon,
  XDislikeIcon,
  XSearchIcon,
  XSpinnerIcon,
} from './components/Icons';
import { LeftRail } from './components/LeftRail';
import { PhotoLightbox } from './components/PhotoLightbox';
import { PostCard } from './components/PostCard';
import { PostDetail } from './components/PostDetail';
import { RightSidebar } from './components/RightSidebar';
import { SubmitBox } from './components/SubmitBox';
import type { BoardStats, ExploreData, FeedTab, LightboxState, PostItem } from './types';
import { extractPreviewTweetId, formatCompact, getInitials } from './utils/format';

const FEED_PAGE_SIZE = 30;

function getTodayUtcFallback(): string {
  return new Date().toISOString().slice(0, 10);
}

function getTweetIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/post\/(\d{1,22})\/?$/);
  return match ? match[1] : null;
}

function isAdminPath(pathname: string): boolean {
  return /^\/admin(\/|$)/.test(pathname);
}

export function App() {
  const [inAdminView, setInAdminView] = useState<boolean>(() =>
    isAdminPath(window.location.pathname)
  );
  const [activeTab, setActiveTab] = useState<FeedTab>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayUtcFallback);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [selectedTweetId, setSelectedTweetId] = useState<string | null>(() =>
    getTweetIdFromPath(window.location.pathname)
  );

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [nextPostsOffset, setNextPostsOffset] = useState(0);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);

  const [stats, setStats] = useState<BoardStats | null>(null);
  const [explore, setExplore] = useState<ExploreData | null>(null);
  const [pinnedPost, setPinnedPost] = useState<{
    post: PostItem;
    alreadyExisted: boolean;
  } | null>(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [composerPrefill, setComposerPrefill] = useState('');
  const [composeModalOpen, setComposeModalOpen] = useState(false);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshingFeed, setRefreshingFeed] = useState(false);
  const [addingFromSearch, setAddingFromSearch] = useState(false);
  const [pendingUpdates, setPendingUpdates] = useState(0);
  const [showScrollRefresh, setShowScrollRefresh] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const submitInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const baselineCountsRef = useRef<{ totalPosts: number; totalDislikes: number } | null>(null);
  const lastScrollYRef = useRef(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setInAdminView(isAdminPath(window.location.pathname));
      setSelectedTweetId(getTweetIdFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    fetchConfig()
      .then((cfg) => {
        if (!active) return;
        setTurnstileSiteKey(cfg.turnstileSiteKey);
        setSelectedDate(cfg.utcDate);
      })
      .catch(() => {
        // Fallback date already set
      });

    fetchExplore()
      .then((data) => {
        if (active) setExplore(data);
      })
      .catch(() => {
        // Explore widgets gracefully degrade
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(searchQuery), 220);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  const loadBoard = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      else setRefreshingFeed(true);
      setLoadError(null);
      try {
        const [postsRes, statsRes] = await Promise.all([
          fetchPosts({
            tab: activeTab,
            date: selectedDate,
            q: debouncedQuery,
            limit: FEED_PAGE_SIZE,
            offset: 0,
          }),
          fetchStats(selectedDate),
        ]);
        setPosts(postsRes.posts);
        setHasMorePosts(postsRes.hasMore);
        setNextPostsOffset(postsRes.nextOffset);
        setStats(statsRes);
        setPendingUpdates(0);
        baselineCountsRef.current = {
          totalPosts: statsRes.totalPosts,
          totalDislikes: statsRes.totalDislikes,
        };
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load feed.');
      } finally {
        if (!opts?.silent) setLoading(false);
        setRefreshingFeed(false);
      }
    },
    [activeTab, selectedDate, debouncedQuery]
  );

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Show floating pill only when scrolled down and scrolling back up (or when new updates arrive)
  useEffect(() => {
    if (selectedTweetId) {
      setShowScrollRefresh(false);
      return;
    }

    const onScroll = () => {
      const y = window.scrollY;
      const prev = lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (y < 240) {
        setShowScrollRefresh(false);
      } else if (y > 380 && y < prev - 8) {
        setShowScrollRefresh(true);
      } else if (y > prev + 24) {
        setShowScrollRefresh(false);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [selectedTweetId]);

  // Lightweight 30s background check for new posts or dislikes
  useEffect(() => {
    if (selectedTweetId) return;
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      fetchStats(selectedDate)
        .then((latest) => {
          const base = baselineCountsRef.current;
          if (!base) return;
          const postDiff = Math.max(0, latest.totalPosts - base.totalPosts);
          const voteDiff = Math.max(0, latest.totalDislikes - base.totalDislikes);
          if (postDiff > 0 || voteDiff > 0) {
            setPendingUpdates(postDiff > 0 ? postDiff : voteDiff);
          }
        })
        .catch(() => {});
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [selectedDate, selectedTweetId]);

  const handleLoadMorePosts = useCallback(async () => {
    if (loadingMorePosts || !hasMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const res = await fetchPosts({
        tab: activeTab,
        date: selectedDate,
        q: debouncedQuery,
        limit: FEED_PAGE_SIZE,
        offset: nextPostsOffset,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.tweetId));
        const merged = [...prev];
        for (const item of res.posts) {
          if (!seen.has(item.tweetId)) merged.push(item);
        }
        return merged;
      });
      setHasMorePosts(res.hasMore);
      setNextPostsOffset(res.nextOffset);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load more posts.');
    } finally {
      setLoadingMorePosts(false);
    }
  }, [
    loadingMorePosts,
    hasMorePosts,
    activeTab,
    selectedDate,
    debouncedQuery,
    nextPostsOffset,
    showToast,
  ]);

  const openPost = useCallback((tweetId: string) => {
    setInAdminView(false);
    setSelectedTweetId(tweetId);
    const targetPath = `/post/${tweetId}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tweetId }, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const exitAdmin = useCallback(() => {
    setInAdminView(false);
    setSelectedTweetId(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    void loadBoard({ silent: true });
  }, [loadBoard]);

  const closePost = useCallback(() => {
    setSelectedTweetId(null);
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const handleToggleDislike = useCallback(
    async (tweetId: string) => {
      const target =
        posts.find((p) => p.tweetId === tweetId) ||
        (pinnedPost?.post.tweetId === tweetId ? pinnedPost.post : undefined);
      if (target) {
        const nextDisliked = !target.hasDisliked;
        const delta = nextDisliked ? 1 : -1;
        const applyOptimistic = (p: PostItem) =>
          p.tweetId === tweetId
            ? {
                ...p,
                hasDisliked: nextDisliked,
                totalDislikes: Math.max(0, p.totalDislikes + delta),
                dayDislikes: Math.max(0, p.dayDislikes + delta),
              }
            : p;
        setPosts((prev) => prev.map(applyOptimistic));
        setPinnedPost((prev) =>
          prev && prev.post.tweetId === tweetId
            ? { ...prev, post: applyOptimistic(prev.post) }
            : prev
        );
      }

      try {
        const res = await toggleDislike(tweetId);
        const applyServer = (p: PostItem) =>
          p.tweetId === tweetId
            ? {
                ...p,
                hasDisliked: res.disliked,
                totalDislikes: res.totalDislikes,
                dayDislikes: res.dayDislikes,
              }
            : p;
        setPosts((prev) => prev.map(applyServer));
        setPinnedPost((prev) =>
          prev && prev.post.tweetId === tweetId
            ? { ...prev, post: applyServer(prev.post) }
            : prev
        );
        const freshStats = await fetchStats(selectedDate);
        setStats(freshStats);
        baselineCountsRef.current = {
          totalPosts: freshStats.totalPosts,
          totalDislikes: freshStats.totalDislikes,
        };
      } catch (err) {
        if (target) {
          setPosts((prev) => prev.map((p) => (p.tweetId === tweetId ? target : p)));
          setPinnedPost((prev) =>
            prev && prev.post.tweetId === tweetId ? { ...prev, post: target } : prev
          );
        }
        showToast(err instanceof Error ? err.message : 'Could not record vote.');
        throw err;
      }
    },
    [posts, pinnedPost, selectedDate, showToast]
  );

  const handleRefreshPost = useCallback(
    async (tweetId: string): Promise<PostItem | null> => {
      try {
        const res = await refreshPostMetrics(tweetId);
        setPosts((prev) =>
          prev.map((p) => (p.tweetId === tweetId ? { ...res.post, rank: p.rank } : p))
        );
        setPinnedPost((prev) =>
          prev && prev.post.tweetId === tweetId
            ? { ...prev, post: { ...res.post, rank: prev.post.rank } }
            : prev
        );
        return res.post;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not refresh metrics.');
        throw err;
      }
    },
    [showToast]
  );

  const handleSubmitted = useCallback(
    (result: { post: PostItem; alreadyExisted: boolean }) => {
      const todayUtc = stats?.todayUtc || getTodayUtcFallback();
      if (selectedDate !== todayUtc) {
        setSelectedDate(todayUtc);
      }
      if (debouncedQuery) {
        setSearchQuery('');
        setDebouncedQuery('');
      }
      // Show the added/matched post immediately at the top of the current stream
      setPinnedPost({
        post: { ...result.post, rank: 0 },
        alreadyExisted: result.alreadyExisted,
      });
      void loadBoard({ silent: true });
      fetchExplore()
        .then((data) => setExplore(data))
        .catch(() => {});
    },
    [stats?.todayUtc, selectedDate, debouncedQuery, loadBoard]
  );

  const handleAddFromSearch = useCallback(async () => {
    const queryUrl = debouncedQuery.trim();
    if (!queryUrl || addingFromSearch) return;
    if (turnstileSiteKey) {
      // Pre-fill the top composer so the user only needs to complete Turnstile and click Add
      setComposerPrefill(queryUrl);
      setSearchQuery('');
      setDebouncedQuery('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      submitInputRef.current?.focus();
      showToast('Link moved to top box — complete verification and click Add & Dislike.');
      return;
    }

    setAddingFromSearch(true);
    try {
      const res = await submitPostUrl(queryUrl);
      handleSubmitted(res);
      showToast('Post added with your dislike.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not fetch that post.');
    } finally {
      setAddingFromSearch(false);
    }
  }, [debouncedQuery, addingFromSearch, turnstileSiteKey, handleSubmitted, showToast]);

  const handleFloatingRefresh = useCallback(() => {
    setShowScrollRefresh(false);
    setPinnedPost(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadBoard({ silent: true });
    fetchExplore()
      .then((data) => setExplore(data))
      .catch(() => {});
  }, [loadBoard]);

  const handleFocusSubmit = useCallback(() => {
    setComposeModalOpen(true);
  }, []);

  useEffect(() => {
    if (!composeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setComposeModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [composeModalOpen]);

  const handleSelectTab = useCallback(
    (tab: FeedTab) => {
      if (selectedTweetId) {
        closePost();
        setActiveTab(tab);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      if (tab === activeTab) {
        handleFloatingRefresh();
        return;
      }
      setPinnedPost(null);
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [selectedTweetId, closePost, activeTab, handleFloatingRefresh]
  );

  const handleLogoClick = useCallback(() => {
    if (selectedTweetId) closePost();
    setActiveTab('daily');
    setSearchQuery('');
    setSelectedDate(stats?.todayUtc || getTodayUtcFallback());
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadBoard({ silent: true });
  }, [selectedTweetId, closePost, stats?.todayUtc, loadBoard]);

  const handleFilterAuthor = useCallback(
    (handle: string) => {
      if (selectedTweetId) closePost();
      setSearchQuery(handle);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedTweetId, closePost]
  );

  // Deduplicated avatar stack for the X-style floating refresh pill
  const pillAvatars = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ handle: string; name: string; avatar: string | null }> = [];
    for (const p of posts) {
      if (seen.has(p.authorHandle)) continue;
      seen.add(p.authorHandle);
      list.push({ handle: p.authorHandle, name: p.authorName, avatar: p.authorAvatar });
      if (list.length >= 3) break;
    }
    return list;
  }, [posts]);

  const searchedTweetId = extractPreviewTweetId(debouncedQuery);

  const showFloatingPill =
    !loading && !loadError && (pendingUpdates > 0 || showScrollRefresh || refreshingFeed);

  const refreshPillLabel = refreshingFeed
    ? 'Refreshing…'
    : pendingUpdates > 0
      ? `Show ${pendingUpdates} new ${pendingUpdates === 1 ? 'post' : 'posts'}`
      : 'Back to top';

  if (inAdminView) {
    return <AdminPanel onExitAdmin={exitAdmin} onOpenPost={openPost} />;
  }

  return (
    <div className="x-shell">
      <div className="x-layout">
        <LeftRail
          activeTab={activeTab}
          inDetailView={Boolean(selectedTweetId)}
          stats={stats}
          onSelectTab={handleSelectTab}
          onFocusSubmit={handleFocusSubmit}
          onLogoClick={handleLogoClick}
        />

        <main className="center-column" aria-label="Main feed">
          {selectedTweetId ? (
            <PostDetail
              tweetId={selectedTweetId}
              onBack={closePost}
              onOpenPost={openPost}
              onToggleDislike={handleToggleDislike}
              onRefresh={handleRefreshPost}
              onFilterAuthor={handleFilterAuthor}
              onOpenLightbox={setLightbox}
            />
          ) : (
            <>
              <header className="center-sticky-header">
                <div className="x-tabs-bar" role="tablist" aria-label="Feed tabs">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'daily'}
                    className={`x-tab-btn ${activeTab === 'daily' ? 'is-active' : ''}`}
                    onClick={() => {
                      setPinnedPost(null);
                      setActiveTab('daily');
                    }}
                  >
                    <span>Daily Top</span>
                    {activeTab === 'daily' && <i className="x-tab-indicator" />}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'all'}
                    className={`x-tab-btn ${activeTab === 'all' ? 'is-active' : ''}`}
                    onClick={() => {
                      setPinnedPost(null);
                      setActiveTab('all');
                    }}
                  >
                    <span>All-Time</span>
                    {activeTab === 'all' && <i className="x-tab-indicator" />}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'latest'}
                    className={`x-tab-btn ${activeTab === 'latest' ? 'is-active' : ''}`}
                    onClick={() => {
                      setPinnedPost(null);
                      setActiveTab('latest');
                    }}
                  >
                    <span>Latest</span>
                    {activeTab === 'latest' && <i className="x-tab-indicator" />}
                  </button>
                </div>
              </header>

              {/* Mobile / Tablet Search Bar */}
              <div className="mobile-utility-bar" aria-label="Search posts">
                <div className="mobile-search-wrap">
                  <XSearchIcon size={15} className="mobile-search-icon" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search"
                    aria-label="Search posts or handle"
                    className="mobile-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="mobile-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <XCloseIcon size={12} />
                    </button>
                  )}
                </div>

                <span className="mobile-pulse-badge" title="Dislikes cast today (UTC)">
                  {formatCompact(stats?.dislikesToday ?? 0)} today
                </span>
              </div>

              <SubmitBox
                inputRef={submitInputRef}
                turnstileSiteKey={turnstileSiteKey}
                prefillUrl={composerPrefill}
                onPrefillConsumed={() => setComposerPrefill('')}
                onSubmitted={handleSubmitted}
                onOpenExisting={openPost}
              />

              {pinnedPost && activeTab !== 'latest' && !debouncedQuery && (
                <div className="pinned-submission-box">
                  <div className="pinned-submission-header">
                    <span>
                      {pinnedPost.alreadyExisted ? 'Already on board' : 'Just added'}
                    </span>
                    <button
                      type="button"
                      className="pinned-dismiss-btn"
                      onClick={() => setPinnedPost(null)}
                      aria-label="Dismiss pinned post"
                    >
                      <XCloseIcon size={14} />
                    </button>
                  </div>
                  <PostCard
                    post={pinnedPost.post}
                    activeTab={activeTab}
                    onOpenPost={openPost}
                    onToggleDislike={(id) => {
                      void handleToggleDislike(id).catch(() => {});
                    }}
                    onRefresh={async (id) => {
                      await handleRefreshPost(id);
                    }}
                    onFilterAuthor={handleFilterAuthor}
                    onOpenLightbox={setLightbox}
                  />
                </div>
              )}

              {debouncedQuery && (
                <div className="active-filter-bar">
                  <span className="filter-pill">
                    Filtering: {debouncedQuery}
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear filter"
                    >
                      ×
                    </button>
                  </span>
                </div>
              )}

              {/* Zero-height X-style Floating Refresh Pill (overlays feed only when triggered) */}
              <div
                className={`floating-refresh-anchor ${showFloatingPill ? 'is-visible' : ''}`}
                role="status"
                aria-live="polite"
              >
                <button
                  type="button"
                  className={`floating-refresh-pill ${pendingUpdates > 0 ? 'has-updates' : ''}`}
                  onClick={handleFloatingRefresh}
                  disabled={refreshingFeed || !showFloatingPill}
                  tabIndex={showFloatingPill ? 0 : -1}
                  title="Scroll to top and refresh rankings"
                >
                  {refreshingFeed ? (
                    <XSpinnerIcon size={15} />
                  ) : (
                    <XChevronUpIcon size={15} />
                  )}

                  {pillAvatars.length > 0 && (
                    <span className="pill-avatar-stack" aria-hidden="true">
                      {pillAvatars.map((a) =>
                        a.avatar ? (
                          <img
                            key={a.handle}
                            src={a.avatar}
                            alt=""
                            className="pill-avatar-dot"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span key={a.handle} className="pill-avatar-dot is-fallback">
                            {getInitials(a.name)}
                          </span>
                        )
                      )}
                    </span>
                  )}

                  <span className="pill-refresh-label">{refreshPillLabel}</span>
                </button>
              </div>

              {loading ? (
                <div className="stream-state">
                  <XSpinnerIcon size={24} />
                  <span>Loading leaderboard…</span>
                </div>
              ) : loadError ? (
                <div className="stream-state is-error">
                  <p>{loadError}</p>
                  <button
                    type="button"
                    className="x-pill-secondary"
                    onClick={() => void loadBoard()}
                  >
                    Try again
                  </button>
                </div>
              ) : posts.length === 0 ? (
                <div className="stream-empty">
                  <div className="empty-icon-ring">
                    <XDislikeIcon size={24} filled />
                  </div>
                  <h3>
                    {searchedTweetId
                      ? 'This post isn’t on Disliked yet'
                      : 'No disliked posts here yet'}
                  </h3>
                  <p>
                    {searchedTweetId
                      ? `Post #${searchedTweetId} hasn’t been added yet. Add it now to cast the first dislike.`
                      : debouncedQuery
                        ? `No cached posts matched "${debouncedQuery}".`
                        : 'Paste any public x.com post link above to add it to today’s board.'}
                  </p>
                  {searchedTweetId ? (
                    <button
                      type="button"
                      className="x-pill-crimson"
                      onClick={() => void handleAddFromSearch()}
                      disabled={addingFromSearch}
                    >
                      {addingFromSearch ? (
                        <>
                          <XSpinnerIcon size={15} />
                          <span>Adding post…</span>
                        </>
                      ) : (
                        <>
                          <XDislikeIcon size={16} filled />
                          <span>Add &amp; Dislike This Post</span>
                        </>
                      )}
                    </button>
                  ) : (
                    !debouncedQuery && (
                      <button type="button" className="x-pill-blue" onClick={handleFocusSubmit}>
                        Add First Post
                      </button>
                    )
                  )}
                </div>
              ) : (
                <div className="stream-list">
                  {posts
                    .filter(
                      (p) =>
                        !(
                          pinnedPost &&
                          activeTab !== 'latest' &&
                          !debouncedQuery &&
                          p.tweetId === pinnedPost.post.tweetId
                        )
                    )
                    .map((post) => (
                      <PostCard
                        key={post.tweetId}
                        post={post}
                        activeTab={activeTab}
                        onOpenPost={openPost}
                        onToggleDislike={(id) => {
                          void handleToggleDislike(id).catch(() => {});
                        }}
                        onRefresh={async (id) => {
                          await handleRefreshPost(id);
                        }}
                        onFilterAuthor={handleFilterAuthor}
                        onOpenLightbox={setLightbox}
                      />
                    ))}

                  {hasMorePosts && (
                    <div className="load-more-wrap">
                      <button
                        type="button"
                        className="load-more-btn"
                        onClick={() => void handleLoadMorePosts()}
                        disabled={loadingMorePosts}
                      >
                        {loadingMorePosts ? (
                          <>
                            <XSpinnerIcon size={15} />
                            <span>Loading more posts…</span>
                          </>
                        ) : (
                          <span>Show more posts</span>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>

        <RightSidebar
          stats={stats}
          explore={explore}
          selectedDate={selectedDate}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            if (selectedTweetId && q.trim()) closePost();
            setSearchQuery(q);
          }}
          onSelectDate={(date) => {
            if (selectedTweetId) closePost();
            setSelectedDate(date);
            setActiveTab('daily');
          }}
          onSelectAuthor={handleFilterAuthor}
        />
      </div>

      {composeModalOpen && (
        <div
          className="compose-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add X Post"
          onClick={(e) => {
            if (e.target === e.currentTarget) setComposeModalOpen(false);
          }}
        >
          <div className="compose-modal">
            <div className="compose-modal-header">
              <button
                type="button"
                className="compose-modal-close"
                onClick={() => setComposeModalOpen(false)}
                aria-label="Close"
              >
                <XCloseIcon size={18} />
              </button>
              <span className="compose-modal-title">Add X Post</span>
            </div>
            <SubmitBox
              variant="modal"
              autoFocus
              turnstileSiteKey={turnstileSiteKey}
              onSubmitted={(res) => {
                setComposeModalOpen(false);
                if (selectedTweetId) closePost();
                handleSubmitted(res);
                window.scrollTo({ top: 0, behavior: 'smooth' });
                showToast(
                  res.alreadyExisted
                    ? 'Already on the board — your dislike was counted.'
                    : 'Post added with your dislike.'
                );
              }}
              onOpenExisting={(tweetId) => {
                setComposeModalOpen(false);
                openPost(tweetId);
              }}
            />
          </div>
        </div>
      )}

      <PhotoLightbox
        lightbox={lightbox}
        onClose={() => setLightbox(null)}
        onChangeIndex={(index) =>
          setLightbox((prev) => (prev ? { ...prev, index } : null))
        }
      />

      {toast && (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
