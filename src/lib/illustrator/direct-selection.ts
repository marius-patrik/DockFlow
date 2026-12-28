import type { Rect } from './artboard-view';
import { flattenSubpath, type Vec, type VectorDocument, type VectorNode } from './model';
import { type AnchorRef, findNode, flattenNodes } from './selection';
import {
  type BoundsHandle,
  boundingBoxHandles,
  type SnapResult,
  smartSnap,
} from './selection-transform';
import { boundsOf } from './structure';

/**
 * Direct-selection canvas engine (parity §5 completion): anchor/handle/
 * segment hit testing, hover anchor highlight, Shift anchor toggling,
 * direction-handle dragging with smooth mirroring, segment dragging,
 * the selection overlay render model (bounding box + handles + rotate
 * zones + anchor states + handle lines + segment highlights),
 * bounding-box hit zones, and smart-guide snapped drag deltas. Pure
 * functions shared by the panel, the server procedures (auto-MCP) and
 * tests. Coordinates are points.
 */

export type DirectHitKind = 'anchor' | 'handle-in' | 'handle-out' | 'segment';

export interface DirectHit {
  kind: DirectHitKind;
  /** Anchor the hit belongs to; for a segment, its start anchor. */
  ref: AnchorRef;
  point: Vec;
  distance: number;
}

const segmentDistance = (p: Vec, a: Vec, b: Vec): { distance: number; point: Vec } => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
    : 0;
  const point = { x: a.x + dx * t, y: a.y + dy * t };
  return { distance: Math.hypot(p.x - point.x, p.y - point.y), point };
};

/** Selectable path nodes in paint order (direct selection's universe). */
const selectablePaths = (doc: VectorDocument): Extract<VectorNode, { kind: 'path' }>[] =>
  flattenNodes(doc)
    .filter((f) => f.selectable && f.node.kind === 'path')
    .map((f) => f.node as Extract<VectorNode, { kind: 'path' }>);

/**
 * Nearest editable part under the pointer: anchors and direction
 * handles win over segments at comparable distance (Illustrator grabs
 * the point before the path), topmost artwork wins ties.
 */
export function directHitTest(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
): DirectHit | null {
  const hits: (DirectHit & { order: number })[] = [];
  selectablePaths(doc).forEach((node, order) => {
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((anchor, i) => {
        const ref = { nodeId: node.id, subpath: s, anchor: i };
        const anchorDistance = Math.hypot(point.x - anchor.point.x, point.y - anchor.point.y);
        if (anchorDistance <= tolerance)
          hits.push({ kind: 'anchor', ref, point: anchor.point, distance: anchorDistance, order });
        for (const [kind, handle] of [
          ['handle-in', anchor.inHandle],
          ['handle-out', anchor.outHandle],
        ] as const) {
          if (!handle) continue;
          const distance = Math.hypot(point.x - handle.x, point.y - handle.y);
          if (distance <= tolerance) hits.push({ kind, ref, point: handle, distance, order });
        }
        const next = sp.anchors[i + 1] ?? (sp.closed ? sp.anchors[0] : undefined);
        if (!next || next === anchor) return;
        // Measure against the flattened curve so curved segments hit
        // where they are drawn, not on the chord.
        const ring = flattenSubpath({ closed: false, anchors: [anchor, next] }, 16);
        for (let k = 0; k + 1 < ring.length; k++) {
          const ringA = ring[k];
          const ringB = ring[k + 1];
          if (!ringA || !ringB) continue;
          const near = segmentDistance(point, ringA, ringB);
          if (near.distance <= tolerance)
            hits.push({ kind: 'segment', ref, point: near.point, distance: near.distance, order });
        }
      });
    });
  });
  if (hits.length === 0) return null;
  const rank = (hit: DirectHit) => (hit.kind === 'segment' ? 1 : 0);
  hits.sort((a, b) => rank(a) - rank(b) || a.distance - b.distance || b.order - a.order);
  const topHit = hits[0];
  if (!topHit) return null;
  const { order: _order, ...best } = topHit;
  return best;
}

/**
 * Anchor under the pointer for the highlight-on-mouse-over preference;
 * null when the preference is off or nothing is within tolerance.
 */
export function hoverAnchor(doc: VectorDocument, point: Vec, tolerance: number): AnchorRef | null {
  if (!doc.viewPrefs.highlightAnchorsOnHover) return null;
  const hit = directHitTest(doc, point, tolerance);
  return hit?.kind === 'anchor' ? hit.ref : null;
}

const refKey = (ref: AnchorRef) => `${ref.nodeId}:${ref.subpath}:${ref.anchor}`;

/** Shift-click anchor toggling: add missing refs, remove present ones. */
export function toggleAnchorRefs(current: AnchorRef[], refs: AnchorRef[]): AnchorRef[] {
  const present = new Set(current.map(refKey));
  const toggled = new Set(refs.map(refKey));
  const kept = current.filter((ref) => !toggled.has(refKey(ref)));
  const added = refs.filter(
    (ref, i) => !present.has(refKey(ref)) && refs.findIndex((r) => refKey(r) === refKey(ref)) === i,
  );
  return [...kept, ...added];
}

