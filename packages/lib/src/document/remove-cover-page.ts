import { coverPageRange } from '@dockflow/lib/document/cover-page-range';
import type { CoverBlock } from '@dockflow/lib/document/insert-pages';

/** Drop the cover (incl. its page-break spacer); body untouched. */
export function removeCoverPage(blocks: CoverBlock[]): CoverBlock[] {
  const range = coverPageRange(blocks);
  if (!range) return blocks;
  const rest = blocks.slice(range.end);
  return rest.length ? rest : [{ type: 'paragraph', content: [] }];
}
