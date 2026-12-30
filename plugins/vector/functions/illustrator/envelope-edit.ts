/**
 * Envelope on-canvas editing engine (parity §14, PLAN row 40): the
 * geometry a canvas overlay needs to edit an envelope directly —
 * handle positions for warp / mesh / top-object envelopes, drag back
 * to a spec, hit-testing, mesh row/column resizing that preserves the
 * deformed shape, and the Edit Contents / Edit Envelope toggle
 * resolution. Pure, shared client/server; canvas overlay rendering
 * remains.
 */

import type { Rect } from './artboard-view';
import { envelopeMeshGrid } from './containers';
import type {
  EnvelopeSpec,
  Vec,
  VectorDocument,
} from './model';
export type EnvelopeEditTarget = 'contents' | 'envelope';

export interface EnvelopeHandle {
  id: string;
  role: 'mesh-point' | 'warp-bend' | 'warp-horizontal' | 'warp-vertical' | 'top-anchor';
  point: Vec;
  row?: number | undefined;
  column?: number | undefined;
  subpath?: number | undefined;
  anchor?: number | undefined;
  /** Current parameter value for warp handles (percent, -100..100). */
  value?: number | undefined;
}

export interface EnvelopeEditResolution {
  target: EnvelopeEditTarget;
  /** Node ids editable in this target; empty when editing the envelope itself. */
  contentNodeIds: string[];
  /** Handles to draw; empty in contents mode. */
  handles: EnvelopeHandle[];
  refusal: string | null;
}

const clampPercent = (value: number): number => Math.min(100, Math.max(-100, value));
const finiteVec = (point: Vec): boolean => Number.isFinite(point.x) && Number.isFinite(point.y);
const validBounds = (bounds: Rect): boolean =>
  finiteVec(bounds) &&
  Number.isFinite(bounds.width) &&
  Number.isFinite(bounds.height) &&
  bounds.width > 0 &&
  bounds.height > 0;

/** Handle positions a canvas overlay draws for an envelope group. */
export function envelopeHandles(spec: EnvelopeSpec, bounds: Rect): EnvelopeHandle[] {
  if (!validBounds(bounds)) return [];
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (spec.mode) {
    case 'mesh': {
      if (!validMeshSize(spec.rows, spec.columns)) return [];
      return envelopeMeshGrid(spec).map((grid, index) => {
        const row = Math.floor(index / (spec.columns + 1));
        const column = index % (spec.columns + 1);
        return {
          id: `mesh-${row}-${column}`,
          role: 'mesh-point' as const,
          row,
          column,
          point: {
            x: bounds.x + grid.x * bounds.width,
            y: bounds.y + grid.y * bounds.height,
          },
        };
      });
    }
    case 'warp':
      return [
        {
          id: 'warp-bend',
          role: 'warp-bend',
          value: spec.bend,
          point: {
            x: centre.x,
            y: centre.y - (clampPercent(spec.bend) / 100) * (bounds.height / 2),
          },
        },
        {
          id: 'warp-horizontal',
          role: 'warp-horizontal',
          value: spec.horizontal,
          point: {
            x: centre.x + (clampPercent(spec.horizontal) / 100) * (bounds.width / 2),
            y: bounds.y + bounds.height,
          },
        },
        {
          id: 'warp-vertical',
          role: 'warp-vertical',
          value: spec.vertical,
          point: {
            x: bounds.x + bounds.width,
            y: centre.y + (clampPercent(spec.vertical) / 100) * (bounds.height / 2),
          },
        },
      ];
    case 'top-object':
      return (spec.topSubpaths ?? []).flatMap((subpath, subpathIndex) =>
        subpath.anchors.map((anchor, anchorIndex) => ({
          id: `top-${subpathIndex}-${anchorIndex}`,
          role: 'top-anchor' as const,
          subpath: subpathIndex,
          anchor: anchorIndex,
          point: { ...anchor.point },
        })),
      );
  }
}

export interface EnvelopeDragResult {
  envelope: EnvelopeSpec;
  handles: EnvelopeHandle[];
  refusal: string | null;
}

