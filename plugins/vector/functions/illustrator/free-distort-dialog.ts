/**
 * Free Distort dialog engine (parity §17, PLAN row 40): the four-corner
 * dialog model behind Effect > Distort & Transform > Free Distort.
 * Corners are normalised to the selection bounds (TL TR BR BL, matching
 * the `free-distort` live effect); the dialog edits them by drag or by
 * numeric percent fields. Pure, shared client/server; the modal surface
 * and its preview canvas remain UI work, this module owns the state,
 * validation, field model and preview geometry so both agree.
 *
 * Refusals are named, never silent: a self-intersecting (bow-tie) quad
 * or a degenerate (zero-area / collapsed-edge) quad cannot be applied,
 * because the bilinear evaluation in effects.ts would fold the artwork.
 * Concave quads are legal (Illustrator allows them) and reported as
 * such so the dialog can warn without blocking.
 */

import type {
  LiveEffect,
  Vec,
} from './model';
export type FreeDistortCornerId = 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left';
export type FreeDistortCorners = [Vec, Vec, Vec, Vec];

export const FREE_DISTORT_CORNER_IDS: readonly FreeDistortCornerId[] = [
  'top-left',
  'top-right',
  'bottom-right',
  'bottom-left',
];

/** Dialog drag range: corners may leave the box, but not run away. */
export const FREE_DISTORT_MIN = -1;
export const FREE_DISTORT_MAX = 2;

const IDENTITY: FreeDistortCorners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export function identityFreeDistortCorners(): FreeDistortCorners {
  return IDENTITY.map((c) => ({ ...c })) as FreeDistortCorners;
}

/** The catalog default (trapezoid) the effect starts from. */
export function defaultFreeDistortCorners(): FreeDistortCorners {
  return [
    { x: 0.1, y: 0 },
    { x: 0.9, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
}

const clamp = (v: number): number => Math.min(FREE_DISTORT_MAX, Math.max(FREE_DISTORT_MIN, v));

const finiteCorner = (c: Vec): boolean => Number.isFinite(c.x) && Number.isFinite(c.y);

/** Clamp every corner into the dialog range; non-finite becomes identity. */
export function normalizeFreeDistortCorners(corners: readonly Vec[]): FreeDistortCorners {
  return IDENTITY.map((fallback, i) => {
    const c = corners[i];
    return c && finiteCorner(c) ? { x: clamp(c.x), y: clamp(c.y) } : { ...fallback };
  }) as FreeDistortCorners;
}

export interface FreeDistortValidation {
  ok: boolean;
  /** Named refusal when `ok` is false. */
  refusal: string | null;
  /** Signed area in normalised units; identity quad = 1 (y-down order). */
  signedArea: number;
  concave: boolean;
  selfIntersecting: boolean;
}

const cross = (a: Vec, b: Vec, c: Vec): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function segmentsCross(p1: Vec, p2: Vec, p3: Vec, p4: Vec): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function validateFreeDistortCorners(corners: readonly Vec[]): FreeDistortValidation {
  const [tl, tr, br, bl] = normalizeFreeDistortCorners(corners);
  const quad = [tl, tr, br, bl];
  let twiceArea = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i] as Vec;
    const b = quad[(i + 1) % 4] as Vec;
    twiceArea += a.x * b.y - b.x * a.y;
  }
  const signedArea = twiceArea / 2;
  const selfIntersecting = segmentsCross(tl, tr, br, bl) || segmentsCross(tr, br, bl, tl);
  const turns = quad.map((c, i) => cross(quad[(i + 3) % 4] as Vec, c, quad[(i + 1) % 4] as Vec));
  const concave = !selfIntersecting && turns.some((t) => t > 1e-9) && turns.some((t) => t < -1e-9);
  const collapsedEdge = quad.some((c, i) => {
    const next = quad[(i + 1) % 4] as Vec;
    return Math.hypot(next.x - c.x, next.y - c.y) < 1e-6;
  });
  if (selfIntersecting) {
    return {
      ok: false,
      refusal: 'Free Distort corners cross each other (bow-tie quad); uncross them to apply',
      signedArea,
      concave: false,
      selfIntersecting,
    };
  }
  if (collapsedEdge || Math.abs(signedArea) < 1e-6) {
    return {
      ok: false,
      refusal: 'Free Distort quad is degenerate (collapsed edge or zero area)',
      signedArea,
      concave,
      selfIntersecting,
    };
  }
  return { ok: true, refusal: null, signedArea, concave, selfIntersecting };
}

export interface FreeDistortDialogField {
  id: FreeDistortCornerId;
  label: string;
  /** Percent of selection width/height, as shown in numeric fields. */
  xPercent: number;
  yPercent: number;
  /** Absolute points when bounds are supplied, else null. */
  xPt: number | null;
  yPt: number | null;
  moved: boolean;
}

