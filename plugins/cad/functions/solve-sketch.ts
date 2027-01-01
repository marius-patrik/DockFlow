import {
  type CadConstraint,
  type CadPointRef,
  type CadSketchEntity,
  type CadSolveResult,
  constraintEntityIndexes,
} from './cad-types';

/**
 * Geometric constraint solver (.agents/requirements/fusion360-editor.md § Sketch
 * solver): Levenberg-Marquardt over entity parameters, warm-started from
 * the current pose so edits and drags stay continuous. Diagnostics come
 * from the constraint Jacobian at the solution: rank gives DOF, row
 * dependence gives the redundant set, unsatisfied residuals name the
 * conflicting set. Runs server-side (cad.solveSketch); the client echoes
 * drags locally and reconciles with the solved entities.
 */

export type Vec = [number, number];

/** Numeric index read: out-of-range reads as 0, so this solver is
 * clean under noUncheckedIndexedAccess. */
const num = (values: ArrayLike<number>, index: number): number => values[index] ?? 0;

export interface Layout {
  offsets: number[];
  count: number;
}

function layoutOf(entities: CadSketchEntity[]): Layout {
  const offsets: number[] = [];
  let count = 0;
  for (const entity of entities) {
    offsets.push(count);
    count += entity.type === 'line' ? 4 : entity.type === 'arc' ? 6 : 3;
  }
  return { offsets, count };
}

function pack(entities: CadSketchEntity[]): number[] {
  const params: number[] = [];
  for (const entity of entities) {
    if (entity.type === 'line') params.push(entity.x1, entity.y1, entity.x2, entity.y2);
    else if (entity.type === 'arc')
      params.push(entity.x1, entity.y1, entity.xm, entity.ym, entity.x2, entity.y2);
    else params.push(entity.cx, entity.cy, entity.r);
  }
  return params;
}

function unpack(entities: CadSketchEntity[], params: number[]): CadSketchEntity[] {
  const { offsets } = layoutOf(entities);
  return entities.map((entity, i) => {
    const o = num(offsets, i);
    if (entity.type === 'line')
      return {
        ...(entity.role ? { role: entity.role } : {}),
        type: 'line',
        x1: num(params, o),
        y1: num(params, o + 1),
        x2: num(params, o + 2),
        y2: num(params, o + 3),
      };
    if (entity.type === 'arc')
      return {
        ...(entity.role ? { role: entity.role } : {}),
        type: 'arc',
        x1: num(params, o),
        y1: num(params, o + 1),
        xm: num(params, o + 2),
        ym: num(params, o + 3),
        x2: num(params, o + 4),
        y2: num(params, o + 5),
      };
    return {
      ...(entity.role ? { role: entity.role } : {}),
      type: 'circle',
      cx: num(params, o),
      cy: num(params, o + 1),
      r: Math.abs(num(params, o + 2)),
    };
  });
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Vec, b: Vec) => a[0] * b[1] - a[1] * b[0];
const norm = (a: Vec) => Math.hypot(a[0], a[1]);

/** Circumcentre of an arc's three points; falls back to the mid point. */
function arcCenter(p1: Vec, pm: Vec, p2: Vec): Vec {
  const d = 2 * (p1[0] * (pm[1] - p2[1]) + pm[0] * (p2[1] - p1[1]) + p2[0] * (p1[1] - pm[1]));
  if (Math.abs(d) < 1e-12) return pm;
  const s1 = p1[0] ** 2 + p1[1] ** 2;
  const sm = pm[0] ** 2 + pm[1] ** 2;
  const s2 = p2[0] ** 2 + p2[1] ** 2;
  return [
    (s1 * (pm[1] - p2[1]) + sm * (p2[1] - p1[1]) + s2 * (p1[1] - pm[1])) / d,
    (s1 * (p2[0] - pm[0]) + sm * (p1[0] - p2[0]) + s2 * (pm[0] - p1[0])) / d,
  ];
}

export interface SketchView {
  entities: CadSketchEntity[];
  layout: Layout;
  params: number[];
}

function entityPoints(
  view: SketchView,
  index: number,
): { start: Vec; end: Vec; mid: Vec; center: Vec; radius: number } {
  const entity = view.entities[index];
  const o = num(view.layout.offsets, index);
  const p = view.params;
  if (entity?.type === 'line') {
    const start: Vec = [num(p, o), num(p, o + 1)];
    const end: Vec = [num(p, o + 2), num(p, o + 3)];
    return {
      start,
      end,
      mid: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2],
      center: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2],
      radius: norm(sub(end, start)) / 2,
    };
  }
  if (entity?.type === 'arc') {
    const start: Vec = [num(p, o), num(p, o + 1)];
    const mid: Vec = [num(p, o + 2), num(p, o + 3)];
    const end: Vec = [num(p, o + 4), num(p, o + 5)];
    const center = arcCenter(start, mid, end);
    return { start, end, mid, center, radius: norm(sub(start, center)) };
  }
  const center: Vec = [num(p, o), num(p, o + 1)];
  return { start: center, end: center, mid: center, center, radius: Math.abs(num(p, o + 2)) };
}

