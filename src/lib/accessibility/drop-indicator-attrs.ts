/**
 * Visible drop indicator for drag operations (UX §8, TODO row 43): the
 * hovered target — never the dragged item itself — carries
 * `data-drop-indicator`, which the shell CSS renders in the profile's
 * drop-target style (outline / fill / dashed). One resolver so every
 * drag surface (file move, pinned reorder, tab move) indicates the
 * same way instead of ad-hoc outline classes.
 */
export function dropIndicatorAttrs(
  targetId: string,
  dragId: string | null,
  overId: string | null,
): { 'data-drop-indicator': '' | undefined } {
  return {
    'data-drop-indicator':
      dragId !== null && overId === targetId && dragId !== targetId ? '' : undefined,
  };
}
