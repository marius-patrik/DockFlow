import type { WordCountStats } from './review';

export function wordCountStats(
  paragraphs: string[],
  options: {
    footnoteParagraphs?: string[];
    includeFootnotes?: boolean;
    wordsPerPage?: number;
  } = {},
): WordCountStats {
  const all = options.includeFootnotes
    ? [...paragraphs, ...(options.footnoteParagraphs ?? [])]
    : paragraphs;
  const text = all.join('\n');
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  const sentences = (text.match(/[.!?…]+(?=\s|$)/g) ?? []).length;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    paragraphs: all.filter((p) => p.trim().length > 0).length,
    lines: all.reduce((sum, p) => sum + Math.max(1, p.split('\n').length), 0),
    sentences,
    pages: Math.max(words === 0 ? 0 : 1, Math.ceil(words / (options.wordsPerPage ?? 500))),
    readingMinutes: Math.round((words / 200) * 10) / 10,
  };
}
