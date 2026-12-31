export type SAtom = { kind: 'atom'; value: string };

export type SString = { kind: 'string'; value: string };

export type SList = { kind: 'list'; items: SExpr[] };

export type SExpr = SAtom | SString | SList;
export { atom } from './atom';
export { childList } from './child-list';
export { childLists } from './child-lists';
export { formatNumber } from './format-number';
export { headOf } from './head-of';
export { list } from './list';
export { parseSexpr } from './parse-sexpr';
export { scalarAt } from './scalar-at';
export { serializeSexpr } from './serialize-sexpr';
export { str } from './str';
