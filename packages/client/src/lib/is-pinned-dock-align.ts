import type { PinnedDockAlign } from './pinned-placement';

export function isPinnedDockAlign(value: unknown): value is PinnedDockAlign {
  return value === 'start' || value === 'center' || value === 'end';
}
