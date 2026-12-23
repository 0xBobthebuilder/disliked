import { useEffect, useRef, useState } from 'react';
import { lookupPostByUrl, submitPostUrl } from '../api';
import type { PostItem } from '../types';
import { extractPreviewTweetId, formatCompact } from '../utils/format';
import { XDislikeIcon, XLinkIcon, XSpinnerIcon } from './Icons';

interface SubmitBoxProps {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  turnstileSiteKey: string;
  prefillUrl?: string;
  onPrefillConsumed?: () => void;
  onSubmitted: (result: { post: PostItem; alreadyExisted: boolean }) => void;
  onOpenExisting: (tweetId: string) => void;
  variant?: 'inline' | 'modal';
  autoFocus?: boolean;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          action?: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove?: (widgetId?: string) => void;
    };
  }
}

export function SubmitBox({
  inputRef,
  turnstileSiteKey,
  prefillUrl,
  onPrefillConsumed,
  onSubmitted,
  onOpenExisting,
  variant = 'inline',
  autoFocus = false,
}: SubmitBoxProps) {
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [existingMatch, setExistingMatch] = useState<PostItem | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = inputRef ?? localInputRef;
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!autoFocus) return;
    const id = window.setTimeout(() => resolvedInputRef.current?.focus(), 30);
    return () => window.clearTimeout(id);
  }, [autoFocus, resolvedInputRef]);

  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors if DOM already detached
        }
        widgetIdRef.current = undefined;
      }
    };
  }, []);

  useEffect(() => {
    if (!prefillUrl) return;
    setUrl(prefillUrl);
    onPrefillConsumed?.();
  }, [prefillUrl, onPrefillConsumed]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const detectedId = extractPreviewTweetId(url);
  const needsVerification = Boolean(
    turnstileSiteKey && detectedId && !existingMatch?.hasDisliked
  );
  const showTurnstileBox = needsVerification && !turnstileToken;

  // Instant lookup when a valid X URL / ID is pasted
  useEffect(() => {
    if (!detectedId) {
      setExistingMatch(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      lookupPostByUrl(detectedId)
        .then((res) => {
          if (!cancelled) {
            setExistingMatch(res.found ? res.post : null);
          }
        })
        .catch(() => {
          if (!cancelled) setExistingMatch(null);
        });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [detectedId]);

  useEffect(() => {
    if (!needsVerification || !turnstileContainerRef.current) return;
    if (widgetIdRef.current) return;

    let cancelled = false;
    const mountWidget = () => {
      if (cancelled || !window.turnstile || !turnstileContainerRef.current || widgetIdRef.current) {
        return;
      }
      turnstileContainerRef.current.innerHTML = '';
      widgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        action: 'add_post',
        theme: 'dark',
        callback: (token) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      mountWidget();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]'
    );
    if (existingScript) {
      existingScript.addEventListener('load', mountWidget, { once: true });
      return () => {
        cancelled = true;
      };
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = mountWidget;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [needsVerification, turnstileSiteKey]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!detectedId) {
      setError('Paste a full x.com or twitter.com post URL (must contain /status/ID).');
      return;
    }

    if (turnstileSiteKey && !turnstileToken) {
      setError('Please complete the verification check below first.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPostUrl(url, turnstileToken || undefined);
      setUrl('');
      setExistingMatch(null);
      setNotice(
        res.alreadyExisted
          ? 'Already on the board — pinned below with your dislike counted.'
          : 'Added to the board — shown below with your dislike.'
      );
      onSubmitted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add post.');
    } finally {
      setSubmitting(false);
      if (turnstileSiteKey && window.turnstile && widgetIdRef.current) {
        window.turnstile.reset(widgetIdRef.current);
        setTurnstileToken('');
      }
    }
  }

  const submitButtonLabel = existingMatch
    ? existingMatch.hasDisliked
      ? 'View Post'
      : 'Dislike Post'
    : 'Add & Dislike';

  return (
    <section
      className={`x-composer ${variant === 'modal' ? 'is-modal' : ''}`}
      aria-label="Add an X post"
    >
      <div className="x-composer-avatar" aria-hidden="true">
        <XLinkIcon size={19} />
      </div>

      <form onSubmit={handleSubmit} className="x-composer-form">
        <input
          ref={resolvedInputRef}
          type="text"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
            if (notice) setNotice(null);
          }}
          placeholder="Paste an x.com post link..."
          className="x-composer-input"
          disabled={submitting}
          aria-label="X post URL"
        />

        {existingMatch && (
          <div className="composer-match-banner">
            <div className="composer-match-copy">
              <strong>Already on Disliked</strong>
              <span>
                @{existingMatch.authorHandle} · {formatCompact(existingMatch.totalDislikes)}{' '}
                {existingMatch.totalDislikes === 1 ? 'dislike' : 'dislikes'}
              </span>
            </div>
            <button
              type="button"
              className="composer-match-open"
              onClick={() => {
                const targetId = existingMatch.tweetId;
                setUrl('');
                setExistingMatch(null);
                onOpenExisting(targetId);
              }}
            >
              Open post
            </button>
          </div>
        )}

        <div className="x-composer-footer">
          <div className="x-composer-hint">
            {detectedId && !existingMatch && (
              <span className="hint-valid">Post #{detectedId}</span>
            )}
            {needsVerification && turnstileToken && (
              <span className="hint-verified">Verified</span>
            )}
          </div>

          <button
            type="submit"
            className="x-pill-crimson"
            disabled={submitting || !url.trim()}
            onClick={(e) => {
              if (existingMatch?.hasDisliked) {
                e.preventDefault();
                const targetId = existingMatch.tweetId;
                setUrl('');
                setExistingMatch(null);
                onOpenExisting(targetId);
              }
            }}
          >
            {submitting ? (
              <>
                <XSpinnerIcon size={15} />
                <span>Fetching…</span>
              </>
            ) : (
              <>
                <XDislikeIcon size={16} filled />
                <span>{submitButtonLabel}</span>
              </>
            )}
          </button>
        </div>

        {turnstileSiteKey && (
          <div
            ref={turnstileContainerRef}
            className={`turnstile-slot ${showTurnstileBox ? '' : 'is-hidden'}`}
          />
        )}

        {error && (
          <div className="composer-feedback is-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="composer-feedback is-success" role="status">
            {notice}
          </div>
        )}
      </form>
    </section>
  );
}
