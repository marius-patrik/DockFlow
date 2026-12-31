import type { StorageLike } from './language-pack-registry';
import { defaultStorage } from './language-pack-registry-default-storage';
import type { LanguagePack } from './language-pack-types';
import { loadLanguagePacks } from './load-language-packs';
import { saveLanguagePacks } from './save-language-packs';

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
