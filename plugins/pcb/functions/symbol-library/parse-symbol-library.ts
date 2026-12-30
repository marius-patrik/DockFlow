import { childLists } from '../child-lists';
import type { SList } from '../sexpr';
import { parseSymbolDef } from './parse-symbol-def';
import type { SymbolDef } from './symbol-library-types';

/** Parse a `.kicad_sym` library file into symbol definitions. */
export function parseSymbolLibrary(root: SList): SymbolDef[] {
  return childLists(root, 'symbol').map((node) => parseSymbolDef(node));
}
