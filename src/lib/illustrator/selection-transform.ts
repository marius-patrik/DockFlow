import { type Rect, zoomToFit } from './artboard-view';
import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import {
  multiplyMatrix,
  rotateMatrix,
  scaleMatrix,
  shearMatrix,
  transformNode,
  translateMatrix,
} from './path-ops';
import {
  type AnchorRef,
  findNode,
  flattenNodes,
  pointInPolygon,
  rectContains,
  selectableTopLevel,
} from './selection';
import { boundsOf, cloneNodeWithNewIds } from './structure';

/**
 * Selection transforms + interaction maths (parity §5): move dialog,
 * Transform Again, bounding-box handles, Transform-panel numeric entry,
 * hit testing with selection preferences, smart-guide snapping,
 * selection highlights, find-by-name, zoom-to-selection, named history.
 */

// --- Transforms: move dialog, transform again, bounding box ---------------

export interface TransformSpec {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  shear: number;
  copy: boolean;
}
export const identityTransform = (): TransformSpec => ({
  dx: 0,
  dy: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  shear: 0,
  copy: false,
});

/** Move dialog maths: distance + angle (degrees, y-down) to dx/dy. */
export const moveFromDistanceAngle = (distance: number, angleDegrees: number): Vec => ({
  x: distance * Math.cos((angleDegrees * Math.PI) / 180),
  y: distance * Math.sin((angleDegrees * Math.PI) / 180),
});
export const distanceAngleFromMove = (dx: number, dy: number) => ({
  distance: Math.hypot(dx, dy),
  angle: (Math.atan2(dy, dx) * 180) / Math.PI,
});

function scaleStrokeWeights(node: VectorNode, factor: number): VectorNode {
  const scaled: VectorNode = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((item) =>
        item.kind === 'stroke' && item.stroke
          ? {
              ...item,
              stroke: {
                ...item.stroke,
                weight: item.stroke.weight * factor,
                dash: item.stroke.dash.map((d) => d * factor),
              },
            }
          : item,
      ),
    },
  };
  return scaled.kind === 'group'
    ? { ...scaled, children: scaled.children.map((c) => scaleStrokeWeights(c, factor)) }
    : scaled;
}

/**
 * Apply a transform spec to the selection about its bounds centre.
 * `copy` duplicates first (Transform Again with copy). Stroke weights
 * scale when the document preference / override says so.
 */
export function applyTransformSpec(
  doc: VectorDocument,
  ids: string[],
  spec: TransformSpec,
  options: { scaleStrokes?: boolean | undefined } = {},
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  const bounds = boundsOf(targets, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric') ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  let matrix = translateMatrix(spec.dx, spec.dy);
  matrix = multiplyMatrix(matrix, rotateMatrix(spec.rotation, centre));
  matrix = multiplyMatrix(matrix, shearMatrix(spec.shear, 'horizontal', centre));
  matrix = multiplyMatrix(matrix, scaleMatrix(spec.scaleX, spec.scaleY, centre));
  const scaleStrokes = options.scaleStrokes ?? doc.viewPrefs.scaleStrokesAndEffects;
  const factor = Math.sqrt(Math.abs(spec.scaleX * spec.scaleY)) || 1;
  const finish = (node: VectorNode): VectorNode => {
    const moved = transformNode(node, matrix);
    return scaleStrokes && factor !== 1 ? scaleStrokeWeights(moved, factor) : moved;
  };
  if (spec.copy) {
    const copies = targets.map((n) => finish(cloneNodeWithNewIds(n)));
    return {
      document: { ...doc, nodes: [...doc.nodes, ...copies] },
      nodeIds: copies.map((c) => c.id),
    };
  }
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (set.has(n.id) ? finish(n) : n)) },
    nodeIds: ids,
  };
}

export type BoundsHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export function boundingBoxHandles(bounds: Rect): { handle: BoundsHandle; point: Vec }[] {
  const { x, y, width: w, height: h } = bounds;
  return [
    { handle: 'nw', point: { x, y } },
    { handle: 'n', point: { x: x + w / 2, y } },
    { handle: 'ne', point: { x: x + w, y } },
    { handle: 'e', point: { x: x + w, y: y + h / 2 } },
    { handle: 'se', point: { x: x + w, y: y + h } },
    { handle: 's', point: { x: x + w / 2, y: y + h } },
    { handle: 'sw', point: { x, y: y + h } },
    { handle: 'w', point: { x, y: y + h / 2 } },
  ];
}

