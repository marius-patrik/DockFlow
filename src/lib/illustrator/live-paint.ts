import { cloneAppearance, proxyPaint, setProxyPaint } from './appearance';
import { blobOutline } from './drawing';
import {
  defaultAppearance,
  fillItem,
  flattenSubpath,
  type LivePaintEdge,
  type LivePaintFace,
  type LivePaintGapSize,
  type LivePaintSpec,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Paint,
  type Subpath,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { boolRings, type ClipperLike, pathfinder, type Ring } from './pathfinder';

/**
 * Shape Builder, Live Paint and Shaper groups (parity §3 remainder).
 * All three work on the planar subdivision ("faces") of overlapping
 * closed artwork, computed with Clipper2 booleans server-side (the
 * `pathfinder` divide op); the panel sends gestures to the
 * `illustrator.shapeBuilder` / `livePaint*` / `shaper*` procedures and
 * receives the updated document, so agents get identical semantics
 * through MCP. Face/edge painting on an existing Live Paint group is
 * pure (stored subdivision), no boolean engine needed.
 */

export const LIVE_PAINT_GAPS: Record<Exclude<LivePaintGapSize, 'custom'>, number> = {
  small: 3,
  medium: 6,
  large: 12,
};
export function resolveGap(gapSize: LivePaintGapSize, customGap = 0): number {
  return gapSize === 'custom' ? Math.min(500, Math.max(0, customGap)) : LIVE_PAINT_GAPS[gapSize];
}

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export function ringArea(ring: Vec[] | Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Vec | [number, number];
    const b = ring[(i + 1) % ring.length] as Vec | [number, number];
    const ax = Array.isArray(a) ? a[0] : a.x;
    const ay = Array.isArray(a) ? a[1] : a.y;
    const bx = Array.isArray(b) ? b[0] : b.x;
    const by = Array.isArray(b) ? b[1] : b.y;
    area += ax * by - bx * ay;
  }
  return area / 2;
}
export function pointInRing(point: Vec, ring: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a === undefined || b === undefined) continue;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
/** Even-odd containment across a face's rings (outer + holes). */
export function pointInFace(point: Vec, rings: Vec[][]): boolean {
  return rings.filter((ring) => pointInRing(point, ring)).length % 2 === 1;
}
function pointSegmentDistance(point: Vec, a: Vec, b: Vec): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
  return { d: Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)), t };
}
function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): Vec | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denom;
  const u = ((c.y - a.y) * r.x - (c.x - a.x) * r.y) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

/**
 * Bridge gaps up to `gap` points so paint stops at them: a nearly
 * closed subpath closes, and an open endpoint within `gap` of another
 * segment (or endpoint) extends to meet it. Returns new subpaths.
 */
export function closeGaps(subpaths: Subpath[], gap: number): Subpath[] {
  if (gap <= 0) return subpaths;
  const lines = subpaths.map((sp) => ({ closed: sp.closed, pts: flattenSubpath(sp) }));
  const segments: { a: Vec; b: Vec; owner: number }[] = [];
  lines.forEach((line, owner) => {
    for (let i = 0; i + 1 < line.pts.length; i++) {
      const a = line.pts[i];
      const b = line.pts[i + 1];
      if (a && b) segments.push({ a, b, owner });
    }
  });
  return lines.map((line, owner) => {
    const pts = [...line.pts];
    if (line.closed || pts.length < 2)
      return { closed: line.closed, anchors: pts.map((point) => ({ point })) };
    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];
    if (firstPt && lastPt && dist(firstPt, lastPt) <= gap)
      return { closed: true, anchors: pts.map((point) => ({ point })) };
    for (const end of [0, pts.length - 1]) {
      const p = pts[end];
      if (p === undefined) continue;
      let best: { d: number; at: Vec } | null = null;
      for (const { a, b, owner: segmentOwner } of segments) {
        if (segmentOwner === owner) continue;
        const { d, t } = pointSegmentDistance(p, a, b);
        if (d > 0.001 && d <= gap && (!best || d < best.d))
          best = { d, at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } };
      }
      if (best) {
        if (end === 0) pts.unshift(best.at);
        else pts.push(best.at);
      }
    }
    const closedFirst = pts[0];
    const closedLast = pts[pts.length - 1];
    const closed =
      closedFirst !== undefined &&
      closedLast !== undefined &&
      dist(closedFirst, closedLast) <= 0.001;
    return { closed, anchors: pts.map((point) => ({ point })) };
  });
}

