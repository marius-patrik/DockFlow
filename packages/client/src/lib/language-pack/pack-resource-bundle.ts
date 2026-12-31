import type { LanguagePack } from './language-pack-types';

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
