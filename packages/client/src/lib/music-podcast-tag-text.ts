import { decodeXmlEntities } from './decode-xml-entities';
import { unwrapCdata } from './music-podcast-unwrap-cdata';

/** Text content of the first `<tag>` (namespace prefix allowed), or ''. */
export function tagText(xml: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i'));
  return match ? decodeXmlEntities(unwrapCdata(match[1] ?? '')).trim() : '';
}
