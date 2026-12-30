import type { DocumentStatistics } from './templates';
import { statisticsForBlocks } from './templates-statistics-for-blocks';

/**
 * Statistics for source text (Typst / LaTeX / Markdown): paragraphs are
 * blank-line-separated chunks, lines are explicit text lines.
 */
export function sourceStatistics(source: string): DocumentStatistics {
  const lines = source.length === 0 ? [] : source.split('\n');
  const stats = statisticsForBlocks(lines);
  return {
    ...stats,
    characters: source.length,
    paragraphs: source.split(/\n\s*\n/).filter((chunk) => chunk.trim().length > 0).length,
  };
}