/** Closed rings of a node (gap-bridged), as Clipper operand rings. */
export function nodeFaceRings(node: VectorNode, gap = 0): Ring[] {
  return closeGaps(nodeSubpaths(node), gap)
    .filter((sp) => sp.closed)
    .map((sp) => flattenSubpath(sp).map((p) => [p.x, p.y] as [number, number]))
    .filter((ring) => ring.length >= 3 && Math.abs(ringArea(ring)) > 0.01);
}

export interface ComputedFace {
  rings: Vec[][];
  /** Index of the topmost operand covering the face. */
  operand: number;
  area: number;
}
/** Planar subdivision of the operands into faces (divide). */
export function computeFaces(c: ClipperLike, nodes: VectorNode[], gap = 0): ComputedFace[] {
  const operands = nodes.map((node) => nodeFaceRings(node, gap));
  const usable = operands.filter((rings) => rings.length > 0);
  const firstUsable = usable[0];
  if (!firstUsable) return [];
  const pieces =
    usable.length === 1
      ? firstUsable.map((ring) => ({ rings: [ring], operand: 0 }))
      : pathfinder(c, 'divide', usable);
  // Divide emits one piece per ring; hole rings wind opposite to outer
  // rings, so reattach each hole to the smallest outer face containing it.
  const rings = pieces.flatMap((piece) =>
    piece.rings.flatMap((ring) => {
      const pts = ring.map(([x, y]) => ({ x, y }));
      const area = ringArea(pts);
      return Math.abs(area) < 0.01 ? [] : [{ pts, area, operand: piece.operand }];
    }),
  );
  const outerSign = rings.length && (rings[0]?.area ?? 0) < 0 ? -1 : 1;
  const faces: ComputedFace[] = rings
    .filter((r) => Math.sign(r.area) === outerSign)
    .map((r) => ({ rings: [r.pts], operand: r.operand, area: Math.abs(r.area) }));
  for (const hole of rings.filter((r) => Math.sign(r.area) !== outerSign)) {
    const holeFirst = hole.pts[0];
    const host = faces
      .filter((f) => {
        const faceOuter = f.rings[0];
        return (
          holeFirst !== undefined && faceOuter !== undefined && pointInRing(holeFirst, faceOuter)
        );
      })
      .sort((a, b) => a.area - b.area)[0];
    if (host) {
      host.rings.push(hole.pts);
      host.area -= Math.abs(hole.area);
    } else {
      faces.push({ rings: [hole.pts], operand: hole.operand, area: Math.abs(hole.area) });
    }
  }
  return faces.sort((a, b) => b.area - a.area);
}

/**
 * Live Paint edges: source path sections split where they cross other
 * paths, each carrying its source node's stroke.
 */
