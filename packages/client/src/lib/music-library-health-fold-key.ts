import { foldDiacritics } from './fold-diacritics';

export function foldKey(value: string): string {
  return foldDiacritics(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
