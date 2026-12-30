import { fold } from './fold';
import { symbolCatalogue } from './symbol-catalogue';
import { SYMBOL_FONTS, type SymbolEntry } from './symbol-model';

export function searchSymbols(
  query: string,
  options: { font?: string; subset?: string } = {},
): SymbolEntry[] {
  const font = SYMBOL_FONTS.find((entry) => entry.id === options.font);
  const allowed = font?.subsets ?? null;
  const needle = fold(query.trim());
  const hex = needle.replace(/^u\+/, '').replace(/^0x/, '');
  return symbolCatalogue().filter((entry) => {
    if (allowed && !allowed.includes(entry.subset)) return false;
    if (options.subset && entry.subset !== options.subset) return false;
    if (!needle) return true;
    if (entry.char === query.trim()) return true;
    if (/^[0-9a-f]{2,6}$/.test(hex) && entry.code.toLowerCase() === `u+${hex.padStart(4, '0')}`)
      return true;
    return fold(entry.name).includes(needle);
  });
}
