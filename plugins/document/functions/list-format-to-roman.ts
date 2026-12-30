import { ROMAN } from './list-format';

export function toRoman(value: number): string {
  let rest = Math.max(1, Math.round(value));
  let out = '';
  for (const [amount, glyph] of ROMAN) {
    while (rest >= amount) {
      out += glyph;
      rest -= amount;
    }
  }
  return out;
}
