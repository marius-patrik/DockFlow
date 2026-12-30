import type { LanguagePack } from './language-pack-types';

/**
 * Layered message lookup (plan §4.3): later packs win per key, the
 * language falls back exact id -> language subtag. Returns the raw
 * message plus its format, or null when no pack carries the key.
 */
export function resolvePackMessage(
  packs: LanguagePack[],
  languageId: string,
  key: string,
): { message: string; format: LanguagePack['messageFormat']; locale: string } | null {
  const candidates = [languageId, languageId.split('-')[0] as string];
  let found: { message: string; format: LanguagePack['messageFormat']; locale: string } | null =
    null;
  for (const pack of packs) {
    if (!pack.enabled) continue;
    for (const candidate of candidates) {
      const message = pack.messages[candidate]?.[key];
      if (message !== undefined) {
        found = { message, format: pack.messageFormat, locale: candidate };
        break;
      }
    }
  }
  return found;
}
