import type { SString } from './sexpr';

export const str = (value: string): SString => ({ kind: 'string', value });
