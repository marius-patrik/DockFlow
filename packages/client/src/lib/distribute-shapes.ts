import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Distribute shapes with equal gaps; the outermost shapes stay put. */
export function distributeShapes(
  shapes: SlideShape[],
  ids: string[],
  axis: 'horizontal' | 'vertical',
): SlideShape[] {
  const targets = shapes
    .filter((s) => ids.includes(s.id))
    .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  if (targets.length < 3) return shapes;
  const start = axis === 'horizontal' ? (targets[0]?.x ?? 0) : (targets[0]?.y ?? 0);
  const last = targets[targets.length - 1]!;
  const end = axis === 'horizontal' ? last.x + last.w : last.y + last.h;
  const totalSize = targets.reduce((sum, s) => sum + (axis === 'horizontal' ? s.w : s.h), 0);
  const gap = (end - start - totalSize) / (targets.length - 1);
  const positions = new Map<string, number>();
  let cursor = start;
  for (const shape of targets) {
    positions.set(shape.id, cursor);
    cursor += (axis === 'horizontal' ? shape.w : shape.h) + gap;
  }
  return shapes.map((shape) => {
    const pos = positions.get(shape.id);
    if (pos === undefined) return shape;
    return axis === 'horizontal' ? { ...shape, x: pos } : { ...shape, y: pos };
  });
}
