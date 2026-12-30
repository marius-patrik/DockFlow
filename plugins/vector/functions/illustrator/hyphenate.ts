import type { VectorLocale } from './i18n';
import { hyphenationPoints } from './i18n-hyphenation-points';

export function hyphenate(word: string, locale: VectorLocale): string {
  const points = hyphenationPoints(word, locale);
  if (points.length === 0) return word;
  let out = '';
  let last = 0;
  for (const point of points) {
    out += `${word.slice(last, point)}-`;
    last = point;
  }
  return out + word.slice(last);
}