function pointOf(view: SketchView, ref: CadPointRef): Vec {
  return entityPoints(view, ref.entity)[ref.point];
}

function lineDirection(view: SketchView, index: number): Vec {
  const { start, end } = entityPoints(view, index);
  const d = sub(end, start);
  const length = norm(d) || 1;
  return [d[0] / length, d[1] / length];
}

function signedDistanceToLine(view: SketchView, point: Vec, index: number): number {
  const { start } = entityPoints(view, index);
  return cross(lineDirection(view, index), sub(point, start));
}

function entitySize(view: SketchView, index: number): number {
  const entity = view.entities[index]!;
  const points = entityPoints(view, index);
  return entity?.type === 'line' ? norm(sub(points.end, points.start)) : points.radius;
}

function isDimension(constraint: CadConstraint): boolean {
  return 'value' in constraint;
}

/** Measured value of a dimension constraint against current geometry. */
export function measureDimension(entities: CadSketchEntity[], constraint: CadConstraint): number {
  const view: SketchView = { entities, layout: layoutOf(entities), params: pack(entities) };
  return measure(view, constraint);
}

/**
 * Dimension values for every dimension constraint through one shared
 * view. Measuring each through measureDimension re-packs every entity
 * per constraint — O(entities × dimensions) allocations, which is
 * ~1M entity packs once auto-dimension has run on a large sketch.
 */
function dimensionValuesOf(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
): CadSolveResult['dimensionValues'] {
  const view: SketchView = { entities, layout: layoutOf(entities), params: pack(entities) };
  return constraints.filter(isDimension).map((c) => ({ id: c.id, value: measure(view, c) }));
}

function measure(view: SketchView, constraint: CadConstraint): number {
  switch (constraint.kind) {
    case 'distance':
      return norm(sub(pointOf(view, constraint.b), pointOf(view, constraint.a)));
    case 'distanceX':
      return pointOf(view, constraint.b)[0] - pointOf(view, constraint.a)[0];
    case 'distanceY':
      return pointOf(view, constraint.b)[1] - pointOf(view, constraint.a)[1];
    case 'length':
      return entitySize(view, constraint.entity);
    case 'radius':
      return entityPoints(view, constraint.entity).radius;
    case 'diameter':
      return 2 * entityPoints(view, constraint.entity).radius;
    case 'angle': {
      const cos = Math.max(
        -1,
        Math.min(1, dot(lineDirection(view, constraint.a), lineDirection(view, constraint.b))),
      );
      return (Math.acos(cos) * 180) / Math.PI;
    }
    case 'pointLineDistance':
      return Math.abs(
        signedDistanceToLine(view, pointOf(view, constraint.point), constraint.entity),
      );
    default:
      return 0;
  }
}

