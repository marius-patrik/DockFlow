import { CARD_WORDS } from './field-types';
import { toRoman } from './to-roman';

export function applyGeneralFormat(text: string, format: string): string {
  const key = format.toLowerCase();
  const numeric = Number(text);
  switch (key) {
    case 'caps':
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'firstcap':
      return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
    case 'roman':
      return Number.isFinite(numeric) ? toRoman(numeric) : text;
    case 'arabic':
      return text;
    case 'alphabetic': {
      if (!Number.isFinite(numeric) || numeric < 1) return text;
      let n = Math.floor(numeric);
      let out = '';
      while (n > 0) {
        n -= 1;
        out = String.fromCharCode(65 + (n % 26)) + out;
        n = Math.floor(n / 26);
      }
      return out;
    }
    case 'ordinal': {
      if (!Number.isFinite(numeric)) return text;
      const n = Math.floor(numeric);
      const suffix =
        n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
      return `${n}${suffix}`;
    }
    case 'cardtext':
      return Number.isFinite(numeric) && CARD_WORDS[Math.floor(numeric)]
        ? (CARD_WORDS[Math.floor(numeric)] ?? text)
        : text;
    case 'hex':
      return Number.isFinite(numeric) ? Math.floor(numeric).toString(16).toUpperCase() : text;
    default:
      return text;
  }
}
