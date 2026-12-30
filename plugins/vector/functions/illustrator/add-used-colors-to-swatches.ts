import { newId, type VectorDocument } from './model';
import { usedColors } from './used-colors';

export function addUsedColorsToSwatches(doc: VectorDocument): VectorDocument {
  const existing = new Set(doc.swatches.map((s) => s.color.toLowerCase()));
  const added = usedColors(doc)
    .filter((color) => !existing.has(color))
    .map((color) => ({
      id: newId('swatch'),
      name: color.toUpperCase(),
      color,
      kind: 'process' as const,
      global: false,
    }));
  return { ...doc, swatches: [...doc.swatches, ...added] };
}
