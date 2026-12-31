import type { SAtom } from '@dockflow/lib/pcb/sexpr';

export const atom = (value: string | number): SAtom => ({ kind: 'atom', value: String(value) });
