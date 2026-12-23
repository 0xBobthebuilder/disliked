import type { BoardStats, FeedTab } from '../types';
import { formatCompact } from '../utils/format';
import { DislikedLogo } from './DislikedLogo';
import { AllTimeIcon, DailyTopIcon, LatestIcon, XPlusIcon } from './Icons';

interface LeftRailProps {
  activeTab: FeedTab;
  inDetailView: boolean;
  stats: BoardStats | null;
  onSelectTab: (tab: FeedTab) => void;
  onFocusSubmit: () => void;
  onLogoClick: () => void;
}

export function LeftRail({
  activeTab,
  inDetailView,
  stats,
  onSelectTab,
  onFocusSubmit,
  onLogoClick,
}: LeftRailProps) {
  const isDaily = !inDetailView && activeTab === 'daily';
  const isAll = !inDetailView && activeTab === 'all';
  const isLatest = !inDetailView && activeTab === 'latest';

  return (
    <aside className="left-rail" aria-label="Primary navigation">
      <div className="left-rail-inner">
        <button
          type="button"
          className="rail-brand-btn"
          onClick={onLogoClick}
          title="Disliked — Daily Dislike Index"
          aria-label="Disliked Home"
        >
          <DislikedLogo size={28} />
        </button>

        <nav className="rail-nav">
          <button
            type="button"
            className={`rail-link ${isDaily ? 'is-active' : ''}`}
            onClick={() => onSelectTab('daily')}
            aria-label="Daily Top"
            title="Daily Top"
          >
            <DailyTopIcon size={28} filled={isDaily} />
            <span>Daily Top</span>
          </button>

          <button
            type="button"
            className={`rail-link ${isAll ? 'is-active' : ''}`}
            onClick={() => onSelectTab('all')}
            aria-label="All-Time"
            title="All-Time"
          >
            <AllTimeIcon size={28} filled={isAll} />
            <span>All-Time</span>
          </button>

          <button
            type="button"
            className={`rail-link ${isLatest ? 'is-active' : ''}`}
            onClick={() => onSelectTab('latest')}
            aria-label="Latest"
            title="Latest"
          >
            <LatestIcon size={28} filled={isLatest} />
            <span>Latest</span>
          </button>
        </nav>

        <button
          type="button"
          className="rail-cta-btn"
          onClick={onFocusSubmit}
          title="Add Post"
          aria-label="Add Post"
        >
          <XPlusIcon size={22} className="rail-cta-icon" />
          <span className="rail-cta-label">Add Post</span>
        </button>

        <div className="rail-footer-pill">
          <div className="rail-footer-dot" />
          <div className="rail-footer-meta">
            <strong>{formatCompact(stats?.dislikesToday ?? 0)} today</strong>
            <span>Disliked · UTC Board</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
