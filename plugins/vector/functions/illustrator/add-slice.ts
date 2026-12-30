import type { SliceDef, VectorDocument } from './model';

export function addSlice(doc: VectorDocument, slice: SliceDef): VectorDocument {
  return { ...doc, slices: [...doc.slices, slice] };
}
