import { aliases } from './keybindings';

/** Canonical command id for an id or alias id (cycle-safe). */
export function resolveCommandId(commandId: string): string {
  const seen = new Set<string>();
  let current = commandId;
  while (aliases.has(current) && !seen.has(current)) {
    seen.add(current);
    current = aliases.get(current)?.targetId ?? current;
  }
  return current;
}
