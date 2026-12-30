import type { BlenderInput, BlenderKeyBinding } from '../scene-types';
import { INPUT_CATALOGUE, type InputConflict } from './input-catalogue';

/** Duplicate chords within one context + shell collisions. Cmd and
 * Ctrl are treated as the same slot for shell comparison, matching
 * how the shell registry maps them per OS. */
export function inputConflicts(state: BlenderInput): InputConflict[] {
  const conflicts: InputConflict[] = [];
  const bySlot = new Map<string, BlenderKeyBinding[]>();
  for (const binding of state.bindings) {
    if (!binding.enabled) continue;
    const slot = `${binding.context}|${binding.chord}`;
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), binding]);
  }
  for (const [slot, group] of bySlot) {
    if (group.length > 1) {
      conflicts.push({
        chord: slot.split('|')[1] ?? '',
        kind: 'duplicate',
        detail: `${group.map((binding) => binding.operator).join(', ')} in ${group[0]?.context ?? ''}`,
      });
    }
  }
  const shellSlot = (chord: string) => chord.replace('Cmd', 'Ctrl');
  for (const shell of INPUT_CATALOGUE.shellBindings) {
    for (const binding of state.bindings) {
      if (binding.enabled && shellSlot(binding.chord) === shellSlot(shell.chord)) {
        conflicts.push({
          chord: binding.chord,
          kind: 'shell',
          detail: `${binding.operator} shadows ${shell.owner} (${shell.chord})`,
        });
      }
    }
  }
  return conflicts;
}
