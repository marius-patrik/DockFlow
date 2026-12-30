import { parseFeedDuration } from './parse-feed-duration';
import type { PodcastEpisode, PodcastFeed } from './video-network';
import { decodeXmlEntities } from './video-network-decode-xml-entities';
import { xmlAttr } from './video-network-xml-attr';
import { xmlText } from './video-network-xml-text';

/** Parse an RSS/Atom podcast feed into playable episodes (enclosures). */
export function parsePodcastFeed(xml: string): PodcastFeed {
  const channelHead = xml.split(/<item[\s>]/)[0] ?? xml;
  const episodes: PodcastEpisode[] = [];
  const itemPattern = /<item\b[^>]*>([\s\S]*?)<\/item>/g;
  for (const item of xml.matchAll(itemPattern)) {
    const block = item[1] as string;
    const enclosure = /<enclosure\b([^>]*?)\/?>/.exec(block)?.[1] ?? '';
    const url = xmlAttr(enclosure, 'url');
    if (!url) continue;
    episodes.push({
      title: xmlText(block, 'title') ?? 'Untitled episode',
      url: decodeXmlEntities(url),
      type: xmlAttr(enclosure, 'type'),
      durationSec: parseFeedDuration(xmlText(block, 'itunes:duration')),
      publishedAt: xmlText(block, 'pubDate'),
      guid: xmlText(block, 'guid'),
    });
  }
  // Atom fallback: <entry> with <link rel="enclosure" href=…>
  if (episodes.length === 0) {
    const entryPattern = /<entry\b[^>]*>([\s\S]*?)<\/entry>/g;
    for (const entry of xml.matchAll(entryPattern)) {
      const block = entry[1] as string;
      const link = /<link\b([^>]*rel="enclosure"[^>]*?)\/?>/.exec(block)?.[1] ?? '';
      const url = xmlAttr(link, 'href');
      if (!url) continue;
      episodes.push({
        title: xmlText(block, 'title') ?? 'Untitled episode',
        url: decodeXmlEntities(url),
        type: xmlAttr(link, 'type'),
        durationSec: null,
        publishedAt: xmlText(block, 'published') ?? xmlText(block, 'updated'),
        guid: xmlText(block, 'id'),
      });
    }
  }
  return {
    title: xmlText(channelHead, 'title') ?? 'Podcast feed',
    description: xmlText(channelHead, 'description'),
    episodes,
  };
}