export function computeEdges(nodes: VectorNode[], gap = 0): LivePaintEdge[] {
  const lines: { pts: Vec[]; closed: boolean; node: VectorNode }[] = [];
  for (const node of nodes)
    for (const sp of closeGaps(nodeSubpaths(node), gap)) {
      const pts = flattenSubpath(sp);
      if (pts.length >= 2) lines.push({ pts, closed: sp.closed, node });
    }
  const edges: LivePaintEdge[] = [];
  lines.forEach((line, li) => {
    const splits = new Map<number, { t: number; at: Vec }[]>();
    const addSplit = (seg: number, t: number, at: Vec) => {
      const list = splits.get(seg) ?? [];
      list.push({ t, at });
      splits.set(seg, list);
    };
    const segCount = line.closed ? line.pts.length : line.pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = line.pts[i];
      const b = line.pts[(i + 1) % line.pts.length];
      if (a === undefined || b === undefined) continue;
      lines.forEach((other, oi) => {
        if (oi === li) return;
        const otherSegs = other.closed ? other.pts.length : other.pts.length - 1;
        for (let j = 0; j < otherSegs; j++) {
          const otherA = other.pts[j];
          const otherB = other.pts[(j + 1) % other.pts.length];
          if (!otherA || !otherB) continue;
          const hit = segmentsCross(a, b, otherA, otherB);
          if (hit) {
            const len = dist(a, b) || 1;
            addSplit(i, dist(a, hit) / len, hit);
          }
        }
      });
    }
    // Walk the polyline, cutting at split points.
    const lineFirst = line.pts[0];
    let current: Vec[] = lineFirst ? [lineFirst] : [];
    const strokePaint = proxyPaint(line.node.appearance, 'stroke');
    const strokeItemFound = line.node.appearance.items.find(
      (i) => i.kind === 'stroke' && i.visible,
    );
    const flush = () => {
      if (current.length >= 2)
        edges.push({
          id: newId('edge'),
          points: current,
          stroke: strokePaint.type === 'none' ? null : structuredClone(strokePaint),
          weight: strokeItemFound?.stroke?.weight ?? 1.5,
        });
    };
    // Cut positions may land exactly on flattened vertices, so match by
    // rounded position during the walk rather than by segment parameter.
    const cutKeys = new Set<string>();
    for (const list of splits.values())
      for (const s of list) cutKeys.add(`${Math.round(s.at.x * 100)},${Math.round(s.at.y * 100)}`);
    const isCut = (p: Vec) => cutKeys.has(`${Math.round(p.x * 100)},${Math.round(p.y * 100)}`);
    for (let i = 0; i < segCount; i++) {
      const b = line.pts[(i + 1) % line.pts.length];
      if (b === undefined) continue;
      const cuts = (splits.get(i) ?? [])
        .filter((s) => s.t > 0.001 && s.t < 0.999)
        .sort((x, y) => x.t - y.t);
      for (const cut of cuts) {
        current.push(cut.at);
        flush();
        current = [cut.at];
      }
      current.push(b);
      if (isCut(b) && i < segCount - 1 && current.length >= 2) {
        flush();
        current = [b];
      }
    }
    flush();
  });
  // Dedupe coincident edges (shared borders appear from both operands).
  const seen = new Set<string>();
  return edges.filter((edge) => {
    const key = edge.points.map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`).join(' ');
    const reversed = [...edge.points]
      .reverse()
      .map((p) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`)
      .join(' ');
    if (seen.has(key) || seen.has(reversed)) return false;
    seen.add(key);
    return true;
  });
}

function replaceNodes(
  doc: VectorDocument,
  ids: string[],
  replacement: VectorNode[],
): VectorDocument {
  const idSet = new Set(ids);
  const at = doc.nodes.findIndex((n) => idSet.has(n.id));
  const nodes = doc.nodes.filter((n) => !idSet.has(n.id));
  nodes.splice(at < 0 ? nodes.length : at, 0, ...replacement);
  return { ...doc, nodes };
}
function findGroup(doc: VectorDocument, groupId: string) {
  const node = doc.nodes.find((n) => n.id === groupId);
  return node?.kind === 'group' ? node : null;
}
const ringsToSubpaths = (rings: Vec[][]): Subpath[] =>
  rings.map((ring) => ({ closed: true, anchors: ring.map((point) => ({ point })) }));

/** Make a Live Paint group from the selected artwork (parity §3). */
export function makeLivePaint(
  c: ClipperLike,
  doc: VectorDocument,
  ids: string[],
  options: { gapSize?: LivePaintGapSize | undefined; gap?: number | undefined } = {},
): { document: VectorDocument; groupId: string | null } {
  const nodes = doc.nodes.filter((n) => ids.includes(n.id) && !n.locked);
  if (!nodes.length) return { document: doc, groupId: null };
  const gapSize = options.gapSize ?? 'small';
  const gap = resolveGap(gapSize, options.gap);
  const faces: LivePaintFace[] = computeFaces(c, nodes, gap).map((face) => {
    const fill = proxyPaint(nodes[face.operand]?.appearance ?? defaultAppearance(), 'fill');
    return {
      id: newId('face'),
      rings: face.rings,
      fill: fill.type === 'none' ? null : structuredClone(fill),
    };
  });
  const group: VectorNode = {
    kind: 'group',
    id: newId('live-paint'),
    name: 'Live Paint Group',
    children: nodes,
    livePaint: { gapSize, gap, faces, edges: computeEdges(nodes, gap) },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: nodes[0]?.layerId,
  };
  return { document: replaceNodes(doc, ids, [group]), groupId: group.id };
}

