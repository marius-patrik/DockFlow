import type { PageNumberFormat } from '@dockflow/lib/document-types';
import { ROMAN } from './header-footer';

export function formatPageNumber(
  value: number,
  format: PageNumberFormat,
  chapter?: { number: number; separator: string } | undefined,
): string {
  const page = Math.max(1, Math.round(value));
  let text: string;
  if (format === 'roman-lower' || format === 'roman-upper') {
    let rest = page;
    let roman = '';
    for (const [amount, glyph] of ROMAN) {
      while (rest >= amount) {
        roman += glyph;
        rest -= amount;
      }
    }
    text = format === 'roman-lower' ? roman.toLowerCase() : roman;
  } else if (format === 'letter-lower' || format === 'letter-upper') {
    let rest = page;
    let letters = '';
    while (rest > 0) {
      rest -= 1;
      letters = String.fromCharCode(65 + (rest % 26)) + letters;
      rest = Math.floor(rest / 26);
    }
    text = format === 'letter-lower' ? letters.toLowerCase() : letters;
  } else {
    text = String(page);
  }
  return chapter ? `${chapter.number}${chapter.separator}${text}` : text;
}