const refused = (spec: EnvelopeSpec, bounds: Rect, refusal: string): EnvelopeDragResult => ({
  envelope: spec,
  handles: envelopeHandles(spec, bounds),
  refusal,
});

/** Dragging an envelope handle back to an updated spec (input untouched). */
export function envelopeHandleDrag(
  spec: EnvelopeSpec,
  bounds: Rect,
  handleId: string,
  to: Vec,
): EnvelopeDragResult {
  if (!validBounds(bounds)) return refused(spec, bounds, 'envelope bounds must be positive');
  if (!finiteVec(to)) return refused(spec, bounds, 'drag target must be finite');
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const done = (envelope: EnvelopeSpec): EnvelopeDragResult => ({
    envelope,
    handles: envelopeHandles(envelope, bounds),
    refusal: null,
  });

  if (spec.mode === 'warp') {
    switch (handleId) {
      case 'warp-bend':
        return done({
          ...spec,
          bend: clampPercent(((centre.y - to.y) / (bounds.height / 2)) * 100),
        });
      case 'warp-horizontal':
        return done({
          ...spec,
          horizontal: clampPercent(((to.x - centre.x) / (bounds.width / 2)) * 100),
        });
      case 'warp-vertical':
        return done({
          ...spec,
          vertical: clampPercent(((to.y - centre.y) / (bounds.height / 2)) * 100),
        });
      default:
        return refused(spec, bounds, `unknown warp envelope handle: ${handleId}`);
    }
  }

  if (spec.mode === 'mesh') {
    if (!validMeshSize(spec.rows, spec.columns))
      return refused(spec, bounds, 'mesh rows/columns must be integers from 1 to 50');
    const match = /^mesh-(\d+)-(\d+)$/.exec(handleId);
    if (!match) return refused(spec, bounds, `unknown mesh envelope handle: ${handleId}`);
    const row = Number(match[1]);
    const column = Number(match[2]);
    if (row > spec.rows || column > spec.columns)
      return refused(spec, bounds, `mesh handle out of range: ${handleId}`);
    const meshPoints = fullMeshPoints(spec);
    meshPoints[row * (spec.columns + 1) + column] = {
      x: (to.x - bounds.x) / bounds.width - column / spec.columns,
      y: (to.y - bounds.y) / bounds.height - row / spec.rows,
    };
    return done({ ...spec, meshPoints });
  }

  const match = /^top-(\d+)-(\d+)$/.exec(handleId);
  if (!match) return refused(spec, bounds, `unknown top-object envelope handle: ${handleId}`);
  const subpathIndex = Number(match[1]);
  const anchorIndex = Number(match[2]);
  const anchor = spec.topSubpaths?.[subpathIndex]?.anchors[anchorIndex];
  if (!anchor) return refused(spec, bounds, `top-object handle out of range: ${handleId}`);
  const dx = to.x - anchor.point.x;
  const dy = to.y - anchor.point.y;
  const shift = (point: Vec | undefined): Vec | undefined =>
    point ? { x: point.x + dx, y: point.y + dy } : undefined;
  return done({
    ...spec,
    topSubpaths: (spec.topSubpaths ?? []).map((subpath, i) =>
      i !== subpathIndex
        ? subpath
        : {
            ...subpath,
            anchors: subpath.anchors.map((entry, j) =>
              j !== anchorIndex
                ? entry
                : {
                    ...entry,
                    point: { ...to },
                    inHandle: shift(entry.inHandle),
                    outHandle: shift(entry.outHandle),
                  },
            ),
          },
    ),
  });
}

/** Nearest handle within `radius` (canvas units); ties keep handle order. */
export function hitTestEnvelopeHandle(
  handles: EnvelopeHandle[],
  point: Vec,
  radius: number,
): EnvelopeHandle | null {
  if (!finiteVec(point) || !Number.isFinite(radius) || radius < 0) return null;
  let best: EnvelopeHandle | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const handle of handles) {
    const distance = Math.hypot(handle.point.x - point.x, handle.point.y - point.y);
    if (distance <= radius && distance < bestDistance) {
      best = handle;
      bestDistance = distance;
    }
  }
  return best;
}

