import type { ChangeCaseMode } from '@dockflow/plugin-slide/functions/slide-font';

export function changeCase(text: string, mode: ChangeCaseMode): string {
  switch (mode) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'capitalize':
      return text
        .toLowerCase()
        .replace(/(^|[\s(["'“‘-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
    case 'toggle':
      return [...text]
        .map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()))
        .join('');
    case 'sentence':
      return text.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toUpperCase());
  }
}
