// --- Keyboard list model -------------------------------------------------

/**
 * Roving-index movement for track lists. Returns the new index, or
 * the current one for keys the list does not own. Clamped, no wrap:
 * wrapping in a 10k list loses the user's place.
 */
export function nextListIndex(current: number, key: string, count: number, pageSize = 10): number {
  if (count <= 0) return -1;
  const from = Math.min(count - 1, Math.max(0, current));
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, from + 1);
    case 'ArrowUp':
      return Math.max(0, from - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'PageDown':
      return Math.min(count - 1, from + Math.max(1, pageSize));
    case 'PageUp':
      return Math.max(0, from - Math.max(1, pageSize));
    default:
      return from;
  }
}
