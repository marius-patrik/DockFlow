/**
 * Render one message from installed packs (PLAN rows 75/77): ICU packs
 * go through the ICU formatter with the configured missing-value
 * behaviour, vscode packs substitute `{name}`/`{0}` placeholders.
 * Returns null when no pack carries the key, so callers fall back to
 * the built-in locale string (plan §4.3 layer 6).
 * Form follows function.
 */

import { ignoreCaughtError } from '../caught-error/ignore-caught-error';
import { formatIcuMessage, type IcuMissingValue, type IcuValues } from './format-icu-message';
import { resolvePackMessage } from './language-pack-registry';
import type { LanguagePack } from './language-pack-types';

let configuredMissingValue: IcuMissingValue = 'throw';

/** Live `general.icuMissingValue` setting, applied by applySettings. */
export function setIcuMissingValue(value: unknown): void {
  configuredMissingValue = value === 'keep' || value === 'empty' ? value : 'throw';
}

export function formatPackMessage(
  packs: LanguagePack[],
  languageId: string,
  key: string,
  values: IcuValues = {},
  missingValue: IcuMissingValue = configuredMissingValue,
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

/**
 * Convert a pack's messages to an i18next resource bundle so installed
 * packs apply live through the normal translation path. vscode packs:
 * `{name}` -> `{{name}}`, dotted keys nested, and CLDR/context suffix
 * keys (`music.queue.count#few`, plan §3) map to i18next plural/context
 * suffixes (`music.queue.count_few`) so `t(key, { count })` selects the
 * pack's plural form with the locale's plural rules. ICU packs register
 * their raw patterns; the i18n post-processor renders them through
 * formatPackMessage (a pattern i18next cannot format never shows raw
 * when a value is missing — see i18n/index.ts).
 */
export function packResourceBundle(
  pack: LanguagePack,
  languageId: string,
): Record<string, unknown> {
  const bundle: Record<string, unknown> = {};
  for (const [key, message] of Object.entries(pack.messages[languageId] ?? {})) {
    if (!message.trim()) continue; // empty counts as missing (plan §5)
    const converted =
      pack.messageFormat === 'icu' ? message : message.replace(/\{([A-Za-z0-9_]+)\}/g, '{{$1}}');
    const hash = key.lastIndexOf('#');
    const dotted = hash > 0 ? `${key.slice(0, hash)}_${key.slice(hash + 1)}` : key;
    const parts = dotted.split('.');
    let cursor = bundle;
    for (const part of parts.slice(0, -1)) {
      if (typeof cursor[part] !== 'object' || cursor[part] === null) cursor[part] = {};
      cursor = cursor[part] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1] as string] = converted;
  }
  return bundle;
}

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
      missingValue: configuredMissingValue,
    });
  } catch (error) {
    ignoreCaughtError(
      'render ICU pack message',
      error,
      'a pattern that fails under the configured missing-value policy retries with placeholders kept',
    );
    try {
      return formatIcuMessage(resolved.message, resolved.locale, values, {
        missingValue: 'keep',
      });
    } catch (retryError) {
      ignoreCaughtError(
        'render ICU pack message with placeholders kept',
        retryError,
        'an unformattable pattern falls back to the i18next-resolved string',
      );
      return null;
    }
  }
}
