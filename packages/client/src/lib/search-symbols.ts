import {
  SHEET_SYMBOL_SUBSETS,
  SHEET_SYMBOLS,
  type SheetSymbol,
} from '@dockflow/plugin-sheet/functions/sheet-symbols';

/** Search by name, subset, character or code point (e.g. U+00A9). */
export function searchSymbols(
  input: { query?: string | undefined; subset?: string | undefined } = {},
): {
  symbols: SheetSymbol[];
  subsets: string[];
} {
  const query = input.query?.trim().toLowerCase();
  const symbols = SHEET_SYMBOLS.filter((symbol) => {
    if (input.subset && symbol.subset !== input.subset) return false;
    if (!query) return true;
    return (
      symbol.name.toLowerCase().includes(query) ||
      symbol.subset.includes(query) ||
      symbol.char === input.query?.trim() ||
      symbol.code.toLowerCase() === query ||
      symbol.code.toLowerCase().replace('u+', '') === query.replace(/^u\+/, '')
    );
  });
  return { symbols, subsets: SHEET_SYMBOL_SUBSETS };
}
