import type { EditableSymbol } from './symbol-editor-types';

export function copySymbolToLibrary(symbol: EditableSymbol, library: string): EditableSymbol {
  const name = library.trim() || 'User';
  return { ...structuredClone(symbol), libId: `${name}:${symbol.name}` };
}
