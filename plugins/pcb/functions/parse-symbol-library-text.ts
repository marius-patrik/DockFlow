import { childList } from './child-list';
import { headOf } from './head-of';
import type { SymbolLibraryFile } from './library-files';
import { num } from './library-files-num';
import { parseSexpr } from './parse-sexpr';
import { scalarAt } from './scalar-at';
import { parseSymbolLibrary } from './symbol-library';

export function parseSymbolLibraryText(text: string): SymbolLibraryFile {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_symbol_lib') {
    throw new Error('Not a .kicad_sym file: root node must be kicad_symbol_lib');
  }
  return {
    version: num(childList(root, 'version'), 1, 20231120),
    generator: scalarAt(childList(root, 'generator') ?? root, 1) ?? 'dockflow',
    symbols: parseSymbolLibrary(root),
  };
}
