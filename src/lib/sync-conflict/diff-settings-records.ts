import { canonicalJson } from '@/lib/save-queue/canonical-json';

/** One setting whose local and server copies disagree. */
export interface SettingsConflictEntry {
  key: string;
  /** Value on this device; `undefined` when the key exists only on the server. */
  local: unknown;
  /** Value on the server; `undefined` when the key exists only locally. */
  server: unknown;
}

/**
 * The exact disagreement between the local settings record and the
 * server's copy, key by key, sorted by key. Comparison is canonical,
 * so key order inside object values never reads as a difference.
 * An empty result means the two copies already agree — a conflict
 * response then only means our base timestamp was stale, and the
 * server base can be adopted without asking the user anything.
 */
export function diffSettingsRecords(
  local: Record<string, unknown>,
  server: Record<string, unknown>,
): SettingsConflictEntry[] {
  const keys = [...new Set([...Object.keys(local), ...Object.keys(server)])].sort();
  const entries: SettingsConflictEntry[] = [];
  for (const key of keys) {
    if (canonicalJson(local[key]) === canonicalJson(server[key])) continue;
    entries.push({ key, local: local[key], server: server[key] });
  }
  return entries;
}
