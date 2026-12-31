import { newId, type VectorDocument } from '../model';
import { SWATCH_LIBRARIES } from './colour-system-types';

export function openSwatchLibrary(doc: VectorDocument, libraryId: string): VectorDocument {
  const library = SWATCH_LIBRARIES.find((l) => l.id === libraryId);
  if (!library) return doc;
  const existing = new Set(doc.swatches.map((s) => `${s.name}|${s.color.toLowerCase()}`));
  const added = library.swatches
    .filter((s) => !existing.has(`${s.name}|${s.color.toLowerCase()}`))
    .map((s) => ({
      id: newId('swatch'),
      name: s.name,
      color: s.color,
      kind: s.kind ?? ('process' as const),
      global: s.kind === 'spot',
      library: library.name,
      group: library.name,
    }));
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
