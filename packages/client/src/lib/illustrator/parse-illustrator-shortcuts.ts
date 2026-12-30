const MAX_SHORTCUTS = 512;

/** Junk-tolerant shortcut map: string keys/values only, capped. */
export function parseIllustratorShortcuts(value: unknown): Record<string, string> {
  const shortcuts: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return shortcuts;
  for (const [command, key] of Object.entries(value).slice(0, MAX_SHORTCUTS)) {
    if (typeof key === 'string' && command) shortcuts[command] = key;
  }
  return shortcuts;
}
