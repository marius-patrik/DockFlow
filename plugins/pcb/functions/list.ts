import type { SExpr, SList } from './sexpr';

export const list = (...items: SExpr[]): SList => ({ kind: 'list', items });
