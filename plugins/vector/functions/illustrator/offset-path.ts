/**
 * Offset Path dialog engine (parity §6, PLAN row 40): the field model
 * behind Object > Path > Offset Path and Effect > Path > Offset Path —
 * offset amount (unit expressions), joins (miter/round/bevel) and the
 * miter limit — plus join-aware offset geometry for closed polygons and
 * open polylines. Pure, shared client/server; dialog UI wiring remains.
 *
 * The live-effect evaluation in `effects.ts` (`offsetSubpaths`) offsets
 * without honouring the join; this engine is the join-aware geometry the
 * dialog and the server Clipper2 `offset` procedure agree on. Field
 * ranges match that procedure: delta ±10000, miter limit 1..100.
 */

import {
  flattenSubpath,
  type Subpath,
  type Vec,
} from './model';
import { parseUnitExpression } from './transform-system';
export type OffsetJoin = 'miter' | 'round' | 'bevel';

export interface OffsetPathOptions {
  /** Points; positive expands outward, negative insets. Never zero. */
  offset: number;
  join: OffsetJoin;
  /** Only honoured for miter joins; beyond it the join bevels. */
  miterLimit: number;
}

export const OFFSET_PATH_MAX = 10000;
export const OFFSET_MITER_LIMIT_MIN = 1;
export const OFFSET_MITER_LIMIT_MAX = 100;

/** Illustrator dialog defaults: 10 pt, miter joins, miter limit 4. */
export const defaultOffsetPathOptions = (): OffsetPathOptions => ({
  offset: 10,
  join: 'miter',
  miterLimit: 4,
});

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Coerce untrusted input (settings, procedure payloads) to valid options. */
export function normalizeOffsetPathOptions(input: unknown): OffsetPathOptions {
  const raw = (input ?? {}) as Record<string, unknown>;
  const defaults = defaultOffsetPathOptions();
  const offset = Number(raw.offset);
  const miterLimit = Number(raw.miterLimit);
  return {
    offset:
      Number.isFinite(offset) && offset !== 0
        ? clamp(offset, -OFFSET_PATH_MAX, OFFSET_PATH_MAX)
        : defaults.offset,
    join:
      raw.join === 'miter' || raw.join === 'round' || raw.join === 'bevel'
        ? raw.join
        : defaults.join,
    miterLimit: Number.isFinite(miterLimit)
      ? clamp(miterLimit, OFFSET_MITER_LIMIT_MIN, OFFSET_MITER_LIMIT_MAX)
      : defaults.miterLimit,
  };
}

/** The miter-limit field is enabled only for miter joins (Illustrator). */
export const offsetMiterLimitEnabled = (options: OffsetPathOptions): boolean =>
  options.join === 'miter';

export interface OffsetPathFields {
  /** Unit expression, e.g. `10pt`, `-2mm`, `0.25in+1pt`. */
  offset: string;
  join: OffsetJoin;
  /** Plain number entry; ignored unless the join is miter. */
  miterLimit: string;
}

export type OffsetPathParse =
  { options: OffsetPathOptions; refusal: null } | { options: null; refusal: string };

/**
 * Parse dialog fields fail-closed with a named refusal instead of
 * silently applying a different offset than the one typed.
 */
export function parseOffsetPathFields(fields: OffsetPathFields): OffsetPathParse {
  const offset = parseUnitExpression(fields.offset);
  if (offset === null) {
    return { options: null, refusal: `Offset "${fields.offset}" is not a valid length.` };
  }
  if (offset === 0) {
    return { options: null, refusal: 'Offset is zero; the path would not change.' };
  }
  if (Math.abs(offset) > OFFSET_PATH_MAX) {
    return {
      options: null,
      refusal: `Offset ${offset}pt exceeds the ±${OFFSET_PATH_MAX}pt limit.`,
    };
  }
  let miterLimit = defaultOffsetPathOptions().miterLimit;
  if (fields.join === 'miter' && fields.miterLimit.trim() !== '') {
    const parsed = Number(fields.miterLimit);
    if (!Number.isFinite(parsed)) {
      return {
        options: null,
        refusal: `Miter limit "${fields.miterLimit}" is not a number.`,
      };
    }
    if (parsed < OFFSET_MITER_LIMIT_MIN || parsed > OFFSET_MITER_LIMIT_MAX) {
      return {
        options: null,
        refusal: `Miter limit ${parsed} is outside ${OFFSET_MITER_LIMIT_MIN}–${OFFSET_MITER_LIMIT_MAX}.`,
      };
    }
    miterLimit = parsed;
  }
  return { options: { offset, join: fields.join, miterLimit }, refusal: null };
}

