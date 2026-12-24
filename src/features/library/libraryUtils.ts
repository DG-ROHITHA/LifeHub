import { sanitizeHtml, safeExternalHref } from '../../core/security/sanitize';
import type { CachedNewsItemRecord, NewsFeedRecord } from '../../core/db/lifehubDb';

/**
 * Estimates reading time in whole minutes (minimum 1 minute for non-empty text).
 */
export function estimateReadingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  return Math.max(1, Math.ceil(words / 200));
}

/**
 * Sanitizes HTML and extracts clean plain text for safe display and speech narration.
 */
export function stripHtmlToText(rawHtml: string): string {
  if (!rawHtml) return '';
  const cleanHtml = sanitizeHtml(rawHtml);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(cleanHtml, 'text/html');
    return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  }
  return cleanHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export const STARTER_NEWS_FEEDS: Omit<NewsFeedRecord, 'addedAt'>[] = [
  {
    id: 'hn-frontpage',
    name: 'Hacker News (Front Page)',
    url: 'https://hnrss.org/frontpage?count=12',
    category: 'Tech',
  },
  {
    id: 'bbc-world',
    name: 'BBC World News',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    category: 'World',
  },
  {
    id: 'nasa-breaking',
    name: 'NASA Breaking News',
    url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss',
    category: 'Science',
  },
  {
    id: 'the-verge',
    name: 'The Verge',
    url: 'https://www.theverge.com/rss/index.xml',
    category: 'Tech',
  },
];

function getFirstTagText(parent: Element, names: readonly string[]): string {
  for (const name of names) {
    const el = parent.getElementsByTagName(name)[0];
    if (el?.textContent) return el.textContent.trim();
  }
  return '';
}

function getAtomLink(entry: Element): string {
  const links = Array.from(entry.getElementsByTagName('link'));
  const alt = links.find((l) => l.getAttribute('rel') === 'alternate' || !l.getAttribute('rel'));
  return (alt?.getAttribute('href') ?? links[0]?.getAttribute('href') ?? '').trim();
}

/**
 * Safely parses RSS 2.0 or Atom XML into cached news item records.
 * Never executes scripts; sanitizes all summaries and validates every URL.
 */
export function parseRssXml(
  xmlText: string,
  feedId: string,
  feedName: string,
  maxItems = 15,
): CachedNewsItemRecord[] {
  if (!xmlText.trim() || typeof DOMParser === 'undefined') return [];

  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Feed did not return valid RSS/Atom XML.');
  }

  const now = new Date().toISOString();
  const rssItems = Array.from(doc.getElementsByTagName('item'));
  const atomEntries = rssItems.length > 0 ? [] : Array.from(doc.getElementsByTagName('entry'));
  const sourceNodes = rssItems.length > 0 ? rssItems : atomEntries;

  const parsed: CachedNewsItemRecord[] = [];
  for (const node of sourceNodes.slice(0, maxItems)) {
    const title = stripHtmlToText(getFirstTagText(node, ['title'])) || 'Untitled article';
    const rawLink =
      rssItems.length > 0 ? getFirstTagText(node, ['link', 'guid']) : getAtomLink(node);
    const link = safeExternalHref(rawLink) ?? undefined;
    const rawSummary = getFirstTagText(node, [
      'description',
      'summary',
      'content:encoded',
      'content',
    ]);
    const summary = stripHtmlToText(rawSummary).slice(0, 320);
    const rawDate = getFirstTagText(node, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime()) ? now : parsedDate.toISOString();
    const guid = getFirstTagText(node, ['guid', 'id']) || link || `${feedId}-${title}`;

    parsed.push({
      id: `${feedId}:${guid.slice(0, 140)}`,
      feedId,
      feedName,
      title,
      ...(link ? { link } : {}),
      summary,
      publishedAt,
      fetchedAt: now,
    });
  }

  return parsed;
}
