import type { DocumentStatistics } from './backstage';

/** Advanced properties statistics; pages estimated at wordsPerPage. */
export function documentStatistics(text: string, wordsPerPage = 500): DocumentStatistics {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n|\n/).filter((p) => p.trim()).length : 0;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    lines: text ? text.split('\n').length : 0,
    paragraphs,
    pages: Math.max(1, Math.ceil(words / Math.max(1, wordsPerPage))),
  };
}
