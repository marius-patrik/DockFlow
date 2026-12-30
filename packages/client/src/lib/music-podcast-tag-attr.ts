import { decodeXmlEntities } from './decode-xml-entities';

/** Attribute of the first `<tag attr="…">`, or ''. */
export function tagAttr(xml: string, tag: string, attr: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = xml.match(new RegExp(`<${escaped}\\b[^>]*\\b${attr}="([^"]*)"`, 'i'));
  return match ? decodeXmlEntities(match[1] ?? '').trim() : '';
}