/** Face/edge under a point in a Live Paint group (hover/selection). */
export function livePaintHit(
  doc: VectorDocument,
  groupId: string,
  point: Vec,
  tolerance = 4,
): { faceId: string | null; edgeId: string | null } {
  const group = findGroup(doc, groupId);
  const spec = group?.livePaint;
  if (!spec) return { faceId: null, edgeId: null };
  let edgeId: string | null = null;
  let best = tolerance;
  for (const edge of spec.edges)
    for (let i = 0; i + 1 < edge.points.length; i++) {
      const edgeA = edge.points[i];
      const edgeB = edge.points[i + 1];
      if (!edgeA || !edgeB) continue;
      const { d } = pointSegmentDistance(point, edgeA, edgeB);
      if (d < best) {
        best = d;
        edgeId = edge.id;
      }
    }
  const face = [...spec.faces].reverse().find((f) => pointInFace(point, f.rings));
  return { faceId: face?.id ?? null, edgeId };
}

function updateLivePaint(
  doc: VectorDocument,
  groupId: string,
  update: (spec: LivePaintSpec) => LivePaintSpec,
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return doc;
  return replaceNodes(doc, [groupId], [{ ...group, livePaint: update(group.livePaint) }]);
}
/** Paint the face under `point` (or by id) with `fill` (null clears). */
export function paintLivePaintFace(
  doc: VectorDocument,
  groupId: string,
  target: { point?: Vec | undefined; faceId?: string | undefined },
  fill: Paint | null,
): { document: VectorDocument; faceId: string | null } {
  const faceId =
    target.faceId ?? (target.point ? livePaintHit(doc, groupId, target.point, 0).faceId : null);
  if (!faceId) return { document: doc, faceId: null };
  return {
    document: updateLivePaint(doc, groupId, (spec) => ({
      ...spec,
      faces: spec.faces.map((f) =>
        f.id === faceId ? { ...f, fill: fill ? structuredClone(fill) : null } : f,
      ),
    })),
    faceId,
  };
}
/** Paint the edge under `point` (or by id) with `stroke` (null clears). */
export function paintLivePaintEdge(
  doc: VectorDocument,
  groupId: string,
  target: { point?: Vec | undefined; edgeId?: string | undefined; tolerance?: number | undefined },
  stroke: Paint | null,
  weight?: number,
): { document: VectorDocument; edgeId: string | null } {
  const edgeId =
    target.edgeId ??
    (target.point ? livePaintHit(doc, groupId, target.point, target.tolerance ?? 6).edgeId : null);
  if (!edgeId) return { document: doc, edgeId: null };
  return {
    document: updateLivePaint(doc, groupId, (spec) => ({
      ...spec,
      edges: spec.edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              stroke: stroke ? structuredClone(stroke) : null,
              weight: weight ?? e.weight,
            }
          : e,
      ),
    })),
    edgeId,
  };
}
/** Change gap options and recompute the subdivision, keeping paints by overlap. */
export function setLivePaintGap(
  c: ClipperLike,
  doc: VectorDocument,
  groupId: string,
  gapSize: LivePaintGapSize,
  customGap = 0,
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return doc;
  const gap = resolveGap(gapSize, customGap);
  const old = group.livePaint;
  const faces: LivePaintFace[] = computeFaces(c, group.children, gap).map((face) => {
    const outerRing = face.rings[0] ?? [];
    const centre = outerRing.reduce(
      (acc, p) => ({
        x: acc.x + p.x / (outerRing.length || 1),
        y: acc.y + p.y / (outerRing.length || 1),
      }),
      { x: 0, y: 0 },
    );
    const previous = old.faces.find((f) => pointInFace(centre, f.rings));
    const fill = previous
      ? previous.fill
      : proxyPaint(group.children[face.operand]?.appearance ?? defaultAppearance(), 'fill');
    return {
      id: newId('face'),
      rings: face.rings,
      fill: !fill || fill.type === 'none' ? null : structuredClone(fill),
    };
  });
  return replaceNodes(
    doc,
    [groupId],
    [
      {
        ...group,
        livePaint: { gapSize, gap, faces, edges: computeEdges(group.children, gap) },
      },
    ],
  );
}
/**
 * Expand a Live Paint group to regular paths: painted faces become
 * filled paths (adjacent same-fill faces merge when asked), painted
 * edges become stroked paths.
 */
