import { FORMATTING_MARK_GLYPHS } from './core-editing';

/** Render text with Word formatting marks (¶ → · °) for preview/tests. */
export function renderFormattingMarks(text: string): string {
  return [...text].map((char) => FORMATTING_MARK_GLYPHS[char] ?? char).join('');
}
