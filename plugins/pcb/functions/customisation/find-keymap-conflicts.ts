import type { ResolvedBinding } from './pcb-commands';
import type { KeymapConflict } from './pcb-themes';

/**
 * Conflicts are per editor: two commands sharing a binding conflict
 * when they live in the same editor, or when either is global (a
 * global binding is live in every editor). The same key in two
 * different sub-editors is intentional KiCad behaviour.
 */
export function findKeymapConflicts(resolved: ResolvedBinding[]): KeymapConflict[] {
  const conflicts: KeymapConflict[] = [];
  const bound = resolved.filter((entry) => entry.binding !== '');
  for (let i = 0; i < bound.length; i++) {
    for (let j = i + 1; j < bound.length; j++) {
      const a = bound[i]!;
      const b = bound[j]!;
      if (a.binding !== b.binding) continue;
      if (a.editor !== b.editor && a.editor !== 'global' && b.editor !== 'global') continue;
      const editor = a.editor === 'global' ? b.editor : a.editor;
      const existing = conflicts.find(
        (conflict) => conflict.binding === a.binding && conflict.editor === editor,
      );
      if (existing) {
        for (const id of [a.commandId, b.commandId]) {
          if (!existing.commandIds.includes(id)) existing.commandIds.push(id);
        }
      } else {
        conflicts.push({ binding: a.binding, editor, commandIds: [a.commandId, b.commandId] });
      }
    }
  }
  return conflicts.sort((a, b) => a.binding.localeCompare(b.binding));
}
