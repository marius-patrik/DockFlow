import { newId, type VectorDocument } from '../model';

export function duplicateSwatch(doc: VectorDocument, swatchId: string): VectorDocument {
  const source = doc.swatches.find((s) => s.id === swatchId);
  if (!source) return doc;
  const copy = { ...structuredClone(source), id: newId('swatch'), name: `${source.name} copy` };
  const index = doc.swatches.findIndex((s) => s.id === swatchId);
  const swatches = [...doc.swatches];
  swatches.splice(index + 1, 0, copy);
  return { ...doc, swatches };
}
