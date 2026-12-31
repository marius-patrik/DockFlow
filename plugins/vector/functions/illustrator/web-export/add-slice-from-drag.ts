import type { SliceDef, VectorDocument } from '../model';
import { sliceFromDrag } from './slice-from-drag';
import type { SliceDragOptions } from './web-export-types';

/** Apply a Slice-tool drag to the document (no-op on a click). */
export function addSliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): { document: VectorDocument; slice: SliceDef | null } {
  const slice = sliceFromDrag(doc, start, end, options);
  if (!slice) return { document: doc, slice: null };
  return { document: { ...doc, slices: [...doc.slices, slice] }, slice };
}
