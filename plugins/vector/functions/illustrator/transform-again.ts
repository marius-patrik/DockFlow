import { applyDialogTransform } from './apply-dialog-transform';
import { describeTransform } from './describe-transform';
import type { VectorDocument } from './model';
import { validSpec } from './transform-again-valid-spec';
import type { DialogTransform, ReferencePoint } from './transform-system';

export interface LastTransform {
  spec: DialogTransform;
  copy: boolean;
  scaleStrokes: boolean;
  transformFills: boolean;
  pivotMode: 'absolute' | 'reference';
  /** Set only when pivotMode is 'absolute' (Alt-click pivot). */
  pivot?: { x: number; y: number } | undefined;
  referencePoint: ReferencePoint;
}

export interface TransformAgainResult {
  document: VectorDocument;
  /** Selection after the last repeat (the newest copies when copying). */
  nodeIds: string[];
  applied: number;
  /** Named refusal when nothing was applied; null on success. */
  refusal: string | null;
  label: string | null;
}

export const TRANSFORM_AGAIN_MAX_REPEATS = 100;

/**
 * Repeat the recorded transform `times` times. Each repeat targets the
 * previous repeat's result, so copy repeats chain (move+copy walks,
 * rotate+copy around an absolute pivot fans). Fail-closed with a named
 * refusal instead of a silent no-op.
 */
export function transformAgain(
  doc: VectorDocument,
  ids: string[],
  last: LastTransform | null,
  times = 1,
): TransformAgainResult {
  const refuse = (refusal: string): TransformAgainResult => ({
    document: doc,
    nodeIds: ids,
    applied: 0,
    refusal,
    label: last ? `Transform Again: ${describeTransform(last.spec)}` : null,
  });
  if (!last) return refuse('no-transform-recorded');
  if (!validSpec(last.spec)) return refuse('invalid-recorded-transform');
  if (ids.length === 0) return refuse('no-selection');
  if (!Number.isInteger(times) || times < 1 || times > TRANSFORM_AGAIN_MAX_REPEATS) {
    return refuse('invalid-repeat-count');
  }
  if (!doc.nodes.some((n) => ids.includes(n.id))) return refuse('selection-not-found');

  let document = doc;
  let nodeIds = ids;
  let applied = 0;
  for (let i = 0; i < times; i++) {
    const result = applyDialogTransform(document, nodeIds, last.spec, {
      copy: last.copy,
      scaleStrokes: last.scaleStrokes,
      transformFills: last.transformFills,
      pivot: last.pivotMode === 'absolute' ? last.pivot : undefined,
      referencePoint: last.referencePoint,
    });
    if (result.nodeIds.length === 0) break;
    document = result.document;
    nodeIds = result.nodeIds;
    applied++;
  }
  if (applied === 0) return refuse('selection-not-found');
  return {
    document,
    nodeIds,
    applied,
    refusal: null,
    label: `Transform Again: ${describeTransform(last.spec)}`,
  };
}
export { describeTransform } from './describe-transform';
export { recordTransform } from './record-transform';
