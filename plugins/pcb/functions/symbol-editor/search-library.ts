import type { EditableSymbol } from './symbol-editor-types';

export function searchLibrary(symbols: EditableSymbol[], query: string): EditableSymbol[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return symbols;
  return symbols.filter((symbol) =>
    [
      symbol.libId,
      symbol.description,
      symbol.keywords,
      symbol.footprint,
      ...symbol.pins.map((p) => p.name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}
