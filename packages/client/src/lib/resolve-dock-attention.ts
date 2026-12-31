import type { DockAttention } from './transient-motion';

export function resolveDockAttention(value: unknown): DockAttention {
  return value === 'bounce' || value === 'pulse' ? value : 'none';
}
