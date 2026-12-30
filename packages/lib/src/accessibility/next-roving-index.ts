/**
 * Roving-tabindex arrow/Home/End resolution (UX §8): given the focused
 * item index and a key, the index focus moves to, or null when the key
 * is not a roving key for this orientation. Wraps at both ends, per
 * the ARIA tabs/menu patterns.
 */
export function nextRovingIndex(
  current: number,
  key: string,
  count: number,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): number | null {
  if (count <= 0 || current < 0 || current >= count) return null;
  const forward = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  const backward = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  if (key === forward) return (current + 1) % count;
  if (key === backward) return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
