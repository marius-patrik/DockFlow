import type { CadConstraint, CadPointRef, CadSketchEntity, CadSolveResult } from '../cad-types';
import { measureDimension } from './measure-dimension';
import { jacobian } from './solve-sketch-jacobian';
import { layoutOf } from './solve-sketch-layout-of';
import { num } from './solve-sketch-num';
import { pack } from './solve-sketch-pack';
import { pointOf } from './solve-sketch-point-of';
import { residuals } from './solve-sketch-residuals';
import { unconstrainedEntityIndexes } from './solve-sketch-unconstrained-entity-indexes';

export type Vec = [number, number];

export interface Layout {
  offsets: number[];
  count: number;
}

export interface SketchView {
  entities: CadSketchEntity[];
  layout: Layout;
  params: number[];
}

export interface Row {
  constraintIndex: number;
  values: number[];
}

export interface CadDragTarget {
  point: CadPointRef;
  x: number;
  y: number;
}

const MAX_SOLVE_PARAMS = 400;

function unpack(entities: CadSketchEntity[], params: number[]): CadSketchEntity[] {
  const { offsets } = layoutOf(entities);
  return entities.map((entity, i) => {
    const o = num(offsets, i);
    if (entity.type === 'line')
      return {
        type: 'line',
        x1: num(params, o),
        y1: num(params, o + 1),
        x2: num(params, o + 2),
        y2: num(params, o + 3),
      };
    if (entity.type === 'arc')
      return {
        type: 'arc',
        x1: num(params, o),
        y1: num(params, o + 1),
        xm: num(params, o + 2),
        ym: num(params, o + 3),
        x2: num(params, o + 4),
        y2: num(params, o + 5),
      };
    return {
      type: 'circle',
      cx: num(params, o),
      cy: num(params, o + 1),
      r: Math.abs(num(params, o + 2)),
    };
  });
}

function isDimension(constraint: CadConstraint): boolean {
  return 'value' in constraint;
}

/** Solve a dense symmetric system by Gaussian elimination with pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, num(rhs, i)]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(num(a[row] ?? [], col)) > Math.abs(num(a[pivot] ?? [], col))) pivot = row;
    }
    if (Math.abs(num(a[pivot] ?? [], col)) < 1e-14) continue;
    const pivotRow = a[pivot] ?? [];
    a[pivot] = a[col] ?? [];
    a[col] = pivotRow;
    const colRow = a[col] ?? [];
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const target = a[row];
      if (!target) continue;
      const factor = num(target, col) / num(colRow, col);
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) target[k] = num(target, k) - factor * num(colRow, k);
    }
  }
  return a.map((row, i) => (Math.abs(num(row, i)) < 1e-14 ? 0 : num(row, n) / num(row, i)));
}

/** DOF, redundant set and unconstrained entities from Jacobian rank. */
function diagnoseSketch(
  entities: CadSketchEntity[],
  layout: Layout,
  params: number[],
  active: CadConstraint[],
  finalResiduals: number[][],
  solved: boolean,
): { dof: number; redundant: string[]; unconstrainedEntities: number[] } {
  // Rank + redundancy from the Jacobian rows at the solution.
  const jac = jacobian(entities, layout, params, active, finalResiduals);
  const basis: number[][] = [];
  const dependentRows = new Set<number>();
  jac.forEach((row, rowIndex) => {
    const vector = [...row.values];
    const originalNorm = Math.hypot(...vector);
    for (const base of basis) {
      const projection =
        vector.reduce((s, v, i) => s + v * num(base, i), 0) /
        Math.max(
          1e-30,
          base.reduce((s, v) => s + v * v, 0),
        );
      for (let i = 0; i < vector.length; i++)
        vector[i] = num(vector, i) - projection * num(base, i);
    }
    if (Math.hypot(...vector) <= 1e-7 * Math.max(1, originalNorm)) {
      dependentRows.add(rowIndex);
    } else {
      basis.push(vector);
    }
  });
  const rank = basis.length;
  const dof = Math.max(0, layout.count - rank);
  const rowsByConstraint = new Map<number, number[]>();
  jac.forEach((row, rowIndex) => {
    const list = rowsByConstraint.get(row.constraintIndex) ?? [];
    list.push(rowIndex);
    rowsByConstraint.set(row.constraintIndex, list);
  });
  const redundant = solved
    ? active
        .filter((_, i) => {
          const rows = rowsByConstraint.get(i) ?? [];
          return rows.length > 0 && rows.every((r) => dependentRows.has(r));
        })
        .map((c) => c.id)
    : [];

  const unconstrainedEntities = unconstrainedEntityIndexes(entities, layout, jac, dof);

  return { dof, redundant, unconstrainedEntities };
}

