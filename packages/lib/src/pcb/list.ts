import type { SExpr, SList } from '@dockflow/lib/pcb/sexpr';

export const list = (...items: SExpr[]): SList => ({ kind: 'list', items });
