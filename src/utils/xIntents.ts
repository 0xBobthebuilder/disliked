export function getXPostUrl(tweetId: string, authorHandle: string): string {
  return `https://x.com/${encodeURIComponent(authorHandle)}/status/${encodeURIComponent(tweetId)}`;
}

export function getXQuotesPageUrl(tweetId: string, authorHandle: string): string {
  return `https://x.com/${encodeURIComponent(authorHandle)}/status/${encodeURIComponent(tweetId)}/quotes`;
}

export function getXLikeIntentUrl(tweetId: string): string {
  return `https://x.com/intent/like?tweet_id=${encodeURIComponent(tweetId)}`;
}

export function getXRepostIntentUrl(tweetId: string): string {
  return `https://x.com/intent/retweet?tweet_id=${encodeURIComponent(tweetId)}`;
}

export function getXReplyIntentUrl(tweetId: string, text?: string): string {
  const params = new URLSearchParams({ in_reply_to: tweetId });
  if (text?.trim()) {
    params.set('text', text.trim());
  }
  return `https://x.com/intent/tweet?${params.toString()}`;
}

export function getXQuoteIntentUrl(tweetId: string, authorHandle: string): string {
  const params = new URLSearchParams({
    url: getXPostUrl(tweetId, authorHandle),
  });
  return `https://x.com/intent/tweet?${params.toString()}`;
}

export function openXIntentPopup(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}