/**
 * Bounding-box drag maths: resize from a handle (dragging past the
 * opposite edge flips via negative scale), Alt = from centre, Shift =
 * proportional, Ctrl on a side handle = shear, rotate zone outside a
 * corner = rotation about the centre.
 */
export function boundingBoxTransform(
  bounds: Rect,
  handle: BoundsHandle | 'rotate',
  point: Vec,
  modifiers: {
    alt?: boolean | undefined;
    shift?: boolean | undefined;
    ctrl?: boolean | undefined;
    startPoint?: Vec | undefined;
  } = {},
): TransformSpec {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (handle === 'rotate') {
    const start = modifiers.startPoint ?? { x: bounds.x + bounds.width, y: bounds.y };
    const a0 = Math.atan2(start.y - centre.y, start.x - centre.x);
    const a1 = Math.atan2(point.y - centre.y, point.x - centre.x);
    return { ...identityTransform(), rotation: ((a1 - a0) * 180) / Math.PI };
  }
  if (modifiers.ctrl && (handle === 'n' || handle === 's' || handle === 'e' || handle === 'w')) {
    const horizontal = handle === 'n' || handle === 's';
    const delta = horizontal ? point.x - centre.x : point.y - centre.y;
    const extent = horizontal ? bounds.height : bounds.width;
    return {
      ...identityTransform(),
      shear: (Math.atan2(delta, Math.max(1, extent)) * 180) / Math.PI,
    };
  }
  const anchorX = handle.includes('w')
    ? bounds.x + bounds.width
    : handle.includes('e')
      ? bounds.x
      : centre.x;
  const anchorY = handle.includes('n')
    ? bounds.y + bounds.height
    : handle.includes('s')
      ? bounds.y
      : centre.y;
  const pivot = modifiers.alt ? centre : { x: anchorX, y: anchorY };
  let scaleX =
    handle === 'n' || handle === 's'
      ? 1
      : (point.x - pivot.x) /
        (handle.includes('w') ? bounds.x - pivot.x : bounds.x + bounds.width - pivot.x || 1);
  let scaleY =
    handle === 'e' || handle === 'w'
      ? 1
      : (point.y - pivot.y) /
        (handle.includes('n') ? bounds.y - pivot.y : bounds.y + bounds.height - pivot.y || 1);
  if (!Number.isFinite(scaleX)) scaleX = 1;
  if (!Number.isFinite(scaleY)) scaleY = 1;
  if (modifiers.shift && handle.length === 2) {
    const uniform = Math.max(Math.abs(scaleX), Math.abs(scaleY));
    scaleX = Math.sign(scaleX || 1) * uniform;
    scaleY = Math.sign(scaleY || 1) * uniform;
  }
  // applyTransformSpec scales about the centre; compensate so the anchor
  // (or centre with Alt) stays fixed.
  const dx = modifiers.alt ? 0 : pivot.x - (centre.x + (pivot.x - centre.x) * scaleX);
  const dy = modifiers.alt ? 0 : pivot.y - (centre.y + (pivot.y - centre.y) * scaleY);
  return { ...identityTransform(), dx, dy, scaleX, scaleY };
}

/**
 * Transform panel numeric entry: X/Y/W/H/rotation/shear with a 3×3
 * reference point (0 = top-left … 8 = bottom-right).
 */
export function setSelectionTransform(
  doc: VectorDocument,
  ids: string[],
  values: {
    x?: number | undefined;
    y?: number | undefined;
    width?: number | undefined;
    height?: number | undefined;
    rotation?: number | undefined;
    shear?: number | undefined;
  },
  referencePoint = 0,
): { document: VectorDocument; nodeIds: string[] } {
  const targets = doc.nodes.filter((n) => ids.includes(n.id));
  const bounds = boundsOf(targets, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  if (!bounds) return { document: doc, nodeIds: [] };
  const col = referencePoint % 3;
  const row = Math.floor(referencePoint / 3);
  const ref = {
    x: bounds.x + (bounds.width * col) / 2,
    y: bounds.y + (bounds.height * row) / 2,
  };
  const scaleX = values.width !== undefined && bounds.width ? values.width / bounds.width : 1;
  const scaleY = values.height !== undefined && bounds.height ? values.height / bounds.height : 1;
  const spec: TransformSpec = {
    ...identityTransform(),
    scaleX,
    scaleY,
    rotation: values.rotation ?? 0,
    shear: values.shear ?? 0,
    dx: (values.x ?? ref.x) - ref.x,
    dy: (values.y ?? ref.y) - ref.y,
  };
  // Keep the reference point fixed under scaling about the centre.
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  spec.dx += ref.x - (centre.x + (ref.x - centre.x) * scaleX);
  spec.dy += ref.y - (centre.y + (ref.y - centre.y) * scaleY);
  return applyTransformSpec(doc, ids, spec);
}

// --- Hit testing, snapping, highlights, find ------------------------------

const segmentDistance = (p: Vec, a: Vec, b: Vec): { distance: number; point: Vec; t: number } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
    : 0;
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { distance: Math.hypot(p.x - point.x, p.y - point.y), point, t };
};

