export interface ExploreNewsItem {
  id: string;
  title: string;
  url: string;
  xSearchUrl: string;
  publishedAt: string | null;
  category: string;
  traffic: string;
  source: string;
  thumbnails: string[];
}

export interface ExploreTrendItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  query: string;
  isLocal: boolean;
}

export interface ExplorePayload {
  news: ExploreNewsItem[];
  trends: ExploreTrendItem[];
  fetchedAt: string;
}

function decodeXml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
  return match ? decodeXml(match[1]) : '';
}

function extractAllBlocks(xml: string, tagName: string): string[] {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'gi');
  const results: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(xml)) !== null) {
    results.push(m[1]);
  }
  return results;
}

function toIsoOrNull(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function titleCaseTrend(raw: string): string {
  if (!raw) return raw;
  // Preserve already mixed-case terms; title-case all-lowercase queries
  if (raw !== raw.toLowerCase()) return raw;
  return raw
    .split(/\s+/)
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

function safeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function buildXSearchUrl(query: string): string {
  return `https://x.com/search?q=${encodeURIComponent(query)}&src=typed_query`;
}

async function fetchGoogleTrendsRss(): Promise<{
  news: ExploreNewsItem[];
  trends: ExploreTrendItem[];
}> {
  const res = await fetch('https://trends.google.com/trending/rss?geo=US', {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml',
      'User-Agent': 'DislikedBot/1.0 (+https://disliked.lol)',
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`Trends RSS returned ${res.status}`);
  }

  const xml = await res.text();
  const itemBlocks = extractAllBlocks(xml, 'item');

  const news: ExploreNewsItem[] = [];
  const trends: ExploreTrendItem[] = [];
  const seenNewsTitles = new Set<string>();

  for (let i = 0; i < itemBlocks.length; i += 1) {
    const block = itemBlocks[i];
    const rawTitle = extractTag(block, 'title');
    if (!rawTitle) continue;

    const displayTitle = titleCaseTrend(rawTitle);
    const traffic = extractTag(block, 'ht:approx_traffic') || 'Trending';
    const pubDate = toIsoOrNull(extractTag(block, 'pubDate'));
    const mainPic = safeHttpUrl(extractTag(block, 'ht:picture'));
    const newsSubBlocks = extractAllBlocks(block, 'ht:news_item');

    const subThumbs: string[] = [];
    let primaryNewsTitle = '';
    let primaryNewsUrl = '';
    let primaryNewsSource = '';

    for (const sub of newsSubBlocks) {
      const subPic = safeHttpUrl(extractTag(sub, 'ht:news_item_picture'));
      if (subPic && !subThumbs.includes(subPic)) subThumbs.push(subPic);
      if (!primaryNewsTitle) {
        primaryNewsTitle = extractTag(sub, 'ht:news_item_title');
        primaryNewsUrl = safeHttpUrl(extractTag(sub, 'ht:news_item_url')) || '';
        primaryNewsSource = extractTag(sub, 'ht:news_item_source');
      }
    }
    if (mainPic && !subThumbs.includes(mainPic)) {
      subThumbs.unshift(mainPic);
    }

    if (trends.length < 8) {
      trends.push({
        id: `trend-${i}-${rawTitle.toLowerCase().slice(0, 24)}`,
        category: 'Trending',
        title: displayTitle,
        subtitle: primaryNewsSource
          ? `${traffic} searches · ${primaryNewsSource}`
          : `${traffic} searches`,
        query: displayTitle,
        isLocal: false,
      });
    }

    if (primaryNewsTitle && !seenNewsTitles.has(primaryNewsTitle.toLowerCase()) && news.length < 5) {
      seenNewsTitles.add(primaryNewsTitle.toLowerCase());
      news.push({
        id: `news-${i}`,
        title: primaryNewsTitle,
        url: primaryNewsUrl || buildXSearchUrl(displayTitle),
        xSearchUrl: buildXSearchUrl(displayTitle),
        publishedAt: pubDate,
        category: 'News',
        traffic: traffic !== 'Trending' ? `${traffic} searches` : primaryNewsSource || 'News',
        source: primaryNewsSource || 'News',
        thumbnails: subThumbs.slice(0, 3),
      });
    }
  }

  return { news, trends };
}

async function fetchGoogleNewsFallback(): Promise<ExploreNewsItem[]> {
  try {
    const res = await fetch('https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en', {
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml',
        'User-Agent': 'DislikedBot/1.0 (+https://disliked.lol)',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocks = extractAllBlocks(xml, 'item').slice(0, 5);
    return blocks
      .map((block, idx): ExploreNewsItem | null => {
        const rawTitle = extractTag(block, 'title');
        if (!rawTitle) return null;
        const dashIdx = rawTitle.lastIndexOf(' - ');
        const title = dashIdx > 12 ? rawTitle.slice(0, dashIdx).trim() : rawTitle;
        const source = dashIdx > 12 ? rawTitle.slice(dashIdx + 3).trim() : 'News';
        const link = safeHttpUrl(extractTag(block, 'link')) || '';
        const pubDate = toIsoOrNull(extractTag(block, 'pubDate'));
        return {
          id: `gnews-${idx}`,
          title,
          url: link || buildXSearchUrl(title.slice(0, 50)),
          xSearchUrl: buildXSearchUrl(title.split(/\s+/).slice(0, 6).join(' ')),
          publishedAt: pubDate,
          category: 'News',
          traffic: source,
          source,
          thumbnails: [],
        };
      })
      .filter((item): item is ExploreNewsItem => item !== null);
  } catch {
    return [];
  }
}

export async function fetchLiveExploreData(): Promise<ExplorePayload> {
  let news: ExploreNewsItem[] = [];
  let trends: ExploreTrendItem[] = [];

  try {
    const fromTrends = await fetchGoogleTrendsRss();
    news = fromTrends.news;
    trends = fromTrends.trends;
  } catch {
    // Fall back to Google News RSS below
  }

  if (news.length < 3) {
    const fallbackNews = await fetchGoogleNewsFallback();
    for (const item of fallbackNews) {
      if (news.length >= 5) break;
      news.push(item);
    }
  }

  return {
    news: news.slice(0, 4),
    trends: trends.slice(0, 8),
    fetchedAt: new Date().toISOString(),
  };
}