/** Menu/dialog summary, e.g. `Offset Path: 10pt, miter (limit 4)`. */
export function describeOffsetPath(options: OffsetPathOptions): string {
  const join = options.join === 'miter' ? `miter (limit ${options.miterLimit})` : options.join;
  return `Offset Path: ${options.offset}pt, ${join}`;
}

/** Field mapping for the server Clipper2 `illustrator.offset` procedure. */
export function offsetPathServerInput(options: OffsetPathOptions): {
  delta: number;
  join: OffsetJoin;
  miterLimit: number;
} {
  const normalized = normalizeOffsetPathOptions(options);
  return {
    delta: normalized.offset,
    join: normalized.join,
    miterLimit: normalized.miterLimit,
  };
}

// --- Join-aware offset geometry ---------------------------------------------

const signedArea = (points: Vec[]): number => {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Vec;
    const b = points[(i + 1) % points.length] as Vec;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
};

const dedupe = (points: Vec[], closed: boolean): Vec[] => {
  const kept: Vec[] = [];
  for (const point of points) {
    const prev = kept[kept.length - 1];
    if (!prev || Math.hypot(point.x - prev.x, point.y - prev.y) > 1e-9) {
      kept.push(point);
    }
  }
  if (closed && kept.length > 1) {
    const first = kept[0] as Vec;
    const last = kept[kept.length - 1] as Vec;
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 1e-9) kept.pop();
  }
  return kept;
};

/**
 * Offset points at one vertex. `n1`/`n2` are the unit outward normals of
 * the incoming/outgoing edges; `convex` says the offset edges diverge
 * there (join style applies) rather than intersect (trim to one point).
 */
function vertexOffset(
  point: Vec,
  n1: Vec,
  n2: Vec,
  convex: boolean,
  options: OffsetPathOptions,
): Vec[] {
  const d = options.offset;
  const q1 = { x: point.x + n1.x * d, y: point.y + n1.y * d };
  const q2 = { x: point.x + n2.x * d, y: point.y + n2.y * d };
  const dot = n1.x * n2.x + n1.y * n2.y;
  if (dot > 1 - 1e-9) return [q1]; // collinear edges
  // Intersection of the two offset lines (the miter point).
  const denom = 1 + dot;
  const miter =
    denom > 1e-9
      ? {
          x: point.x + ((n1.x + n2.x) / denom) * d,
          y: point.y + ((n1.y + n2.y) / denom) * d,
        }
      : null;
  if (!convex) return miter ? [miter] : [q1, q2];
  if (options.join === 'bevel') return [q1, q2];
  if (options.join === 'round') {
    const start = Math.atan2(q1.y - point.y, q1.x - point.x);
    let sweep = Math.atan2(q2.y - point.y, q2.x - point.x) - start;
    // Rotate the short way, in the direction the normals turn.
    const turn = n1.x * n2.y - n1.y * n2.x;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    if (turn !== 0 && Math.sign(sweep) !== Math.sign(turn)) {
      sweep += Math.sign(turn) * 2 * Math.PI;
    }
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 12)));
    const radius = Math.abs(d);
    const arc: Vec[] = [];
    for (let i = 0; i <= steps; i++) {
      const angle = start + (sweep * i) / steps;
      arc.push({
        x: point.x + Math.cos(angle) * radius,
        y: point.y + Math.sin(angle) * radius,
      });
    }
    return arc;
  }
  // Miter, bevelled when the spike exceeds the miter limit
  // (ratio of miter length to offset distance, as in Illustrator/CSS).
  if (!miter) return [q1, q2];
  const ratio = Math.hypot(miter.x - point.x, miter.y - point.y) / Math.abs(d);
  return ratio <= options.miterLimit ? [miter] : [q1, q2];
}

export type OffsetPathResult = { points: Vec[]; refusal: null } | { points: null; refusal: string };

/**
 * Offset a closed polygon (positive = outward regardless of winding) or
 * an open polyline (positive = the `offsetSubpaths` side convention).
 * An inset that collapses the polygon refuses by name instead of
 * returning a self-intersecting ring.
 */
