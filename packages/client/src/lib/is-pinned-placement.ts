import type { PinnedPlacement } from './pinned-placement';

export function isPinnedPlacement(value: unknown): value is PinnedPlacement {
  return (
    value === 'sidebar' ||
    value === 'activity-bar' ||
    value === 'activity-bar-top' ||
    value === 'activity-bar-bottom' ||
    value === 'hidden' ||
    value === 'dock-floating'
  );
}
