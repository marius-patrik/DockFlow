/**
 * Installed language-pack registry (PLAN row 77, plan §4.1/§4.3):
 * packs persist per device in localStorage (settings carry the language
 * choice per account), layer per key over the built-in locales, and
 * apply live — vscode `{name}` placeholders convert to i18next
 * `{{name}}` on load, ICU packs register their raw patterns for
 * formatPackMessage. Junk-tolerant load: a corrupt registry reads as
 * empty rather than breaking the shell. Form follows function.
 */

import { ignoreCaughtError } from '../caught-error/ignore-caught-error';
import { languageFallbackChain } from './fallback-chain';
import type { LanguagePack } from './language-pack-types';

export const LANGUAGE_PACK_REGISTRY_KEY = 'dockflow-language-packs';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open language pack storage',
      error,
      'private-mode storage refusal leaves packs unpersisted',
    );
    return null;
  }
}

function isPack(value: unknown): value is LanguagePack {
  if (typeof value !== 'object' || value === null) return false;
  const pack = value as Partial<LanguagePack>;
  return (
    typeof pack.manifest?.name === 'string' &&
    typeof pack.manifest?.publisher === 'string' &&
    typeof pack.messages === 'object' &&
    pack.messages !== null
  );
}

/** All installed packs, newest last; corrupt entries are dropped. */
let cachedPacks: LanguagePack[] | null = null;

/** Drop the in-memory registry cache (after external storage writes). */
export function invalidateLanguagePackCache(): void {
  cachedPacks = null;
}

export function loadLanguagePacks(storage: StorageLike | null = defaultStorage()): LanguagePack[] {
  // The default-storage path is read on every translation lookup (ICU
  // post-processor), so it caches; explicit storage (tests) bypasses.
  if (storage !== null && storage === defaultStorage() && cachedPacks) return cachedPacks;
  try {
    const parsed = JSON.parse(storage?.getItem(LANGUAGE_PACK_REGISTRY_KEY) ?? '[]') as unknown;
    const packs = Array.isArray(parsed) ? parsed.filter(isPack) : [];
    if (storage !== null && storage === defaultStorage()) cachedPacks = packs;
    return packs;
  } catch (error) {
    ignoreCaughtError(
      'load language packs',
      error,
      'a corrupt registry reads as no installed packs',
    );
    return [];
  }
}

export function saveLanguagePacks(
  packs: LanguagePack[],
  storage: StorageLike | null = defaultStorage(),
): void {
  if (storage !== null && storage === defaultStorage()) cachedPacks = packs;
  try {
    storage?.setItem(LANGUAGE_PACK_REGISTRY_KEY, JSON.stringify(packs));
  } catch {
    // Storage full/blocked: packs stay installed for the session only.
  }
}

/** Install (or replace same publisher.name) and persist; returns the registry. */
export function installLanguagePack(
  pack: LanguagePack,
  storage: StorageLike | null = defaultStorage(),
): LanguagePack[] {
  const id = `${pack.manifest.publisher}.${pack.manifest.name}`;
  const rest = loadLanguagePacks(storage).filter(
    (entry) => `${entry.manifest.publisher}.${entry.manifest.name}` !== id,
  );
  const next = [...rest, pack];
  saveLanguagePacks(next, storage);
  return next;
}

/** Remove a pack by `publisher.name`; returns the registry. */
export function removeLanguagePack(
  id: string,
  storage: StorageLike | null = defaultStorage(),
): LanguagePack[] {
  const next = loadLanguagePacks(storage).filter(
    (entry) => `${entry.manifest.publisher}.${entry.manifest.name}` !== id,
  );
  saveLanguagePacks(next, storage);
  return next;
}

/** Enable/disable a pack by `publisher.name` without removing it. */
export function setLanguagePackEnabled(
  id: string,
  enabled: boolean,
  storage: StorageLike | null = defaultStorage(),
): LanguagePack[] {
  const next = loadLanguagePacks(storage).map((entry) =>
    `${entry.manifest.publisher}.${entry.manifest.name}` === id ? { ...entry, enabled } : entry,
  );
  saveLanguagePacks(next, storage);
  return next;
}

/** Languages offered by enabled installed packs, for the language menu. */
export function installedPackLanguages(packs: LanguagePack[]): { code: string; label: string }[] {
  const byCode = new Map<string, string>();
  for (const pack of packs) {
    if (!pack.enabled) continue;
    for (const localization of pack.manifest.contributes.localizations) {
      byCode.set(localization.languageId, localization.localizedLanguageName);
    }
  }
  return [...byCode.entries()].map(([code, label]) => ({ code, label }));
}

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
