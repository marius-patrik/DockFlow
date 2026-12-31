export type SAtom = { kind: 'atom'; value: string };

export type SString = { kind: 'string'; value: string };

export type SList = { kind: 'list'; items: SExpr[] };

export type SExpr = SAtom | SString | SList;
export { atom } from '@dockflow/lib/pcb/atom';
export { childList } from '@dockflow/lib/pcb/child-list';
export { childLists } from '@dockflow/lib/pcb/child-lists';
export { formatNumber } from '@dockflow/lib/pcb/format-number';
export { headOf } from '@dockflow/lib/pcb/head-of';
export { list } from '@dockflow/lib/pcb/list';
export { parseSexpr } from '@dockflow/lib/pcb/parse-sexpr';
export { scalarAt } from '@dockflow/lib/pcb/scalar-at';
export { serializeSexpr } from '@dockflow/lib/pcb/serialize-sexpr';
export { str } from '@dockflow/lib/pcb/str';
