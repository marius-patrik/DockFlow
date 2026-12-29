/** Where the dragged item lands relative to the hovered target:
 * `before`/`after` draw the insertion line on the block edge,
 * `before-inline`/`after-inline` on the inline edge (horizontal
 * docks/toolbars). Absent = the whole target is the drop zone. */
export type DropPlacement = 'before' | 'after' | 'before-inline' | 'after-inline';

/**
 * Visible drop indicator for drag operations (UX §§8/9): the hovered
 * target — never the dragged item itself — carries
 * `data-drop-indicator`, which the shell CSS renders in the profile's
 * drop-target style (outline / fill / dashed). Validity and insertion
 * placement ride along so an invalid target reads invalid (dashed
 * destructive, not-allowed cursor) and a reorder shows its landing
 * edge, the same way on every drag surface (file move, pinned
 * reorder, tab move) instead of ad-hoc outline classes.
 */
export function dropIndicatorAttrs(
  targetId: string,
  dragId: string | null,
  overId: string | null,
  options?: { valid?: boolean; placement?: DropPlacement },
): {
  'data-drop-indicator': '' | undefined;
  'data-drop-validity': 'valid' | 'invalid' | undefined;
  'data-drop-placement': DropPlacement | undefined;
} {
  const active = dragId !== null && overId === targetId && dragId !== targetId;
  return {
    'data-drop-indicator': active ? '' : undefined,
    'data-drop-validity': active ? (options?.valid === false ? 'invalid' : 'valid') : undefined,
    'data-drop-placement': active ? options?.placement : undefined,
  };
}