export function solveSketch(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  drag?: CadDragTarget,
): CadSolveResult {
  const layout = layoutOf(entities);
  const active = constraints.filter((c) => !(isDimension(c) && (c as { driven?: boolean }).driven));
  const dimensionValues = constraints
    .filter(isDimension)
    .map((c) => ({ id: c.id, value: measureDimension(entities, c) }));

  if (layout.count === 0 || layout.count > MAX_SOLVE_PARAMS) {
    return {
      entities,
      status: 'under-constrained',
      solved: layout.count === 0,
      dof: layout.count,
      residualNorm: 0,
      iterations: 0,
      redundantConstraintIds: [],
      conflictingConstraintIds: [],
      unconstrainedEntities: entities.map((_, i) => i),
      dimensionValues,
    };
  }

  let params = pack(entities);
  const allResiduals = (p: number[]) => {
    const view: SketchView = { entities, layout, params: p };
    const rows = active.map((c) => residuals(view, c));
    if (drag) {
      const point = pointOf(view, drag.point);
      rows.push([point[0] - drag.x, point[1] - drag.y]);
    }
    return rows;
  };
  const cost = (rows: number[][]) => rows.flat().reduce((sum, value) => sum + value * value, 0);

  let lambda = 1e-3;
  let current = allResiduals(params);
  let currentCost = cost(current);
  let iterations = 0;
  for (; iterations < 100 && currentCost > 1e-18; iterations++) {
    const solveConstraints = drag
      ? [
          ...active,
          { id: '__drag', kind: 'fix', point: drag.point, x: drag.x, y: drag.y } as CadConstraint,
        ]
      : active;
    const jac = jacobian(entities, layout, params, solveConstraints, current);
    const flat = current.flat();
    const n = layout.count;
    const normal: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    const gradient = new Array(n).fill(0);
    jac.forEach((row, r) => {
      for (let i = 0; i < n; i++) {
        const value = num(row.values, i);
        if (value === 0) continue;
        gradient[i] = num(gradient, i) + value * num(flat, r);
        const normalRow = normal[i] ?? [];
        normal[i] = normalRow;
        for (let j = i; j < n; j++) normalRow[j] = num(normalRow, j) + value * num(row.values, j);
      }
    });
    for (let i = 0; i < n; i++) {
      const normalRow = normal[i] ?? [];
      normal[i] = normalRow;
      for (let j = 0; j < i; j++) normalRow[j] = num(normal[j] ?? [], i);
      normalRow[i] = num(normalRow, i) + lambda * Math.max(1, num(normalRow, i));
    }
    const step = solveLinear(
      normal,
      gradient.map((g) => -g),
    );
    if (!step) break;
    const candidate = params.map((value, i) => value + num(step, i));
    const candidateResiduals = allResiduals(candidate);
    const candidateCost = cost(candidateResiduals);
    if (candidateCost < currentCost) {
      params = candidate;
      current = candidateResiduals;
      currentCost = candidateCost;
      lambda = Math.max(lambda / 3, 1e-12);
    } else {
      lambda *= 10;
      if (lambda > 1e12) break;
    }
  }

  const solvedEntities = unpack(entities, params);
  const view: SketchView = { entities, layout, params };
  const finalResiduals = active.map((c) => residuals(view, c));
  const conflicting = active
    .filter((_, i) => Math.hypot(...(finalResiduals[i] ?? [])) > 1e-6)
    .map((c) => c.id);
  const solved = conflicting.length === 0;

  const { dof, redundant, unconstrainedEntities } = diagnoseSketch(
    entities,
    layout,
    params,
    active,
    finalResiduals,
    solved,
  );

  return {
    entities: solvedEntities,
    status: !solved
      ? 'conflicting'
      : redundant.length > 0
        ? 'redundant'
        : dof === 0
          ? 'fully-constrained'
          : 'under-constrained',
    solved,
    dof,
    residualNorm: Math.sqrt(finalResiduals.flat().reduce((s, v) => s + v * v, 0)),
    iterations,
    redundantConstraintIds: redundant,
    conflictingConstraintIds: conflicting,
    unconstrainedEntities,
    dimensionValues: constraints
      .filter(isDimension)
      .map((c) => ({ id: c.id, value: measureDimension(solvedEntities, c) })),
  };
}
