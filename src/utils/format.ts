export function formatCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 1000) return String(value);
  if (value < 1_000_000) {
    const n = value / 1000;
    return `${n >= 100 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, '')}K`;
  }
  const n = value / 1_000_000;
  return `${n >= 100 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, '')}M`;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return `${Math.max(diffSec, 1)}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;

  const sameYear = date.getUTCFullYear() === new Date().getUTCFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

export function formatFullTimestamp(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${timePart} · ${datePart} UTC`;
}

export function formatDayLabel(dayBucket: string, todayUtc: string): string {
  if (dayBucket === todayUtc) return 'Today';
  const d = new Date(`${dayBucket}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dayBucket;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function extractPreviewTweetId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{1,22}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/(?:i\/web\/status|[^/\s]+\/status(?:es)?)\/(\d{1,22})/i
  );
  return match ? match[1] : null;
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const rawParts = cleaned.split(/\s+/).filter(Boolean);
  const parts =
    rawParts.length > 2 && /^(the|a|an)$/i.test(rawParts[0]) ? rawParts.slice(1) : rawParts;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const AVATAR_PALETTE = [
  '#1d9bf0',
  '#f4212e',
  '#00ba7c',
  '#7856ff',
  '#ff7a00',
  '#f91880',
];

export function getTagColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}
