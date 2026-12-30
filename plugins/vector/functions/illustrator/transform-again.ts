/**
 * Transform Again (parity §14, PLAN 72): record the last dialog transform
 * and repeat it (Ctrl+D semantics) with copy chaining. Pure, shared
 * client/server; canvas key wiring remains.
 *
 * Pivot semantics match Illustrator: an Alt-click pivot is absolute, so
 * repeated rotate/reflect/scale copies fan around the same point; a
 * reference-point pivot is re-derived from each repeat's selection, so
 * move/rotate chains walk across the canvas.
 */

import type { VectorDocument } from './model';
import {
  applyDialogTransform,
  type DialogTransform,
  type DialogTransformOptions,
  type ReferencePoint,
} from './transform-system';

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

const finite = (...values: (number | undefined)[]): boolean =>
  values.every((v) => v === undefined || Number.isFinite(v));

function validSpec(spec: DialogTransform): boolean {
  switch (spec.kind) {
    case 'move':
      return finite(spec.dx, spec.dy) && (spec.dx !== 0 || spec.dy !== 0);
    case 'rotate':
      return finite(spec.angle) && spec.angle % 360 !== 0;
    case 'reflect':
      return spec.axis === 'angle' ? finite(spec.angle) : true;
    case 'scale':
      return (
        finite(spec.scaleX, spec.scaleY) &&
        spec.scaleX !== 0 &&
        spec.scaleY !== 0 &&
        !(spec.scaleX === 100 && spec.scaleY === 100)
      );
    case 'shear':
      return finite(spec.angle) && spec.angle !== 0;
  }
}

/**
 * Record a dialog transform for Transform Again. Returns null for a
 * no-op/invalid transform so Ctrl+D never repeats nothing silently.
 */
export function recordTransform(
  spec: DialogTransform,
  options: DialogTransformOptions = {},
): LastTransform | null {
  if (!validSpec(spec)) return null;
  if (options.pivot && !finite(options.pivot.x, options.pivot.y)) return null;
  return {
    spec,
    copy: options.copy ?? false,
    scaleStrokes: options.scaleStrokes ?? false,
    transformFills: options.transformFills ?? true,
    pivotMode: options.pivot ? 'absolute' : 'reference',
    pivot: options.pivot ? { x: options.pivot.x, y: options.pivot.y } : undefined,
    referencePoint: options.referencePoint ?? 4,
  };
}

/** Menu label, e.g. `Transform Again: Rotate 90°`. */
export function describeTransform(spec: DialogTransform): string {
  switch (spec.kind) {
    case 'move':
      return `Move ${spec.dx}, ${spec.dy}`;
    case 'rotate':
      return `Rotate ${spec.angle}°`;
    case 'reflect':
      return spec.axis === 'angle' ? `Reflect ${spec.angle ?? 0}° axis` : `Reflect ${spec.axis}`;
    case 'scale':
      return `Scale ${spec.scaleX}% × ${spec.scaleY}%`;
    case 'shear':
      return `Shear ${spec.angle}° ${spec.axis}`;
  }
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
