/**
 * VS Code `contributes.configurationDefaults` (requirements §14): an
 * extension may ship default values for settings, optionally scoped to a
 * language via a `"[languageId]"` block:
 *
 *   "configurationDefaults": {
 *     "editor.tabSize": 2,
 *     "[markdown]": { "editor.wordWrap": "on" }
 *   }
 *
 * Pure engine only: parse/validate a manifest contribution, merge several
 * extensions' contributions with conflicts named, and resolve the
 * effective value against user settings. No settings registry is touched;
 * unknown setting ids are kept (the host decides which ids exist).
 */

/** A JSON value — the only thing a manifest default may be. */
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface ConfigurationDefaultEntry {
  extensionId: string;
  settingId: string;
  /** Set for entries from a `"[languageId]"` block. */
  languageId?: string;
  value: JsonValue;
}

export interface ConfigurationDefaultsParse {
  extensionId: string;
  entries: ConfigurationDefaultEntry[];
  errors: string[];
  warnings: string[];
}

export interface ConfigurationDefaultsConflict {
  settingId: string;
  languageId?: string;
  /** Extension whose value won (last in merge order). */
  winnerExtensionId: string;
  /** Extensions whose differing values were overridden, in merge order. */
  overriddenExtensionIds: string[];
}

export interface MergedConfigurationDefaults {
  /** Winning entries, sorted by (languageId, settingId). */
  entries: ConfigurationDefaultEntry[];
  conflicts: ConfigurationDefaultsConflict[];
}

export type EffectiveSettingSource =
  'user-language' | 'user' | 'extension-language-default' | 'extension-default' | 'builtin-default';

export interface EffectiveSetting {
  value: JsonValue;
  source: EffectiveSettingSource;
  /** Contributing extension, for the extension-default sources. */
  extensionId?: string;
}
