import type { ColourBookEntry } from '../ase-swatch-library';
import { newId, type Swatch, type VectorDocument } from '../model';
import { defineColor } from './define-color';

/** Import parsed colour-book entries (ASE/ACB/ACO): exact
 * spot/process definitions preserved, no licensed data bundled,
 * deduped by name+resolved colour like the JSON library import. */
export function importColourBookEntries(
  doc: VectorDocument,
  entries: ColourBookEntry[],
  name = 'Imported colour book',
): VectorDocument {
  const existing = new Set(doc.swatches.map((s) => `${s.name}|${s.color.toLowerCase()}`));
  const added: Swatch[] = [];
  for (const entry of entries) {
    const color = defineColor(entry.colorMode, entry.values);
    if (existing.has(`${entry.name}|${color.toLowerCase()}`)) continue;
    existing.add(`${entry.name}|${color.toLowerCase()}`);
    added.push({
      id: newId('swatch'),
      name: entry.name,
      color,
      kind: entry.kind,
      global: entry.global,
      library: name,
      group: entry.group ?? name,
      colorMode: entry.colorMode,
      values: entry.values,
    });
  }
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
/** Import a user-supplied .ase licensed colour book. */
