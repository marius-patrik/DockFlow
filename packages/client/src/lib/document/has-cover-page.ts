import { coverPageRange } from './cover-page-range';
import type { CoverBlock } from './insert-pages';

export function hasCoverPage(blocks: CoverBlock[]): boolean {
  return coverPageRange(blocks) !== null;
}
