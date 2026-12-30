import { decodeXmlEntities } from './decode-xml-entities';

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
