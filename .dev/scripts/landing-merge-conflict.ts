import type { ResolveResult } from './landing-merge';

export const conflict = (reason: string): ResolveResult => ({ kind: 'conflict', reason });
