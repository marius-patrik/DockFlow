import { decodeXmlEntities } from './decode-xml-entities';
import type { OpmlSubscription } from './music-podcast';
import { normalizeFeedUrl } from './normalize-feed-url';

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
