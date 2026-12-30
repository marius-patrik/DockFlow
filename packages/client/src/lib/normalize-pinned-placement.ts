import { isPinnedPlacement } from './is-pinned-placement';
import type { PinnedPlacement } from './pinned-placement';

/** Stored values from before the edge dock was retired: the old
 * Windows taskbar surface is exactly the bottom activity bar. */
export function normalizePinnedPlacement(value: unknown): PinnedPlacement {
  if (value === 'dock-edge') return 'activity-bar-bottom';
  return isPinnedPlacement(value) ? value : 'sidebar';
}
