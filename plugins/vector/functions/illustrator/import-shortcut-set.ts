import { DEFAULT_SHORTCUTS } from './workspace';

export function importShortcutSet(json: string): Record<string, string> {
  const parsed = JSON.parse(json) as { shortcuts?: Record<string, unknown> };
  const out: Record<string, string> = { ...DEFAULT_SHORTCUTS };
  for (const [command, key] of Object.entries(parsed.shortcuts ?? {})) {
    if (typeof key === 'string' && command in DEFAULT_SHORTCUTS) out[command] = key.toLowerCase();
  }
  return out;
}
