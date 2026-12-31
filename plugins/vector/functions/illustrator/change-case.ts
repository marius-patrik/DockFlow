import type { CaseMode } from './text';

export function changeCase(text: string, mode: CaseMode): string {
  if (mode === 'upper') return text.toLocaleUpperCase();
  if (mode === 'lower') return text.toLocaleLowerCase();
  if (mode === 'title')
    return text
      .toLocaleLowerCase()
      .replace(/(^|[\s(\u201c\u2018-])(\p{L})/gu, (_, p, ch) => p + ch.toLocaleUpperCase());
  return text
    .toLocaleLowerCase()
    .replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toLocaleUpperCase());
}
