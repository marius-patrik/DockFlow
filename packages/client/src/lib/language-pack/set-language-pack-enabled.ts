import type { StorageLike } from './language-pack-registry';
import { defaultStorage } from './language-pack-registry-default-storage';
import type { LanguagePack } from './language-pack-types';
import { loadLanguagePacks } from './load-language-packs';
import { saveLanguagePacks } from './save-language-packs';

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
