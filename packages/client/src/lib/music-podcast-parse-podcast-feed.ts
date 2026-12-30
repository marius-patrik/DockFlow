import { decodeXmlEntities } from './decode-xml-entities';
import type { PodcastFeed, PodcastFeedEpisode } from './music-podcast';
import { tagAttr } from './music-podcast-tag-attr';
import { tagText } from './music-podcast-tag-text';
import { normalizeFeedUrl } from './normalize-feed-url';
import { parseItunesDuration } from './parse-itunes-duration';
import { stripHtml } from './strip-html';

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
