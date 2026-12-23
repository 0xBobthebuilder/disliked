import { useCallback, useEffect, useState } from 'react';
import {
  fetchDiscoverPosts,
  fetchPostDetail,
  fetchPostInteractions,
  refreshPostInteractions,
} from '../api';
import type {
  InteractionItem,
  InteractionKind,
  InteractionsResponse,
  LightboxState,
  PostItem,
} from '../types';
import {
  formatCompact,
  formatFullTimestamp,
  formatRelativeTime,
  getInitials,
  safeExternalUrl,
} from '../utils/format';
import {
  getXLikeIntentUrl,
  getXPostUrl,
  getXQuoteIntentUrl,
  getXQuotesPageUrl,
  getXReplyIntentUrl,
  getXRepostIntentUrl,
  openXIntentPopup,
} from '../utils/xIntents';
import {
  XCheckIcon,
  XChevronLeftIcon,
  XContextNoteIcon,
  XDislikeIcon,
  XExternalIcon,
  XHeartIcon,
  XQuoteIcon,
  XRefreshIcon,
  XReplyIcon,
  XRepostIcon,
  XShareIcon,
  XSpinnerIcon,
  XVerifiedIcon,
  XViewsIcon,
} from './Icons';
import { MediaGrid } from './MediaGrid';
import { PostCard, renderFormattedText } from './PostCard';

interface PostDetailProps {
  tweetId: string;
  onBack: () => void;
  onOpenPost: (tweetId: string) => void;
  onToggleDislike: (tweetId: string) => Promise<void>;
  onRefresh: (tweetId: string) => Promise<PostItem | null>;
  onFilterAuthor: (handle: string) => void;
  onOpenLightbox: (state: LightboxState) => void;
}

