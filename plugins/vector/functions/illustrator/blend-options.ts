/**
 * Blend Options engine (parity §14, PLAN row 40): the field layer of
 * Object > Blend > Blend Options — spacing mode (Smooth Color /
 * Specified Steps / Specified Distance), steps, distance and
 * orientation (Align to Page / Align to Path). Raw field values, unit
 * expressions included for distance (`10mm+5pt`), resolve against the
 * blend's current spec with every invalid field named instead of a
 * silent clamp or no-op; preview reports the resulting intermediate
 * count and actual spacing without mutating the document, and apply
 * refuses by name for a missing, non-blend or locked target. Pure,
 * shared client/server; dialog rendering consumes these results.
 */

import {
  blendStepCount,
  MAX_BLEND_STEPS,
} from './containers';
import {
  type BlendSpec,
  nodeBounds,
  type VectorDocument,
  type VectorNode,
} from './model';
import { parseUnitExpression } from './transform-system';
export { MAX_BLEND_STEPS };
export const MAX_BLEND_DISTANCE = 1_000_000;

export type BlendSpacing = BlendSpec['spacing'];
export type BlendOrientation = BlendSpec['orientation'];

export interface BlendOptionsFields {
  /** `smooth-color` | `specified-steps` | `specified-distance`, or the dialog label. */
  spacing?: string | undefined;
  /** Specified Steps count: integer 0..MAX_BLEND_STEPS. */
  steps?: string | number | undefined;
  /** Specified Distance: points, or a unit expression (`10mm+5pt`). */
  distance?: string | number | undefined;
  /** `page` | `path`, or the dialog label `align-to-page` / `align-to-path`. */
  orientation?: string | undefined;
}

export interface BlendOptionsFieldError {
  field: string;
  refusal: string;
}

export type BlendOptionsResolution =
  | { ok: true; spec: BlendSpec; errors: []; warnings: string[] }
  | { ok: false; spec: null; errors: BlendOptionsFieldError[]; warnings: string[] };

export interface BlendOptionsPreview {
  /** Intermediate objects the spacing mode produces between the sources. */
  stepCount: number;
  /** Sources + intermediates. */
  objectCount: number;
  /** Centre-to-centre distance between the two source objects, points. */
  centreDistance: number;
  /** Even spacing between consecutive objects along the spine, points. */
  actualSpacing: number;
  /** Parameter of each intermediate, 0 = first source, 1 = second. */
  intermediateTs: number[];
  orientation: BlendOrientation;
  /** True when Align to Path can rotate intermediates (a spine exists). */
  orientationEffective: boolean;
}

export type BlendOptionsResult =
  | {
      ok: true;
      document: VectorDocument;
      spec: BlendSpec;
      preview: BlendOptionsPreview;
      warnings: string[];
    }
  | { ok: false; document: VectorDocument; refusal: string; errors: BlendOptionsFieldError[] };

const SPACING_ALIASES: Record<string, BlendSpacing> = {
  'smooth-color': 'smooth-color',
  'smooth colour': 'smooth-color',
  'smooth color': 'smooth-color',
  'specified-steps': 'specified-steps',
  'specified steps': 'specified-steps',
  'specified-distance': 'specified-distance',
  'specified distance': 'specified-distance',
};

const ORIENTATION_ALIASES: Record<string, BlendOrientation> = {
  page: 'page',
  'align-to-page': 'page',
  'align to page': 'page',
  path: 'path',
  'align-to-path': 'path',
  'align to path': 'path',
};

/** Named validation of a whole spec; empty list means usable. */
export function validateBlendSpec(spec: BlendSpec): BlendOptionsFieldError[] {
  const errors: BlendOptionsFieldError[] = [];
  if (!SPACING_ALIASES[spec.spacing])
    errors.push({ field: 'spacing', refusal: `unknown blend spacing "${spec.spacing}"` });
  if (!ORIENTATION_ALIASES[spec.orientation])
    errors.push({
      field: 'orientation',
      refusal: `unknown blend orientation "${spec.orientation}"`,
    });
  if (!Number.isInteger(spec.steps) || spec.steps < 0 || spec.steps > MAX_BLEND_STEPS)
    errors.push({
      field: 'steps',
      refusal: `blend steps must be an integer from 0 to ${MAX_BLEND_STEPS}, got ${spec.steps}`,
    });
  if (!Number.isFinite(spec.distance) || spec.distance <= 0 || spec.distance > MAX_BLEND_DISTANCE)
    errors.push({
      field: 'distance',
      refusal: `blend distance must be over 0 and at most ${MAX_BLEND_DISTANCE}pt, got ${spec.distance}`,
    });
  return errors;
}

/** Fields the chosen spacing mode ignores are named, not silently dropped. */
function blendOptionsWarnings(spec: BlendSpec, fields: BlendOptionsFields): string[] {
  const warnings: string[] = [];
  if (
    spec.spacing === 'smooth-color' &&
    (fields.steps !== undefined || fields.distance !== undefined)
  )
    warnings.push(
      'smooth-color spacing derives its step count from the source colours; steps/distance fields are stored but unused',
    );
  if (spec.spacing === 'specified-steps' && fields.distance !== undefined)
    warnings.push(
      'specified-steps spacing ignores the distance field; it is stored for when the mode changes',
    );
  if (spec.spacing === 'specified-distance' && fields.steps !== undefined)
    warnings.push(
      'specified-distance spacing ignores the steps field; it is stored for when the mode changes',
    );
  if (spec.orientation === 'path' && !spec.spine)
    warnings.push(
      'align-to-path has no spine to follow yet; intermediates stay page-aligned until a spine is replaced in',
    );
  return warnings;
}

