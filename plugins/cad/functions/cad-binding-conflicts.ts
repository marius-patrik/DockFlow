import { CAD_COMMANDS } from './customisation';

/** Binding conflicts inside the catalogue + user overrides. */
export function cadBindingConflicts(overrides: Record<string, string>) {
  const byBinding = new Map<string, string[]>();
  for (const command of CAD_COMMANDS) {
    const binding = overrides[command.id] ?? command.defaultBinding;
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), command.id]);
  }
  return [...byBinding.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([binding, commandIds]) => ({ binding, commandIds }));
}
