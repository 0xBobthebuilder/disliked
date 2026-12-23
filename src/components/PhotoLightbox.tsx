import { useEffect } from 'react';
import type { LightboxState } from '../types';
import { XChevronLeftIcon, XChevronRightIcon, XCloseIcon, XExternalIcon } from './Icons';

interface PhotoLightboxProps {
  lightbox: LightboxState | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}

export function PhotoLightbox({ lightbox, onClose, onChangeIndex }: PhotoLightboxProps) {
  useEffect(() => {
    if (!lightbox) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (!lightbox) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && lightbox.index > 0) {
        onChangeIndex(lightbox.index - 1);
      } else if (e.key === 'ArrowRight' && lightbox.index < lightbox.photos.length - 1) {
        onChangeIndex(lightbox.index + 1);
      }
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightbox, onClose, onChangeIndex]);

  if (!lightbox) return null;

  const current = lightbox.photos[lightbox.index];
  if (!current) return null;

  const hasPrev = lightbox.index > 0;
  const hasNext = lightbox.index < lightbox.photos.length - 1;

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Expanded photo view"
      onClick={onClose}
    >
      <div className="lightbox-topbar" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="lightbox-icon-btn"
          onClick={onClose}
          aria-label="Close photo viewer"
        >
          <XCloseIcon size={20} />
        </button>

        {lightbox.photos.length > 1 && (
          <span className="lightbox-counter">
            {lightbox.index + 1} / {lightbox.photos.length}
          </span>
        )}

        <a
          href={lightbox.postUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="lightbox-open-x"
        >
          <span>Open on X</span>
          <XExternalIcon size={13} />
        </a>
      </div>

      <div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
        {hasPrev && (
          <button
            type="button"
            className="lightbox-nav-btn is-prev"
            onClick={() => onChangeIndex(lightbox.index - 1)}
            aria-label="Previous photo"
          >
            <XChevronLeftIcon size={24} />
          </button>
        )}

        <img
          src={current.url || current.thumbnailUrl}
          alt={current.alt || 'Expanded photo'}
          className="lightbox-img"
          referrerPolicy="no-referrer"
        />

        {hasNext && (
          <button
            type="button"
            className="lightbox-nav-btn is-next"
            onClick={() => onChangeIndex(lightbox.index + 1)}
            aria-label="Next photo"
          >
            <XChevronRightIcon size={24} />
          </button>
        )}
      </div>

      {current.alt && (
        <div className="lightbox-caption" onClick={(e) => e.stopPropagation()}>
          {current.alt}
        </div>
      )}
    </div>
  );
}
