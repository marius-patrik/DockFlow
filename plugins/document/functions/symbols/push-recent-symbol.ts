import { normalizeRecentSymbols } from './normalize-recent-symbols';

export function pushRecentSymbol(recent: string[], char: string): string[] {
  return normalizeRecentSymbols([char, ...recent]);
}
