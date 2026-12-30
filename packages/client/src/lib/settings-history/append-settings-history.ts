import { SETTINGS_HISTORY_LIMIT, type SettingsHistoryEntry } from './settings-history';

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
