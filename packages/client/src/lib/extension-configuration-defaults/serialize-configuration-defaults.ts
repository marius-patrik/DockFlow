/** Serialize merged winners back to manifest shape, plain keys first. */

import { cloneJsonValue } from './clone-json-value';
import type { JsonValue, MergedConfigurationDefaults } from './configuration-defaults-types';

export function serializeConfigurationDefaults(
  merged: MergedConfigurationDefaults,
): Record<string, JsonValue> {
  const out: Record<string, JsonValue> = {};
  for (const entry of merged.entries) {
    if (entry.languageId === undefined) {
      out[entry.settingId] = cloneJsonValue(entry.value) as JsonValue;
    }
  }
  for (const entry of merged.entries) {
    if (entry.languageId === undefined) continue;
    const blockKey = `[${entry.languageId}]`;
    const block = (out[blockKey] ?? {}) as { [key: string]: JsonValue };
    block[entry.settingId] = cloneJsonValue(entry.value) as JsonValue;
    out[blockKey] = block;
  }
  return out;
}
