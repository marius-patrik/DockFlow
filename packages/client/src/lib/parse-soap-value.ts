import { decodeXmlEntities } from './video-cast-decode-xml-entities';

/** Text of the first `<tag>` (any namespace prefix), entity-decoded. */
export function parseSoapValue(xml: string, tag: string): string | null {
  const match = xml.match(
    new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`),
  );
  return match ? decodeXmlEntities((match[1] ?? '').trim()) : null;
}
