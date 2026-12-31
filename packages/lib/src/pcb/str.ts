import type { SString } from '@dockflow/lib/pcb/sexpr';

export const str = (value: string): SString => ({ kind: 'string', value });
