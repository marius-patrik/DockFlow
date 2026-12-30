import { effectiveHotkeyBinding } from './effective-hotkey-binding';
import { type HotkeyConflict, type ShellBinding, VIDEO_HOTKEYS } from './video-hotkeys';
import { isOtherPanelScoped } from './video-hotkeys-is-other-panel-scoped';

/**
 * Conflict report for the catalogue under user overrides against the
 * shell's bindings. A shell when-clause naming a different active
 * panel (and not video) makes the collision scoped, not a conflict.
 */
export function hotkeyConflicts(
  overrides: Record<string, string>,
  shellBindings: ShellBinding[],
): HotkeyConflict[] {
  const byBinding = new Map<string, string[]>();
  for (const entry of VIDEO_HOTKEYS) {
    const binding = effectiveHotkeyBinding(entry, overrides);
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), entry.commandId]);
  }
  const conflicts: HotkeyConflict[] = [];
  for (const [binding, videoCommandIds] of byBinding) {
    const shell = shellBindings.filter(
      (candidate) =>
        candidate.binding === binding && !videoCommandIds.includes(candidate.commandId),
    );
    const hardShell = shell.filter((candidate) => !isOtherPanelScoped(candidate.whenClause));
    const scopedShell = shell.filter((candidate) => isOtherPanelScoped(candidate.whenClause));
    if (videoCommandIds.length > 1 || hardShell.length > 0) {
      conflicts.push({
        binding,
        videoCommandIds,
        shellCommandIds: hardShell.map((candidate) => candidate.commandId),
        kind: 'conflict',
      });
    } else if (scopedShell.length > 0) {
      conflicts.push({
        binding,
        videoCommandIds,
        shellCommandIds: scopedShell.map((candidate) => candidate.commandId),
        kind: 'scoped',
      });
    }
  }
  return conflicts.sort((a, b) => a.binding.localeCompare(b.binding));
}