export function offsetPolygon(
  input: Vec[],
  closed: boolean,
  options: OffsetPathOptions,
): OffsetPathResult {
  const normalized = normalizeOffsetPathOptions(options);
  const points = dedupe(
    input.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
    closed,
  );
  if (closed && points.length < 3) {
    return { points: null, refusal: 'Offset Path needs a closed path with at least 3 anchors.' };
  }
  if (!closed && points.length < 2) {
    return { points: null, refusal: 'Offset Path needs a path with at least 2 anchors.' };
  }
  const area = closed ? signedArea(points) : 0;
  if (closed && Math.abs(area) < 1e-9) {
    return { points: null, refusal: 'Offset Path cannot offset a zero-area closed path.' };
  }
  // Flattening subdivides straight edges; collinear points carry no
  // join, so drop them before offsetting (backtracking spikes stay).
  const simplified = points.filter((point, i) => {
    if (!closed && (i === 0 || i === points.length - 1)) return true;
    const prev = points[(i - 1 + points.length) % points.length] as Vec;
    const next = points[(i + 1) % points.length] as Vec;
    const e1 = { x: point.x - prev.x, y: point.y - prev.y };
    const e2 = { x: next.x - point.x, y: next.y - point.y };
    const cross = e1.x * e2.y - e1.y * e2.x;
    const scale = Math.hypot(e1.x, e1.y) * Math.hypot(e2.x, e2.y) || 1;
    return Math.abs(cross) / scale > 1e-9 || e1.x * e2.x + e1.y * e2.y < 0;
  });
  if (simplified.length >= (closed ? 3 : 2)) points.splice(0, points.length, ...simplified);
  // Winding sign makes positive offsets expand for either winding; open
  // polylines keep the fixed side convention (sign +1).
  const winding = closed ? Math.sign(area) : 1;
  const normal = (a: Vec, b: Vec): Vec => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: (winding * dy) / len, y: (-winding * dx) / len };
  };
  const out: Vec[] = [];
  /** [first, last] output index per input vertex, for collapse checks. */
  const ranges: [number, number][] = [];
  const count = points.length;
  for (let i = 0; i < count; i++) {
    const rangeStart = out.length;
    const point = points[i] as Vec;
    const prev = points[(i - 1 + count) % count] as Vec;
    const next = points[(i + 1) % count] as Vec;
    if (!closed && i === 0) {
      const n = normal(point, next);
      out.push({ x: point.x + n.x * normalized.offset, y: point.y + n.y * normalized.offset });
      ranges.push([rangeStart, out.length - 1]);
      continue;
    }
    if (!closed && i === count - 1) {
      const n = normal(prev, point);
      out.push({ x: point.x + n.x * normalized.offset, y: point.y + n.y * normalized.offset });
      ranges.push([rangeStart, out.length - 1]);
      continue;
    }
    const e1 = { x: point.x - prev.x, y: point.y - prev.y };
    const e2 = { x: next.x - point.x, y: next.y - point.y };
    const cross = e1.x * e2.y - e1.y * e2.x;
    const convex = cross * winding * Math.sign(normalized.offset) > 0;
    out.push(...vertexOffset(point, normal(prev, point), normal(point, next), convex, normalized));
    ranges.push([rangeStart, out.length - 1]);
  }
  const result = dedupe(out, closed);
  if (closed) {
    // A collapsing inset reverses at least one offset edge against its
    // original direction (area sign alone misses the crossed square).
    const reversed = points.some((point, i) => {
      const next = points[(i + 1) % count] as Vec;
      const from = out[ranges[i]?.[1] ?? 0] as Vec;
      const to = out[ranges[(i + 1) % count]?.[0] ?? 0] as Vec;
      const dot = (to.x - from.x) * (next.x - point.x) + (to.y - from.y) * (next.y - point.y);
      return dot < -1e-9;
    });
    const resultArea = signedArea(result);
    if (reversed || result.length < 3 || Math.sign(resultArea) !== Math.sign(area)) {
      return {
        points: null,
        refusal: `Offset of ${normalized.offset}pt collapses this path; reduce the inset.`,
      };
    }
  }
  return { points: result, refusal: null };
}

export type OffsetSubpathsResult =
  { subpaths: Subpath[]; refusal: null } | { subpaths: null; refusal: string };

/** Apply Offset Path to every subpath; any refusal refuses the whole set. */
export function offsetPathSubpaths(
  subpaths: Subpath[],
  options: OffsetPathOptions,
): OffsetSubpathsResult {
  if (subpaths.length === 0) {
    return { subpaths: null, refusal: 'Offset Path needs a selected path.' };
  }
  const out: Subpath[] = [];
  for (const subpath of subpaths) {
    const result = offsetPolygon(flattenSubpath(subpath, 16), subpath.closed, options);
    if (result.points === null) return { subpaths: null, refusal: result.refusal };
    out.push({
      closed: subpath.closed,
      anchors: result.points.map((point) => ({ point })),
    });
  }
  return { subpaths: out, refusal: null };
}
