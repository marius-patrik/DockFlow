/**
 * Transform dialog fields (parity §14, PLAN row 40): the field layer of
 * the Move / Rotate / Reflect / Scale / Shear dialogs (Alt-click a
 * transform tool, or Object > Transform). Raw field strings — unit
 * expressions included (`10mm+5pt`, `50%`, `45deg`) — resolve to the
 * same `DialogTransform` the drag tools and Transform Again share, with
 * every invalid field named instead of a silent identity or a disabled
 * OK button. Pure, shared client/server; dialog rendering consumes
 * these results, preview never mutates the document.
 *
 * Move accepts horizontal/vertical or distance+angle (angle degrees,
 * y-down, matching `moveFromDistanceAngle`); when either of
 * distance/angle is present that pair wins and the derived
 * horizontal/vertical are reported back so the dialog can sync its
 * fields. Scale fields are percent; a uniform toggle applies one
 * value to both axes. Zero/no-op transforms refuse by name.
 */

import type { Rect } from './artboard-view';
import {
  nodeBounds,
  type Vec,
  type VectorDocument,
} from './model';
import { boundsOf } from './structure';
import {
  applyDialogTransform,
  type DialogTransform,
  type DialogTransformOptions,
  parseUnitExpression,
  type ReferencePoint,
} from './transform-system';
export type TransformDialogKind = DialogTransform['kind'];

export interface TransformDialogFields {
  /** Move: horizontal / vertical distance (unit expressions). */
  horizontal?: string | undefined;
  vertical?: string | undefined;
  /** Move: distance + angle alternative to horizontal/vertical. */
  distance?: string | undefined;
  angle?: string | undefined;
  /** Reflect / Shear axis. Reflect also accepts 'angle'. */
  axis?: string | undefined;
  /** Scale: percent per axis, or one uniform value. */
  scaleX?: string | undefined;
  scaleY?: string | undefined;
  uniform?: boolean | undefined;
  uniformScale?: string | undefined;
  copy?: boolean | undefined;
  scaleStrokes?: boolean | undefined;
  transformFills?: boolean | undefined;
}

export interface TransformDialogFieldError {
  field: string;
  refusal: string;
}

export type TransformDialogResolution =
  | {
      ok: true;
      spec: DialogTransform;
      options: DialogTransformOptions;
      /** Field values to write back so paired fields stay in sync. */
      derived: Record<string, string>;
      errors: [];
    }
  | {
      ok: false;
      spec: null;
      options: DialogTransformOptions;
      derived: Record<string, string>;
      errors: TransformDialogFieldError[];
    };

const MAX_SCALE_PERCENT = 10_000;
const MAX_MOVE_POINTS = 1_000_000;

const fmt = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

class FieldReader {
  readonly errors: TransformDialogFieldError[] = [];

  /** Parse a unit-expression field; null (and a named error) on junk. */
  number(field: string, raw: string | undefined, required: boolean): number | null {
    if (raw === undefined || raw.trim() === '') {
      if (required) this.errors.push({ field, refusal: 'field-required' });
      return null;
    }
    const value = parseUnitExpression(raw, 100);
    if (value === null) {
      this.errors.push({ field, refusal: 'invalid-expression' });
      return null;
    }
    return value;
  }
}

function resolveMove(fields: TransformDialogFields, reader: FieldReader) {
  const polar = fields.distance !== undefined || fields.angle !== undefined;
  if (polar) {
    // Editing angle alone keeps the current horizontal/vertical length.
    const fallback =
      fields.distance === undefined &&
      (fields.horizontal !== undefined || fields.vertical !== undefined)
        ? Math.hypot(
            reader.number('horizontal', fields.horizontal, false) ?? 0,
            reader.number('vertical', fields.vertical, false) ?? 0,
          )
        : null;
    const distance = reader.number('distance', fields.distance, fallback === null) ?? fallback;
    const angle = reader.number('angle', fields.angle, false) ?? 0;
    if (distance === null) return null;
    if (Math.abs(distance) > MAX_MOVE_POINTS) {
      reader.errors.push({ field: 'distance', refusal: 'distance-out-of-range' });
      return null;
    }
    const radians = (angle * Math.PI) / 180;
    const dx = distance * Math.cos(radians);
    const dy = distance * Math.sin(radians);
    if (dx === 0 && dy === 0) {
      reader.errors.push({ field: 'distance', refusal: 'zero-move' });
      return null;
    }
    return {
      spec: { kind: 'move', dx, dy } as DialogTransform,
      derived: { horizontal: fmt(dx), vertical: fmt(dy) },
    };
  }
  const dx = reader.number('horizontal', fields.horizontal, false) ?? 0;
  const dy = reader.number('vertical', fields.vertical, false) ?? 0;
  if (reader.errors.length > 0) return null;
  if (Math.abs(dx) > MAX_MOVE_POINTS || Math.abs(dy) > MAX_MOVE_POINTS) {
    reader.errors.push({
      field: Math.abs(dx) > MAX_MOVE_POINTS ? 'horizontal' : 'vertical',
      refusal: 'distance-out-of-range',
    });
    return null;
  }
  if (dx === 0 && dy === 0) {
    reader.errors.push({ field: 'horizontal', refusal: 'zero-move' });
    return null;
  }
  return {
    spec: { kind: 'move', dx, dy } as DialogTransform,
    derived: {
      distance: fmt(Math.hypot(dx, dy)),
      angle: fmt((Math.atan2(dy, dx) * 180) / Math.PI),
    },
  };
}

