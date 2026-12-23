import { useState } from 'react';
import type { LightboxState, MediaItem } from '../types';

interface MediaGridProps {
  media: MediaItem[];
  postUrl: string;
  onOpenLightbox: (state: LightboxState) => void;
}

function isPlayableVideoUrl(item: MediaItem): boolean {
  if (item.type !== 'video' && item.type !== 'gif') return false;
  if (!item.url) return false;
  if (item.thumbnailUrl && item.url === item.thumbnailUrl) return false;
  return /\.mp4(\?|$)/i.test(item.url) || /video\.twimg\.com/i.test(item.url);
}

function resolveVideoSrc(url: string): string {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'video.twimg.com' &&
      /\.mp4$/i.test(parsed.pathname)
    ) {
      return `/api/media/video?url=${encodeURIComponent(parsed.toString())}`;
    }
  } catch {
    // Fall through
  }
  return url;
}

export function MediaGrid({ media, postUrl, onOpenLightbox }: MediaGridProps) {
  const [failedVideos, setFailedVideos] = useState<Record<number, boolean>>({});

  if (media.length === 0) return null;

  const visibleMedia = media.slice(0, 4);
  const photoItems = visibleMedia.filter((m) => m.type === 'photo');

  return (
    <div className={`x-media-grid count-${visibleMedia.length}`}>
      {visibleMedia.map((item, idx) => {
        const playable = isPlayableVideoUrl(item) && !failedVideos[idx];

        if (playable) {
          const isGif = item.type === 'gif';
          return (
            <div
              key={idx}
              className="x-media-item is-video"
              onClick={(e) => e.stopPropagation()}
            >
              <video
                src={resolveVideoSrc(item.url)}
                poster={item.thumbnailUrl}
                controls={!isGif}
                autoPlay={isGif}
                loop={isGif}
                muted
                playsInline
                preload="metadata"
                className="x-media-video"
                onError={() => setFailedVideos((prev) => ({ ...prev, [idx]: true }))}
              />
              {isGif && <span className="x-media-pill">GIF</span>}
            </div>
          );
        }

        if (item.type === 'photo') {
          const photoIndex = photoItems.indexOf(item);
          return (
            <button
              key={idx}
              type="button"
              className="x-media-item is-photo-btn"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLightbox({
                  photos: photoItems,
                  index: Math.max(photoIndex, 0),
                  postUrl,
                });
              }}
              aria-label={item.alt || `Open photo ${photoIndex + 1} of ${photoItems.length}`}
            >
              <img
                src={item.thumbnailUrl || item.url}
                alt={item.alt || 'Post photo preview'}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </button>
          );
        }

        return (
          <a
            key={idx}
            href={postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="x-media-item"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={item.thumbnailUrl || item.url}
              alt={item.alt || 'Post media preview'}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
            <span className="x-media-pill">{item.type.toUpperCase()}</span>
          </a>
        );
      })}
    </div>
  );
}
