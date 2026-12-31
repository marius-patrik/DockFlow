/** Which layer wins for a setting after a change: schema default,
 * profile stack, or the user's own override on top of both. */
export type SettingsLayer = 'default' | 'profile' | 'user';

/** One recorded settings change (UX §15 history/audit). Values are the
 * JSON-safe setting values before/after; secret-looking keys never record.
 * `layer` is the winning layer after the change; entries recorded before
 * layer attribution existed simply lack it. */
export interface SettingsChange {
  key: string;
  /** Absent on entries recorded before before/after snapshots existed. */
  before?: unknown;
  after?: unknown;
  at: string;
  source: 'preferences' | 'app';
  layer?: SettingsLayer;
}

export const SETTINGS_HISTORY_CAP = 100;

export const SECRET_KEY =
  /password|token|secret|credential|keychain|vault|session|passkey|api[-_]?key/i;
