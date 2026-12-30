/**
 * Transform tool drag engine (parity §14, PLAN row 40): the pointer
 * semantics behind Rotate (R), Reflect (O), Scale (S), Shear and Free
 * Transform (E) — drag geometry, Shift constraint, Alt-copy, and the
 * Alt-click "set pivot + open dialog" gesture. Pure, shared
 * client/server; canvas pointer wiring consumes these results.
 *
 * Every drag resolves to the same DialogTransform the numeric dialogs
 * produce, so preview, commit, copy and Transform Again all share one
 * application path (`applyDialogTransform`). Degenerate drags (pointer
 * on the pivot, zero-length axis) refuse by name instead of applying a
 * silent identity.
 */

import type { Rect } from './artboard-view';
import type {
  Vec,
  VectorDocument,
} from './model';
import {
  applyDialogTransform,
  type DialogTransform,
  freeDistort,
} from './transform-system';
export type TransformTool = 'rotate' | 'reflect' | 'scale' | 'shear' | 'free-transform';

export interface TransformToolModifiers {
  /** Constrain: 45° steps (rotate/reflect/shear), uniform (scale). */
  shift?: boolean | undefined;
  /** Alt during a drag transforms a copy, leaving the original. */
  alt?: boolean | undefined;
  /** Free Transform: Ctrl = perspective distort. */
  ctrl?: boolean | undefined;
}

export interface TransformToolDrag {
  tool: TransformTool;
  /** Tool pivot (Alt-click point, else selection centre). */
  pivot: Vec;
  start: Vec;
  current: Vec;
  modifiers?: TransformToolModifiers | undefined;
  /** Free Transform only: selection bounds + dragged corner 0..3 (TL,TR,BR,BL). */
  bounds?: Rect | undefined;
  corner?: number | undefined;
  scaleStrokes?: boolean | undefined;
}

export type TransformToolResolution =
  | { ok: true; spec: DialogTransform; copy: boolean; quad: null }
  | {
      ok: true;
      spec: null;
      copy: boolean;
      quad: [Vec, Vec, Vec, Vec];
      mode: 'free-distort' | 'perspective';
    }
  | { ok: false; refusal: string };

const EPS = 1e-9;
const finiteVec = (v: Vec): boolean => Number.isFinite(v.x) && Number.isFinite(v.y);
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
const angleOf = (v: Vec): number => (Math.atan2(v.y, v.x) * 180) / Math.PI;

/** Normalize to (-180, 180]. */
export function normalizeAngle(angle: number): number {
  let a = angle % 360;
  if (a <= -180) a += 360;
  if (a > 180) a -= 360;
  return a;
}

const snap45 = (angle: number): number => normalizeAngle(Math.round(angle / 45) * 45);

interface DragContext {
  drag: TransformToolDrag;
  shift: boolean;
  copy: boolean;
  fromStart: Vec;
  fromCurrent: Vec;
}

const refuse = (refusal: string): TransformToolResolution => ({ ok: false, refusal });
const specResult = (spec: DialogTransform, copy: boolean): TransformToolResolution => ({
  ok: true,
  spec,
  copy,
  quad: null,
});

function resolveRotate(ctx: DragContext): TransformToolResolution {
  if (Math.hypot(ctx.fromStart.x, ctx.fromStart.y) < EPS) return refuse('drag-starts-on-pivot');
  if (Math.hypot(ctx.fromCurrent.x, ctx.fromCurrent.y) < EPS) return refuse('drag-ends-on-pivot');
  let angle = normalizeAngle(angleOf(ctx.fromCurrent) - angleOf(ctx.fromStart));
  if (ctx.shift) angle = snap45(angle);
  return angle === 0 ? refuse('zero-rotation') : specResult({ kind: 'rotate', angle }, ctx.copy);
}

function resolveReflect(ctx: DragContext): TransformToolResolution {
  // The drag defines the mirror axis: the line through the pivot in
  // the direction the pointer is dragged to.
  if (Math.hypot(ctx.fromCurrent.x, ctx.fromCurrent.y) < EPS) {
    return refuse('reflect-axis-undefined');
  }
  let angle = angleOf(ctx.fromCurrent);
  if (ctx.shift) angle = snap45(angle);
  return specResult({ kind: 'reflect', axis: 'angle', angle: normalizeAngle(angle) }, ctx.copy);
}

function resolveScale(ctx: DragContext): TransformToolResolution {
  const { fromStart, fromCurrent } = ctx;
  if (Math.abs(fromStart.x) < EPS && Math.abs(fromStart.y) < EPS) {
    return refuse('drag-starts-on-pivot');
  }
  // An axis the drag started on the pivot line for cannot scale;
  // it stays at 100% rather than dividing by zero.
  let scaleX = Math.abs(fromStart.x) < EPS ? 100 : (fromCurrent.x / fromStart.x) * 100;
  let scaleY = Math.abs(fromStart.y) < EPS ? 100 : (fromCurrent.y / fromStart.y) * 100;
  if (ctx.shift) {
    const startDist = Math.hypot(fromStart.x, fromStart.y);
    const uniform = (Math.hypot(fromCurrent.x, fromCurrent.y) / startDist) * 100;
    // Keep the flip sign each axis earned crossing the pivot.
    scaleX = Math.sign(scaleX || 1) * uniform;
    scaleY = Math.sign(scaleY || 1) * uniform;
  }
  if (scaleX === 0 || scaleY === 0) return refuse('zero-scale');
  if (scaleX === 100 && scaleY === 100) return refuse('identity-scale');
  return specResult({ kind: 'scale', scaleX, scaleY }, ctx.copy);
}

