import { useState } from 'react';
import type { BoardStats, ExploreData } from '../types';
import { formatCompact, formatDayLabel, formatRelativeTime } from '../utils/format';
import { XCloseIcon, XMoreDotsIcon, XSearchIcon } from './Icons';

interface RightSidebarProps {
  stats: BoardStats | null;
  explore: ExploreData | null;
  selectedDate: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectDate: (date: string) => void;
  onSelectAuthor: (handle: string) => void;
}

export function RightSidebar({
  stats,
  explore,
  selectedDate,
  searchQuery,
  onSearchChange,
  onSelectDate,
  onSelectAuthor,
}: RightSidebarProps) {
  const [newsDismissed, setNewsDismissed] = useState(false);
  const [showAllTrends, setShowAllTrends] = useState(false);

  const todayUtc = stats?.todayUtc || selectedDate;
  const availableDates = stats?.availableDates ?? [];
  const hasToday = availableDates.some((d) => d.date === todayUtc);
  const dateChips = hasToday
    ? availableDates
    : [{ date: todayUtc, dislikes: stats?.dislikesToday ?? 0 }, ...availableDates];

  const newsItems = explore?.news ?? [];
  const trendItems = explore?.trends ?? [];
  const visibleTrends = showAllTrends ? trendItems : trendItems.slice(0, 4);

  return (
    <aside className="right-rail">
      <div className="right-rail-inner">
        <div className="x-search-wrap">
          <XSearchIcon size={17} className="x-search-icon" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search text, @handle, or X link"
            aria-label="Search posts or handle"
            className="x-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              className="x-search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <XCloseIcon size={13} />
            </button>
          )}
        </div>

        {!newsDismissed && (
          <section className="x-widget-card news-widget" aria-label="Today's News">
            <div className="x-widget-head">
              <h2 className="x-widget-title">Today&rsquo;s News</h2>
              <button
                type="button"
                className="x-widget-close-btn"
                onClick={() => setNewsDismissed(true)}
                aria-label="Dismiss Today's News"
                title="Hide Today's News"
              >
                <XCloseIcon size={16} />
              </button>
            </div>

            {newsItems.length === 0 ? (
              <p className="x-widget-empty">Loading today&rsquo;s top headlines…</p>
            ) : (
              <div className="news-list">
                {newsItems.slice(0, 3).map((item) => (
                  <a
                    key={item.id}
                    href={item.xSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="news-item-row"
                    title={`Search "${item.title}" on X`}
                  >
                    <strong className="news-item-title">{item.title}</strong>
                    <div className="news-item-meta">
                      {item.thumbnails.length > 0 && (
                        <span className="news-thumb-stack" aria-hidden="true">
                          {item.thumbnails.slice(0, 3).map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt=""
                              className="news-thumb-dot"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          ))}
                        </span>
                      )}
                      <span className="news-meta-copy">
                        {item.publishedAt ? `${formatRelativeTime(item.publishedAt)} ago · ` : ''}
                        {item.category} · {item.traffic}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="x-widget-card happening-widget" aria-label="What's happening">
          <h2 className="x-widget-title">What&rsquo;s happening</h2>

          {visibleTrends.length === 0 ? (
            <p className="x-widget-empty">Loading trending topics…</p>
          ) : (
            <div className="happening-list">
              {visibleTrends.map((trend) =>
                trend.isLocal ? (
                  <button
                    key={trend.id}
                    type="button"
                    className="happening-row"
                    onClick={() => onSelectAuthor(trend.query)}
                  >
                    <div className="happening-row-top">
                      <span className="happening-cat">{trend.category}</span>
                      <XMoreDotsIcon size={15} className="happening-dots" />
                    </div>
                    <strong className="happening-title">{trend.title}</strong>
                    <span className="happening-sub">{trend.subtitle}</span>
                  </button>
                ) : (
                  <a
                    key={trend.id}
                    href={`https://x.com/search?q=${encodeURIComponent(trend.query)}&src=typed_query`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="happening-row"
                  >
                    <div className="happening-row-top">
                      <span className="happening-cat">{trend.category}</span>
                      <XMoreDotsIcon size={15} className="happening-dots" />
                    </div>
                    <strong className="happening-title">{trend.title}</strong>
                    <span className="happening-sub">{trend.subtitle}</span>
                  </a>
                )
              )}
            </div>
          )}

          {trendItems.length > 4 && (
            <button
              type="button"
              className="happening-show-more"
              onClick={() => setShowAllTrends((prev) => !prev)}
            >
              {showAllTrends ? 'Show less' : 'Show more'}
            </button>
          )}
        </section>

        <section className="x-widget-card">
          <div className="x-widget-head">
            <h2 className="x-widget-title">Daily Boards</h2>
            <span className="x-widget-sub">
              {formatCompact(stats?.dislikesToday ?? 0)} today · UTC
            </span>
          </div>

          <div className="date-list">
            {dateChips.slice(0, 5).map((item) => (
              <button
                key={item.date}
                type="button"
                className={`date-row ${selectedDate === item.date ? 'is-selected' : ''}`}
                onClick={() => onSelectDate(item.date)}
              >
                <span className="date-label">{formatDayLabel(item.date, todayUtc)}</span>
                <span className="date-count">
                  {formatCompact(item.dislikes)} {item.dislikes === 1 ? 'dislike' : 'dislikes'}
                </span>
              </button>
            ))}
          </div>
        </section>

        <footer className="x-footer-note">
          Unofficial third-party dislike index for public X posts. Anonymous voting deduplicated per
          post. Not affiliated with X Corp.
        </footer>
      </div>
    </aside>
  );
}
