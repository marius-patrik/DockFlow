import type { ShortcutConflict } from './workspace';

export function findShortcutConflicts(shortcuts: Record<string, string>): ShortcutConflict[] {
  const byKey = new Map<string, string[]>();
  for (const [command, key] of Object.entries(shortcuts)) {
    if (!key) continue;
    byKey.set(key.toLowerCase(), [...(byKey.get(key.toLowerCase()) ?? []), command]);
  }
  return [...byKey.entries()]
    .filter(([, commands]) => commands.length > 1)
    .map(([key, commands]) => ({ key, commands }));
}
