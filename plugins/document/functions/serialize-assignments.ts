import type { ShortcutAssignments } from './keyboard-shortcuts';

export function serializeAssignments(assignments: ShortcutAssignments): string {
  return JSON.stringify(assignments);
}
