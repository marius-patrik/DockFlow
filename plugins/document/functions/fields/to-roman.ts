import { ROMAN } from './field-types';

export function toRoman(value: number): string {
  if (!Number.isFinite(value) || value <= 0 || value >= 4000) return String(value);
  let rest = Math.floor(value);
  let out = '';
  for (const [amount, glyph] of ROMAN) {
    while (rest >= amount) {
      out += glyph;
      rest -= amount;
    }
  }
  return out;
}