/**
 * Hit test honouring the selection preferences: tolerance in points
 * (screen px / zoom), object-selection-by-path-only skips fill hits.
 */
export function hitTest(
  doc: VectorDocument,
  point: Vec,
  options: { tolerance?: number | undefined; pathOnly?: boolean | undefined } = {},
): VectorNode | null {
  const tolerance = options.tolerance ?? doc.viewPrefs.selectionTolerance;
  const pathOnly = options.pathOnly ?? doc.viewPrefs.objectSelectionByPathOnly;
  const selectable = new Set(selectableTopLevel(doc));
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (node === undefined) continue;
    if (!selectable.has(node.id)) continue;
    const outlines = nodeSubpaths(node).map((sp) => flattenSubpath(sp, 16));
    let onPath = false;
    let inside = false;
    for (const ring of outlines) {
      for (let s = 0; s + 1 < ring.length; s++) {
        const ringA = ring[s];
        const ringB = ring[s + 1];
        if (ringA && ringB && segmentDistance(point, ringA, ringB).distance <= tolerance)
          onPath = true;
      }
      if (ring.length > 2 && pointInPolygon(point, ring)) inside = true;
    }
    if (onPath || (inside && !pathOnly)) return node;
    const b = nodeBounds(node);
    if (
      !pathOnly &&
      outlines.length === 0 &&
      rectContains(
        {
          x: b.x - tolerance,
          y: b.y - tolerance,
          width: b.width + tolerance * 2,
          height: b.height + tolerance * 2,
        },
        point,
      )
    )
      return node;
  }
  return null;
}

export interface SnapResult {
  point: Vec;
  kind: 'anchor' | 'centre' | 'intersection' | 'path' | 'tangent';
  nodeId: string;
}

/** Smart-guide snapping: anchor, centre, intersection, tangent, path. */
export function smartSnap(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
  excludeIds: string[] = [],
): SnapResult | null {
  const excluded = new Set(excludeIds);
  const candidates: (SnapResult & { distance: number })[] = [];
  const segments: { a: Vec; b: Vec; nodeId: string }[] = [];
  for (const { node, selectable } of flattenNodes(doc)) {
    if (!selectable || excluded.has(node.id)) continue;
    const b = nodeBounds(node);
    const centre = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    candidates.push({
      point: centre,
      kind: 'centre',
      nodeId: node.id,
      distance: Math.hypot(point.x - centre.x, point.y - centre.y),
    });
    for (const sp of nodeSubpaths(node)) {
      for (const anchor of sp.anchors) {
        candidates.push({
          point: anchor.point,
          kind: 'anchor',
          nodeId: node.id,
          distance: Math.hypot(point.x - anchor.point.x, point.y - anchor.point.y),
        });
      }
      const ring = flattenSubpath(sp, 12);
      for (let s = 0; s + 1 < ring.length && segments.length < 4000; s++) {
        const ringA = ring[s];
        const ringB = ring[s + 1];
        if (!ringA || !ringB) continue;
        segments.push({ a: ringA, b: ringB, nodeId: node.id });
        const near = segmentDistance(point, ringA, ringB);
        candidates.push({
          point: near.point,
          kind: near.t > 0.02 && near.t < 0.98 ? 'path' : 'tangent',
          nodeId: node.id,
          distance: near.distance,
        });
      }
    }
  }
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s1 = segments[i];
      const s2 = segments[j];
      if (s1 === undefined || s2 === undefined) continue;
      if (s1.nodeId === s2.nodeId) continue;
      const d = (s1.b.x - s1.a.x) * (s2.b.y - s2.a.y) - (s1.b.y - s1.a.y) * (s2.b.x - s2.a.x);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((s2.a.x - s1.a.x) * (s2.b.y - s2.a.y) - (s2.a.y - s1.a.y) * (s2.b.x - s2.a.x)) / d;
      const u = ((s2.a.x - s1.a.x) * (s1.b.y - s1.a.y) - (s2.a.y - s1.a.y) * (s1.b.x - s1.a.x)) / d;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const hit = { x: s1.a.x + t * (s1.b.x - s1.a.x), y: s1.a.y + t * (s1.b.y - s1.a.y) };
      candidates.push({
        point: hit,
        kind: 'intersection',
        nodeId: s1.nodeId,
        distance: Math.hypot(point.x - hit.x, point.y - hit.y),
      });
    }
  }
  // Anchor/intersection/centre snaps win over a marginally closer path
  // point, matching smart-guide behaviour.
  const bonus = { anchor: 4, intersection: 3, centre: 2, tangent: 1, path: 0 } as const;
  const within = candidates
    .filter((c) => c.distance <= tolerance)
    .sort((a, b) => a.distance - bonus[a.kind] - (b.distance - bonus[b.kind]));
  const best = within[0];
  return best ? { point: best.point, kind: best.kind, nodeId: best.nodeId } : null;
}

