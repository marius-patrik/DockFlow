/** Winning extension default for a setting, language block first. */

import type {
  ConfigurationDefaultEntry,
  MergedConfigurationDefaults,
} from './configuration-defaults-types';

export function resolveConfigurationDefault(
  merged: MergedConfigurationDefaults,
  settingId: string,
  languageId?: string,
): ConfigurationDefaultEntry | undefined {
  if (languageId !== undefined) {
    const scoped = merged.entries.find(
      (entry) => entry.settingId === settingId && entry.languageId === languageId,
    );
    if (scoped) return scoped;
  }
  return merged.entries.find(
    (entry) => entry.settingId === settingId && entry.languageId === undefined,
  );
}
