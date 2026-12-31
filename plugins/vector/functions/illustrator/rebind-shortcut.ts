import { findShortcutConflicts } from './find-shortcut-conflicts';
import type { ShortcutConflict } from './workspace';

export function rebindShortcut(
  shortcuts: Record<string, string>,
  command: string,
  key: string,
): { shortcuts: Record<string, string>; conflicts: ShortcutConflict[] } {
  const next = { ...shortcuts, [command]: key.toLowerCase() };
  return { shortcuts: next, conflicts: findShortcutConflicts(next) };
}