function InteractionCard({
  item,
  onFilterAuthor,
  onOpenLightbox,
}: {
  item: InteractionItem;
  onFilterAuthor: (handle: string) => void;
  onOpenLightbox: (state: LightboxState) => void;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const itemUrl = getXPostUrl(item.tweetId, item.authorHandle);

  return (
    <article className="interaction-card">
      <div className="x-post-gutter">
        {item.authorAvatar && !avatarFailed ? (
          <img
            src={item.authorAvatar}
            alt={item.authorName}
            className="x-avatar"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <div className="x-avatar x-avatar-fallback" aria-hidden="true">
            {getInitials(item.authorName)}
          </div>
        )}
      </div>

      <div className="x-post-body">
        <div className="x-post-header">
          <div className="x-author-line">
            <a
              href={itemUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="x-author-btn"
            >
              <span className="x-author-name">{item.authorName}</span>
              {item.authorVerified && <XVerifiedIcon size={16} className="x-verified-icon" />}
              <span className="x-author-handle">@{item.authorHandle}</span>
            </a>
            {item.postedAt && (
              <>
                <span className="x-meta-dot">·</span>
                <time dateTime={item.postedAt} className="x-post-time">
                  {formatRelativeTime(item.postedAt)}
                </time>
              </>
            )}
          </div>

          <a
            href={itemUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="x-ext-badge"
            title="Open on X"
          >
            <span>X</span>
            <XExternalIcon size={11} />
          </a>
        </div>

        <p className="x-post-text">{renderFormattedText(item.text, onFilterAuthor)}</p>

        <MediaGrid media={item.media} postUrl={itemUrl} onOpenLightbox={onOpenLightbox} />

        <div className="x-action-bar is-interaction">
          <button
            type="button"
            className="x-engage-pill is-reply"
            onClick={() => openXIntentPopup(getXReplyIntentUrl(item.tweetId))}
            title="Reply on X"
          >
            <XReplyIcon size={18} />
            <span>{formatCompact(item.replyCount)}</span>
          </button>

          <button
            type="button"
            className="x-engage-pill is-repost"
            onClick={() => openXIntentPopup(getXRepostIntentUrl(item.tweetId))}
            title="Repost on X"
          >
            <XRepostIcon size={18} />
            <span>{formatCompact(item.repostCount)}</span>
          </button>

          <button
            type="button"
            className="x-engage-pill is-like"
            onClick={() => openXIntentPopup(getXLikeIntentUrl(item.tweetId))}
            title="Like on X"
          >
            <XHeartIcon size={18} />
            <span>{formatCompact(item.likeCount)}</span>
          </button>

          {item.viewCount > 0 && (
            <span className="x-engage-pill is-static is-views">
              <XViewsIcon size={18} />
              <span>{formatCompact(item.viewCount)}</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function PostDetail({
  tweetId,
  onBack,
  onOpenPost,
  onToggleDislike,
  onRefresh,
  onFilterAuthor,
  onOpenLightbox,
}: PostDetailProps) {
  const [post, setPost] = useState<PostItem | null>(null);
  const [discoverPosts, setDiscoverPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeKind, setActiveKind] = useState<InteractionKind>('reply');
  const [snapshots, setSnapshots] = useState<Partial<Record<InteractionKind, InteractionsResponse>>>({});
  const [loadingKind, setLoadingKind] = useState<InteractionKind | null>(null);
  const [refreshingKind, setRefreshingKind] = useState(false);
  const [refreshKindMsg, setRefreshKindMsg] = useState<string | null>(null);

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [parentAvatarFailed, setParentAvatarFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSnapshots({});
    setActiveKind('reply');
    try {
      const [data, discoverData] = await Promise.all([
        fetchPostDetail(tweetId),
        fetchDiscoverPosts(tweetId, 10).catch(() => ({ posts: [] })),
      ]);
      setPost(data.post);
      setDiscoverPosts(discoverData.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load post.');
    } finally {
      setLoading(false);
    }
  }, [tweetId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const loadInteractions = useCallback(
    async (kind: InteractionKind) => {
      setLoadingKind(kind);
      setRefreshKindMsg(null);
      try {
        const res = await fetchPostInteractions(tweetId, kind);
        setSnapshots((prev) => ({ ...prev, [kind]: res }));
      } catch {
        setSnapshots((prev) => ({
          ...prev,
          [kind]: {
            kind,
            configured: false,
            fetched: false,
            fetchedAt: null,
            budgetLimited: false,
            error: 'Could not load snapshot.',
            items: [],
          },
        }));
      } finally {
        setLoadingKind((curr) => (curr === kind ? null : curr));
      }
    },
    [tweetId]
  );

  // Lazy-fetch only the active tab when post is loaded and tab hasn't been fetched yet
  useEffect(() => {
    if (!post) return;
    if (snapshots[activeKind]) return;
    void loadInteractions(activeKind);
  }, [post, activeKind, snapshots, loadInteractions]);

  async function handleRefreshSnapshot() {
    if (refreshingKind) return;
    setRefreshingKind(true);
    setRefreshKindMsg(null);
    try {
      const res = await refreshPostInteractions(tweetId, activeKind);
      setSnapshots((prev) => ({ ...prev, [activeKind]: res }));
      setRefreshKindMsg('Snapshot updated');
      window.setTimeout(() => setRefreshKindMsg(null), 2500);
    } catch (err) {
      setRefreshKindMsg(err instanceof Error ? err.message : 'Refresh unavailable');
      window.setTimeout(() => setRefreshKindMsg(null), 3500);
    } finally {
      setRefreshingKind(false);
    }
  }

  async function handleDislikeClick() {
    if (!post) return;
    const prev = post;
    const nextDisliked = !post.hasDisliked;
    const delta = nextDisliked ? 1 : -1;
    setPost({
      ...post,
      hasDisliked: nextDisliked,
      totalDislikes: Math.max(0, post.totalDislikes + delta),
      dayDislikes: Math.max(0, post.dayDislikes + delta),
    });
    try {
      await onToggleDislike(post.tweetId);
      const fresh = await fetchPostDetail(post.tweetId);
      setPost(fresh.post);
    } catch {
      setPost(prev);
    }
  }

  async function handleRefreshClick() {
    if (!post || refreshing) return;
    setRefreshing(true);
    try {
      const updated = await onRefresh(post.tweetId);
      if (updated) setPost(updated);
    } catch {
      // Handled by parent toast
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDiscoverDislike(otherId: string) {
    const target = discoverPosts.find((p) => p.tweetId === otherId);
    if (!target) return;

    const nextDisliked = !target.hasDisliked;
    const delta = nextDisliked ? 1 : -1;
    setDiscoverPosts((prev) =>
      prev.map((p) =>
        p.tweetId === otherId
          ? {
              ...p,
              hasDisliked: nextDisliked,
              totalDislikes: Math.max(0, p.totalDislikes + delta),
              dayDislikes: Math.max(0, p.dayDislikes + delta),
            }
          : p
      )
    );

    try {
      await onToggleDislike(otherId);
    } catch {
      setDiscoverPosts((prev) => prev.map((p) => (p.tweetId === otherId ? target : p)));
    }
  }

  async function handleDiscoverRefresh(otherId: string) {
    const updated = await onRefresh(otherId);
    if (updated) {
      setDiscoverPosts((prev) =>
        prev.map((p) => (p.tweetId === otherId ? { ...updated, rank: p.rank } : p))
      );
    }
  }

  function handleCopyLink() {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const postUrl = post ? getXPostUrl(post.tweetId, post.authorHandle) : '';
  const quotesUrl = post ? getXQuotesPageUrl(post.tweetId, post.authorHandle) : '';
  const activeSnapshot = snapshots[activeKind];
  const isLoadingActiveTab = loadingKind === activeKind && !activeSnapshot;

  return (
    <div className="detail-shell">
      <div className="center-sticky-header detail-header">
        <button
          type="button"
          className="back-circle-btn"
          onClick={onBack}
          aria-label="Back to timeline"
        >
          <XChevronLeftIcon size={22} />
        </button>
        <h1 className="detail-header-title">Post</h1>
        <div className="detail-header-spacer" aria-hidden="true" />
      </div>

      {loading ? (
        <div className="stream-state">
          <XSpinnerIcon size={24} />
          <span>Loading post…</span>
        </div>
      ) : error || !post ? (
        <div className="stream-state is-error">
          <p>{error || 'Post not found.'}</p>
          <button type="button" className="x-pill-secondary" onClick={onBack}>
            Return to timeline
          </button>
        </div>
      ) : (
        <>
          {post.parent && (
            <a
              href={getXPostUrl(post.parent.tweetId, post.parent.authorHandle)}
              target="_blank"
              rel="noopener noreferrer"
              className="parent-thread-card"
            >
              <div className="parent-thread-gutter">
                {post.parent.authorAvatar && !parentAvatarFailed ? (
                  <img
                    src={post.parent.authorAvatar}
                    alt={post.parent.authorName}
                    className="x-avatar"
                    referrerPolicy="no-referrer"
                    onError={() => setParentAvatarFailed(true)}
                  />
                ) : (
                  <div className="x-avatar x-avatar-fallback" aria-hidden="true">
                    {getInitials(post.parent.authorName)}
                  </div>
                )}
                <div className="parent-thread-line" aria-hidden="true" />
              </div>

              <div className="parent-thread-body">
                <div className="x-author-line">
                  <span className="x-author-name">{post.parent.authorName}</span>
                  {post.parent.authorVerified && (
                    <XVerifiedIcon size={16} className="x-verified-icon" />
                  )}
                  <span className="x-author-handle">@{post.parent.authorHandle}</span>
                  {post.parent.postedAt && (
                    <>
                      <span className="x-meta-dot">·</span>
                      <time dateTime={post.parent.postedAt} className="x-post-time">
                        {formatRelativeTime(post.parent.postedAt)}
                      </time>
                    </>
                  )}
                </div>
                <p className="x-post-text">{post.parent.text}</p>
              </div>
            </a>
          )}

          <article className="detail-post">
            <div className="detail-author-row">
              {post.authorAvatar && !avatarFailed ? (
                <img
                  src={post.authorAvatar}
                  alt={post.authorName}
                  className="x-avatar"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <div className="x-avatar x-avatar-fallback" aria-hidden="true">
                  {getInitials(post.authorName)}
                </div>
              )}

              <div className="detail-author-stack">
                <button
                  type="button"
                  className="detail-author-name-btn"
                  onClick={() => onFilterAuthor(post.authorHandle)}
                >
                  <span className="x-author-name">{post.authorName}</span>
                  {post.authorVerified && <XVerifiedIcon size={17} className="x-verified-icon" />}
                </button>
                <span className="x-author-handle">@{post.authorHandle}</span>
              </div>

              <div className="detail-author-actions">
                <button
                  type="button"
                  className="x-icon-subtle"
                  onClick={handleRefreshClick}
                  disabled={refreshing}
                  title="Refresh cached X metrics"
                  aria-label="Refresh cached X metrics"
                >
                  <XRefreshIcon size={16} className={refreshing ? 'spin' : ''} />
                </button>
              </div>
            </div>

            {post.replyingToHandle && !post.parent && (
              <div className="x-replying-to is-detail">
                Replying to{' '}
                <button
                  type="button"
                  className="tweet-mention"
                  onClick={() => onFilterAuthor(post.replyingToHandle!)}
                >
                  @{post.replyingToHandle}
                </button>
              </div>
            )}

            {post.isDeleted && (
              <div className="x-deleted-banner">
                Original post is no longer publicly available on X. Showing cached snapshot.
              </div>
            )}

            <p className="detail-post-text">{renderFormattedText(post.text, onFilterAuthor)}</p>

            <MediaGrid media={post.media} postUrl={postUrl} onOpenLightbox={onOpenLightbox} />

            {post.linkCard && post.media.length === 0 && safeExternalUrl(post.linkCard.url) && (
              <a
                href={safeExternalUrl(post.linkCard.url)!}
                target="_blank"
                rel="noopener noreferrer"
                className="x-link-card"
              >
                {safeExternalUrl(post.linkCard.image) && (
                  <img
                    src={safeExternalUrl(post.linkCard.image)!}
                    alt={post.linkCard.title}
                    className="x-link-card-img"
                    referrerPolicy="no-referrer"
                  />
                )}
                <div className="x-link-card-body">
                  {post.linkCard.domain && (
                    <span className="x-link-card-domain">{post.linkCard.domain}</span>
                  )}
                  <strong className="x-link-card-title">{post.linkCard.title}</strong>
                  {post.linkCard.description && (
                    <p className="x-link-card-desc">{post.linkCard.description}</p>
                  )}
                </div>
              </a>
            )}

            {post.quoted && (
              <a
                href={getXPostUrl(post.quoted.tweetId, post.quoted.authorHandle)}
                target="_blank"
                rel="noopener noreferrer"
                className="x-quoted-card"
              >
                <div className="x-quoted-head">
                  {post.quoted.authorAvatar && (
                    <img
                      src={post.quoted.authorAvatar}
                      alt=""
                      className="x-quoted-avatar"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <strong>{post.quoted.authorName}</strong>
                  <span>@{post.quoted.authorHandle}</span>
                </div>
                <p className="x-quoted-text">{post.quoted.text}</p>
              </a>
            )}

            {post.communityNote && (
              <div className="x-community-note">
                <div className="x-community-note-head">
                  <XContextNoteIcon size={15} />
                  <span>Readers added context</span>
                </div>
                <p className="x-community-note-text">{post.communityNote}</p>
              </div>
            )}

            <div className="detail-timestamp-row">
              {post.postedAt && <span>{formatFullTimestamp(post.postedAt)}</span>}
              {post.viewCount > 0 && (
                <>
                  <span>·</span>
                  <span>
                    <strong>{formatCompact(post.viewCount)}</strong> Views
                  </span>
                </>
              )}
              {post.bookmarkCount > 0 && (
                <>
                  <span>·</span>
                  <span>
                    <strong>{formatCompact(post.bookmarkCount)}</strong> Bookmarks
                  </span>
                </>
              )}
            </div>

            <div className="detail-engage-bar" role="group" aria-label="Post actions">
              <button
                type="button"
                className="x-engage-pill is-detail is-reply"
                onClick={() => openXIntentPopup(getXReplyIntentUrl(post.tweetId))}
                title={`Reply on X (${post.replyCount.toLocaleString()} replies)`}
              >
                <XReplyIcon size={20} />
                <span>{formatCompact(post.replyCount)}</span>
              </button>

              <button
                type="button"
                className="x-engage-pill is-detail is-repost"
                onClick={() => openXIntentPopup(getXRepostIntentUrl(post.tweetId))}
                title={`Repost on X (${post.repostCount.toLocaleString()} reposts)`}
              >
                <XRepostIcon size={20} />
                <span>{formatCompact(post.repostCount)}</span>
              </button>

              <button
                type="button"
                className="x-engage-pill is-detail is-like"
                onClick={() => openXIntentPopup(getXLikeIntentUrl(post.tweetId))}
                title={`Like on X (${post.likeCount.toLocaleString()} likes)`}
              >
                <XHeartIcon size={20} />
                <span>{formatCompact(post.likeCount)}</span>
              </button>

              <button
                type="button"
                className={`x-engage-pill is-detail is-dislike ${post.hasDisliked ? 'is-disliked' : ''}`}
                onClick={handleDislikeClick}
                aria-pressed={post.hasDisliked}
                title={`${post.totalDislikes.toLocaleString()} total dislikes on Disliked`}
              >
                <XDislikeIcon size={20} filled={post.hasDisliked} />
                <span>{formatCompact(post.totalDislikes)}</span>
              </button>

              <button
                type="button"
                className="x-engage-pill is-detail is-icon-only is-reply"
                onClick={handleCopyLink}
                title={copied ? 'Link copied' : 'Copy Disliked link'}
                aria-label="Copy link"
              >
                {copied ? <XCheckIcon size={20} /> : <XShareIcon size={20} />}
              </button>
            </div>
          </article>

          <div className="detail-x-intent-bar">
            <button
              type="button"
              className="detail-x-action-btn"
              onClick={() => openXIntentPopup(getXReplyIntentUrl(post.tweetId))}
            >
              <XReplyIcon size={18} />
              <span>Reply on X</span>
            </button>

            <button
              type="button"
              className="detail-x-action-btn"
              onClick={() => openXIntentPopup(getXQuoteIntentUrl(post.tweetId, post.authorHandle))}
            >
              <XQuoteIcon size={18} />
              <span>Quote on X</span>
            </button>
          </div>

          <section className="interactions-section" aria-label="Cached top replies and quotes">
            <div className="interactions-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeKind === 'reply'}
                className={`x-tab-btn ${activeKind === 'reply' ? 'is-active' : ''}`}
                onClick={() => setActiveKind('reply')}
              >
                <span>Top Replies ({formatCompact(post.replyCount)})</span>
                {activeKind === 'reply' && <i className="x-tab-indicator" />}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeKind === 'quote'}
                className={`x-tab-btn ${activeKind === 'quote' ? 'is-active' : ''}`}
                onClick={() => setActiveKind('quote')}
              >
                <span>Top Quotes ({formatCompact(post.quoteCount)})</span>
                {activeKind === 'quote' && <i className="x-tab-indicator" />}
              </button>
            </div>

            {isLoadingActiveTab ? (
              <div className="stream-state">
                <XSpinnerIcon size={22} />
                <span>Loading cached {activeKind === 'reply' ? 'replies' : 'quotes'}…</span>
              </div>
            ) : activeSnapshot && activeSnapshot.items.length > 0 ? (
              <>
                <div className="snapshot-meta-bar">
                  <span className="snapshot-meta-text">
                    Top {activeSnapshot.items.length}{' '}
                    {activeKind === 'reply' ? 'replies' : 'quotes'} snapshot
                    {activeSnapshot.fetchedAt
                      ? ` · ${formatRelativeTime(activeSnapshot.fetchedAt)} ago`
                      : ''}
                  </span>
                  <div className="snapshot-meta-actions">
                    {refreshKindMsg && <span className="x-refresh-note">{refreshKindMsg}</span>}
                    {activeSnapshot.configured && (
                      <button
                        type="button"
                        className="x-icon-subtle"
                        onClick={() => void handleRefreshSnapshot()}
                        disabled={refreshingKind}
                        title="Refresh cached snapshot (once per 12h)"
                        aria-label="Refresh cached snapshot"
                      >
                        <XRefreshIcon size={14} className={refreshingKind ? 'spin' : ''} />
                      </button>
                    )}
                    <a
                      href={activeKind === 'reply' ? postUrl : quotesUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="snapshot-view-all"
                    >
                      <span>View all on X</span>
                      <XExternalIcon size={12} />
                    </a>
                  </div>
                </div>

                {activeSnapshot.items.map((item) => (
                  <InteractionCard
                    key={item.id}
                    item={item}
                    onFilterAuthor={onFilterAuthor}
                    onOpenLightbox={onOpenLightbox}
                  />
                ))}
              </>
            ) : (
              <div className="snapshot-fallback">
                <div className="detail-x-links-card">
                  <a
                    href={activeKind === 'reply' ? postUrl : quotesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="detail-x-link-row"
                  >
                    <div className="detail-x-link-meta">
                      <strong>
                        {activeKind === 'reply' ? 'View replies on X' : 'View quotes on X'}
                      </strong>
                      <span>
                        {activeKind === 'reply'
                          ? `${post.replyCount.toLocaleString()} replies in conversation`
                          : post.quoteCount > 0
                            ? `${post.quoteCount.toLocaleString()} quote posts`
                            : 'Browse quote posts on X'}
                      </span>
                    </div>
                    <XExternalIcon size={15} />
                  </a>
                </div>

                {activeSnapshot?.fetched && (
                  <p className="snapshot-fallback-note">
                    No public {activeKind === 'reply' ? 'replies' : 'quotes'} returned in this
                    snapshot.
                  </p>
                )}
              </div>
            )}
          </section>

          {discoverPosts.length > 0 && (
            <section className="discover-section" aria-label="Discover more posts">
              <div className="discover-header">
                <div className="discover-header-copy">
                  <h2>Discover more</h2>
                  <span>Other disliked posts on Disliked</span>
                </div>
                <button type="button" className="discover-see-all" onClick={onBack}>
                  See all
                </button>
              </div>

              <div className="discover-list">
                {discoverPosts.map((item) => (
                  <PostCard
                    key={item.tweetId}
                    post={item}
                    activeTab="daily"
                    onOpenPost={onOpenPost}
                    onToggleDislike={(id) => {
                      void handleDiscoverDislike(id);
                    }}
                    onRefresh={handleDiscoverRefresh}
                    onFilterAuthor={onFilterAuthor}
                    onOpenLightbox={onOpenLightbox}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
