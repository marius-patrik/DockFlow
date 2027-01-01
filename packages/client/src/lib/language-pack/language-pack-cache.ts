import type { LanguagePack } from './language-pack-types';

/**
 * In-memory registry cache for the default-storage path, which is read
 * on every translation lookup (ICU post-processor). Explicit storage
 * (tests) bypasses it; saveLanguagePacks keeps it current.
 */
export const languagePackCache: { packs: LanguagePack[] | null } = { packs: null };

/** Drop the in-memory registry cache (after external storage writes). */
export function invalidateLanguagePackCache(): void {
  languagePackCache.packs = null;
}
