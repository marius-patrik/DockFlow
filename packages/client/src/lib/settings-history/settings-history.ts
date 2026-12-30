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

export const SETTINGS_HISTORY_LIMIT = 100;