function resolveScale(fields: TransformDialogFields, reader: FieldReader) {
  let scaleX: number | null;
  let scaleY: number | null;
  if (fields.uniform) {
    const uniform = reader.number('uniformScale', fields.uniformScale ?? fields.scaleX, true);
    scaleX = uniform;
    scaleY = uniform;
  } else {
    scaleX = reader.number('scaleX', fields.scaleX, false) ?? 100;
    scaleY = reader.number('scaleY', fields.scaleY, false) ?? 100;
  }
  if (scaleX === null || scaleY === null || reader.errors.length > 0) return null;
  for (const [field, value] of [
    ['scaleX', scaleX],
    ['scaleY', scaleY],
  ] as const) {
    if (value === 0)
      reader.errors.push({ field: fields.uniform ? 'uniformScale' : field, refusal: 'zero-scale' });
    else if (Math.abs(value) > MAX_SCALE_PERCENT)
      reader.errors.push({
        field: fields.uniform ? 'uniformScale' : field,
        refusal: 'scale-out-of-range',
      });
  }
  if (reader.errors.length > 0) return null;
  if (scaleX === 100 && scaleY === 100) {
    reader.errors.push({
      field: fields.uniform ? 'uniformScale' : 'scaleX',
      refusal: 'identity-scale',
    });
    return null;
  }
  return {
    spec: { kind: 'scale', scaleX, scaleY } as DialogTransform,
    derived: { scaleX: fmt(scaleX), scaleY: fmt(scaleY), uniformScale: fmt(scaleX) },
  };
}

type ResolvedFields = { spec: DialogTransform; derived: Record<string, string> } | null;

function resolveRotate(fields: TransformDialogFields, reader: FieldReader): ResolvedFields {
  const angle = reader.number('angle', fields.angle, true);
  if (angle === null) return null;
  const normalized = ((angle % 360) + 360) % 360;
  if (normalized === 0) {
    reader.errors.push({ field: 'angle', refusal: 'zero-rotation' });
    return null;
  }
  const signed = normalized > 180 ? normalized - 360 : normalized;
  return { spec: { kind: 'rotate', angle: signed }, derived: { angle: fmt(signed) } };
}

function resolveReflect(fields: TransformDialogFields, reader: FieldReader): ResolvedFields {
  const axis = fields.axis ?? 'horizontal';
  if (axis === 'horizontal' || axis === 'vertical')
    return { spec: { kind: 'reflect', axis }, derived: { axis } };
  if (axis !== 'angle') {
    reader.errors.push({ field: 'axis', refusal: 'unknown-axis' });
    return null;
  }
  const angle = reader.number('angle', fields.angle, true);
  return angle === null
    ? null
    : { spec: { kind: 'reflect', axis: 'angle', angle }, derived: { axis, angle: fmt(angle) } };
}

function resolveShear(fields: TransformDialogFields, reader: FieldReader): ResolvedFields {
  const axis = fields.axis ?? 'horizontal';
  const angle = reader.number('angle', fields.angle, true);
  if (axis !== 'horizontal' && axis !== 'vertical') {
    reader.errors.push({ field: 'axis', refusal: 'unknown-axis' });
    return null;
  }
  if (angle === null) return null;
  if (angle === 0) reader.errors.push({ field: 'angle', refusal: 'zero-shear' });
  else if (Math.abs(angle) >= 90)
    reader.errors.push({ field: 'angle', refusal: 'shear-angle-out-of-range' });
  else return { spec: { kind: 'shear', angle, axis }, derived: { axis, angle: fmt(angle) } };
  return null;
}

/**
 * Resolve raw dialog fields to a transform. All field errors are
 * collected (never just the first) so the dialog can mark every bad
 * field at once; `derived` carries synced paired-field values.
 */
