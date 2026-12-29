import type { TranslationTree } from './flatten-translations';

/**
 * Fill-missing deep merge for translation sections recovered from
 * union-merge fusion (see packages/client/src/i18n/*): the main tree is the newer
 * landing and wins every duplicate path; recovered partial trees only
 * supply paths the main tree lost. Mutates and returns `main`.
 * union-merge fusion (packages/client/src/i18n/*): the main tree wins every duplicate
 * path; recovered partial trees only supply paths the main tree lost.
 * Mutates and returns `main`. Duplicate top-level sections in one object
 * literal would silently override whole sections, hence the merge.
 */
export function mergeRecoveredTranslations(
  main: TranslationTree,
  recovered: TranslationTree[],
): TranslationTree {
  for (const part of recovered) mergeInto(main, part);
  return main;
}

function mergeInto(main: TranslationTree, part: TranslationTree): void {
  for (const [key, value] of Object.entries(part)) {
    const existing = main[key];
    if (typeof value === 'object' && typeof existing === 'object') {
      mergeInto(existing, value);
    } else if (existing === undefined) {
      main[key] = value;
    }
  }
}