/**
 * Resolve dialog fields against the current spec. Absent fields keep
 * their current value (so a persisted junk value can be repaired by
 * supplying that field); spine and reverse-spine state are preserved.
 */
export function resolveBlendOptions(
  current: BlendSpec,
  fields: BlendOptionsFields,
): BlendOptionsResolution {
  const errors: BlendOptionsFieldError[] = [];
  const spec: BlendSpec = { ...current };

  if (fields.spacing !== undefined) {
    const spacing = SPACING_ALIASES[fields.spacing.trim().toLowerCase()];
    if (spacing) spec.spacing = spacing;
    else
      errors.push({
        field: 'spacing',
        refusal: `unknown blend spacing "${fields.spacing}"; use smooth-color, specified-steps or specified-distance`,
      });
  }
  if (fields.orientation !== undefined) {
    const orientation = ORIENTATION_ALIASES[fields.orientation.trim().toLowerCase()];
    if (orientation) spec.orientation = orientation;
    else
      errors.push({
        field: 'orientation',
        refusal: `unknown blend orientation "${fields.orientation}"; use page or path`,
      });
  }
  if (fields.steps !== undefined) {
    const steps =
      typeof fields.steps === 'number' ? fields.steps : Number(fields.steps.trim() || Number.NaN);
    if (Number.isInteger(steps) && steps >= 0 && steps <= MAX_BLEND_STEPS) spec.steps = steps;
    else
      errors.push({
        field: 'steps',
        refusal: `blend steps must be an integer from 0 to ${MAX_BLEND_STEPS}, got "${fields.steps}"`,
      });
  }
  if (fields.distance !== undefined) {
    const distance =
      typeof fields.distance === 'number' ? fields.distance : parseUnitExpression(fields.distance);
    if (distance !== null && distance > 0 && distance <= MAX_BLEND_DISTANCE)
      spec.distance = distance;
    else
      errors.push({
        field: 'distance',
        refusal: `blend distance must be over 0 and at most ${MAX_BLEND_DISTANCE}pt, got "${fields.distance}"`,
      });
  }

  const warnings = blendOptionsWarnings(spec, fields);

  errors.push(
    ...validateBlendSpec(spec).filter((e) => !errors.some((seen) => seen.field === e.field)),
  );
  return errors.length > 0
    ? { ok: false, spec: null, errors, warnings }
    : { ok: true, spec, errors: [], warnings };
}

function blendGroup(
  doc: VectorDocument,
  id: string,
): { node: Extract<VectorNode, { kind: 'group' }>; spec: BlendSpec } | { refusal: string } {
  const node = doc.nodes.find((n) => n.id === id);
  if (!node) return { refusal: `no object with id "${id}"` };
  if (node.kind !== 'group' || !node.blend)
    return { refusal: `object "${id}" is not a blend; Blend Options needs a blend group` };
  if (node.children.length < 2)
    return { refusal: `blend "${id}" has fewer than two source objects` };
  return { node, spec: node.blend };
}

function previewFor(
  doc: VectorDocument,
  node: Extract<VectorNode, { kind: 'group' }>,
  spec: BlendSpec,
): BlendOptionsPreview {
  const [first, second] = node.children;
  const stepCount = first && second ? blendStepCount(spec, first, second, doc) : 0;
  const centreOf = (n: VectorNode) => {
    const b = nodeBounds(n);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const centreDistance =
    first && second
      ? Math.hypot(centreOf(second).x - centreOf(first).x, centreOf(second).y - centreOf(first).y)
      : 0;
  return {
    stepCount,
    objectCount: stepCount + 2,
    centreDistance,
    actualSpacing: centreDistance / (stepCount + 1),
    intermediateTs: Array.from({ length: stepCount }, (_, i) => (i + 1) / (stepCount + 1)),
    orientation: spec.orientation,
    orientationEffective: spec.orientation === 'page' || Boolean(spec.spine),
  };
}

/** Preview resolved Blend Options on a blend group; never mutates. */
export function previewBlendOptions(
  doc: VectorDocument,
  id: string,
  fields: BlendOptionsFields,
): BlendOptionsResult {
  const found = blendGroup(doc, id);
  if ('refusal' in found) return { ok: false, document: doc, refusal: found.refusal, errors: [] };
  const resolved = resolveBlendOptions(found.spec, fields);
  if (!resolved.ok)
    return {
      ok: false,
      document: doc,
      refusal: resolved.errors.map((e) => e.refusal).join('; '),
      errors: resolved.errors,
    };
  return {
    ok: true,
    document: doc,
    spec: resolved.spec,
    preview: previewFor(doc, found.node, resolved.spec),
    warnings: resolved.warnings,
  };
}

/** Apply resolved Blend Options; locked blends refuse by name. */
export function applyBlendOptions(
  doc: VectorDocument,
  id: string,
  fields: BlendOptionsFields,
): BlendOptionsResult {
  const found = blendGroup(doc, id);
  if ('refusal' in found) return { ok: false, document: doc, refusal: found.refusal, errors: [] };
  if (found.node.locked)
    return { ok: false, document: doc, refusal: `blend "${id}" is locked`, errors: [] };
  const previewed = previewBlendOptions(doc, id, fields);
  if (!previewed.ok) return previewed;
  return {
    ...previewed,
    document: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === id && n.kind === 'group' ? { ...n, blend: previewed.spec } : n,
      ),
    },
  };
}
