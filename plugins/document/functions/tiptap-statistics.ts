import type { DocumentStatistics } from './templates';
import { statisticsForBlocks } from './templates-statistics-for-blocks';
import { tiptapBlockTexts } from './tiptap-block-texts';

/** Statistics for the WYSIWYG document (Tiptap JSON). */
export function tiptapStatistics(doc: unknown): DocumentStatistics {
  return statisticsForBlocks(tiptapBlockTexts(doc));
}
