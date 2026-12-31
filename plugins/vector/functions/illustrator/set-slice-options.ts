import type { SliceDef, VectorDocument } from './model';

/** Slice Options dialog fields (name, URL, target, alt, background, type). */
export function setSliceOptions(
  doc: VectorDocument,
  sliceId: string,
  patch: Partial<Omit<SliceDef, 'id'>>,
): VectorDocument {
  return {
    ...doc,
    slices: doc.slices.map((slice) =>
      slice.id === sliceId
        ? {
            ...slice,
            ...patch,
            width: Math.max(1, patch.width ?? slice.width),
            height: Math.max(1, patch.height ?? slice.height),
          }
        : slice,
    ),
  };
}
