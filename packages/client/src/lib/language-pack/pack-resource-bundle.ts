import type { LanguagePack } from './language-pack-types';

/**
 * Convert a pack's messages to an i18next resource bundle so installed
 * packs apply live through the normal translation path. vscode packs:
 * `{name}` -> `{{name}}`, dotted keys nested, and CLDR/context suffix
 * keys (`music.queue.count#few`, plan §3) map to i18next plural/context
 * suffixes (`music.queue.count_few`) so `t(key, { count })` selects the
 * pack's plural form with the locale's plural rules. ICU packs register
 * their raw patterns; the i18n post-processor renders them through
 * renderIcuPackMessage (a pattern i18next cannot format never shows raw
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
