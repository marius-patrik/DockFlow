export type SAtom = { kind: 'atom'; value: string };

export type SString = { kind: 'string'; value: string };

export type SList = { kind: 'list'; items: SExpr[] };

export type SExpr = SAtom | SString | SList;
