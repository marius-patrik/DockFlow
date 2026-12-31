import { boolRings } from './bool-rings';
import { cloneAppearance } from './clone-appearance';
import { blobOutline } from './drawing';
import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import { ringsToSubpaths } from './live-paint-rings-to-subpaths';
import { flattenSubpath, newId, type Vec, type VectorDocument, type VectorNode } from './model';
import { nodeFaceRings } from './node-face-rings';
import type { ClipperLike } from './pathfinder';
import { ringArea } from './ring-area';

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
