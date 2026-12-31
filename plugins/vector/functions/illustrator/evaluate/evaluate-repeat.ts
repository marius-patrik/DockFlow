import { applyMatrix } from '../apply-matrix';
import { nodeBounds, type VectorDocument } from '../model';
import { repeatTransforms } from '../repeat-transforms';
import { evaluateNodes } from './evaluate-nodes';
import type { Context, EvaluatedNode, GroupNodeT } from './evaluate-types';
import { mapEvaluatedGeometry } from './map-evaluated-geometry';

export function evaluateRepeat(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.repeat;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, repeat: undefined });
  const source = evaluateNodes(doc, node.children, ctx);
  const result: EvaluatedNode[] = [];
  for (const matrix of repeatTransforms(spec, bounds)) {
    result.push(...mapEvaluatedGeometry(source, (point) => applyMatrix(matrix, point), 100000));
  }
  return result;
}
