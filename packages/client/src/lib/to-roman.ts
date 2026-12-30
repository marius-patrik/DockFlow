import { ROMAN } from '@dockflow/plugin-slide/functions/slide-paragraph';

export function toRoman(n: number): string {
  if (n <= 0) return String(n);
  let rest = n;
  let out = '';
  for (const [value, glyph] of ROMAN) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}
