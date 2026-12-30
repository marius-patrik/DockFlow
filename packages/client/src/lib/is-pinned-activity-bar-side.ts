import type { PinnedActivityBarSide } from './pinned-placement';

export function isPinnedActivityBarSide(value: unknown): value is PinnedActivityBarSide {
  return value === 'left' || value === 'right';
}
