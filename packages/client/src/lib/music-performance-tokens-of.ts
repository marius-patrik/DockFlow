import { foldDiacritics } from './fold-diacritics';

export function tokensOf(text: string): string[] {
  return foldDiacritics(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}
