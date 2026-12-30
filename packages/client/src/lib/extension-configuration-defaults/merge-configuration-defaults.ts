/**
 * Merge several extensions' parsed `configurationDefaults`. Merge order
 * is the caller's (e.g. install/enable order): for the same
 * (languageId, settingId) the later extension wins, and a conflict is
 * reported only when an overridden value actually differs — two
 * extensions shipping the same default is agreement, not a conflict.
 */

import type {
  ConfigurationDefaultEntry,
  ConfigurationDefaultsConflict,
  ConfigurationDefaultsParse,
  MergedConfigurationDefaults,
} from './configuration-defaults-types';

function slotKey(entry: ConfigurationDefaultEntry): string {
  return `${entry.languageId ?? ''}\0${entry.settingId}`;
}

export function mergeConfigurationDefaults(
  contributions: readonly ConfigurationDefaultsParse[],
): MergedConfigurationDefaults {
  const winners = new Map<string, ConfigurationDefaultEntry>();
  const overridden = new Map<string, string[]>();
  for (const contribution of contributions) {
    for (const entry of contribution.entries) {
      const key = slotKey(entry);
      const previous = winners.get(key);
      if (
        previous &&
        previous.extensionId !== entry.extensionId &&
        JSON.stringify(previous.value) !== JSON.stringify(entry.value)
      ) {
        const list = overridden.get(key) ?? [];
        if (!list.includes(previous.extensionId)) list.push(previous.extensionId);
        overridden.set(key, list);
      }
      winners.set(key, entry);
    }
  }
  const entries = [...winners.values()].sort((a, b) => slotKey(a).localeCompare(slotKey(b)));
  const conflicts: ConfigurationDefaultsConflict[] = [];
  for (const entry of entries) {
    const losers = (overridden.get(slotKey(entry)) ?? []).filter((id) => id !== entry.extensionId);
    if (losers.length === 0) continue;
    conflicts.push({
      settingId: entry.settingId,
      ...(entry.languageId === undefined ? {} : { languageId: entry.languageId }),
      winnerExtensionId: entry.extensionId,
      overriddenExtensionIds: losers,
    });
  }
  return { entries, conflicts };
}
