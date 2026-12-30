import { type CadConstraint, type CadSketchEntity, constraintEntityIndexes } from '../cad-types';
import type { Layout, Row, SketchView } from './solve-sketch';
import { num } from './solve-sketch-num';
import { residuals } from './solve-sketch-residuals';

/** Numeric Jacobian, exploiting that a parameter only moves its own entity. */
export function jacobian(
  entities: CadSketchEntity[],
  layout: Layout,
  params: number[],
  active: CadConstraint[],
  baseResiduals: number[][],
): Row[] {
  const rows: Row[] = [];
  active.forEach((_constraint, constraintIndex) => {
    for (let r = 0; r < (baseResiduals[constraintIndex]?.length ?? 0); r++) {
      rows.push({ constraintIndex, values: new Array(layout.count).fill(0) });
    }
  });
  const rowOffset: number[] = [];
  let offset = 0;
  active.forEach((_constraint, i) => {
    rowOffset.push(offset);
    offset += baseResiduals[i]?.length ?? 0;
  });
  for (let param = 0; param < layout.count; param++) {
    const entityIndex = layout.offsets.findIndex(
      (start, i) =>
        param >= start && (i === layout.offsets.length - 1 || param < num(layout.offsets, i + 1)),
    );
    const step = 1e-6 * Math.max(1, Math.abs(num(params, param)));
    const perturbed = [...params];
    perturbed[param] = num(perturbed, param) + step;
    const view: SketchView = { entities, layout, params: perturbed };
    active.forEach((constraint, constraintIndex) => {
      if (!constraintEntityIndexes(constraint).includes(entityIndex)) return;
      const moved = residuals(view, constraint);
      moved.forEach((value, r) => {
        const row = rows[num(rowOffset, constraintIndex) + r];
        if (row) row.values[param] = (value - num(baseResiduals[constraintIndex] ?? [], r)) / step;
      });
    });
  }
  return rows;
}
