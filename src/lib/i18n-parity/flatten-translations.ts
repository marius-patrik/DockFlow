export type TranslationTree = {
  [key: string]: string | TranslationTree;
};

/** Nested i18next resource → flat dotted-key map (`music.queue`). */
export function flattenTranslations(
  tree: TranslationTree,
  prefix = '',
  out: Record<string, string> = {},
): Record<string, string> {
  for (const [key, value] of Object.entries(tree)) {
    const dotted = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[dotted] = value;
    else flattenTranslations(value, dotted, out);
  }
  return out;
}
