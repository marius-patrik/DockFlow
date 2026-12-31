import type { MusicQueueState } from '@dockflow/lib/music-queue';

/** Index after `current` for next/ended, or -1 to stop. Shuffle picks a
 * different index when possible; repeat-one only applies to auto-advance. */
export function nextQueueIndex(
  state: MusicQueueState,
  options: { auto?: boolean; random?: () => number } = {},
): number {
  const { items, currentIndex, repeat, shuffle } = state;
  if (!items.length) return -1;
  if (options.auto && repeat === 'one' && currentIndex >= 0) return currentIndex;
  if (shuffle && items.length > 1) {
    const random = options.random ?? Math.random;
    let next = Math.floor(random() * items.length);
    if (next === currentIndex) next = (next + 1) % items.length;
    return next;
  }
  const next = currentIndex + 1;
  if (next < items.length) return next;
  return repeat === 'all' ? 0 : -1;
}