export function expandLivePaint(
  c: ClipperLike,
  doc: VectorDocument,
  groupId: string,
  mergeSameFill = true,
): { document: VectorDocument; nodeIds: string[] } {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return { document: doc, nodeIds: [] };
  const spec = group.livePaint;
  const nodes: VectorNode[] = [];
  const painted = spec.faces.filter((f) => f.fill);
  const byFill = new Map<string, LivePaintFace[]>();
  for (const face of painted) {
    const key = mergeSameFill ? JSON.stringify(face.fill) : face.id;
    byFill.set(key, [...(byFill.get(key) ?? []), face]);
  }
  for (const groupFaces of byFill.values()) {
    let rings: Ring[] = groupFaces.flatMap((f) =>
      f.rings.map((ring) => ring.map((p) => [p.x, p.y] as [number, number])),
    );
    if (mergeSameFill && groupFaces.length > 1) rings = boolRings(c, 'union', rings, []);
    const firstFace = groupFaces[0];
    if (!firstFace?.fill) continue;
    nodes.push({
      kind: 'path',
      id: newId(),
      name: 'Live Paint face',
      subpaths: ringsToSubpaths(rings.map((ring) => ring.map(([x, y]) => ({ x, y })))),
      fillRule: 'evenodd',
      appearance: { items: [fillItem(structuredClone(firstFace.fill))], opacity: 1 },
      visible: true,
      locked: false,
      layerId: group.layerId,
    });
  }
  for (const edge of spec.edges) {
    if (!edge.stroke) continue;
    nodes.push({
      kind: 'path',
      id: newId(),
      name: 'Live Paint edge',
      subpaths: [{ closed: false, anchors: edge.points.map((point) => ({ point })) }],
      appearance: {
        items: [strokeItem(structuredClone(edge.stroke), edge.weight)],
        opacity: 1,
      },
      visible: true,
      locked: false,
      layerId: group.layerId,
    });
  }
  return {
    document: replaceNodes(doc, [groupId], nodes),
    nodeIds: nodes.map((n) => n.id),
  };
}
/** Release a Live Paint group back to its source paths. */
export function releaseLivePaint(
  doc: VectorDocument,
  groupId: string,
): { document: VectorDocument; nodeIds: string[] } {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return { document: doc, nodeIds: [] };
  return {
    document: replaceNodes(doc, [groupId], group.children),
    nodeIds: group.children.map((n) => n.id),
  };
}

function faceTouchedByGesture(face: ComputedFace, gesture: Vec[]): boolean {
  if (gesture.some((p) => pointInFace(p, face.rings))) return true;
  for (let i = 0; i + 1 < gesture.length; i++) {
    const gestureA = gesture[i];
    const gestureB = gesture[i + 1];
    if (!gestureA || !gestureB) continue;
    for (const ring of face.rings)
      for (let j = 0; j < ring.length; j++) {
        const ringA = ring[j];
        const ringB = ring[(j + 1) % ring.length];
        if (ringA && ringB && segmentsCross(gestureA, gestureB, ringA, ringB)) return true;
      }
  }
  return false;
}
function ringDistance(a: Vec[], b: Vec[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const p of a)
    for (let i = 0; i < b.length; i++) {
      const segA = b[i];
      const segB = b[(i + 1) % b.length];
      if (segA && segB) best = Math.min(best, pointSegmentDistance(p, segA, segB).d);
    }
  return best;
}

export interface ShapeBuilderOptions {
  mode?: 'merge' | 'delete' | undefined;
  /** Fill for the merged region; absent keeps the topmost touched face's. */
  fill?: Paint | undefined;
  /** Faces separated by at most this gap merge together (gap detection). */
  gap?: number | undefined;
}
/**
 * Shape Builder (Shift+M): drag across faces to merge them into one
 * shape coloured with the current fill; Alt-click deletes a face.
 * Untouched faces become individual paths with their own appearance.
 */
