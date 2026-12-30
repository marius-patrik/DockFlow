import { QUOTES, type VectorLocale } from './i18n';

export function smartQuotes(text: string, locale: VectorLocale): string {
  const q = QUOTES[locale];
  let doubleOpen = true;
  let singleOpen = true;
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      out += doubleOpen ? q.open : q.close;
      doubleOpen = !doubleOpen;
    } else if (ch === "'") {
      const prev = text[i - 1] ?? '';
      const next = text[i + 1] ?? '';
      if (/[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next)) {
        out += q.singleClose; // apostrophe inside a word
      } else {
        out += singleOpen ? q.singleOpen : q.singleClose;
        singleOpen = !singleOpen;
      }
    } else {
      out += ch;
    }
  }
  return out;
}
