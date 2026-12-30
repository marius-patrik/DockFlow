import type { SurfaceOperator } from './evaluate-surface';
import { point } from './evaluate-surface-point-helper';
import type { BlenderSurface, BlenderSurfacePoint } from './scene-types';

function grid(surface: BlenderSurface): BlenderSurfacePoint[][] {
  const rows: BlenderSurfacePoint[][] = [];
  for (let v = 0; v < surface.pointsV; v++) {
    rows.push(surface.points.slice(v * surface.pointsU, (v + 1) * surface.pointsU));
  }
  return rows;
}

function fromGrid(surface: BlenderSurface, rows: BlenderSurfacePoint[][]): BlenderSurface {
  return {
    ...surface,
    points: rows.flat(),
    pointsU: rows[0]?.length ?? 0,
    pointsV: rows.length,
  };
}

const midpoint = (a: BlenderSurfacePoint, b: BlenderSurfacePoint): BlenderSurfacePoint =>
  point(
    [(a.co[0] + b.co[0]) / 2, (a.co[1] + b.co[1]) / 2, (a.co[2] + b.co[2]) / 2],
    (a.weight + b.weight) / 2,
  );

/** Surface edit operators (Blender §5): move/weight a control point,
 * switch direction (reverse U/V rows, or transpose for both), toggle
 * cyclic, extrude the last row/column outward along its edge
 * direction, subdivide by inserting interpolated rows/columns, and
 * delete a row/column. Guards keep the net at least 2x2. */
export function applySurfaceOperator(
  surface: BlenderSurface,
  operator: SurfaceOperator,
): BlenderSurface {
  const rows = grid(surface);
  switch (operator.type) {
    case 'movePoint':
    case 'setWeight': {
      const target = surface.points[operator.pointIndex];
      if (!target) throw new Error(`Control point ${operator.pointIndex} does not exist`);
      const points = surface.points.map((cp, i) =>
        i === operator.pointIndex
          ? operator.type === 'movePoint'
            ? { ...cp, co: operator.co }
            : { ...cp, weight: Math.max(0.001, operator.weight) }
          : cp,
      );
      return { ...surface, points };
    }
    case 'switchDirection': {
      if (operator.axis === 'u')
        return fromGrid(
          surface,
          rows.map((row) => [...row].reverse()),
        );
      if (operator.axis === 'v') return fromGrid(surface, [...rows].reverse());
      // Both: transpose the net and swap the direction settings.
      const transposed = (rows[0] as BlenderSurfacePoint[]).map((_, u) =>
        rows.map((row) => row[u] as BlenderSurfacePoint),
      );
      return {
        ...fromGrid(surface, transposed),
        orderU: surface.orderV,
        orderV: surface.orderU,
        cyclicU: surface.cyclicV,
        cyclicV: surface.cyclicU,
        endpointU: surface.endpointV,
        endpointV: surface.endpointU,
        resolutionU: surface.resolutionV,
        resolutionV: surface.resolutionU,
      };
    }
    case 'toggleCyclic':
      return operator.axis === 'u'
        ? { ...surface, cyclicU: !surface.cyclicU }
        : { ...surface, cyclicV: !surface.cyclicV };
    case 'extrude': {
      if (operator.axis === 'v') {
        const last = rows[rows.length - 1] as BlenderSurfacePoint[];
        const prev = rows[rows.length - 2] as BlenderSurfacePoint[];
        const next = last.map((cp, u) => {
          const before = prev[u] as BlenderSurfacePoint;
          return point(
            [
              cp.co[0] + (cp.co[0] - before.co[0]),
              cp.co[1] + (cp.co[1] - before.co[1]),
              cp.co[2] + (cp.co[2] - before.co[2]),
            ],
            cp.weight,
          );
        });
        return fromGrid(surface, [...rows, next]);
      }
      return fromGrid(
        surface,
        rows.map((row) => {
          const last = row[row.length - 1] as BlenderSurfacePoint;
          const prev = row[row.length - 2] as BlenderSurfacePoint;
          return [
            ...row,
            point(
              [
                last.co[0] + (last.co[0] - prev.co[0]),
                last.co[1] + (last.co[1] - prev.co[1]),
                last.co[2] + (last.co[2] - prev.co[2]),
              ],
              last.weight,
            ),
          ];
        }),
      );
    }
    case 'subdivide': {
      if (operator.axis === 'v') {
        const next: BlenderSurfacePoint[][] = [];
        rows.forEach((row, v) => {
          next.push(row);
          const below = rows[v + 1] ?? (surface.cyclicV ? rows[0] : undefined);
          if (below) next.push(row.map((cp, u) => midpoint(cp, below[u] as BlenderSurfacePoint)));
        });
        return fromGrid(surface, next);
      }
      return fromGrid(
        surface,
        rows.map((row) => {
          const next: BlenderSurfacePoint[] = [];
          row.forEach((cp, u) => {
            next.push(cp);
            const right = row[u + 1] ?? (surface.cyclicU ? row[0] : undefined);
            if (right) next.push(midpoint(cp, right));
          });
          return next;
        }),
      );
    }
    case 'deleteRow': {
      if (operator.axis === 'v') {
        if (surface.pointsV <= 2) throw new Error('Surface needs at least 2 rows in V');
        if (!rows[operator.index]) throw new Error(`Row ${operator.index} does not exist`);
        return fromGrid(
          surface,
          rows.filter((_, v) => v !== operator.index),
        );
      }
      if (surface.pointsU <= 2) throw new Error('Surface needs at least 2 columns in U');
      if (operator.index < 0 || operator.index >= surface.pointsU) {
        throw new Error(`Column ${operator.index} does not exist`);
      }
      return fromGrid(
        surface,
        rows.map((row) => row.filter((_, u) => u !== operator.index)),
      );
    }
  }
}
