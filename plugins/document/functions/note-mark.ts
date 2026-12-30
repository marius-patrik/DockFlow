import { NOTE_SYMBOLS, type NoteFormat } from './references';
import { toRoman } from './references-to-roman';

export function noteMark(index: number, format: NoteFormat, customMark?: string): string {
  if (customMark) return customMark;
  const n = index + 1;
  switch (format) {
    case 'roman-lower':
      return toRoman(n).toLowerCase();
    case 'roman-upper':
      return toRoman(n);
    case 'letter': {
      let out = '';
      let x = n;
      while (x > 0) {
        x -= 1;
        out = String.fromCharCode(97 + (x % 26)) + out;
        x = Math.floor(x / 26);
      }
      return out;
    }
    case 'symbol':
      return NOTE_SYMBOLS[index % NOTE_SYMBOLS.length] ?? '*';
    default:
      return String(n);
  }
}
