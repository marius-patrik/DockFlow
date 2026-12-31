/** Word's Change Case modes (Home → Font → Change Case). */
export type ChangeCaseMode = 'sentence' | 'lower' | 'upper' | 'capitalize' | 'toggle';

/**
 * Transform text the way Word's Change Case does. Sentence case
 * lowercases everything, then capitalises the first letter of the text
 * and of each sentence following `.`, `!` or `?`. Capitalize Each Word
 * uppercases the first letter of every word and lowercases the rest.
 * Toggle swaps the case of every letter. Diacritics are preserved via
 * Unicode-aware casing.
 */
export function changeCase(text: string, mode: ChangeCaseMode): string {
  switch (mode) {
    case 'lower':
      return text.toLocaleLowerCase();
    case 'upper':
      return text.toLocaleUpperCase();
    case 'toggle':
      return [...text]
        .map((char) =>
          char === char.toLocaleLowerCase() ? char.toLocaleUpperCase() : char.toLocaleLowerCase(),
        )
        .join('');
    case 'capitalize':
      return text
        .toLocaleLowerCase()
        .replace(
          /(^|[^\p{L}\p{M}'’])(\p{L})/gu,
          (_match, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase(),
        );
    case 'sentence':
      return text
        .toLocaleLowerCase()
        .replace(
          /(^\s*\p{L}|[.!?]\s+\p{L})/gu,
          (match) => match.slice(0, -1) + match.slice(-1).toLocaleUpperCase(),
        );
  }
}
