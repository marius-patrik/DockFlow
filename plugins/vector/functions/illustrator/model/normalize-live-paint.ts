import type {
  LivePaintEdge,
  LivePaintFace,
  LivePaintGapSize,
  LivePaintSpec,
} from './model-entities';
import type { Paint, Vec } from './model-types';

/** Junk-repair a stored Live Paint spec; undefined when absent/invalid. */
export function normalizeLivePaint(input: unknown): LivePaintSpec | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const gapSize: LivePaintGapSize =
    raw.gapSize === 'small' || raw.gapSize === 'medium' || raw.gapSize === 'large'
      ? raw.gapSize
      : 'custom';
  const gap = Math.min(500, Math.max(0, Number(raw.gap) || 0));
  const vec = (v: unknown): Vec | null => {
    const p = v as { x?: unknown | undefined; y?: unknown } | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y)
      ? { x: p.x as number, y: p.y as number }
      : null;
  };
  const faces: LivePaintFace[] = (Array.isArray(raw.faces) ? raw.faces : [])
    .slice(0, 4096)
    .flatMap((f, i) => {
      const face = f as Record<string, unknown>;
      const rings = (Array.isArray(face.rings) ? face.rings : [])
        .map((ring) =>
          (Array.isArray(ring) ? ring : []).flatMap((p) => {
            const v = vec(p);
            return v ? [v] : [];
          }),
        )
        .filter((ring) => ring.length >= 3);
      if (!rings.length) return [];
      return [
        {
          id: typeof face.id === 'string' ? face.id : `face-${i + 1}`,
          rings,
          fill: (face.fill as Paint | null) ?? null,
        },
      ];
    });
  const edges: LivePaintEdge[] = (Array.isArray(raw.edges) ? raw.edges : [])
    .slice(0, 8192)
    .flatMap((e, i) => {
      const edge = e as Record<string, unknown>;
      const points = (Array.isArray(edge.points) ? edge.points : []).flatMap((p) => {
        const v = vec(p);
        return v ? [v] : [];
      });
      if (points.length < 2) return [];
      return [
        {
          id: typeof edge.id === 'string' ? edge.id : `edge-${i + 1}`,
          points,
          stroke: (edge.stroke as Paint | null) ?? null,
          weight: Math.min(500, Math.max(0.1, Number(edge.weight) || 1.5)),
        },
      ];
    });
  return { gapSize, gap, faces, edges };
}
