import type { ShortcutAssignments } from './keyboard-shortcuts';

export function resetShortcuts(
  assignments: ShortcutAssignments,
  template: string,
): ShortcutAssignments {
  const next = { ...assignments };
  delete next[template];
  return next;
}
