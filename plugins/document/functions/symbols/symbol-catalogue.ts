import { SUBSET_CHARS, SYMBOL_NAMES, SYMBOL_SUBSETS, type SymbolEntry } from './symbol-model';

let catalogueCache: SymbolEntry[] | null = null;

export function symbolCatalogue(): SymbolEntry[] {
  if (catalogueCache) return catalogueCache;
  const entries: SymbolEntry[] = [];
  for (const subset of SYMBOL_SUBSETS) {
    const seen = new Set<string>();
    for (const char of SUBSET_CHARS[subset.id] ?? []) {
      if (seen.has(char)) continue;
      seen.add(char);
      const codepoint = char.codePointAt(0) ?? 0;
      const code = `U+${codepoint.toString(16).toUpperCase().padStart(4, '0')}`;
      entries.push({
        char,
        codepoint,
        code,
        name: SYMBOL_NAMES[char] ?? `${subset.label} ${code}`,
        subset: subset.id,
      });
    }
  }
  catalogueCache = entries;
  return entries;
}
