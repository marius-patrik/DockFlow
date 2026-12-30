/**
 * Drag-box selection mode, KiCad convention: dragging left→right selects
 * fully-contained items, right→left selects intersecting items.
 */
export function dragBoxMode(
  startBoard: [number, number],
  endBoard: [number, number],
): 'contain' | 'intersect' {
  return endBoard[0] >= startBoard[0] ? 'contain' : 'intersect';
}
