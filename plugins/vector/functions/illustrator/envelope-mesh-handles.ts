/**
 * Envelope mesh on-canvas editing geometry (parity §14): handle positions
 * for a mesh envelope over the contents bounds, hit-testing, drag mapping
 * back to normalised mesh-point offsets, point reset, overlay mesh lines,
 * and grid resize that resamples existing offsets instead of discarding
 * them. Pure, shared client/server; canvas overlay wiring remains.
 *
 * Offset convention matches `envelopeMeshGrid` in containers.ts:
 * `meshPoints[row * (columns + 1) + col]` is a normalised offset from the
 * rest grid position `(col / columns, row / rows)` in bounds fractions.
 */

import type { Rect } from './artboard-view';
import type {
  EnvelopeSpec,
  Vec,
} from './model';
export interface EnvelopeMeshHandle {
  index: number;
  row: number;
  col: number;
  /** Canvas position with the offset applied. */
  point: Vec;
  /** Canvas position of the undistorted grid intersection. */
  restPoint: Vec;
  /** Normalised offset from the rest position (bounds fractions). */
  offset: Vec;
  kind: 'corner' | 'edge' | 'interior';
}

export interface EnvelopeMeshPatch {
  meshPoints: Vec[];
}

export interface EnvelopeMeshResizePatch extends EnvelopeMeshPatch {
  rows: number;
  columns: number;
}

const MAX_GRID = 100;

function gridSize(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_GRID, Math.max(1, Math.floor(value)));
}

function offsetAt(spec: EnvelopeSpec, index: number): Vec {
  const raw = spec.meshPoints[index];
  return {
    x: raw && Number.isFinite(raw.x) ? raw.x : 0,
    y: raw && Number.isFinite(raw.y) ? raw.y : 0,
  };
}

function validBounds(bounds: Rect): boolean {
  return (
    Number.isFinite(bounds.x) &&
    Number.isFinite(bounds.y) &&
    Number.isFinite(bounds.width) &&
    Number.isFinite(bounds.height) &&
    bounds.width > 0 &&
    bounds.height > 0
  );
}

/** Dense normalised offsets for the whole grid, junk normalised to zero. */
function denseOffsets(spec: EnvelopeSpec, rows: number, columns: number): Vec[] {
  return Array.from({ length: (rows + 1) * (columns + 1) }, (_, index) => offsetAt(spec, index));
}

/** Canvas handles for every mesh grid intersection; empty unless mesh mode. */
export function envelopeMeshHandles(spec: EnvelopeSpec, bounds: Rect): EnvelopeMeshHandle[] {
  if (spec.mode !== 'mesh' || !validBounds(bounds)) return [];
  const rows = gridSize(spec.rows);
  const columns = gridSize(spec.columns);
  const handles: EnvelopeMeshHandle[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const index = row * (columns + 1) + col;
      const offset = offsetAt(spec, index);
      const restPoint = {
        x: bounds.x + (col / columns) * bounds.width,
        y: bounds.y + (row / rows) * bounds.height,
      };
      const onRowEdge = row === 0 || row === rows;
      const onColEdge = col === 0 || col === columns;
      handles.push({
        index,
        row,
        col,
        point: {
          x: restPoint.x + offset.x * bounds.width,
          y: restPoint.y + offset.y * bounds.height,
        },
        restPoint,
        offset,
        kind: onRowEdge && onColEdge ? 'corner' : onRowEdge || onColEdge ? 'edge' : 'interior',
      });
    }
  }
  return handles;
}

/** Overlay polylines through the handles, one per grid row and column. */
export function envelopeMeshLines(
  spec: EnvelopeSpec,
  bounds: Rect,
): { rows: Vec[][]; columns: Vec[][] } {
  const handles = envelopeMeshHandles(spec, bounds);
  if (handles.length === 0) return { rows: [], columns: [] };
  const rows = gridSize(spec.rows);
  const columns = gridSize(spec.columns);
  const at = (row: number, col: number): Vec =>
    handles[row * (columns + 1) + col]?.point ?? { x: bounds.x, y: bounds.y };
  return {
    rows: Array.from({ length: rows + 1 }, (_, row) =>
      Array.from({ length: columns + 1 }, (_, col) => at(row, col)),
    ),
    columns: Array.from({ length: columns + 1 }, (_, col) =>
      Array.from({ length: rows + 1 }, (_, row) => at(row, col)),
    ),
  };
}

/** Nearest handle within `tolerance` canvas units, or null. */
export function envelopeMeshHandleAt(
  spec: EnvelopeSpec,
  bounds: Rect,
  point: Vec,
  tolerance: number,
): EnvelopeMeshHandle | null {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !(tolerance >= 0)) return null;
  let best: EnvelopeMeshHandle | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const handle of envelopeMeshHandles(spec, bounds)) {
    const distance = Math.hypot(handle.point.x - point.x, handle.point.y - point.y);
    if (distance <= tolerance && distance < bestDistance) {
      best = handle;
      bestDistance = distance;
    }
  }
  return best;
}

