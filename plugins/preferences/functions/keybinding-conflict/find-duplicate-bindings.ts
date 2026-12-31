import { whenClausesAreDisjoint } from '@dockflow/lib/keybinding-when/when-clauses-are-disjoint';

/**
 * Group command ids by shared non-empty binding. Only bindings held
 * by more than one command are returned, so the keybindings list can
 * mark pre-existing conflicts however they arose (defaults, profile
 * layers, imported settings). Commands sharing a binding under
 * provably disjoint when-clauses do not conflict and are not listed.
 */
export function findDuplicateBindings(
  commands: { id: string; binding: string; whenClause?: string }[],
): Map<string, string[]> {
  const byBinding = new Map<string, typeof commands>();
  for (const command of commands) {
    if (!command.binding) continue;
    const group = byBinding.get(command.binding) ?? [];
    // A command listed twice (alias + canonical rows) is one holder,
    // not a conflict with itself.
    if (group.some((held) => held.id === command.id)) continue;
    group.push(command);
    byBinding.set(command.binding, group);
  }
  const duplicates = new Map<string, string[]>();
  for (const [binding, group] of byBinding) {
    const conflicting = group.filter((command) =>
      group.some(
        (other) =>
          other.id !== command.id && !whenClausesAreDisjoint(command.whenClause, other.whenClause),
      ),
    );
    if (conflicting.length > 1) {
      duplicates.set(
        binding,
        conflicting.map((command) => command.id),
      );
    }
  }
  return duplicates;
}
