import { isList } from '@dockflow/lib/pcb/is-list';
import type { SExpr } from '@dockflow/lib/pcb/sexpr';

/** Head symbol of a list node, e.g. `symbol` for `(symbol ...)`. */
export function headOf(node: SExpr | undefined): string | null {
  if (!isList(node)) return null;
  const head = node.items[0];
  return head?.kind === 'atom' ? head.value : null;
}
