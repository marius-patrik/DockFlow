/**
 * Dragging the tab bar in edit mode: a decisive drag toward an edge
 * moves it there (appearance.tabBarPosition); anything smaller is a
 * plain click that just selects it.
 */
export function tabBarPositionFromDrag(
  dx: number,
  dy: number,
): 'top' | 'bottom' | 'left' | 'right' | null {
  if (Math.abs(dy) > 48 && Math.abs(dy) >= Math.abs(dx)) return dy > 0 ? 'bottom' : 'top';
  if (Math.abs(dx) > 64) return dx > 0 ? 'right' : 'left';
  return null;
}
