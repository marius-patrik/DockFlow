import { boolRings } from './bool-rings';
import { cloneAppearance } from './clone-appearance';
import { computeFaces } from './compute-faces';
import type { ComputedFace, ShapeBuilderOptions } from './live-paint';
import { replaceNodes } from './live-paint-replace-nodes';
import { ringsToSubpaths } from './live-paint-rings-to-subpaths';
import { defaultAppearance, newId, type Vec, type VectorDocument, type VectorNode } from './model';
import type { ClipperLike } from './pathfinder';
import { pointInFace } from './point-in-face';
import { pointSegmentDistance } from './point-segment-distance';
import { segmentsCross } from './segments-cross';
import { setProxyPaint } from './set-proxy-paint';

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