const mapPathNode = (
  doc: VectorDocument,
  nodeId: string,
  update: (node: Extract<VectorNode, { kind: 'path' }>) => VectorNode,
): VectorDocument => {
  const walk = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.id === nodeId && node.kind === 'path') return update(node);
      return node.kind === 'group' ? { ...node, children: walk(node.children) } : node;
    });
  return { ...doc, nodes: walk(doc.nodes) };
};

/**
 * Drag one direction handle. On a smooth anchor the opposite handle
 * reflects through the anchor point (preserving its own length) unless
 * `breakHandles` (Alt) converts the point to a corner.
 */
export function moveDirectionHandle(
  doc: VectorDocument,
  ref: AnchorRef,
  which: 'in' | 'out',
  to: Vec,
  options: { breakHandles?: boolean | undefined } = {},
): VectorDocument {
  return mapPathNode(doc, ref.nodeId, (node) => ({
    ...node,
    subpaths: node.subpaths.map((sp, s) =>
      s !== ref.subpath
        ? sp
        : {
            ...sp,
            anchors: sp.anchors.map((anchor, i) => {
              if (i !== ref.anchor) return anchor;
              const next = { ...anchor };
              if (which === 'in') next.inHandle = to;
              else next.outHandle = to;
              if (options.breakHandles) {
                next.smooth = false;
                return next;
              }
              if (anchor.smooth) {
                const opposite = which === 'in' ? anchor.outHandle : anchor.inHandle;
                if (opposite) {
                  const length = Math.hypot(
                    opposite.x - anchor.point.x,
                    opposite.y - anchor.point.y,
                  );
                  const dragged = Math.hypot(to.x - anchor.point.x, to.y - anchor.point.y);
                  const reflected =
                    dragged > 0
                      ? {
                          x: anchor.point.x - ((to.x - anchor.point.x) / dragged) * length,
                          y: anchor.point.y - ((to.y - anchor.point.y) / dragged) * length,
                        }
                      : opposite;
                  if (which === 'in') next.outHandle = reflected;
                  else next.inHandle = reflected;
                }
              }
              return next;
            }),
          },
    ),
  }));
}

/** Drag a segment: both endpoints and their handles move together. */
export function moveSegment(
  doc: VectorDocument,
  ref: AnchorRef,
  dx: number,
  dy: number,
): VectorDocument {
  return mapPathNode(doc, ref.nodeId, (node) => ({
    ...node,
    subpaths: node.subpaths.map((sp, s) => {
      if (s !== ref.subpath || sp.anchors.length < 2) return sp;
      const endIndex = ref.anchor + 1 < sp.anchors.length ? ref.anchor + 1 : sp.closed ? 0 : -1;
      if (endIndex < 0) return sp;
      const shift = (v?: Vec): Vec | undefined => (v ? { x: v.x + dx, y: v.y + dy } : undefined);
      return {
        ...sp,
        anchors: sp.anchors.map((anchor, i) =>
          i === ref.anchor || i === endIndex
            ? {
                ...anchor,
                point: { x: anchor.point.x + dx, y: anchor.point.y + dy },
                inHandle: shift(anchor.inHandle),
                outHandle: shift(anchor.outHandle),
              }
            : anchor,
        ),
      };
    }),
  }));
}

export interface SelectionOverlay {
  bounds: Rect | null;
  handles: { handle: BoundsHandle; point: Vec }[];
  /** Rotate cursor zones just outside each bounding-box corner. */
  rotateZones: { corner: BoundsHandle; point: Vec }[];
  anchors: {
    ref: AnchorRef;
    point: Vec;
    /** Filled when selected, hollow when not (Illustrator states). */
    selected: boolean;
    inHandle?: Vec | undefined;
    outHandle?: Vec | undefined;
  }[];
  /** Direction-handle lines, shown for selected anchors. */
  handleLines: { anchor: Vec; handle: Vec }[];
  segments: { a: Vec; b: Vec; highlighted: boolean; bothEnds: boolean }[];
}

/**
 * Render model for the selection overlay: bounding box + handles +
 * rotate zones for the object selection, anchor filled/hollow states,
 * handle lines and segment highlights for direct selection.
 */
