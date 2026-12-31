/** Screen clipping: drag rect (fractions) → pixel crop of the frame. */
export function clipRect(
  frame: { w: number; h: number },
  drag: { x0: number; y0: number; x1: number; y1: number },
): { x: number; y: number; w: number; h: number } {
  const x = Math.max(0, Math.min(drag.x0, drag.x1)) * frame.w;
  const y = Math.max(0, Math.min(drag.y0, drag.y1)) * frame.h;
  const w = Math.abs(drag.x1 - drag.x0) * frame.w;
  const h = Math.abs(drag.y1 - drag.y0) * frame.h;
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.max(1, Math.round(Math.min(w, frame.w - x))),
    h: Math.max(1, Math.round(Math.min(h, frame.h - y))),
  };
}
