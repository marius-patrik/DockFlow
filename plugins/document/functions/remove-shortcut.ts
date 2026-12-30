import { DOCUMENT_SHORTCUTS, type ShortcutAssignments } from './keyboard-shortcuts';

export function removeShortcut(
  assignments: ShortcutAssignments,
  template: string,
  shortcutId: string,
): ShortcutAssignments {
  if (!DOCUMENT_SHORTCUTS.some((entry) => entry.id === shortcutId)) return assignments;
  return {
    ...assignments,
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: null },
  };
}