export function selectionOverlay(
  doc: VectorDocument,
  ids: string[],
  anchorSelection: AnchorRef[] = [],
): SelectionOverlay {
  const chosen = new Set(anchorSelection.map(refKey));
  const nodes = ids.flatMap((id) => findNode(doc, id) ?? []);
  const bounds = boundsOf(nodes, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
  const handles = bounds ? boundingBoxHandles(bounds) : [];
  const rotateZones = bounds
    ? (['nw', 'ne', 'se', 'sw'] as BoundsHandle[]).map((corner) => {
        const point = handles.find((h) => h.handle === corner)?.point ?? {
          x: bounds.x,
          y: bounds.y,
        };
        const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
        const dx = point.x - centre.x;
        const dy = point.y - centre.y;
        const length = Math.hypot(dx, dy) || 1;
        return {
          corner,
          point: { x: point.x + (dx / length) * 14, y: point.y + (dy / length) * 14 },
        };
      })
    : [];
  const anchors: SelectionOverlay['anchors'] = [];
  const handleLines: SelectionOverlay['handleLines'] = [];
  const segments: SelectionOverlay['segments'] = [];
  const overlayIds = new Set([...ids, ...anchorSelection.map((r) => r.nodeId)]);
  for (const id of overlayIds) {
    const node = findNode(doc, id);
    if (node?.kind !== 'path') continue;
    node.subpaths.forEach((sp, s) => {
      sp.anchors.forEach((anchor, i) => {
        const ref = { nodeId: id, subpath: s, anchor: i };
        const selected = chosen.has(refKey(ref));
        anchors.push({
          ref,
          point: anchor.point,
          selected,
          inHandle: anchor.inHandle,
          outHandle: anchor.outHandle,
        });
        if (selected) {
          if (anchor.inHandle) handleLines.push({ anchor: anchor.point, handle: anchor.inHandle });
          if (anchor.outHandle)
            handleLines.push({ anchor: anchor.point, handle: anchor.outHandle });
        }
        const nextIndex = i + 1 < sp.anchors.length ? i + 1 : sp.closed ? 0 : -1;
        if (nextIndex >= 0 && nextIndex !== i) {
          const nextSelected = chosen.has(refKey({ nodeId: id, subpath: s, anchor: nextIndex }));
          segments.push({
            a: anchor.point,
            b: sp.anchors[nextIndex]?.point ?? anchor.point,
            highlighted: selected || nextSelected,
            bothEnds: selected && nextSelected,
          });
        }
      });
    });
  }
  return { bounds, handles, rotateZones, anchors, handleLines, segments };
}

/**
 * Bounding-box hit zones: a resize handle within tolerance, `'rotate'`
 * just outside a corner (beyond the handle, within the rotate ring),
 * or null.
 */
export function boundingBoxHit(
  bounds: Rect,
  point: Vec,
  tolerance: number,
): BoundsHandle | 'rotate' | null {
  for (const { handle, point: handlePoint } of boundingBoxHandles(bounds)) {
    if (Math.hypot(point.x - handlePoint.x, point.y - handlePoint.y) <= tolerance) return handle;
  }
  const outsideX =
    point.x < bounds.x - tolerance * 0.5 || point.x > bounds.x + bounds.width + tolerance * 0.5;
  const outsideY =
    point.y < bounds.y - tolerance * 0.5 || point.y > bounds.y + bounds.height + tolerance * 0.5;
  if (outsideX && outsideY) {
    const corners = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      { x: bounds.x, y: bounds.y + bounds.height },
    ];
    if (corners.some((c) => Math.hypot(point.x - c.x, point.y - c.y) <= tolerance * 3))
      return 'rotate';
  }
  return null;
}

/**
 * Smart-guide snapped drag delta: offer each moving point (selection
 * bounds corners/centre, or the dragged anchors) to `smartSnap` at its
 * moved position and adjust the delta so the best snap lands exactly.
 */
export function snappedMoveDelta(
  doc: VectorDocument,
  movingPoints: Vec[],
  delta: Vec,
  tolerance: number,
  excludeIds: string[] = [],
): { delta: Vec; snap: SnapResult | null } {
  let best: { delta: Vec; snap: SnapResult; correction: number } | null = null;
  for (const moving of movingPoints) {
    const moved = { x: moving.x + delta.x, y: moving.y + delta.y };
    const snap = smartSnap(doc, moved, tolerance, excludeIds);
    if (!snap) continue;
    const correction = Math.hypot(snap.point.x - moved.x, snap.point.y - moved.y);
    if (!best || correction < best.correction) {
      best = {
        delta: { x: delta.x + snap.point.x - moved.x, y: delta.y + snap.point.y - moved.y },
        snap,
        correction,
      };
    }
  }
  return best ? { delta: best.delta, snap: best.snap } : { delta, snap: null };
}

/** Moving points for an object drag: bounds corners, edge midpoints, centre. */
export function boundsMovingPoints(bounds: Rect): Vec[] {
  return [
    ...boundingBoxHandles(bounds).map((h) => h.point),
    { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
  ];
}

/** Bounds of the current selection (preview/geometric per preference). */
export function selectionBoundsOf(doc: VectorDocument, ids: string[]): Rect | null {
  const nodes = ids.flatMap((id) => findNode(doc, id) ?? []);
  return boundsOf(nodes, doc.viewPrefs.usePreviewBounds ? 'preview' : 'geometric');
}
