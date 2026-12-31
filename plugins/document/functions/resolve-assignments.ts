import { detectShellKind, type ShellKind } from '@dockflow/lib/detect-shell-kind';
import { defaultBinding } from './default-binding';
import { formatShortcutBinding } from './format-shortcut-binding';
import {
  DOCUMENT_SHORTCUTS,
  type ResolvedShortcut,
  type ShortcutAssignments,
} from './keyboard-shortcuts';

export function resolveAssignments(
  assignments: ShortcutAssignments,
  template: string,
  shell: ShellKind = detectShellKind(),
): ResolvedShortcut[] {
  const overrides = assignments[template] ?? {};
  return DOCUMENT_SHORTCUTS.map((entry) => {
    const customized = entry.id in overrides;
    return {
      ...entry,
      effectiveBinding: customized
        ? (overrides[entry.id] ?? null)
        : formatShortcutBinding(defaultBinding(entry, shell), 'windows'),
      customized,
    };
  });
}