export function shapeBuilder(
  c: ClipperLike,
  doc: VectorDocument,
  ids: string[],
  gesture: Vec[],
  options: ShapeBuilderOptions = {},
): { document: VectorDocument; nodeIds: string[]; mergedFaces: number } {
  const nodes = doc.nodes.filter((n) => ids.includes(n.id) && !n.locked);
  if (nodes.length < 1 || gesture.length < 1) return { document: doc, nodeIds: [], mergedFaces: 0 };
  const faces = computeFaces(c, nodes, options.gap ?? 0);
  const touched = new Set<number>();
  faces.forEach((face, i) => {
    if (faceTouchedByGesture(face, gesture)) touched.add(i);
  });
  // Gap detection: faces within `gap` of a touched face join the merge.
  if ((options.gap ?? 0) > 0) {
    let grew = true;
    while (grew) {
      grew = false;
      faces.forEach((face, i) => {
        if (touched.has(i)) return;
        for (const t of touched)
          if (ringDistance(face.rings[0] ?? [], faces[t]?.rings[0] ?? []) <= (options.gap ?? 0)) {
            touched.add(i);
            grew = true;
            break;
          }
      });
    }
  }
  if (!touched.size) return { document: doc, nodeIds: [], mergedFaces: 0 };
  const result: VectorNode[] = [];
  faces.forEach((face, i) => {
    if (touched.has(i)) return;
    result.push({
      kind: 'path',
      id: newId(),
      name: `${nodes[face.operand]?.name ?? 'Face'} face`,
      subpaths: ringsToSubpaths(face.rings),
      fillRule: 'evenodd',
      appearance: cloneAppearance(nodes[face.operand]?.appearance ?? defaultAppearance()),
      visible: true,
      locked: false,
      layerId: nodes[face.operand]?.layerId,
    });
  });
  if ((options.mode ?? 'merge') === 'merge') {
    const touchedFaces = [...touched]
      .map((i) => faces[i])
      .filter((f): f is ComputedFace => f !== undefined);
    const rings = boolRings(
      c,
      'union',
      touchedFaces.flatMap((f) =>
        f.rings.map((ring) => ring.map((p) => [p.x, p.y] as [number, number])),
      ),
      [],
    );
    const topmost = touchedFaces.reduce((a, b) => (b.operand > a.operand ? b : a));
    const topmostAppearance = nodes[topmost.operand]?.appearance ?? defaultAppearance();
    const appearance = options.fill
      ? setProxyPaint(cloneAppearance(topmostAppearance), 'fill', options.fill)
      : cloneAppearance(topmostAppearance);
    result.push({
      kind: 'path',
      id: newId(),
      name: 'Shape Builder shape',
      subpaths: ringsToSubpaths(rings.map((ring) => ring.map(([x, y]) => ({ x, y })))),
      fillRule: 'evenodd',
      appearance,
      visible: true,
      locked: false,
      layerId: nodes[topmost.operand]?.layerId,
    });
  }
  return {
    document: replaceNodes(doc, ids, result),
    nodeIds: result.map((n) => n.id),
    mergedFaces: touched.size,
  };
}

/** Alt-pick: fill paint of the topmost artwork under a point. */
export function pickPaintAt(doc: VectorDocument, point: Vec): Paint | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (node === undefined) continue;
    if (!node.visible) continue;
    const rings = nodeFaceRings(node);
    if (
      rings.some((ring) =>
        pointInRing(
          point,
          ring.map(([x, y]) => ({ x, y })),
        ),
      )
    ) {
      const fill = proxyPaint(node.appearance, 'fill');
      return fill.type === 'none' ? null : structuredClone(fill);
    }
  }
  return null;
}

/** Wrap recognised shapes in a Shaper group (or add to an existing one). */
export function makeShaperGroup(
  doc: VectorDocument,
  ids: string[],
  scribbleWidth = 24,
): { document: VectorDocument; groupId: string | null } {
  const nodes = doc.nodes.filter((n) => ids.includes(n.id) && !n.locked);
  if (!nodes.length) return { document: doc, groupId: null };
  const group: VectorNode = {
    kind: 'group',
    id: newId('shaper'),
    name: 'Shaper Group',
    children: nodes,
    shaper: { scribbleWidth },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: nodes[0]?.layerId,
  };
  return { document: replaceNodes(doc, ids, [group]), groupId: group.id };
}

/**
 * Shaper scribble: across two or more shapes combines them into one;
 * across a single shape deletes the scribbled region.
 */
