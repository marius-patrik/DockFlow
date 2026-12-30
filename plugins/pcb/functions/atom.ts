import type { SAtom } from './sexpr';

export const atom = (value: string | number): SAtom => ({ kind: 'atom', value: String(value) });