export function resolveTransformDialogFields(
  kind: TransformDialogKind,
  fields: TransformDialogFields,
  placement: { pivot?: Vec | undefined; referencePoint?: ReferencePoint | undefined } = {},
): TransformDialogResolution {
  const options: DialogTransformOptions = {
    pivot: placement.pivot,
    referencePoint: placement.referencePoint,
    copy: fields.copy ?? false,
    scaleStrokes: fields.scaleStrokes ?? false,
    transformFills: fields.transformFills ?? true,
  };
  if (
    placement.pivot &&
    (!Number.isFinite(placement.pivot.x) || !Number.isFinite(placement.pivot.y))
  ) {
    return {
      ok: false,
      spec: null,
      options,
      derived: {},
      errors: [{ field: 'pivot', refusal: 'invalid-pivot' }],
    };
  }
  const reader = new FieldReader();
  let resolved: { spec: DialogTransform; derived: Record<string, string> } | null = null;

  switch (kind) {
    case 'move':
      resolved = resolveMove(fields, reader);
      break;
    case 'scale':
      resolved = resolveScale(fields, reader);
      break;
    case 'rotate':
      resolved = resolveRotate(fields, reader);
      break;
    case 'reflect':
      resolved = resolveReflect(fields, reader);
      break;
    case 'shear':
      resolved = resolveShear(fields, reader);
      break;
  }
  if (!resolved || reader.errors.length > 0) {
    return { ok: false, spec: null, options, derived: {}, errors: reader.errors };
  }
  return { ok: true, spec: resolved.spec, options, derived: resolved.derived, errors: [] };
}

/** Field strings for reopening a dialog on an existing transform. */
export function formatTransformDialogFields(spec: DialogTransform): TransformDialogFields {
  switch (spec.kind) {
    case 'move':
      return {
        horizontal: fmt(spec.dx),
        vertical: fmt(spec.dy),
        distance: fmt(Math.hypot(spec.dx, spec.dy)),
        angle: fmt((Math.atan2(spec.dy, spec.dx) * 180) / Math.PI),
      };
    case 'rotate':
      return { angle: fmt(spec.angle) };
    case 'reflect':
      return spec.axis === 'angle'
        ? { axis: 'angle', angle: fmt(spec.angle ?? 0) }
        : { axis: spec.axis };
    case 'scale':
      return {
        scaleX: fmt(spec.scaleX),
        scaleY: fmt(spec.scaleY),
        uniform: spec.scaleX === spec.scaleY,
        uniformScale: fmt(spec.scaleX),
      };
    case 'shear':
      return { angle: fmt(spec.angle), axis: spec.axis };
  }
}

export interface TransformDialogPreview {
  ok: boolean;
  /** Named refusal when nothing previewed; null on success. */
  refusal: string | null;
  errors: TransformDialogFieldError[];
  spec: DialogTransform | null;
  derived: Record<string, string>;
  /** Per-node preview bounds, in selection order. */
  bounds: Rect[];
  /** Union of preview bounds; null when nothing previewed. */
  union: Rect | null;
}

/**
 * Live-preview a dialog transform: resolve fields, apply to a copy of
 * the selection (never the document, never the copy option — preview
 * shows where the artwork lands), and report bounds for the overlay.
 */
export function previewTransformDialog(
  doc: VectorDocument,
  ids: string[],
  kind: TransformDialogKind,
  fields: TransformDialogFields,
  placement: { pivot?: Vec | undefined; referencePoint?: ReferencePoint | undefined } = {},
): TransformDialogPreview {
  const refuse = (
    refusal: string,
    errors: TransformDialogFieldError[] = [],
  ): TransformDialogPreview => ({
    ok: false,
    refusal,
    errors,
    spec: null,
    derived: {},
    bounds: [],
    union: null,
  });
  if (ids.length === 0) return refuse('no-selection');
  const targets = doc.nodes.filter((n) => ids.includes(n.id));
  if (targets.length === 0) return refuse('selection-not-found');
  if (targets.every((n) => n.locked)) return refuse('selection-locked');

  const resolution = resolveTransformDialogFields(kind, fields, placement);
  if (!resolution.ok) return refuse('invalid-fields', resolution.errors);

  const preview = applyDialogTransform(doc, ids, resolution.spec, {
    ...resolution.options,
    copy: false,
  });
  const moved = preview.document.nodes.filter((n) => ids.includes(n.id));
  return {
    ok: true,
    refusal: null,
    errors: [],
    spec: resolution.spec,
    derived: resolution.derived,
    bounds: moved.map((n) => nodeBounds(n)),
    union: boundsOf(moved, 'geometric'),
  };
}
