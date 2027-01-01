/**
 * Track one sash drag on `win`: `onMove` per pointermove, `onEnd`
 * exactly once on pointerup/pointercancel, after which every
 * listener is removed. Dockview's shell splitviews holding the edge
 * groups never fire layout-change for sash drags, so the store
 * mirror (secondary size, empty-hint geometry) is driven from these
 * pointer events instead (issue #1857).
 */
export function trackSashDrag(
  win: Pick<Window, 'addEventListener' | 'removeEventListener'>,
  onMove: () => void,
  onEnd: () => void,
): void {
  const end = () => {
    win.removeEventListener('pointermove', onMove);
    win.removeEventListener('pointerup', end);
    win.removeEventListener('pointercancel', end);
    onEnd();
  };
  win.addEventListener('pointermove', onMove);
  win.addEventListener('pointerup', end);
  win.addEventListener('pointercancel', end);
}
