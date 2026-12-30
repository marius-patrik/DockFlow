import type { ObjectRect } from './arrange';

/** Distribute rects with equal gaps along an axis (ends stay fixed). */
export function distributeRects(
  rects: ObjectRect[],
  axis: 'horizontal' | 'vertical',
): Map<number, { xCm: number; yCm: number }> {
  const out = new Map<number, { xCm: number; yCm: number }>();
  if (rects.length < 3) {
    for (const rect of rects) out.set(rect.index, { xCm: rect.xCm, yCm: rect.yCm });
    return out;
  }
  const sorted = [...rects].sort((a, b) => (axis === 'horizontal' ? a.xCm - b.xCm : a.yCm - b.yCm));
  const start = axis === 'horizontal' ? sorted[0]!.xCm : sorted[0]!.yCm;
  const last = sorted[sorted.length - 1]!;
  const end = axis === 'horizontal' ? last.xCm + last.widthCm : last.yCm + last.heightCm;
  const totalSize = sorted.reduce(
    (sum, rect) => sum + (axis === 'horizontal' ? rect.widthCm : rect.heightCm),
    0,
  );
  const gap = (end - start - totalSize) / (sorted.length - 1);
  let cursor = start;
  for (const rect of sorted) {
    const position = Math.round(cursor * 1000) / 1000;
    out.set(rect.index, {
      xCm: axis === 'horizontal' ? position : rect.xCm,
      yCm: axis === 'vertical' ? position : rect.yCm,
    });
    cursor += (axis === 'horizontal' ? rect.widthCm : rect.heightCm) + gap;
  }
  return out;
}
