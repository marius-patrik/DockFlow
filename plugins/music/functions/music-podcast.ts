/**
 * Music slice 9: podcasts (.agents/requirements/music-app.md). Pure feed logic —
 * RSS 2.0 / Atom parsing with iTunes + Podcasting 2.0 tags, OPML
 * import/export, Apple podcast directory mapping, and episode progress
 * rules. The server fetches feeds through the shared SSRF guard; this
 * module only turns text into data.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export interface PodcastFeed {
  title: string;
  author: string;
  description: string;
  artworkUrl: string;
  language: string;
  website: string;
  episodes: PodcastFeedEpisode[];
}

export interface PodcastFeedEpisode {
  guid: string;
  title: string;
  description: string;
  audioUrl: string;
  audioType: string;
  durationSec: number | null;
  publishedAt: string | null;
  episodeNo: number | null;
  seasonNo: number | null;
  chaptersUrl: string;
  transcriptUrl: string;
}

export interface PodcastDirectoryResult {
  title: string;
  author: string;
  feedUrl: string;
  artworkUrl: string;
  genre: string;
  episodeCount: number;
}

export interface OpmlSubscription {
  title: string;
  feedUrl: string;
}

/** http(s) feed URL without embedded credentials, or null. */
export function normalizeFeedUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch (error) {
    ignoreCaughtError(
      'normalize feed url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return null;
  }
}

export const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

/** Feed descriptions are HTML; render them as plain text. */
export function stripHtml(html: string): string {
  return decodeXmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function unwrapCdata(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** Text content of the first `<tag>` (namespace prefix allowed), or ''. */
function tagText(xml: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i'));
  return match ? decodeXmlEntities(unwrapCdata(match[1] ?? '')).trim() : '';
}

/** Attribute of the first `<tag attr="…">`, or ''. */
function tagAttr(xml: string, tag: string, attr: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}\\b[^>]*\\b${attr}="([^"]*)"`, 'i'));
  return match ? decodeXmlEntities(match[1] ?? '').trim() : '';
}

/** iTunes duration: seconds, MM:SS or HH:MM:SS. */
export function parseItunesDuration(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return Number(text);
  const parts = text.split(':').map((part) => Number(part));
  if (parts.some((part) => !Number.isFinite(part) || part < 0) || parts.length > 3) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

function parseEpisode(itemXml: string, index: number): PodcastFeedEpisode | null {
  const audioUrl =
    tagAttr(itemXml, 'enclosure', 'url') ||
    (() => {
      const links = itemXml.match(/<link\b[^>]*>/gi) ?? [];
      for (const link of links) {
        if (/rel="enclosure"/i.test(link)) {
          const href = link.match(/\bhref="([^"]*)"/i);
          if (href) return decodeXmlEntities(href[1] ?? '');
        }
      }
      return '';
    })();
  if (!audioUrl || !normalizeFeedUrl(audioUrl)) return null;
  const title = tagText(itemXml, 'title') || `Episode ${index + 1}`;
  const guid = tagText(itemXml, 'guid') || tagText(itemXml, 'id') || audioUrl;
  const publishedRaw = tagText(itemXml, 'pubDate') || tagText(itemXml, 'published');
  const published = publishedRaw ? new Date(publishedRaw) : null;
  const episodeNo = Number(tagText(itemXml, 'itunes:episode'));
  const seasonNo = Number(tagText(itemXml, 'itunes:season'));
  return {
    guid: guid.slice(0, 500),
    title: title.slice(0, 500),
    description: stripHtml(
      tagText(itemXml, 'itunes:summary') ||
        tagText(itemXml, 'description') ||
        tagText(itemXml, 'summary') ||
        tagText(itemXml, 'content:encoded'),
    ).slice(0, 4000),
    audioUrl,
    audioType: tagAttr(itemXml, 'enclosure', 'type').slice(0, 100),
    durationSec: parseItunesDuration(tagText(itemXml, 'itunes:duration')),
    publishedAt: published && !Number.isNaN(published.getTime()) ? published.toISOString() : null,
    episodeNo: Number.isInteger(episodeNo) && episodeNo > 0 ? episodeNo : null,
    seasonNo: Number.isInteger(seasonNo) && seasonNo > 0 ? seasonNo : null,
    chaptersUrl: tagAttr(itemXml, 'podcast:chapters', 'url').slice(0, 2000),
    transcriptUrl: tagAttr(itemXml, 'podcast:transcript', 'url').slice(0, 2000),
  };
}

/**
 * Parse an RSS 2.0 or Atom podcast feed. Returns null when the document
 * is not a feed or carries no playable episodes.
 */
