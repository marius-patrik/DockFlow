import { languagePackCache } from './language-pack-cache';
import { LANGUAGE_PACK_REGISTRY_KEY, type StorageLike } from './language-pack-registry';
import { defaultStorage } from './language-pack-registry-default-storage';
import type { LanguagePack } from './language-pack-types';

export function saveLanguagePacks(
  packs: LanguagePack[],
  storage: StorageLike | null = defaultStorage(),
): void {
  if (storage !== null && storage === defaultStorage()) languagePackCache.packs = packs;
  try {
    storage?.setItem(LANGUAGE_PACK_REGISTRY_KEY, JSON.stringify(packs));
  } catch {
    // Storage full/blocked: packs stay installed for the session only.
  }
}