/** Residual rows for one constraint; zero means satisfied. Units are mm. */
function residuals(view: SketchView, constraint: CadConstraint): number[] {
  switch (constraint.kind) {
    case 'coincident': {
      const d = sub(pointOf(view, constraint.a), pointOf(view, constraint.b));
      return [d[0], d[1]];
    }
    case 'pointOnObject': {
      const point = pointOf(view, constraint.point);
      const target = view.entities[constraint.entity];
      if (target?.type === 'line') return [signedDistanceToLine(view, point, constraint.entity)];
      const { center, radius } = entityPoints(view, constraint.entity);
      return [norm(sub(point, center)) - radius];
    }
    case 'collinear': {
      const dirA = lineDirection(view, constraint.a);
      const dirB = lineDirection(view, constraint.b);
      const startB = entityPoints(view, constraint.b).start;
      return [
        cross(dirA, dirB) * entitySize(view, constraint.b),
        signedDistanceToLine(view, startB, constraint.a),
      ];
    }
    case 'concentric': {
      const d = sub(
        entityPoints(view, constraint.a).center,
        entityPoints(view, constraint.b).center,
      );
      return [d[0], d[1]];
    }
    case 'midpoint': {
      const d = sub(pointOf(view, constraint.point), entityPoints(view, constraint.entity).mid);
      return [d[0], d[1]];
    }
    case 'tangent': {
      const a = view.entities[constraint.a];
      const b = view.entities[constraint.b];
      if (a?.type === 'line' && b?.type === 'line') {
        return [cross(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) * 10];
      }
      if (a?.type === 'line' || b?.type === 'line') {
        const line = a?.type === 'line' ? constraint.a : constraint.b;
        const curve = a?.type === 'line' ? constraint.b : constraint.a;
        const { center, radius } = entityPoints(view, curve);
        return [Math.abs(signedDistanceToLine(view, center, line)) - radius];
      }
      const pa = entityPoints(view, constraint.a);
      const pb = entityPoints(view, constraint.b);
      return [norm(sub(pa.center, pb.center)) - (pa.radius + pb.radius)];
    }
    case 'equal':
      return [entitySize(view, constraint.a) - entitySize(view, constraint.b)];
    case 'parallel':
      return [
        cross(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) *
          Math.min(entitySize(view, constraint.a), entitySize(view, constraint.b)),
      ];
    case 'perpendicular':
      return [
        dot(lineDirection(view, constraint.a), lineDirection(view, constraint.b)) *
          Math.min(entitySize(view, constraint.a), entitySize(view, constraint.b)),
      ];
    case 'horizontal': {
      const { start, end } = entityPoints(view, constraint.entity);
      return [end[1] - start[1]];
    }
    case 'vertical': {
      const { start, end } = entityPoints(view, constraint.entity);
      return [end[0] - start[0]];
    }
    case 'fix': {
      const point = pointOf(view, constraint.point);
      return [point[0] - constraint.x, point[1] - constraint.y];
    }
    case 'symmetry': {
      const a = pointOf(view, constraint.a);
      const b = pointOf(view, constraint.b);
      const midpoint: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return [
        signedDistanceToLine(view, midpoint, constraint.axis),
        dot(sub(b, a), lineDirection(view, constraint.axis)),
      ];
    }
    case 'angle':
      return [(((measure(view, constraint) - constraint.value) * Math.PI) / 180) * 10];
    default:
      return [measure(view, constraint) - (constraint as { value: number }).value];
  }
}

export interface Row {
  constraintIndex: number;
  values: number[];
}

