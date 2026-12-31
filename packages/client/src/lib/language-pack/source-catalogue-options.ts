import { flattenTranslations, type TranslationTree } from '@/lib/i18n-parity/flatten-translations';
import type { ImportLanguagePackOptions } from './import-language-pack';

/**
 * Import options derived from the English source catalogue: coverage
 * keys, placeholder inventory, and the source-text map `bundle.l10n`
 * harvesting matches against (plan §5/§6.2). Every install path —
 * language menu and background auto-update alike — validates against
 * the same catalogue, so a pack cannot slip placeholder mismatches
 * through the path that forgot to pass it.
 */
export async function sourceCatalogueOptions(): Promise<
  Pick<ImportLanguagePackOptions, 'catalogueKeys' | 'catalogueMessages' | 'sourceCatalogue'>
> {
  const catalogueMessages = flattenTranslations(
    (await import('@/i18n/en')).default as TranslationTree,
  );
  return {
    catalogueKeys: Object.keys(catalogueMessages),
    catalogueMessages,
    sourceCatalogue: Object.fromEntries(
      Object.entries(catalogueMessages).map(([key, text]) => [text, key]),
    ),
  };
}
