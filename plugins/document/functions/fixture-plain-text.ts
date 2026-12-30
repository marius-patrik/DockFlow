import type { DocumentFixture } from './verification';

/** Plain text of a fixture source (Markdown markers stripped). */
export function fixturePlainText(item: DocumentFixture): string {
  return item.source
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*~`$|]/g, '')
    .replace(/^-{3,}$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}
