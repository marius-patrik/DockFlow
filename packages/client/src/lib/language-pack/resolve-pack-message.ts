import { languageFallbackChain } from './fallback-chain';
import type { LanguagePack } from './language-pack-types';

/**
 * Layered message lookup (plan §4.3): language specificity first
 * (exact id, truncation, declared fallback chain, English), later
 * packs win per key within one language step. Returns the raw
 * message plus its format, or null when no pack carries the key.
 */
export function resolvePackMessage(
  packs: LanguagePack[],
  languageId: string,
  key: string,
): { message: string; format: LanguagePack['messageFormat']; locale: string } | null {
  for (const candidate of languageFallbackChain(languageId, packs)) {
    let found: { message: string; format: LanguagePack['messageFormat']; locale: string } | null =
      null;
    for (const pack of packs) {
      if (!pack.enabled) continue;
      const messages =
        pack.messages[candidate] ??
        Object.entries(pack.messages).find(
          ([id]) => id.toLowerCase() === candidate.toLowerCase(),
        )?.[1];
      const message = messages?.[key];
      if (message !== undefined && message.trim()) {
        found = { message, format: pack.messageFormat, locale: candidate };
      }
    }
    if (found) return found;
  }
  return null;
}
