/** One recorded settings change (UX §15 history/audit). Values are the
 * JSON-safe setting values before/after; secret-looking keys never record. */
export interface SettingsChange {
  key: string;
  before: unknown;
  after: unknown;
  at: string;
  source: 'preferences' | 'app';
}

export const SETTINGS_HISTORY_CAP = 100;

const SECRET_KEY = /password|token|secret|credential|keychain|vault|session|passkey|api[-_]?key/i;

export function isSecretSettingKey(key: string): boolean {
  return SECRET_KEY.test(key);
}
