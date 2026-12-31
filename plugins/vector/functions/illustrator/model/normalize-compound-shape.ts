import type { CompoundShapeOp, CompoundShapeSpec } from './model-entities';
import type { Vec } from './model-types';

/** Junk-repair a stored compound-shape spec; undefined when absent. */
export function normalizeCompoundShape(input: unknown): CompoundShapeSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const ops: CompoundShapeOp[] = ['unite', 'minusFront', 'minusBack', 'intersect', 'exclude'];
  const op = ops.includes(raw.op as CompoundShapeOp) ? (raw.op as CompoundShapeOp) : 'unite';
  const rings: Vec[][] = (Array.isArray(raw.rings) ? raw.rings : [])
    .slice(0, 4096)
    .flatMap((ring) => {
      const points = (Array.isArray(ring) ? ring : []).slice(0, 20000).flatMap((p) => {
        const v = p as { x?: unknown; y?: unknown } | null;
        return v && Number.isFinite(v.x) && Number.isFinite(v.y)
          ? [{ x: v.x as number, y: v.y as number }]
          : [];
      });
      return points.length >= 3 ? [points] : [];
    });
  return { op, rings };
}