export interface EnvelopeMeshDragOptions {
  /** Shift-drag: lock to the dominant axis of movement from the handle. */
  constrainAxis?: boolean | undefined;
  /** Snap normalised offsets to this increment (bounds fractions). */
  snap?: number | undefined;
}

/**
 * Drag one handle to a canvas point, returning the `meshPoints` patch for
 * `updateEnvelope`. Null for non-mesh envelopes, an out-of-range index,
 * degenerate bounds, or a non-finite target.
 */
export function dragEnvelopeMeshHandle(
  spec: EnvelopeSpec,
  bounds: Rect,
  index: number,
  to: Vec,
  options: EnvelopeMeshDragOptions = {},
): EnvelopeMeshPatch | null {
  if (spec.mode !== 'mesh' || !validBounds(bounds)) return null;
  if (!Number.isFinite(to.x) || !Number.isFinite(to.y)) return null;
  const rows = gridSize(spec.rows);
  const columns = gridSize(spec.columns);
  if (!Number.isInteger(index) || index < 0 || index >= (rows + 1) * (columns + 1)) return null;
  const row = Math.floor(index / (columns + 1));
  const col = index % (columns + 1);
  const current = offsetAt(spec, index);
  let offset = {
    x: (to.x - bounds.x) / bounds.width - col / columns,
    y: (to.y - bounds.y) / bounds.height - row / rows,
  };
  if (options.constrainAxis) {
    // Compare movement in canvas units so non-square bounds constrain fairly.
    const dx = Math.abs(offset.x - current.x) * bounds.width;
    const dy = Math.abs(offset.y - current.y) * bounds.height;
    offset = dx >= dy ? { x: offset.x, y: current.y } : { x: current.x, y: offset.y };
  }
  if (options.snap !== undefined && Number.isFinite(options.snap) && options.snap > 0) {
    offset = {
      x: Math.round(offset.x / options.snap) * options.snap,
      y: Math.round(offset.y / options.snap) * options.snap,
    };
  }
  const meshPoints = denseOffsets(spec, rows, columns);
  meshPoints[index] = offset;
  return { meshPoints };
}

/** Reset one mesh point to its rest position; null when out of range. */
export function resetEnvelopeMeshPoint(
  spec: EnvelopeSpec,
  index: number,
): EnvelopeMeshPatch | null {
  if (spec.mode !== 'mesh') return null;
  const rows = gridSize(spec.rows);
  const columns = gridSize(spec.columns);
  if (!Number.isInteger(index) || index < 0 || index >= (rows + 1) * (columns + 1)) return null;
  const meshPoints = denseOffsets(spec, rows, columns);
  meshPoints[index] = { x: 0, y: 0 };
  return { meshPoints };
}

function sampleOffsets(offsets: Vec[], rows: number, columns: number, u: number, v: number): Vec {
  const colFloat = Math.min(Math.max(u, 0), 1) * columns;
  const rowFloat = Math.min(Math.max(v, 0), 1) * rows;
  const col = Math.min(Math.floor(colFloat), columns - 1);
  const row = Math.min(Math.floor(rowFloat), rows - 1);
  const tu = Math.min(colFloat - col, 1);
  const tv = Math.min(rowFloat - row, 1);
  const at = (r: number, c: number): Vec => offsets[r * (columns + 1) + c] ?? { x: 0, y: 0 };
  const lerp = (a: Vec, b: Vec, t: number): Vec => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  });
  return lerp(
    lerp(at(row, col), at(row, col + 1), tu),
    lerp(at(row + 1, col), at(row + 1, col + 1), tu),
    tv,
  );
}

/**
 * Change the mesh grid size, bilinearly resampling the existing offset
 * field so the distortion is preserved (corners exact) instead of reset.
 * Null for non-mesh envelopes or non-finite sizes; sizes clamp to 1..100.
 */
export function resizeEnvelopeMesh(
  spec: EnvelopeSpec,
  rows: number,
  columns: number,
): EnvelopeMeshResizePatch | null {
  if (spec.mode !== 'mesh' || !Number.isFinite(rows) || !Number.isFinite(columns)) return null;
  const oldRows = gridSize(spec.rows);
  const oldColumns = gridSize(spec.columns);
  const nextRows = gridSize(rows);
  const nextColumns = gridSize(columns);
  const offsets = denseOffsets(spec, oldRows, oldColumns);
  const meshPoints: Vec[] = [];
  for (let row = 0; row <= nextRows; row++) {
    for (let col = 0; col <= nextColumns; col++) {
      meshPoints.push(
        sampleOffsets(offsets, oldRows, oldColumns, col / nextColumns, row / nextRows),
      );
    }
  }
  return { rows: nextRows, columns: nextColumns, meshPoints };
}