/** Numeric Jacobian, exploiting that a parameter only moves its own entity. */
function jacobian(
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

/** Reduced row echelon form + pivot columns of the Jacobian. */
function reducedRowEchelon(jac: Row[], count: number) {
  const matrix = jac.map((row) => [...row.values]);
  const pivotColumns = new Set<number>();
  let row = 0;
  for (let col = 0; col < count && row < matrix.length; col++) {
    let pivot = -1;
    let best = 1e-9;
    for (let r = row; r < matrix.length; r++) {
      if (Math.abs(num(matrix[r] ?? [], col)) > best) {
        best = Math.abs(num(matrix[r] ?? [], col));
        pivot = r;
      }
    }
    if (pivot === -1) continue;
    const pivotRow = matrix[pivot] ?? [];
    matrix[pivot] = matrix[row] ?? [];
    matrix[row] = pivotRow;
    const rowValues = matrix[row] ?? [];
    const divisor = num(rowValues, col);
    for (let k = col; k < count; k++) rowValues[k] = num(rowValues, k) / divisor;
    for (let r = 0; r < matrix.length; r++) {
      const target = matrix[r];
      if (!target || r === row || num(target, col) === 0) continue;
      const factor = num(target, col);
      for (let k = col; k < count; k++) target[k] = num(target, k) - factor * num(rowValues, k);
    }
    pivotColumns.add(col);
    row++;
  }
  return { matrix, pivotColumns };
}

/** Entities whose parameters appear in the Jacobian nullspace. */
function unconstrainedEntityIndexes(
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

export interface CadDragTarget {
  point: CadPointRef;
  x: number;
  y: number;
}

const MAX_SOLVE_PARAMS = 400;

/**
 * Verdict when the dense solve cannot run (empty sketch, or the
 * constrained subset alone exceeds the parameter cap): residuals at
 * the current pose decide — already-satisfied constraints are solved
 * (nothing needs to move), unsatisfied ones are named. Never report
 * solved=false with an empty conflicting set.
 */
function unsolvedVerdict(
  entities: CadSketchEntity[],
  layout: Layout,
  active: CadConstraint[],
  dimensionValues: CadSolveResult['dimensionValues'],
): CadSolveResult {
  const view: SketchView = { entities, layout, params: pack(entities) };
  const currentResiduals = active.map((c) => residuals(view, c));
  const conflicting =
    layout.count === 0
      ? []
      : active.filter((_, i) => Math.hypot(...(currentResiduals[i] ?? [])) > 1e-6).map((c) => c.id);
  return {
    entities,
    status: conflicting.length > 0 ? 'conflicting' : 'under-constrained',
    solved: conflicting.length === 0,
    dof: layout.count,
    residualNorm: Math.sqrt(currentResiduals.flat().reduce((sum, v) => sum + v * v, 0)),
    iterations: 0,
    redundantConstraintIds: [],
    conflictingConstraintIds: conflicting,
    unconstrainedEntities: entities.map((_, i) => i),
    dimensionValues,
  };
}

function solveSketchCore(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  drag?: CadDragTarget,
): CadSolveResult {
  const layout = layoutOf(entities);
  const active = constraints.filter((c) => !(isDimension(c) && (c as { driven?: boolean }).driven));
  const dimensionValues = dimensionValuesOf(entities, constraints);

  if (layout.count === 0 || layout.count > MAX_SOLVE_PARAMS)
    return unsolvedVerdict(entities, layout, active, dimensionValues);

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
    dimensionValues: dimensionValuesOf(solvedEntities, constraints),
  };
}

/** Remap a constraint's entity indexes through `indexOf` (subset solve). */
function remapConstraint(constraint: CadConstraint, indexOf: Map<number, number>): CadConstraint {
  const entity = (index: number) => indexOf.get(index) ?? index;
  const point = (ref: CadPointRef): CadPointRef => ({ ...ref, entity: entity(ref.entity) });
  switch (constraint.kind) {
    case 'coincident':
    case 'distance':
    case 'distanceX':
    case 'distanceY':
      return { ...constraint, a: point(constraint.a), b: point(constraint.b) };
    case 'pointOnObject':
    case 'midpoint':
    case 'pointLineDistance':
      return { ...constraint, point: point(constraint.point), entity: entity(constraint.entity) };
    case 'collinear':
    case 'concentric':
    case 'tangent':
    case 'equal':
    case 'parallel':
    case 'perpendicular':
    case 'angle':
      return { ...constraint, a: entity(constraint.a), b: entity(constraint.b) };
    case 'horizontal':
    case 'vertical':
    case 'length':
    case 'radius':
    case 'diameter':
      return { ...constraint, entity: entity(constraint.entity) };
    case 'fix':
      return { ...constraint, point: point(constraint.point) };
    case 'symmetry':
      return {
        ...constraint,
        a: point(constraint.a),
        b: point(constraint.b),
        axis: entity(constraint.axis),
      };
  }
}

/**
 * Solve a sketch. Only entities a constraint (or the drag target)
 * touches enter the dense solve; unconstrained entities — spline
 * samples, pattern/offset copies the panel buttons append — pass
 * through unchanged, so a large sketch whose constraints cover a
 * small subset still solves instead of tripping the parameter cap
 * and failing the whole recompute with no conflicting constraint
 * to name. DOF and the unconstrained set still cover every entity.
 */
export function solveSketch(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
  drag?: CadDragTarget,
): CadSolveResult {
  const active = constraints.filter((c) => !(isDimension(c) && (c as { driven?: boolean }).driven));
  const referenced = new Set<number>();
  for (const constraint of active)
    for (const index of constraintEntityIndexes(constraint)) referenced.add(index);
  if (drag) referenced.add(drag.point.entity);
  const subsetIndexes = [...referenced]
    .filter((i) => i >= 0 && i < entities.length)
    .sort((a, b) => a - b);
  if (subsetIndexes.length === referenced.size && subsetIndexes.length < entities.length) {
    const indexOf = new Map(subsetIndexes.map((index, position) => [index, position]));
    const subset = subsetIndexes.map((index) => entities[index] as CadSketchEntity);
    const subsetConstraints = constraints
      .filter((c) => constraintEntityIndexes(c).every((index) => indexOf.has(index)))
      .map((c) => remapConstraint(c, indexOf));
    const result = solveSketchCore(
      subset,
      subsetConstraints,
      drag
        ? {
            ...drag,
            point: { ...drag.point, entity: indexOf.get(drag.point.entity) ?? drag.point.entity },
          }
        : undefined,
    );
    const merged = entities.map((entity, index) => {
      const position = indexOf.get(index);
      return position === undefined ? entity : (result.entities[position] as CadSketchEntity);
    });
    const unreferenced = entities.map((_, i) => i).filter((i) => !indexOf.has(i));
    const unreferencedParams = unreferenced.reduce(
      (sum, i) => sum + layoutOf([entities[i] as CadSketchEntity]).count,
      0,
    );
    const dof = result.dof + unreferencedParams;
    return {
      ...result,
      entities: merged,
      status:
        result.solved && result.status === 'fully-constrained' && dof > 0
          ? 'under-constrained'
          : result.status,
      dof,
      unconstrainedEntities: [
        ...unreferenced,
        ...result.unconstrainedEntities.map((position) => subsetIndexes[position] as number),
      ].sort((a, b) => a - b),
      dimensionValues: dimensionValuesOf(merged, constraints),
    };
  }
  return solveSketchCore(entities, constraints, drag);
}
