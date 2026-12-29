/**
 * mod+z scope (UX §12): undo belongs to the focused surface. Text
 * fields and editors keep their native undo; a panel-level handler
 * (Preferences/Appearance reverting the last settings change) fires
 * only for a bare mod+z outside an editable target, never stealing
 * the keystroke from typing.
 */
export function isUndoShortcut(
  event: { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean },
  targetEditable: boolean,
): boolean {
  if (targetEditable) return false;
  if (event.shiftKey || event.altKey) return false;
  if (!event.metaKey && !event.ctrlKey) return false;
  return event.key.toLowerCase() === 'z';
}
