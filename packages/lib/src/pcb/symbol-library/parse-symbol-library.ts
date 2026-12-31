import { childLists } from '@dockflow/lib/pcb/child-lists';
import type { SList } from '@dockflow/lib/pcb/sexpr';
import { parseSymbolDef } from '@dockflow/lib/pcb/symbol-library/parse-symbol-def';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

/** Parse a `.kicad_sym` library file into symbol definitions. */
export function parseSymbolLibrary(root: SList): SymbolDef[] {
  return childLists(root, 'symbol').map((node) => parseSymbolDef(node));
}
