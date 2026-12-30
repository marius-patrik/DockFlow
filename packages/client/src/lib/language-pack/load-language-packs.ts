import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { LANGUAGE_PACK_REGISTRY_KEY, type StorageLike } from './language-pack-registry';
import { defaultStorage } from './language-pack-registry-default-storage';
import type { LanguagePack } from './language-pack-types';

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
