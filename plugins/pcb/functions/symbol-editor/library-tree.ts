import type { EditableSymbol, LibraryTreeEntry } from './symbol-editor-types';

export function libraryTree(symbols: EditableSymbol[]): LibraryTreeEntry[] {
  const groups = new Map<string, LibraryTreeEntry['symbols']>();
  for (const symbol of symbols) {
    const library = symbol.libId.includes(':') ? (symbol.libId.split(':')[0] as string) : 'User';
    const entries = groups.get(library) ?? [];
    entries.push({
      libId: symbol.libId,
      name: symbol.name,
      derived: Boolean(symbol.extends),
      pinCount: symbol.pins.length,
    });
    groups.set(library, entries);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([library, entries]) => ({
      library,
      symbols: entries.sort((a, b) => a.name.localeCompare(b.name)),
    }));
}
