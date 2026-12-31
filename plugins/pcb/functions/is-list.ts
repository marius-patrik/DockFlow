import type { SExpr, SList } from './sexpr';

export const isList = (node: SExpr | undefined): node is SList => node?.kind === 'list';
