import type { CadSketchEntity } from '../cad-types';
import type { Layout, Row } from './solve-sketch';
import { num } from './solve-sketch-num';
import { reducedRowEchelon } from './solve-sketch-reduced-row-echelon';

/** Entities whose parameters appear in the Jacobian nullspace. */
export function unconstrainedEntityIndexes(
  entities: CadSketchEntity[],
  layout: Layout,
  jac: Row[],
  dof: number,
): number[] {
  // Unconstrained entities: parameters appearing in the Jacobian nullspace.
  const unconstrainedEntities: number[] = [];
  if (dof > 0) {
    const { matrix, pivotColumns } = reducedRowEchelon(jac, layout.count);
    const freeParams = new Set<number>();
    for (let col = 0; col < layout.count; col++) {
      if (!pivotColumns.has(col)) freeParams.add(col);
    }
    // Pivot parameters coupled to a free parameter also move.
    matrix.forEach((rrefRow) => {
      const pivotCol = rrefRow.findIndex((value) => Math.abs(value - 1) < 1e-9);
      if (pivotCol === -1) return;
      for (const free of freeParams) {
        if (Math.abs(num(rrefRow, free)) > 1e-9) freeParams.add(pivotCol);
      }
    });
    entities.forEach((_, i) => {
      const start = num(layout.offsets, i);
      const end = i + 1 < layout.offsets.length ? num(layout.offsets, i + 1) : layout.count;
      for (let p = start; p < end; p++) {
        if (freeParams.has(p)) {
          unconstrainedEntities.push(i);
          break;
        }
      }
    });
  }

  return unconstrainedEntities;
}
