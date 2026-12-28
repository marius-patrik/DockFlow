/**
 * Settings change history/audit (UX §15): what changed, when, and
 * by which layer, with one-click revert to the previous value.
 * Entries persist locally (per browser, like the signed-out settings
 * mirror), capped, junk-tolerant on load. Values are stored as
 * JSON-safe snapshots; reverting re-applies `previous` through the
 * normal settings path, so validation/danger confirms still run.
 */
export interface SettingsHistoryEntry {
  key: string;
  /** Layer that made the change: user panel edits today. */
  layer: 'user' | 'profile' | 'import';
  at: string;
  previous: unknown;
  next: unknown;
}

export const SETTINGS_HISTORY_KEY = 'dockflow.settings-history.v1';
export const SETTINGS_HISTORY_LIMIT = 100;

export function appendSettingsHistory(
  entries: readonly SettingsHistoryEntry[],
  entry: SettingsHistoryEntry,
): SettingsHistoryEntry[] {
  const last = entries[0];
  // Collapse a burst on one key (slider drag) into its first
  // previous value, so revert returns to before the burst.
  if (last && last.key === entry.key && last.layer === entry.layer) {
    const merged = { ...entry, previous: last.previous };
    return [merged, ...entries.slice(1)].slice(0, SETTINGS_HISTORY_LIMIT);
  }
  return [entry, ...entries].slice(0, SETTINGS_HISTORY_LIMIT);
}

export function parseSettingsHistory(raw: string | null): SettingsHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is SettingsHistoryEntry =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as SettingsHistoryEntry).key === 'string' &&
          typeof (entry as SettingsHistoryEntry).at === 'string' &&
          ['user', 'profile', 'import'].includes((entry as SettingsHistoryEntry).layer),
      )
      .slice(0, SETTINGS_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function loadSettingsHistory(): SettingsHistoryEntry[] {
  try {
    return parseSettingsHistory(localStorage.getItem(SETTINGS_HISTORY_KEY));
  } catch {
    return [];
  }
}

export function recordSettingsChange(entry: SettingsHistoryEntry): void {
  try {
    const next = appendSettingsHistory(loadSettingsHistory(), entry);
    localStorage.setItem(SETTINGS_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable/full: history is best-effort audit.
  }
}

/** Short human rendering of a settings value for the history list. */
export function formatHistoryValue(value: unknown): string {
  if (value === undefined) return '—';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text) return '—';
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}
