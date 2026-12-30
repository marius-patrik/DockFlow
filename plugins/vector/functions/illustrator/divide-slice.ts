import { newId, type SliceDef, type VectorDocument } from './model';

/** Divide Slice: split into a rows×columns grid of equal slices. */
export function divideSlice(
  doc: VectorDocument,
  sliceId: string,
  rows: number,
  columns: number,
): VectorDocument {
  const target = doc.slices.find((s) => s.id === sliceId);
  if (!target) return doc;
  const r = Math.max(1, Math.min(64, Math.floor(rows)));
  const c = Math.max(1, Math.min(64, Math.floor(columns)));
  const pieces: SliceDef[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) {
      pieces.push({
        ...target,
        id: newId('slice'),
        name: `${target.name} ${row + 1}-${col + 1}`,
        x: target.x + (target.width / c) * col,
        y: target.y + (target.height / r) * row,
        width: target.width / c,
        height: target.height / r,
      });
    }
  }
  return { ...doc, slices: doc.slices.flatMap((s) => (s.id === sliceId ? pieces : [s])) };
}
