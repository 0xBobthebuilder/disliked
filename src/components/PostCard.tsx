import { useState } from 'react';
import type { FeedTab, LightboxState, PostItem } from '../types';
import { formatCompact, formatRelativeTime, getInitials, safeExternalUrl } from '../utils/format';
import {
  getXLikeIntentUrl,
  getXPostUrl,
  getXReplyIntentUrl,
  getXRepostIntentUrl,
  openXIntentPopup,
} from '../utils/xIntents';
import {
  XContextNoteIcon,
  XDislikeIcon,
  XExternalIcon,
  XHeartIcon,
  XRefreshIcon,
  XReplyIcon,
  XRepostIcon,
  XVerifiedIcon,
  XViewsIcon,
} from './Icons';
import { MediaGrid } from './MediaGrid';

interface PostCardProps {
  post: PostItem;
  activeTab: FeedTab;
  onOpenPost: (tweetId: string) => void;
  onToggleDislike: (tweetId: string) => void;
  onRefresh: (tweetId: string) => Promise<void>;
  onFilterAuthor: (handle: string) => void;
  onOpenLightbox: (state: LightboxState) => void;
}

export function renderFormattedText(text: string, onFilterAuthor: (handle: string) => void) {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  const tokenRegex = /(https?:\/\/[^\s]+|@[A-Za-z0-9_]{1,15}|#[A-Za-z0-9_]+)/g;
  const parts = normalized.split(tokenRegex);

  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      const display = part.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="tweet-link"
          onClick={(e) => e.stopPropagation()}
        >
          {display}
          {part.length > 48 ? '…' : ''}
        </a>
      );
    }
    if (/^@[A-Za-z0-9_]{1,15}$/.test(part)) {
      const handle = part.slice(1);
      return (
        <button
          key={idx}
          type="button"
          className="tweet-mention"
          onClick={(e) => {
            e.stopPropagation();
            onFilterAuthor(handle);
          }}
        >
          {part}
        </button>
      );
    }
    if (/^#[A-Za-z0-9_]+$/.test(part)) {
      return (
        <span key={idx} className="tweet-hashtag">
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function PostCard({
  post,
  activeTab,
  onOpenPost,
  onToggleDislike,
  onRefresh,
  onFilterAuthor,
  onOpenLightbox,
}: PostCardProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const displayDislikes = activeTab === 'daily' ? post.dayDislikes : post.totalDislikes;
  const postUrl = getXPostUrl(post.tweetId, post.authorHandle);

  const rankTier =
    post.rank === 1 ? 'rank-1' : post.rank === 2 ? 'rank-2' : post.rank === 3 ? 'rank-3' : 'rank-n';

  function handleCardClick(e: React.MouseEvent) {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, video')) return;
    onOpenPost(post.tweetId);
  }

  function handleCardKeyDown(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenPost(post.tweetId);
    }
  }

  async function handleRefreshClick(e: React.MouseEvent) {
    e.stopPropagation();
    if (refreshing) return;
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      await onRefresh(post.tweetId);
      setRefreshMsg('Updated');
      setTimeout(() => setRefreshMsg(null), 2000);
    } catch (err) {
      setRefreshMsg(err instanceof Error ? err.message : 'Wait a bit');
      setTimeout(() => setRefreshMsg(null), 3000);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <article
      className={`x-post-card ${post.isDeleted ? 'is-deleted' : ''}`}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      tabIndex={0}
      aria-label={`Post by ${post.authorName}. Press Enter to inspect details.`}
    >
      <div className="x-post-gutter">
        {post.authorAvatar && !avatarFailed ? (
          <img
            src={post.authorAvatar}
            alt={post.authorName}
            className="x-avatar"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <div className="x-avatar x-avatar-fallback" aria-hidden="true">
            {getInitials(post.authorName)}
          </div>
        )}
        {post.rank > 0 && (
          <span className={`rank-pill ${rankTier}`} title={`Rank #${post.rank}`}>
            #{post.rank}
          </span>
        )}
      </div>

      <div className="x-post-body">
        <div className="x-post-header">
          <div className="x-author-line">
            <button
              type="button"
              className="x-author-btn"
              onClick={(e) => {
                e.stopPropagation();
                onFilterAuthor(post.authorHandle);
              }}
            >
              <span className="x-author-name">{post.authorName}</span>
              {post.authorVerified && (
                <XVerifiedIcon size={17} className="x-verified-icon" aria-label="Verified" />
              )}
              <span className="x-author-handle">@{post.authorHandle}</span>
            </button>
            {post.postedAt && (
              <>
                <span className="x-meta-dot">·</span>
                <time
                  dateTime={post.postedAt}
                  className="x-post-time"
                  title={new Date(post.postedAt).toUTCString()}
                >
                  {formatRelativeTime(post.postedAt)}
                </time>
              </>
            )}
          </div>

          <div className="x-top-actions">
            {refreshMsg && <span className="x-refresh-note">{refreshMsg}</span>}
            <button
              type="button"
              className="x-icon-subtle"
              onClick={handleRefreshClick}
              disabled={refreshing}
              title="Refresh cached X metrics"
              aria-label="Refresh cached X metrics"
            >
              <XRefreshIcon size={15} className={refreshing ? 'spin' : ''} />
            </button>
            <a
              href={postUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="x-ext-badge"
              title="View original post on X"
              onClick={(e) => e.stopPropagation()}
            >
              <span>X</span>
              <XExternalIcon size={12} />
            </a>
          </div>
        </div>

        {post.replyingToHandle && (
          <div className="x-replying-to">
            Replying to{' '}
            <button
              type="button"
              className="tweet-mention"
              onClick={(e) => {
                e.stopPropagation();
                onFilterAuthor(post.replyingToHandle!);
              }}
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

        <p className="x-post-text">{renderFormattedText(post.text, onFilterAuthor)}</p>

        <MediaGrid media={post.media} postUrl={postUrl} onOpenLightbox={onOpenLightbox} />

        {post.linkCard && post.media.length === 0 && safeExternalUrl(post.linkCard.url) && (
          <a
            href={safeExternalUrl(post.linkCard.url)!}
            target="_blank"
            rel="noopener noreferrer"
            className="x-link-card"
            onClick={(e) => e.stopPropagation()}
          >
            {safeExternalUrl(post.linkCard.image) && (
              <img
                src={safeExternalUrl(post.linkCard.image)!}
                alt={post.linkCard.title}
                className="x-link-card-img"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="x-link-card-body">
              {post.linkCard.domain && <span className="x-link-card-domain">{post.linkCard.domain}</span>}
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
            onClick={(e) => e.stopPropagation()}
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
          <div className="x-community-note" onClick={(e) => e.stopPropagation()}>
            <div className="x-community-note-head">
              <XContextNoteIcon size={15} />
              <span>Readers added context</span>
            </div>
            <p className="x-community-note-text">{post.communityNote}</p>
          </div>
        )}

        <div className="x-action-bar" role="group" aria-label="Post actions">
          <button
            type="button"
            className="x-engage-pill is-reply"
            onClick={(e) => {
              e.stopPropagation();
              openXIntentPopup(getXReplyIntentUrl(post.tweetId));
            }}
            title={`Reply on X (${post.replyCount.toLocaleString()} replies)`}
          >
            <XReplyIcon size={19} />
            <span>{formatCompact(post.replyCount)}</span>
          </button>

          <button
            type="button"
            className="x-engage-pill is-repost"
            onClick={(e) => {
              e.stopPropagation();
              openXIntentPopup(getXRepostIntentUrl(post.tweetId));
            }}
            title={`Repost on X (${post.repostCount.toLocaleString()} reposts)`}
          >
            <XRepostIcon size={19} />
            <span>{formatCompact(post.repostCount)}</span>
          </button>

          <button
            type="button"
            className="x-engage-pill is-like"
            onClick={(e) => {
              e.stopPropagation();
              openXIntentPopup(getXLikeIntentUrl(post.tweetId));
            }}
            title={`Like on X (${post.likeCount.toLocaleString()} likes)`}
          >
            <XHeartIcon size={19} />
            <span>{formatCompact(post.likeCount)}</span>
          </button>

          {post.viewCount > 0 && (
            <span
              className="x-engage-pill is-static is-views"
              title={`${post.viewCount.toLocaleString()} views on X`}
            >
              <XViewsIcon size={19} />
              <span>{formatCompact(post.viewCount)}</span>
            </span>
          )}

          <button
            type="button"
            className={`x-engage-pill is-dislike ${post.hasDisliked ? 'is-disliked' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleDislike(post.tweetId);
            }}
            aria-pressed={post.hasDisliked}
            title={
              activeTab === 'daily'
                ? `${post.dayDislikes.toLocaleString()} dislikes this day · ${post.totalDislikes.toLocaleString()} total`
                : `${post.totalDislikes.toLocaleString()} total dislikes`
            }
          >
            <XDislikeIcon size={19} filled={post.hasDisliked} />
            <span>{formatCompact(displayDislikes)}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
