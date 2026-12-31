import {
  DOCUMENT_SHORTCUTS,
  type ShortcutAssignments,
  type ShortcutConflict,
} from './keyboard-shortcuts';
import { normalizeBinding } from './normalize-binding';
import { shortcutConflicts } from './shortcut-conflicts';

export function assignShortcut(
  assignments: ShortcutAssignments,
  template: string,
  shortcutId: string,
  binding: string,
): { assignments: ShortcutAssignments; conflicts: ShortcutConflict[] } {
  const normalized = normalizeBinding(binding);
  if (!normalized || !DOCUMENT_SHORTCUTS.some((entry) => entry.id === shortcutId)) {
    return { assignments, conflicts: shortcutConflicts(assignments, template) };
  }
  const next: ShortcutAssignments = {
    ...assignments,
    [template]: { ...(assignments[template] ?? {}), [shortcutId]: normalized },
  };
  return { assignments: next, conflicts: shortcutConflicts(next, template) };
}
