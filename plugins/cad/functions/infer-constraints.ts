import {
  type CadConstraint,
  type CadPointRef,
  type CadSketchEntity,
  constraintEntityIndexes,
} from './cad-types';
import { entityPoint } from './entity-point';
import { entityRadius } from './entity-radius';
import type { InferredConstraint } from './sketch-dimensions';
import { dist } from './sketch-dimensions-dist';
import { nextId } from './sketch-dimensions-next-id';
import { sub } from './sketch-dimensions-sub';

/** Union-find over entity (or endpoint) indexes. */
class UnionFind {
  private parent: number[];

  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
  }

  find(i: number): number {
    let root = i;
    while (this.parent[root] !== root) root = this.parent[root] as number;
    while (this.parent[i] !== root) {
      const next = this.parent[i] as number;
      this.parent[i] = root;
      i = next;
    }
    return root;
  }

  /** Merge two sets; true when they were separate (edge is not implied). */
  union(a: number, b: number): boolean {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return false;
    this.parent[rb] = ra;
    return true;
  }
}

/**
 * Infer constraint candidates from geometry within tolerance:
 * coincident endpoints, horizontal/vertical, parallel/perpendicular,
 * equal length/radius, concentric, midpoint, tangent (line–circle /
 * circle–circle distance ≈ radius sum/difference). Candidates only —
 * applying them is an explicit user/agent action.
 *
 * Transitive relations (coincident, parallel, equal, concentric) are
 * emitted as a spanning forest, seeded with the existing constraints:
 * pattern/offset copies share directions, lengths and centres with
 * dozens of siblings, and the complete graph over each equivalence
 * class is quadratic in the class size (47,844 candidates on the
 * 776-entity panel-grown sketch) while carrying no more constraint
 * than the forest — every omitted pair is implied through the chain.
 * Perpendicular is emitted once per pair of parallel classes for the
 * same reason. Detection itself is unchanged: every pair is still
 * checked against the same tolerances.
 */
