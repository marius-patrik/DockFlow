import { foldLibraryText } from './fold-library-text';

/** First index per folded initial for the alphabet jump scrubber. */
export function alphabetJumpIndex(names: string[]): Array<{ letter: string; index: number }> {
  const seen = new Map<string, number>();
  names.forEach((name, index) => {
    const first = foldLibraryText(name).charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : '#';
    if (!seen.has(letter)) seen.set(letter, index);
  });
  return [...seen.entries()]
    .map(([letter, index]) => ({ letter, index }))
    .sort((a, b) => a.index - b.index);
}
