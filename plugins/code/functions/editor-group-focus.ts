/** Editor-group focus target: a 1-based group number (VS Code
 * Ctrl+1..8) or the last group (Ctrl+9). General shell mechanism —
 * any profile keymap can bind these commands, not VS Code-specific. */
export type EditorGroupFocusTarget = number | 'last';

/** Resolve a focus target to a 0-based index into the editor groups,
 * or -1 when there is no such group (no groups, or the numbered group
 * does not exist — VS Code leaves focus unchanged then). */
export function editorGroupFocusIndex(groupCount: number, target: EditorGroupFocusTarget): number {
  if (groupCount <= 0) return -1;
  if (target === 'last') return groupCount - 1;
  if (!Number.isInteger(target) || target < 1 || target > groupCount) return -1;
  return target - 1;
}