export function inferConstraints(
  entities: CadSketchEntity[],
  options: { tolerance?: number | undefined; existing?: CadConstraint[] | undefined } = {},
): InferredConstraint[] {
  const tol = options.tolerance ?? 0.01;
  const existing = options.existing ?? [];
  const n = entities.length;

  // Existing/generated lookup by kind + entity indexes, built once.
  // (Scanning `existing` per candidate is O(candidates × existing)
  // with a sort/join per comparison — minutes once a previous infer
  // has appended tens of thousands of constraints.)
  // Key distinguishes endpoint refs: coincident start–start and
  // end–end on the same entity pair are different constraints.
  const keyOf = (constraint: CadConstraint): string => {
    const ref = (r: CadPointRef) => `${r.entity}.${r.point}`;
    if ('a' in constraint && 'b' in constraint) {
      const pair =
        typeof constraint.a === 'number'
          ? [constraint.a, constraint.b as number].sort((x, y) => x - y).join(',')
          : [ref(constraint.a as CadPointRef), ref(constraint.b as CadPointRef)].sort().join(',');
      return `${constraint.kind}:${pair}`;
    }
    if ('point' in constraint && 'entity' in constraint)
      return `${constraint.kind}:${ref(constraint.point)}:${constraint.entity}`;
    if ('entity' in constraint) return `${constraint.kind}:${constraint.entity}`;
    return `${constraint.kind}:${ref(constraint.point)}`;
  };
  const seen = new Set(existing.map((c) => keyOf(c)));
  const out: InferredConstraint[] = [];
  const push = (constraint: CadConstraint, confidence: number, reason: string) => {
    const key = keyOf(constraint);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ constraint, confidence, reason });
  };

  // Spanning forests for the transitive relations, seeded with what
  // the sketch already constrains so inference only bridges the gaps.
  const coincident = new UnionFind(2 * n);
  const parallel = new UnionFind(n);
  const equal = new UnionFind(n);
  const concentric = new UnionFind(n);
  const endpointNode = (ref: CadPointRef) => ref.entity * 2 + (ref.point === 'end' ? 1 : 0);
  for (const constraint of existing) {
    const indexes = constraintEntityIndexes(constraint);
    if (indexes.some((i) => i < 0 || i >= n)) continue;
    if (constraint.kind === 'coincident')
      coincident.union(endpointNode(constraint.a), endpointNode(constraint.b));
    else if (constraint.kind === 'parallel') parallel.union(constraint.a, constraint.b);
    else if (constraint.kind === 'equal') equal.union(constraint.a, constraint.b);
    else if (constraint.kind === 'concentric') concentric.union(constraint.a, constraint.b);
  }

  // Per-entity geometry in flat arrays, computed once instead of
  // per pair: endpoints (start/end), centre, radius, unit direction
  // and length for lines. The pair loop is O(n²) checks, so it reads
  // numbers, not allocated point tuples.
  const endX = new Float64Array(2 * n);
  const endY = new Float64Array(2 * n);
  const centreX = new Float64Array(n);
  const centreY = new Float64Array(n);
  const radii = new Float64Array(n);
  const unitX = new Float64Array(n);
  const unitY = new Float64Array(n);
  const lineLength = new Float64Array(n);
  entities.forEach((entity, index) => {
    const centre = entityPoint(entity, 'center');
    centreX[index] = centre[0];
    centreY[index] = centre[1];
    radii[index] = entityRadius(entity);
    if (entity.type !== 'circle') {
      endX[2 * index] = entity.x1;
      endY[2 * index] = entity.y1;
      endX[2 * index + 1] = entity.x2;
      endY[2 * index + 1] = entity.y2;
    }
    if (entity.type === 'line') {
      const dx = entity.x2 - entity.x1;
      const dy = entity.y2 - entity.y1;
      const length = Math.hypot(dx, dy) || 1;
      lineLength[index] = length;
      unitX[index] = dx / length;
      unitY[index] = dy / length;
      if (Math.abs(dy) <= tol && Math.abs(dx) > tol)
        push({ id: nextId('infer-h'), kind: 'horizontal', entity: index }, 1, 'endpoints share Y');
      if (Math.abs(dx) <= tol && Math.abs(dy) > tol)
        push({ id: nextId('infer-v'), kind: 'vertical', entity: index }, 1, 'endpoints share X');
    }
  });
  const tol2 = tol * tol;
  const pointNames: Array<CadPointRef['point']> = ['start', 'end'];

  // Perpendicular candidates wait until the parallel classes are
  // complete, then one representative pair per class pair is emitted.
  const perpendicularCandidates: Array<[number, number]> = [];

  for (let i = 0; i < n; i++) {
    const a = entities[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = entities[j]!;
      if (a.type !== 'circle' && b.type !== 'circle') {
        for (let pa = 0; pa < 2; pa++) {
          for (let pb = 0; pb < 2; pb++) {
            const dx = (endX[2 * i + pa] as number) - (endX[2 * j + pb] as number);
            if (dx > tol || dx < -tol) continue;
            const dy = (endY[2 * i + pa] as number) - (endY[2 * j + pb] as number);
            if (dx * dx + dy * dy <= tol2 && coincident.union(2 * i + pa, 2 * j + pb))
              push(
                {
                  id: nextId('infer-coincident'),
                  kind: 'coincident',
                  a: { entity: i, point: pointNames[pa] as CadPointRef['point'] },
                  b: { entity: j, point: pointNames[pb] as CadPointRef['point'] },
                },
                1,
                'endpoints coincide',
              );
          }
        }
      }
      if (a.type === 'line' && b.type === 'line') {
        const la = lineLength[i] as number;
        const lb = lineLength[j] as number;
        const crossNorm = Math.abs(
          (unitX[i] as number) * (unitY[j] as number) - (unitY[i] as number) * (unitX[j] as number),
        );
        const dotNorm = Math.abs(
          (unitX[i] as number) * (unitX[j] as number) + (unitY[i] as number) * (unitY[j] as number),
        );
        const angleTol = tol / Math.max(la, lb) + 1e-9;
        if (crossNorm <= angleTol && parallel.union(i, j))
          push(
            { id: nextId('infer-parallel'), kind: 'parallel', a: i, b: j },
            0.95,
            'directions parallel',
          );
        if (dotNorm <= angleTol) perpendicularCandidates.push([i, j]);
        if (Math.abs(la - lb) <= tol && equal.union(i, j))
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal lengths');
        const midBx = (b.x1 + b.x2) / 2;
        const midBy = (b.y1 + b.y2) / 2;
        for (let pa = 0; pa < 2; pa++) {
          const dx = (endX[2 * i + pa] as number) - midBx;
          const dy = (endY[2 * i + pa] as number) - midBy;
          if (dx * dx + dy * dy <= tol2)
            push(
              {
                id: nextId('infer-midpoint'),
                kind: 'midpoint',
                point: { entity: i, point: pointNames[pa] as CadPointRef['point'] },
                entity: j,
              },
              0.9,
              'endpoint at line midpoint',
            );
        }
      }
      const aRound = a.type !== 'line';
      const bRound = b.type !== 'line';
      if (aRound && bRound) {
        const centreDist = dist(
          [centreX[i] as number, centreY[i] as number],
          [centreX[j] as number, centreY[j] as number],
        );
        if (centreDist <= tol && concentric.union(i, j))
          push(
            { id: nextId('infer-concentric'), kind: 'concentric', a: i, b: j },
            1,
            'centres coincide',
          );
        if (Math.abs((radii[i] as number) - (radii[j] as number)) <= tol && equal.union(i, j))
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal radii');
        const sum = (radii[i] as number) + (radii[j] as number);
        const diff = Math.abs((radii[i] as number) - (radii[j] as number));
        if (Math.abs(centreDist - sum) <= tol || (diff > tol && Math.abs(centreDist - diff) <= tol))
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'circles tangent',
          );
      }
      const line = a.type === 'line' ? a : b.type === 'line' ? b : null;
      const roundIndex = aRound ? i : bRound ? j : -1;
      if (line && roundIndex >= 0 && a.type !== b.type) {
        const d = sub([line.x2, line.y2], [line.x1, line.y1]);
        const length = Math.hypot(d[0], d[1]) || 1;
        const distance =
          Math.abs(
            d[0] * ((centreY[roundIndex] as number) - line.y1) -
              d[1] * ((centreX[roundIndex] as number) - line.x1),
          ) / length;
        if (Math.abs(distance - (radii[roundIndex] as number)) <= tol)
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'line tangent to circle/arc',
          );
      }
    }
  }

  const perpendicularClasses = new Set<string>();
  for (const constraint of existing) {
    if (constraint.kind !== 'perpendicular') continue;
    if (constraint.a < 0 || constraint.a >= n || constraint.b < 0 || constraint.b >= n) continue;
    const ra = parallel.find(constraint.a);
    const rb = parallel.find(constraint.b);
    perpendicularClasses.add(ra < rb ? `${ra}:${rb}` : `${rb}:${ra}`);
  }
  for (const [i, j] of perpendicularCandidates) {
    const ra = parallel.find(i);
    const rb = parallel.find(j);
    const classKey = ra < rb ? `${ra}:${rb}` : `${rb}:${ra}`;
    if (perpendicularClasses.has(classKey)) continue;
    perpendicularClasses.add(classKey);
    push(
      { id: nextId('infer-perp'), kind: 'perpendicular', a: i, b: j },
      0.95,
      'directions perpendicular',
    );
  }

  return out.sort((x, y) => y.confidence - x.confidence);
}
