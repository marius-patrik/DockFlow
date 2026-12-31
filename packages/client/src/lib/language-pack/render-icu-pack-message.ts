import { formatIcuMessage, type IcuValues } from './format-icu-message';
import { icuMissingValueState } from './icu-missing-value-state';
import type { LanguagePack } from './language-pack-types';
import { resolvePackMessage } from './resolve-pack-message';

/**
 * Render `key` through an installed ICU pack for the i18n
 * post-processor, or null when no ICU pack carries it (the caller
 * keeps i18next's resolved string). A pattern that fails to format
 * (missing value under `throw`, bad syntax that slipped validation)
 * retries with placeholders kept rather than crashing the render or
 * showing the raw pattern.
 */
export function renderIcuPackMessage(
  packs: LanguagePack[],
  languageId: string,
  key: string,
  values: IcuValues = {},
): string | null {
  if (!packs.some((pack) => pack.enabled && pack.messageFormat === 'icu')) return null;
  const resolved = resolvePackMessage(packs, languageId, key);
  if (!resolved || resolved.format !== 'icu') return null;
  try {
    return formatIcuMessage(resolved.message, resolved.locale, values, {
      missingValue: icuMissingValueState.configured,
    });
  } catch {
    try {
      return formatIcuMessage(resolved.message, resolved.locale, values, {
        missingValue: 'keep',
      });
    } catch {
      return null;
    }
  }
}
