import type { EffectBounds } from './effects';
import { envelopeMeshGrid } from './envelope-mesh-grid';
import { type EnvelopeSpec, flattenSubpath, type Vec } from './model';
import { subpathsBounds } from './subpaths-bounds';
import { warpPoint } from './warp-effect';

function meshPoint(spec: EnvelopeSpec, u: number, v: number): Vec {
  const grid = envelopeMeshGrid(spec);
  const colFloat = Math.min(Math.max(u, 0), 1) * spec.columns;
  const rowFloat = Math.min(Math.max(v, 0), 1) * spec.rows;
  const col = Math.min(Math.floor(colFloat), spec.columns - 1);
  const row = Math.min(Math.floor(rowFloat), spec.rows - 1);
  const tu = Math.min(colFloat - col, 1);
  const tv = Math.min(rowFloat - row, 1);
  const at = (r: number, c: number) => grid[r * (spec.columns + 1) + c] ?? { x: 0, y: 0 };
  const lerp = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  return lerp(
    lerp(at(row, col), at(row, col + 1), tu),
    lerp(at(row + 1, col), at(row + 1, col + 1), tu),
    tv,
  );
}

function topObjectPoint(spec: EnvelopeSpec, bounds: EffectBounds, u: number, v: number): Vec {
  const top = spec.topSubpaths ?? [];
  const topBounds = subpathsBounds(top);
  const y = topBounds.y + v * topBounds.height;
  // Scan just inside the shape so edge rows still find crossings.
  const scanY = topBounds.y + Math.min(Math.max(v, 0.001), 0.999) * topBounds.height;
  const crossings: number[] = [];
  for (const sp of top) {
    const poly = flattenSubpath(sp, 16);
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a === undefined || b === undefined) continue;
      if (a.y > scanY !== b.y > scanY)
        crossings.push(((b.x - a.x) * (scanY - a.y)) / (b.y - a.y) + a.x);
    }
  }
  crossings.sort((a, b) => a - b);
  if (crossings.length >= 2) {
    const left = crossings[0] ?? bounds.x;
    const right = crossings[crossings.length - 1] ?? bounds.x + bounds.width;
    return { x: left + u * (right - left), y };
  }
  return { x: bounds.x + u * bounds.width, y };
}

/** Map one contents point through the envelope. */
export function envelopeMapPoint(spec: EnvelopeSpec, bounds: EffectBounds, point: Vec): Vec {
  const u = (point.x - bounds.x) / bounds.width;
  const v = (point.y - bounds.y) / bounds.height;
  if (spec.mode === 'top-object') return topObjectPoint(spec, bounds, u, v);
  const mapped =
    spec.mode === 'mesh'
      ? meshPoint(spec, u, v)
      : warpPoint(u, v, spec.style, spec.bend, spec.horizontal, spec.vertical);
  return {
    x: bounds.x + mapped.x * bounds.width,
    y: bounds.y + mapped.y * bounds.height,
  };
}