export interface SelectionHighlight {
  nodeId: string;
  bounds: Rect;
  anchors: {
    point: Vec;
    selected: boolean;
    inHandle?: Vec | undefined;
    outHandle?: Vec | undefined;
  }[];
  segments: { a: Vec; b: Vec }[];
}

/** Anchor filled/hollow states, handle lines and segment highlights. */
export function selectionHighlights(
  doc: VectorDocument,
  ids: string[],
  anchorSelection: AnchorRef[] = [],
): SelectionHighlight[] {
  const chosen = new Set(anchorSelection.map((r) => `${r.nodeId}:${r.subpath}:${r.anchor}`));
  return ids.flatMap((id) => {
    const node = findNode(doc, id);
    if (!node) return [];
    const anchors: SelectionHighlight['anchors'] = [];
    const segments: SelectionHighlight['segments'] = [];
    if (node.kind === 'path') {
      node.subpaths.forEach((sp, s) => {
        sp.anchors.forEach((a, i) => {
          anchors.push({
            point: a.point,
            selected: chosen.has(`${id}:${s}:${i}`),
            inHandle: a.inHandle,
            outHandle: a.outHandle,
          });
          const next = sp.anchors[i + 1] ?? (sp.closed ? sp.anchors[0] : undefined);
          if (next) segments.push({ a: a.point, b: next.point });
        });
      });
    }
    return [{ nodeId: id, bounds: nodeBounds(node), anchors, segments }];
  });
}

/** Find object by name (Layers search): matches + centre to zoom to. */
export function findByName(
  doc: VectorDocument,
  query: string,
): { nodeIds: string[]; centre: Vec | null; bounds: Rect | null } {
  const needle = query.trim().toLowerCase();
  if (!needle) return { nodeIds: [], centre: null, bounds: null };
  const matches = flattenNodes(doc)
    .filter((f) => f.node.name.toLowerCase().includes(needle))
    .map((f) => f.node);
  const bounds = boundsOf(matches, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  return {
    nodeIds: matches.map((n) => n.id),
    bounds,
    centre: bounds ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } : null,
  };
}

/** Zoom-to-selection view transform for a viewport. */
export function zoomToSelection(
  doc: VectorDocument,
  ids: string[],
  viewport: { width: number; height: number },
  padding = 60,
): { scale: number; offsetX: number; offsetY: number } | null {
  const bounds = boundsOf(
    ids.flatMap((id) => findNode(doc, id) ?? []),
    doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric',
  );
  return bounds ? zoomToFit(bounds, viewport, padding) : null;
}

// --- Named-step history ---------------------------------------------------

export interface HistoryEntry {
  label: string;
  document: VectorDocument;
}
export interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  limit: number;
}
export const createHistory = (limit = 100): HistoryState => ({ past: [], future: [], limit });

/** Push the pre-change document under a step name; redo is invalidated. */
export function historyPush(
  history: HistoryState,
  label: string,
  document: VectorDocument,
): HistoryState {
  return {
    ...history,
    past: [...history.past, { label, document }].slice(-history.limit),
    future: [],
  };
}

export function historyUndo(
  history: HistoryState,
  current: VectorDocument,
): { history: HistoryState; document: VectorDocument; label: string } | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return {
    history: {
      ...history,
      past: history.past.slice(0, -1),
      future: [{ label: entry.label, document: current }, ...history.future],
    },
    document: entry.document,
    label: entry.label,
  };
}

export function historyRedo(
  history: HistoryState,
  current: VectorDocument,
): { history: HistoryState; document: VectorDocument; label: string } | null {
  const entry = history.future[0];
  if (!entry) return null;
  return {
    history: {
      ...history,
      past: [...history.past, { label: entry.label, document: current }],
      future: history.future.slice(1),
    },
    document: entry.document,
    label: entry.label,
  };
}