export interface FreeDistortBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LABELS: Record<FreeDistortCornerId, string> = {
  'top-left': 'Top Left',
  'top-right': 'Top Right',
  'bottom-right': 'Bottom Right',
  'bottom-left': 'Bottom Left',
};

const round2 = (v: number): number => Math.round(v * 100) / 100;

export function freeDistortDialogFields(
  corners: readonly Vec[],
  bounds?: FreeDistortBounds,
): FreeDistortDialogField[] {
  const normalized = normalizeFreeDistortCorners(corners);
  return FREE_DISTORT_CORNER_IDS.map((id, i) => {
    const c = normalized[i] as Vec;
    const home = IDENTITY[i] as Vec;
    return {
      id,
      label: LABELS[id],
      xPercent: round2(c.x * 100),
      yPercent: round2(c.y * 100),
      xPt: bounds ? round2(bounds.x + c.x * bounds.width) : null,
      yPt: bounds ? round2(bounds.y + c.y * bounds.height) : null,
      moved: c.x !== home.x || c.y !== home.y,
    };
  });
}

/** Drag/numeric edit of one corner; returns a new corner set. */
export function setFreeDistortCorner(
  corners: readonly Vec[],
  id: FreeDistortCornerId,
  point: Vec,
): FreeDistortCorners {
  const next = normalizeFreeDistortCorners(corners);
  const index = FREE_DISTORT_CORNER_IDS.indexOf(id);
  if (index >= 0 && finiteCorner(point)) {
    next[index] = { x: clamp(point.x), y: clamp(point.y) };
  }
  return next;
}

/** Numeric percent field edit (dialog X/Y inputs). */
export function setFreeDistortCornerPercent(
  corners: readonly Vec[],
  id: FreeDistortCornerId,
  xPercent: number,
  yPercent: number,
): FreeDistortCorners {
  return setFreeDistortCorner(corners, id, { x: xPercent / 100, y: yPercent / 100 });
}

export function isIdentityFreeDistort(corners: readonly Vec[]): boolean {
  const normalized = normalizeFreeDistortCorners(corners);
  return normalized.every((c, i) => {
    const home = IDENTITY[i] as Vec;
    return c.x === home.x && c.y === home.y;
  });
}

/**
 * Bilinear preview mapping, identical to the `free-distort` evaluation
 * in effects.ts: normalised (u, v) in the selection box -> normalised
 * point in the distorted quad. The dialog preview grid uses this so it
 * cannot disagree with the applied effect.
 */
export function freeDistortPreviewPoint(corners: readonly Vec[], u: number, v: number): Vec {
  const [tl, tr, br, bl] = normalizeFreeDistortCorners(corners);
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
  const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
  return { x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v };
}

/** Distorted quad bounds in points, for dialog readout / fit. */
export function freeDistortResultBounds(
  corners: readonly Vec[],
  bounds: FreeDistortBounds,
): FreeDistortBounds {
  const pts = normalizeFreeDistortCorners(corners).map((c) => ({
    x: bounds.x + c.x * bounds.width,
    y: bounds.y + c.y * bounds.height,
  }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x: round2(x),
    y: round2(y),
    width: round2(Math.max(...xs) - x),
    height: round2(Math.max(...ys) - y),
  };
}

export interface FreeDistortDialogState {
  corners: FreeDistortCorners;
  fields: FreeDistortDialogField[];
  validation: FreeDistortValidation;
  identity: boolean;
  movedCorners: number;
  /** One-line dialog status; names refusal/concavity, never silent. */
  status: string;
}

export function freeDistortDialogState(
  corners: readonly Vec[],
  bounds?: FreeDistortBounds,
): FreeDistortDialogState {
  const normalized = normalizeFreeDistortCorners(corners);
  const fields = freeDistortDialogFields(normalized, bounds);
  const validation = validateFreeDistortCorners(normalized);
  const identity = isIdentityFreeDistort(normalized);
  const movedCorners = fields.filter((f) => f.moved).length;
  const status = !validation.ok
    ? (validation.refusal as string)
    : identity
      ? 'No distortion (identity corners)'
      : `${movedCorners} corner${movedCorners === 1 ? '' : 's'} moved${validation.concave ? '; concave quad' : ''}`;
  return { corners: normalized, fields, validation, identity, movedCorners, status };
}

/**
 * Build the live-effect payload for Apply. Refuses (throws, named) on an
 * invalid quad so a bow-tie can never reach the effect stack via dialog.
 */
export function freeDistortEffect(
  corners: readonly Vec[],
  id: string,
): Extract<LiveEffect, { kind: 'free-distort' }> {
  const validation = validateFreeDistortCorners(corners);
  if (!validation.ok) throw new Error(validation.refusal as string);
  return { id, visible: true, kind: 'free-distort', corners: normalizeFreeDistortCorners(corners) };
}
