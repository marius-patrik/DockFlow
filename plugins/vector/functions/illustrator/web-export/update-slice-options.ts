import type { SliceDef, VectorDocument } from '../model';

/** Slice Options editing: name/URL/target/alt/background/type + geometry. */
export function updateSliceOptions(
  doc: VectorDocument,
  sliceId: string,
  patch: Partial<Omit<SliceDef, 'id'>>,
): VectorDocument {
  return {
    ...doc,
    slices: doc.slices.map((slice) => {
      if (slice.id !== sliceId) return slice;
      const next = { ...slice, ...patch, id: slice.id };
      next.width = Math.max(1, Math.round(next.width));
      next.height = Math.max(1, Math.round(next.height));
      next.x = Math.round(next.x);
      next.y = Math.round(next.y);
      if (!next.name.trim()) next.name = slice.name;
      return next;
    }),
  };
}
