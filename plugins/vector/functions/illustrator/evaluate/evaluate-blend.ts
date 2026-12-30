import { applyMatrix } from '../apply-matrix';
import { blendIntermediate } from '../blend-intermediate';
import { blendStepCount } from '../blend-step-count';
import { nodeBounds, type Vec, type VectorDocument, type VectorNode } from '../model';
import { rotateMatrix } from '../rotate-matrix';
import { spinePointAt } from '../spine-point-at';
import { evaluateNodes } from './evaluate-nodes';
import type { Context, EvaluatedNode, GroupNodeT } from './evaluate-types';
import { mapEvaluatedGeometry } from './map-evaluated-geometry';

export function evaluateBlend(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.blend;
  const [first, second] = node.children;
  if (!spec || !first || !second) return evaluateNodes(doc, node.children, ctx);
  const steps = blendStepCount(spec, first, second, doc);
  const result: EvaluatedNode[] = [];
  const centreOf = (n: VectorNode): Vec => {
    const b = nodeBounds(n);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const aCentre = centreOf(first);
  const bCentre = centreOf(second);
  const baseAngle = Math.atan2(bCentre.y - aCentre.y, bCentre.x - aCentre.x);
  for (let i = 0; i <= steps + 1; i++) {
    const t = i / (steps + 1);
    const source =
      i === 0 ? first : i === steps + 1 ? second : blendIntermediate(doc, first, second, t);
    let evaluated = evaluateNodes(doc, [source], ctx);
    if (spec.spine && i > 0 && i <= steps) {
      const spine = spinePointAt(spec, first, second, t);
      const linear = {
        x: aCentre.x + (bCentre.x - aCentre.x) * t,
        y: aCentre.y + (bCentre.y - aCentre.y) * t,
      };
      const shift = { x: spine.point.x - linear.x, y: spine.point.y - linear.y };
      evaluated = mapEvaluatedGeometry(evaluated, (point) => ({
        x: point.x + shift.x,
        y: point.y + shift.y,
      }));
      if (spec.orientation === 'path') {
        const delta = ((spine.angle - baseAngle) * 180) / Math.PI;
        evaluated = mapEvaluatedGeometry(evaluated, (point) =>
          applyMatrix(rotateMatrix(delta, spine.point), point),
        );
      }
    }
    result.push(...evaluated);
  }
  return result;
}
