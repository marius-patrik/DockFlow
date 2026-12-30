import type { StorageLike } from './language-pack-registry';
import { defaultStorage } from './language-pack-registry-default-storage';
import type { LanguagePack } from './language-pack-types';
import { loadLanguagePacks } from './load-language-packs';
import { saveLanguagePacks } from './save-language-packs';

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
