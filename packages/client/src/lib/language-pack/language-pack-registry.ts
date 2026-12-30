/**
 * Installed language-pack registry (PLAN row 77, plan §4.1/§4.3):
 * packs persist per device in localStorage (settings carry the language
 * choice per account), layer per key over the built-in locales, and
 * apply live — vscode `{name}` placeholders convert to i18next
 * `{{name}}` on load, ICU packs register their raw patterns for
 * formatPackMessage. Junk-tolerant load: a corrupt registry reads as
 * empty rather than breaking the shell. Form follows function.
 */

import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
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
export function loadLanguagePacks(storage: StorageLike | null = defaultStorage()): LanguagePack[] {
  try {
    const parsed = JSON.parse(storage?.getItem(LANGUAGE_PACK_REGISTRY_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter(isPack) : [];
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
