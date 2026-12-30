import { collectNodes } from './collect-nodes';
import type { DocumentFont } from './lifecycle';
import type { VectorDocument } from './model';

export function documentFonts(doc: VectorDocument, availableFamilies: string[]): DocumentFont[] {
  const available = new Set(availableFamilies.map((f) => f.toLowerCase()));
  const byFamily = new Map<string, DocumentFont>();
  for (const node of collectNodes(doc)) {
    if (node.kind !== 'text') continue;
    const family = node.character?.fontFamily ?? 'Noto Sans';
    const entry = byFamily.get(family) ?? {
      family,
      styles: [],
      uses: 0,
      missing: available.size > 0 && !available.has(family.toLowerCase()),
    };
    entry.uses += 1;
    byFamily.set(family, entry);
  }
  for (const style of doc.characterStyles) {
    const family = style.attrs.fontFamily;
    if (!family) continue;
    const entry = byFamily.get(family) ?? {
      family,
      styles: [],
      uses: 0,
      missing: available.size > 0 && !available.has(family.toLowerCase()),
    };
    if (!entry.styles.includes(style.name)) entry.styles.push(style.name);
    byFamily.set(family, entry);
  }
  return [...byFamily.values()].sort((a, b) => a.family.localeCompare(b.family));
}
