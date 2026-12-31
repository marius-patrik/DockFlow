import type { PinnedDockPosition } from './pinned-placement';

export function isPinnedDockPosition(value: unknown): value is PinnedDockPosition {
  return value === 'bottom' || value === 'left' || value === 'right' || value === 'top';
}
