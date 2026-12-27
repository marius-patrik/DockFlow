/**
 * Group command ids by shared non-empty binding. Only bindings held
 * by more than one command are returned, so the keybindings list can
 * mark pre-existing conflicts however they arose (defaults, profile
 * layers, imported settings).
 */
export function findDuplicateBindings(
  commands: { id: string; binding: string }[],
): Map<string, string[]> {
  const byBinding = new Map<string, string[]>();
  for (const command of commands) {
    if (!command.binding) continue;
    const ids = byBinding.get(command.binding) ?? [];
    ids.push(command.id);
    byBinding.set(command.binding, ids);
  }
  for (const [binding, ids] of byBinding) {
    if (ids.length < 2) byBinding.delete(binding);
  }
  return byBinding;
}