export function shaperScribble(
  c: ClipperLike,
  doc: VectorDocument,
  groupId: string,
  points: Vec[],
  width?: number | undefined,
): { document: VectorDocument; action: 'combine' | 'delete' | 'none'; childIds: string[] } {
  const group = findGroup(doc, groupId);
  if (!group?.shaper || points.length < 2) return { document: doc, action: 'none', childIds: [] };
  const ribbon = blobOutline(points, { brushSize: width ?? group.shaper.scribbleWidth });
  const ribbonRing = flattenSubpath(ribbon).map((p) => [p.x, p.y] as [number, number]);
  const touched = group.children.filter((child) =>
    nodeFaceRings(child).some((ring) => boolRings(c, 'intersect', [ring], [ribbonRing]).length > 0),
  );
  if (!touched.length) return { document: doc, action: 'none', childIds: [] };
  const touchedIds = new Set(touched.map((n) => n.id));
  const rest = group.children.filter((n) => !touchedIds.has(n.id));
  if (touched.length >= 2) {
    const rings = boolRings(
      c,
      'union',
      touched.flatMap((n) => nodeFaceRings(n)),
      [],
    );
    const topmost = touched[touched.length - 1];
    if (!topmost) return { document: doc, action: 'none', childIds: [] };
    const combined: VectorNode = {
      kind: 'path',
      id: newId(),
      name: 'Shaper shape',
      subpaths: ringsToSubpaths(rings.map((ring) => ring.map(([x, y]) => ({ x, y })))),
      fillRule: 'evenodd',
      appearance: cloneAppearance(topmost.appearance),
      visible: true,
      locked: false,
    };
    const next = { ...group, children: [...rest, combined] };
    return {
      document: replaceNodes(doc, [groupId], [next]),
      action: 'combine',
      childIds: [combined.id],
    };
  }
  const child = touched[0];
  if (!child) return { document: doc, action: 'none', childIds: [] };
  const rings = boolRings(c, 'difference', nodeFaceRings(child), [ribbonRing]);
  const pieces: VectorNode[] = rings
    .filter((ring) => Math.abs(ringArea(ring)) > 0.01)
    .map((ring, i) => ({
      kind: 'path' as const,
      id: newId(),
      name: `${child.name}${rings.length > 1 ? ` ${i + 1}` : ''}`,
      subpaths: ringsToSubpaths([ring.map(([x, y]) => ({ x, y }))]),
      fillRule: 'evenodd' as const,
      appearance: cloneAppearance(child.appearance),
      visible: true,
      locked: false,
    }));
  const next = { ...group, children: [...rest, ...pieces] };
  return {
    document: replaceNodes(doc, [groupId], [next]),
    action: 'delete',
    childIds: pieces.map((p) => p.id),
  };
}

/** Edit a recognised Shaper shape: move, resize (scale about centre), recolour. */
export function editShaperShape(
  doc: VectorDocument,
  groupId: string,
  childId: string,
  edit: {
    dx?: number | undefined;
    dy?: number | undefined;
    scale?: number | undefined;
    fill?: Paint | undefined;
  },
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.shaper) return doc;
  const children = group.children.map((child) => {
    if (child.id !== childId) return child;
    let next = child;
    if (edit.fill)
      next = { ...next, appearance: setProxyPaint(next.appearance, 'fill', edit.fill) };
    const bounds = nodeBounds(next);
    const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const scale = edit.scale ?? 1;
    const map = (p: Vec): Vec => ({
      x: centre.x + (p.x - centre.x) * scale + (edit.dx ?? 0),
      y: centre.y + (p.y - centre.y) * scale + (edit.dy ?? 0),
    });
    if (next.kind === 'shape') {
      const tl = map({ x: next.x, y: next.y });
      next = { ...next, x: tl.x, y: tl.y, width: next.width * scale, height: next.height * scale };
    } else if (next.kind === 'path') {
      next = {
        ...next,
        subpaths: next.subpaths.map((sp) => ({
          closed: sp.closed,
          anchors: sp.anchors.map((a) => ({
            point: map(a.point),
            inHandle: a.inHandle ? map(a.inHandle) : undefined,
            outHandle: a.outHandle ? map(a.outHandle) : undefined,
            smooth: a.smooth,
          })),
        })),
      };
    }
    return next;
  });
  return replaceNodes(doc, [groupId], [{ ...group, children }]);
}
