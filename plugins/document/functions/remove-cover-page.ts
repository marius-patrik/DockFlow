import { coverPageRange } from './cover-page-range';
import type { CoverBlock } from './insert-pages';

/** Drop the cover (incl. its page-break spacer); body untouched. */
export function removeCoverPage(blocks: CoverBlock[]): CoverBlock[] {
  const range = coverPageRange(blocks);
  if (!range) return blocks;
  const rest = blocks.slice(range.end);
  return rest.length ? rest : [{ type: 'paragraph', content: [] }];
}