const validMeshSize = (rows: number, columns: number): boolean =>
  Number.isInteger(rows) &&
  Number.isInteger(columns) &&
  rows >= 1 &&
  columns >= 1 &&
  rows <= 50 &&
  columns <= 50;

function fullMeshPoints(spec: EnvelopeSpec): Vec[] {
  const points: Vec[] = [];
  for (let index = 0; index < (spec.rows + 1) * (spec.columns + 1); index++) {
    const offset = spec.meshPoints[index];
    points.push(offset && finiteVec(offset) ? { ...offset } : { x: 0, y: 0 });
  }
  return points;
}

export interface EnvelopeMeshResizeResult {
  envelope: EnvelopeSpec;
  refusal: string | null;
}

/**
 * Change mesh rows/columns (Envelope Options / Make with Mesh),
 * resampling control offsets bilinearly so the deformed shape is
 * preserved instead of snapping back to a flat grid.
 */
export function resizeEnvelopeMesh(
  spec: EnvelopeSpec,
  rows: number,
  columns: number,
): EnvelopeMeshResizeResult {
  if (spec.mode !== 'mesh')
    return { envelope: spec, refusal: `mesh resize needs a mesh envelope, not ${spec.mode}` };
  if (!validMeshSize(rows, columns))
    return { envelope: spec, refusal: 'mesh rows/columns must be integers from 1 to 50' };
  if (!validMeshSize(spec.rows, spec.columns))
    return { envelope: spec, refusal: 'existing mesh rows/columns are invalid' };
  const grid = envelopeMeshGrid(spec);
  const sample = (u: number, v: number): Vec => {
    const colFloat = Math.min(Math.max(u, 0), 1) * spec.columns;
    const rowFloat = Math.min(Math.max(v, 0), 1) * spec.rows;
    const col = Math.min(Math.floor(colFloat), spec.columns - 1);
    const row = Math.min(Math.floor(rowFloat), spec.rows - 1);
    const tu = Math.min(colFloat - col, 1);
    const tv = Math.min(rowFloat - row, 1);
    const at = (r: number, c: number): Vec => grid[r * (spec.columns + 1) + c] ?? { x: 0, y: 0 };
    const lerp = (a: Vec, b: Vec, t: number): Vec => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
    return lerp(
      lerp(at(row, col), at(row, col + 1), tu),
      lerp(at(row + 1, col), at(row + 1, col + 1), tu),
      tv,
    );
  };
  const meshPoints: Vec[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const mapped = sample(column / columns, row / rows);
      meshPoints.push({ x: mapped.x - column / columns, y: mapped.y - row / rows });
    }
  }
  return { envelope: { ...spec, rows, columns, meshPoints }, refusal: null };
}

/**
 * Edit Contents vs Edit Envelope toggle: contents mode exposes the
 * child artwork for editing; envelope mode exposes handles instead.
 * Missing/non-envelope/locked nodes refuse by name.
 */
export function resolveEnvelopeEdit(
  doc: VectorDocument,
  nodeId: string,
  target: EnvelopeEditTarget,
  bounds: Rect,
): EnvelopeEditResolution {
  const node = doc.nodes.find((entry) => entry.id === nodeId);
  const base = { target, contentNodeIds: [] as string[], handles: [] as EnvelopeHandle[] };
  if (!node) return { ...base, refusal: `no such node: ${nodeId}` };
  if (node.kind !== 'group' || !node.envelope)
    return { ...base, refusal: `node is not an envelope: ${nodeId}` };
  if (node.locked) return { ...base, refusal: `envelope is locked: ${nodeId}` };
  if (target === 'contents')
    return { ...base, contentNodeIds: node.children.map((child) => child.id), refusal: null };
  if (!validBounds(bounds)) return { ...base, refusal: 'envelope bounds must be positive' };
  const handles = envelopeHandles(node.envelope, bounds);
  if (handles.length === 0)
    return {
      ...base,
      refusal:
        node.envelope.mode === 'top-object'
          ? 'top-object envelope has no editable anchors'
          : 'envelope has no editable handles',
    };
  return { ...base, handles, refusal: null };
}
