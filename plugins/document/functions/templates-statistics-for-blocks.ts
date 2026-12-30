import type { DocumentStatistics } from './templates';

export function statisticsForBlocks(blocks: string[]): DocumentStatistics {
  const text = blocks.join('\n');
  const words = text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    paragraphs: blocks.filter((block) => block.trim().length > 0).length,
    lines: blocks.length,
  };
}
