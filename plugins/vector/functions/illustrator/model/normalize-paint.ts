import { clamp01 } from './clamp01';
import { finiteOr } from './finite-or';
import type { VectorNode } from './model-entities';
import type {
  FreeformPoint,
  GradientPaint,
  GradientStop,
  MeshPoint,
  Paint,
  PatternMotif,
  PatternTileType,
} from './model-types';

/** Junk-tolerant paint normalisation (gradient depth fields, §8). */
export function normalizePaint(input: unknown): Paint {
  const raw = (input ?? {}) as Record<string, unknown>;
  if (raw.type === 'none') return { type: 'none' };
  if (raw.type === 'pattern') {
    const motifs = ['stripes', 'dots', 'checker', 'crosshatch', 'grid'];
    const tileTypes = ['grid', 'brick-row', 'brick-column', 'hex-column', 'hex-row'];
    const ed = (raw.editing ?? null) as Record<string, unknown> | null;
    return {
      type: 'pattern',
      motif: (motifs.includes(raw.motif as string) ? raw.motif : 'dots') as PatternMotif,
      foreground: typeof raw.foreground === 'string' ? raw.foreground : '#000000',
      background: typeof raw.background === 'string' ? raw.background : null,
      scale: Math.min(2000, Math.max(2, finiteOr(raw.scale, 24))),
      rotation: finiteOr(raw.rotation, 0),
      offsetX: finiteOr(raw.offsetX, 0),
      offsetY: finiteOr(raw.offsetY, 0),
      tileType: tileTypes.includes(raw.tileType as string)
        ? (raw.tileType as PatternTileType)
        : undefined,
      tileWidth:
        typeof raw.tileWidth === 'number' ? Math.min(2000, Math.max(2, raw.tileWidth)) : undefined,
      tileHeight:
        typeof raw.tileHeight === 'number'
          ? Math.min(2000, Math.max(2, raw.tileHeight))
          : undefined,
      overlapFront: typeof raw.overlapFront === 'boolean' ? raw.overlapFront : undefined,
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      artwork: Array.isArray(raw.artwork) ? (raw.artwork as VectorNode[]).slice(0, 256) : undefined,
      scaleX: typeof raw.scaleX === 'number' ? Math.min(20, Math.max(0.05, raw.scaleX)) : undefined,
      scaleY: typeof raw.scaleY === 'number' ? Math.min(20, Math.max(0.05, raw.scaleY)) : undefined,
      editing: ed
        ? {
            dimCopies: ed.dimCopies !== false,
            showTileEdge: ed.showTileEdge !== false,
            copies: Math.min(9, Math.max(1, Math.round(finiteOr(ed.copies, 5)))),
            fade: clamp01(ed.fade, 0.5),
          }
        : undefined,
    };
  }
  if (raw.type !== 'gradient') {
    return {
      type: 'solid',
      color: typeof raw.color === 'string' ? raw.color : '#000000',
      swatchId: typeof raw.swatchId === 'string' ? raw.swatchId : undefined,
      tint: typeof raw.tint === 'number' ? Math.min(100, Math.max(0, raw.tint)) : undefined,
    };
  }
  const point = (p: unknown, index: number): FreeformPoint | null => {
    const r = (p ?? {}) as Record<string, unknown>;
    if (typeof r.color !== 'string') return null;
    return {
      id: typeof r.id === 'string' && r.id ? r.id : `ff-${index + 1}`,
      x: clamp01(r.x, 0.5),
      y: clamp01(r.y, 0.5),
      color: r.color,
      opacity: clamp01(r.opacity, 1),
      swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
    };
  };
  const stopsRaw = Array.isArray(raw.stops) ? raw.stops : [];
  const stops: GradientStop[] = stopsRaw
    .map((stop, index) => {
      const r = (stop ?? {}) as Record<string, unknown>;
      if (typeof r.color !== 'string') return null;
      return {
        offset: clamp01(r.offset, index === 0 ? 0 : 1),
        color: r.color,
        opacity: clamp01(r.opacity, 1),
        swatchId: typeof r.swatchId === 'string' ? r.swatchId : undefined,
        midpoint:
          typeof r.midpoint === 'number' ? Math.min(0.99, Math.max(0.01, r.midpoint)) : undefined,
        tint: typeof r.tint === 'number' ? Math.min(100, Math.max(0, r.tint)) : undefined,
      } as GradientStop;
    })
    .filter((s): s is GradientStop => s !== null)
    .sort((a, b) => a.offset - b.offset)
    .slice(0, 64);
  while (stops.length < 2)
    stops.push({ offset: stops.length, color: stops.length ? '#ffffff' : '#000000', opacity: 1 });
  const vec = (raw.vector ?? null) as Record<string, unknown> | null;
  const focal = (raw.focal ?? null) as Record<string, unknown> | null;
  const ff = (raw.freeform ?? null) as Record<string, unknown> | null;
  const meshRaw = (raw.mesh ?? null) as Record<string, unknown> | null;
  const rows = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.rows, 2))));
  const cols = Math.min(32, Math.max(1, Math.round(finiteOr(meshRaw?.cols, 2))));
  const meshPoints: MeshPoint[] = [];
  if (meshRaw && Array.isArray(meshRaw.points)) {
    for (const [index, entry] of meshRaw.points.slice(0, rows * cols).entries()) {
      const base = point(entry, index);
      if (!base) continue;
      const r = entry as Record<string, unknown>;
      const handle = (h: unknown) => {
        const hr = (h ?? null) as Record<string, unknown> | null;
        return hr && typeof hr.x === 'number' && typeof hr.y === 'number'
          ? { x: hr.x, y: hr.y }
          : undefined;
      };
      meshPoints.push({ ...base, handleIn: handle(r.handleIn), handleOut: handle(r.handleOut) });
    }
  }
  return {
    type: 'gradient',
    gradientType: ['linear', 'radial', 'freeform', 'mesh'].includes(raw.gradientType as string)
      ? (raw.gradientType as GradientPaint['gradientType'])
      : 'linear',
    angle: finiteOr(raw.angle, 0),
    aspectRatio: Math.min(10, Math.max(0.05, finiteOr(raw.aspectRatio, 1))),
    stops,
    vector: vec
      ? {
          x1: finiteOr(vec.x1, 0),
          y1: finiteOr(vec.y1, 0.5),
          x2: finiteOr(vec.x2, 1),
          y2: finiteOr(vec.y2, 0.5),
        }
      : undefined,
    focal: focal ? { x: clamp01(focal.x, 0.5), y: clamp01(focal.y, 0.5) } : undefined,
    dither: raw.dither === true ? true : undefined,
    strokeMode: ['within', 'along', 'across'].includes(raw.strokeMode as string)
      ? (raw.strokeMode as GradientPaint['strokeMode'])
      : undefined,
    freeform: ff
      ? {
          mode: ff.mode === 'lines' ? 'lines' : 'points',
          spread: Math.min(100, Math.max(1, finiteOr(ff.spread, 50))),
          points: (Array.isArray(ff.points) ? ff.points : [])
            .map(point)
            .filter((p): p is FreeformPoint => p !== null)
            .slice(0, 128),
          lines: (Array.isArray(ff.lines) ? ff.lines : [])
            .map((line, li) => {
              const r = (line ?? {}) as Record<string, unknown>;
              return {
                id: typeof r.id === 'string' && r.id ? r.id : `ff-line-${li + 1}`,
                stops: (Array.isArray(r.stops) ? r.stops : [])
                  .map(point)
                  .filter((p): p is FreeformPoint => p !== null)
                  .slice(0, 64),
              };
            })
            .filter((line) => line.stops.length >= 2)
            .slice(0, 32),
        }
      : undefined,
    mesh: meshRaw ? { rows, cols, points: meshPoints } : undefined,
  };
}
