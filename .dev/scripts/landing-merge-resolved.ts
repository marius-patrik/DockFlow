import type { ResolveResult } from './landing-merge';

export const resolved = (text: string, via: string): ResolveResult => ({
  kind: 'resolved',
  text,
  via,
});