function resolveShear(ctx: DragContext): TransformToolResolution {
  const { start, current } = ctx.drag;
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return refuse('zero-shear');
  // Dominant drag direction picks the axis; the shear angle is the
  // drag offset over the pointer's distance from the pivot on the
  // perpendicular axis (Illustrator shears more the farther out
  // the drag starts from the pivot line).
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const lever = horizontal ? ctx.fromStart.y : ctx.fromStart.x;
  if (Math.abs(lever) < EPS) return refuse('shear-lever-zero');
  let angle = (Math.atan((horizontal ? dx : dy) / lever) * 180) / Math.PI;
  if (ctx.shift) angle = snap45(angle);
  if (angle === 0) return refuse('zero-shear');
  return specResult(
    { kind: 'shear', angle, axis: horizontal ? 'horizontal' : 'vertical' },
    ctx.copy,
  );
}

function resolveFreeTransform(ctx: DragContext): TransformToolResolution {
  const { drag } = ctx;
  const bounds = drag.bounds;
  const corner = drag.corner;
  if (!bounds || corner === undefined || corner < 0 || corner > 3) {
    return refuse('free-transform-needs-bounds-corner');
  }
  const corners: [Vec, Vec, Vec, Vec] = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
  ];
  if (!(drag.modifiers?.ctrl ?? false)) {
    // Plain corner drag scales about the opposite corner.
    return resolveTransformToolDrag({
      ...drag,
      tool: 'scale',
      pivot: corners[(corner + 2) % 4] as Vec,
      start: corners[corner] as Vec,
    });
  }
  const grabbed = corners[corner] as Vec;
  const delta = sub(drag.current, grabbed);
  if (Math.abs(delta.x) < EPS && Math.abs(delta.y) < EPS) return refuse('zero-distort');
  const quad = corners.map((c) => ({ ...c })) as [Vec, Vec, Vec, Vec];
  quad[corner] = { x: drag.current.x, y: drag.current.y };
  if (ctx.copy) {
    // Ctrl+Alt = free distort: only the dragged corner moves.
    return { ok: true, spec: null, copy: false, quad, mode: 'free-distort' };
  }
  // Ctrl alone = perspective: the two adjacent corners mirror the
  // dragged corner's movement along their shared edges, so the far
  // edge stays put and the near edge foreshortens.
  for (const adjacent of [(corner + 1) % 4, (corner + 3) % 4]) {
    const a = quad[adjacent] as Vec;
    const sharesX = Math.abs(a.x - grabbed.x) < EPS;
    quad[adjacent] = sharesX ? { x: a.x - delta.x, y: a.y } : { x: a.x, y: a.y - delta.y };
  }
  return { ok: true, spec: null, copy: false, quad, mode: 'perspective' };
}

/**
 * Resolve a tool drag to a dialog transform (or a distort quad for
 * Free Transform with Ctrl / Ctrl+Alt). Shift constrains, Alt copies.
 */
export function resolveTransformToolDrag(drag: TransformToolDrag): TransformToolResolution {
  const { tool, pivot, start, current } = drag;
  if (!finiteVec(pivot) || !finiteVec(start) || !finiteVec(current)) {
    return refuse('non-finite-pointer');
  }
  const ctx: DragContext = {
    drag,
    shift: drag.modifiers?.shift ?? false,
    copy: drag.modifiers?.alt ?? false,
    fromStart: sub(start, pivot),
    fromCurrent: sub(current, pivot),
  };
  switch (tool) {
    case 'rotate':
      return resolveRotate(ctx);
    case 'reflect':
      return resolveReflect(ctx);
    case 'scale':
      return resolveScale(ctx);
    case 'shear':
      return resolveShear(ctx);
    case 'free-transform':
      return resolveFreeTransform(ctx);
  }
}

export interface TransformToolClick {
  action: 'begin-drag' | 'set-pivot-open-dialog';
  tool: TransformTool;
  pivot: Vec;
  /** Dialog the Alt-click opens; null for a plain drag start. */
  dialog: 'rotate' | 'reflect' | 'scale' | 'shear' | null;
}

/**
 * Alt-click with a transform tool sets the pivot at the click point
 * and opens that tool's numeric dialog; a plain click begins a drag
 * about the current pivot. Free Transform has no dialog, so Alt-click
 * only re-pivots.
 */
export function resolveTransformToolClick(
  tool: TransformTool,
  point: Vec,
  currentPivot: Vec,
  alt: boolean,
): TransformToolClick {
  if (!alt) return { action: 'begin-drag', tool, pivot: currentPivot, dialog: null };
  const dialog = tool === 'free-transform' ? null : tool;
  return { action: 'set-pivot-open-dialog', tool, pivot: point, dialog };
}

export interface TransformToolApplyResult {
  document: VectorDocument;
  nodeIds: string[];
  resolution: TransformToolResolution;
}

/** Commit a resolved drag to the selection (preview = resolve only). */
export function applyTransformToolDrag(
  doc: VectorDocument,
  ids: string[],
  drag: TransformToolDrag,
): TransformToolApplyResult {
  const resolution = resolveTransformToolDrag(drag);
  if (!resolution.ok) return { document: doc, nodeIds: ids, resolution };
  if (ids.length === 0) {
    return { document: doc, nodeIds: ids, resolution: { ok: false, refusal: 'no-selection' } };
  }
  if (resolution.quad) {
    return {
      document: freeDistort(doc, ids, resolution.quad),
      nodeIds: ids,
      resolution,
    };
  }
  const result = applyDialogTransform(doc, ids, resolution.spec, {
    pivot: drag.pivot,
    copy: resolution.copy,
    scaleStrokes: drag.scaleStrokes,
  });
  return { document: result.document, nodeIds: result.nodeIds, resolution };
}