export function parsePodcastFeed(xml: string, maxEpisodes = 500): PodcastFeed | null {
  const isRss = /<rss[\s>]/i.test(xml) || /<channel[\s>]/i.test(xml);
  const isAtom = /<feed[\s>]/i.test(xml);
  if (!isRss && !isAtom) return null;
  const itemTag = isRss ? 'item' : 'entry';
  const items = xml.match(new RegExp(`<${itemTag}[\\s>][\\s\\S]*?</${itemTag}>`, 'gi')) ?? [];
  // Channel metadata lives before the first item.
  const head = items.length ? xml.slice(0, xml.indexOf(items[0] ?? '')) : xml;
  const episodes: PodcastFeedEpisode[] = [];
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    if (episodes.length >= maxEpisodes) break;
    const episode = parseEpisode(item, index);
    if (!episode || seen.has(episode.guid)) continue;
    seen.add(episode.guid);
    episodes.push(episode);
  }
  if (!episodes.length) return null;
  const imageBlock = head.match(/<image>[\s\S]*?<\/image>/i)?.[0] ?? '';
  return {
    title: (tagText(head, 'title') || 'Untitled podcast').slice(0, 300),
    author: (tagText(head, 'itunes:author') || tagText(head, 'author')).slice(0, 300),
    description: stripHtml(
      tagText(head, 'itunes:summary') || tagText(head, 'description') || tagText(head, 'subtitle'),
    ).slice(0, 4000),
    artworkUrl: (tagAttr(head, 'itunes:image', 'href') || tagText(imageBlock, 'url')).slice(
      0,
      2000,
    ),
    language: tagText(head, 'language').slice(0, 50),
    website: (isRss ? tagText(head, 'link') : tagAttr(head, 'link', 'href')).slice(0, 2000),
    episodes,
  };
}

/** Apple iTunes Search API podcast result → directory entry. */
export function parsePodcastDirectoryResult(raw: unknown): PodcastDirectoryResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const feedUrl = typeof row.feedUrl === 'string' ? normalizeFeedUrl(row.feedUrl) : null;
  const title = typeof row.collectionName === 'string' ? row.collectionName.trim() : '';
  if (!feedUrl || !title) return null;
  return {
    title: title.slice(0, 300),
    author: typeof row.artistName === 'string' ? row.artistName.slice(0, 300) : '',
    feedUrl,
    artworkUrl:
      typeof row.artworkUrl600 === 'string'
        ? row.artworkUrl600.slice(0, 2000)
        : typeof row.artworkUrl100 === 'string'
          ? row.artworkUrl100.slice(0, 2000)
          : '',
    genre: typeof row.primaryGenreName === 'string' ? row.primaryGenreName.slice(0, 100) : '',
    episodeCount: typeof row.trackCount === 'number' ? row.trackCount : 0,
  };
}

/** OPML subscription list (nested outlines flattened, deduped by feed). */
export function parseOpml(xml: string): OpmlSubscription[] {
  const subscriptions: OpmlSubscription[] = [];
  const seen = new Set<string>();
  for (const outline of xml.match(/<outline\b[^>]*>/gi) ?? []) {
    const feedRaw = outline.match(/\bxmlUrl="([^"]*)"/i)?.[1] ?? '';
    const feedUrl = normalizeFeedUrl(decodeXmlEntities(feedRaw));
    if (!feedUrl || seen.has(feedUrl)) continue;
    seen.add(feedUrl);
    const title =
      decodeXmlEntities(outline.match(/\btitle="([^"]*)"/i)?.[1] ?? '') ||
      decodeXmlEntities(outline.match(/\btext="([^"]*)"/i)?.[1] ?? '') ||
      feedUrl;
    subscriptions.push({ title: title.slice(0, 300), feedUrl });
  }
  return subscriptions;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOpml(subscriptions: OpmlSubscription[], date = new Date()): string {
  const outlines = subscriptions
    .map(
      (sub) =>
        `    <outline type="rss" text="${escapeXml(sub.title)}" title="${escapeXml(sub.title)}" xmlUrl="${escapeXml(sub.feedUrl)}"/>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>Dockflow podcast subscriptions</title>\n    <dateCreated>${date.toUTCString()}</dateCreated>\n  </head>\n  <body>\n${outlines}\n  </body>\n</opml>\n`;
}

/**
 * Episode progress rule: played once ≥95% heard or ≤30s remain;
 * in-progress between 10s in and played; otherwise unplayed.
 */
export function episodeProgressState(
  positionSec: number,
  durationSec: number | null,
  played: boolean,
): 'played' | 'in-progress' | 'unplayed' {
  if (played) return 'played';
  if (durationSec && durationSec > 0) {
    if (positionSec / durationSec >= 0.95 || durationSec - positionSec <= 30) return 'played';
  }
  return positionSec >= 10 ? 'in-progress' : 'unplayed';
}

/** Resume point: restart near the start/end, otherwise where left off. */
export function episodeResumeSec(positionSec: number, durationSec: number | null): number {
  if (positionSec < 10) return 0;
  if (durationSec && durationSec - positionSec <= 30) return 0;
  return Math.max(0, positionSec - 5);
}
