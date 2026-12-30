import {
  type CadConstraint,
  type CadPointRef,
  type CadSketchEntity,
  constraintEntityIndexes,
} from '../cad-types';
import { entityPoint } from './entity-point';
import { entityRadius } from './entity-radius';
import type { InferredConstraint, SketchPoint } from './sketch-dimensions';
import { dist } from './sketch-dimensions-dist';
import { nextId } from './sketch-dimensions-next-id';
import { sub } from './sketch-dimensions-sub';

/**
 * Infer constraint candidates from geometry within tolerance:
 * coincident endpoints, horizontal/vertical, parallel/perpendicular,
 * equal length/radius, concentric, midpoint, tangent (line–circle /
 * circle–circle distance ≈ radius sum/difference). Candidates only —
 * applying them is an explicit user/agent action.
 */
export function inferConstraints(
  entities: CadSketchEntity[],
  options: { tolerance?: number | undefined; existing?: CadConstraint[] | undefined } = {},
): InferredConstraint[] {
  const tol = options.tolerance ?? 0.01;
  const existing = options.existing ?? [];
  const already = (kind: string, indexes: number[]) =>
    existing.some(
      (c) =>
        c.kind === kind &&
        constraintEntityIndexes(c).slice().sort().join() === indexes.slice().sort().join(),
    );
  const out: InferredConstraint[] = [];
  const push = (constraint: CadConstraint, confidence: number, reason: string) => {
    if (!already(constraint.kind, constraintEntityIndexes(constraint)))
      out.push({ constraint, confidence, reason });
  };
  const endpoints = (entity: CadSketchEntity): Array<[CadPointRef['point'], SketchPoint]> =>
    entity.type === 'circle'
      ? [['center', [entity.cx, entity.cy]]]
      : [
          ['start', entityPoint(entity, 'start')],
          ['end', entityPoint(entity, 'end')],
        ];

  entities.forEach((entity, index) => {
    if (entity.type === 'line') {
      if (Math.abs(entity.y2 - entity.y1) <= tol && Math.abs(entity.x2 - entity.x1) > tol)
        push({ id: nextId('infer-h'), kind: 'horizontal', entity: index }, 1, 'endpoints share Y');
      if (Math.abs(entity.x2 - entity.x1) <= tol && Math.abs(entity.y2 - entity.y1) > tol)
        push({ id: nextId('infer-v'), kind: 'vertical', entity: index }, 1, 'endpoints share X');
    }
  });

  for (let i = 0; i < entities.length; i++) {
    for (let j = i + 1; j < entities.length; j++) {
      const a = entities[i]!;
      const b = entities[j]!;
      for (const [pa, va] of endpoints(a)) {
        for (const [pb, vb] of endpoints(b)) {
          if (a.type !== 'circle' && b.type !== 'circle' && dist(va, vb) <= tol)
            push(
              {
                id: nextId('infer-coincident'),
                kind: 'coincident',
                a: { entity: i, point: pa },
                b: { entity: j, point: pb },
              },
              1,
              'endpoints coincide',
            );
        }
      }
      if (a.type === 'line' && b.type === 'line') {
        const da = sub([a.x2, a.y2], [a.x1, a.y1]);
        const db = sub([b.x2, b.y2], [b.x1, b.y1]);
        const la = Math.hypot(da[0], da[1]) || 1;
        const lb = Math.hypot(db[0], db[1]) || 1;
        const crossNorm = Math.abs(da[0] * db[1] - da[1] * db[0]) / (la * lb);
        const dotNorm = Math.abs(da[0] * db[0] + da[1] * db[1]) / (la * lb);
        if (crossNorm <= tol / Math.max(la, lb) + 1e-9)
          push(
            { id: nextId('infer-parallel'), kind: 'parallel', a: i, b: j },
            0.95,
            'directions parallel',
          );
        if (dotNorm <= tol / Math.max(la, lb) + 1e-9)
          push(
            { id: nextId('infer-perp'), kind: 'perpendicular', a: i, b: j },
            0.95,
            'directions perpendicular',
          );
        if (Math.abs(la - lb) <= tol)
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal lengths');
        const midB: SketchPoint = [(b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2];
        for (const [pa, va] of endpoints(a)) {
          if (dist(va, midB) <= tol)
            push(
              {
                id: nextId('infer-midpoint'),
                kind: 'midpoint',
                point: { entity: i, point: pa },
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
        const ca = entityPoint(a, 'center');
        const cb = entityPoint(b, 'center');
        const centreDist = dist(ca, cb);
        if (centreDist <= tol)
          push(
            { id: nextId('infer-concentric'), kind: 'concentric', a: i, b: j },
            1,
            'centres coincide',
          );
        if (Math.abs(entityRadius(a) - entityRadius(b)) <= tol)
          push({ id: nextId('infer-equal'), kind: 'equal', a: i, b: j }, 0.9, 'equal radii');
        const sum = entityRadius(a) + entityRadius(b);
        const diff = Math.abs(entityRadius(a) - entityRadius(b));
        if (Math.abs(centreDist - sum) <= tol || (diff > tol && Math.abs(centreDist - diff) <= tol))
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'circles tangent',
          );
      }
      const line = a.type === 'line' ? a : b.type === 'line' ? b : null;
      const round = aRound ? a : bRound ? b : null;
      if (line && round && a.type !== b.type) {
        const centre = entityPoint(round, 'center');
        const d = sub([line.x2, line.y2], [line.x1, line.y1]);
        const length = Math.hypot(d[0], d[1]) || 1;
        const distance =
          Math.abs(d[0] * (centre[1] - line.y1) - d[1] * (centre[0] - line.x1)) / length;
        if (Math.abs(distance - entityRadius(round)) <= tol)
          push(
            { id: nextId('infer-tangent'), kind: 'tangent', a: i, b: j },
            0.85,
            'line tangent to circle/arc',
          );
      }
    }
  }
  return out.sort((x, y) => y.confidence - x.confidence);
}
