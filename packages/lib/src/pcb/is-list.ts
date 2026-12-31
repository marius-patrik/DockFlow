import type { SExpr, SList } from '@dockflow/lib/pcb/sexpr';

export const isList = (node: SExpr | undefined): node is SList => node?.kind === 'list';
