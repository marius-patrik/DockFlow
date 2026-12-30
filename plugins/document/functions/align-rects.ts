import type { AlignMode, AlignTarget, ObjectRect } from './arrange';

/**
 * Align rects: target box is the selection bounds, or the page/margin
 * box supplied by the caller. Returns new x/y per rect index.
 */
export function alignRects(
  rects: ObjectRect[],
  mode: AlignMode,
  target: AlignTarget,
  pageBox?: { widthCm: number; heightCm: number; marginCm: number },
): Map<number, { xCm: number; yCm: number }> {
  const out = new Map<number, { xCm: number; yCm: number }>();
  if (rects.length === 0) return out;
  const bounds =
    target === 'selected' || !pageBox
      ? {
          left: Math.min(...rects.map((r) => r.xCm)),
          right: Math.max(...rects.map((r) => r.xCm + r.widthCm)),
          top: Math.min(...rects.map((r) => r.yCm)),
          bottom: Math.max(...rects.map((r) => r.yCm + r.heightCm)),
        }
      : target === 'page'
        ? { left: 0, right: pageBox.widthCm, top: 0, bottom: pageBox.heightCm }
        : {
            left: pageBox.marginCm,
            right: pageBox.widthCm - pageBox.marginCm,
            top: pageBox.marginCm,
            bottom: pageBox.heightCm - pageBox.marginCm,
          };
  for (const rect of rects) {
    let { xCm, yCm } = rect;
    if (mode === 'left') xCm = bounds.left;
    if (mode === 'centre') xCm = (bounds.left + bounds.right - rect.widthCm) / 2;
    if (mode === 'right') xCm = bounds.right - rect.widthCm;
    if (mode === 'top') yCm = bounds.top;
    if (mode === 'middle') yCm = (bounds.top + bounds.bottom - rect.heightCm) / 2;
    if (mode === 'bottom') yCm = bounds.bottom - rect.heightCm;
    out.set(rect.index, { xCm: Math.round(xCm * 1000) / 1000, yCm: Math.round(yCm * 1000) / 1000 });
  }
  return out;
}
