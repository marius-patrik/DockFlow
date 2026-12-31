/**
 * Render one message from installed packs (PLAN rows 75/77): ICU packs
 * go through the ICU formatter with the configured missing-value
 * behaviour, vscode packs substitute `{name}`/`{0}` placeholders.
 * Returns null when no pack carries the key, so callers fall back to
 * the built-in locale string (plan §4.3 layer 6).
 * Form follows function.
 */
import { formatIcuMessage, type IcuMissingValue, type IcuValues } from './format-icu-message';
import { icuMissingValueState } from './icu-missing-value-state';
import type { LanguagePack } from './language-pack-types';
import { resolvePackMessage } from './resolve-pack-message';

export function formatPackMessage(
  packs: LanguagePack[],
  languageId: string,
  key: string,
  values: IcuValues = {},
  missingValue: IcuMissingValue = icuMissingValueState.configured,
): string | null {
  const resolved = resolvePackMessage(packs, languageId, key);
  if (!resolved) return null;
  if (resolved.format === 'icu') {
    return formatIcuMessage(resolved.message, resolved.locale, values, { missingValue });
  }
  return resolved.message.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name: string) => {
    const value = values[name] ?? values[Number(name)];
    if (value === undefined || value === null) {
      if (missingValue === 'throw') throw new Error(`Value "${name}" is missing for ${key}`);
      return missingValue === 'keep' ? whole : '';
    }
    return String(value);
  });
}
