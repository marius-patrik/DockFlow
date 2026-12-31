import type { CoverBlock } from '@dockflow/lib/document/insert-pages';

/** Leading cover block run: [start, end) indexes, or null. */
export function coverPageRange(blocks: CoverBlock[]): { start: number; end: number } | null {
  let end = 0;
  while (end < blocks.length && typeof blocks[end]?.attrs?.coverField === 'string') {
    end += 1;
  }
  return end > 0 ? { start: 0, end } : null;
}
