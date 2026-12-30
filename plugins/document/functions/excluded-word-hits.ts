import type { ProofingOptions } from './review';

/** Words in the exclude dictionary that appear in text (always flagged). */
export function excludedWordHits(text: string, options: ProofingOptions): string[] {
  const lower = ` ${text.toLowerCase()} `;
  return options.excludeWords.filter((w) => lower.includes(` ${w} `) || lower.includes(` ${w}.`));
}
