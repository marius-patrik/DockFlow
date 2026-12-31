import type { KeyCommand } from '@/lib/keybindings';
import { registerCommand } from '@/lib/register-command';

/**
 * Runtime-registered command groups (workspace tasks, workspace
 * symbols): replacing a group disposes its previous registration
 * wholesale, so re-running the producer never accumulates stale
 * palette entries. Entries are ordinary registry commands —
 * palette-visible, rebindable, aliasable like canonical ones.
 */
const groups = new Map<string, Array<() => void>>();

export function replaceDynamicCommands(group: string, commands: readonly KeyCommand[]): number {
  for (const dispose of groups.get(group) ?? []) dispose();
  groups.set(
    group,
    commands.map((command) => registerCommand(command)),
  );
  return commands.length;
}
