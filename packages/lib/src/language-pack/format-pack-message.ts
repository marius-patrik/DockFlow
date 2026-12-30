/**
 * Render one message from installed packs (PLAN rows 75/77): ICU packs
 * go through the ICU formatter with the configured missing-value
 * behaviour, vscode packs substitute `{name}`/`{0}` placeholders.
 * Returns null when no pack carries the key, so callers fall back to
 * the built-in locale string (plan §4.3 layer 6).
 * Form follows function.
 */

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
 * Convert a pack's vscode-format messages to an i18next resource bundle
 * (`{name}` -> `{{name}}`, dotted keys nested) so installed packs apply
 * live through the normal translation path. ICU messages stay raw and
 * render through formatPackMessage.
 */
export function packResourceBundle(
  pack: LanguagePack,
  languageId: string,
): Record<string, unknown> {
  const bundle: Record<string, unknown> = {};
  if (pack.messageFormat === 'icu') return bundle;
  for (const [key, message] of Object.entries(pack.messages[languageId] ?? {})) {
    const converted = message.replace(/\{([A-Za-z0-9_]+)\}/g, '{{$1}}');
    const parts = key.split('.');
    let cursor = bundle;
    for (const part of parts.slice(0, -1)) {
      if (typeof cursor[part] !== 'object' || cursor[part] === null) cursor[part] = {};
      cursor = cursor[part] as Record<string, unknown>;
    }
    cursor[parts[parts.length - 1] as string] = converted;
  }
  return bundle;
}
