import { nodeSubpaths, type Subpath, type VectorNode } from './model';
import { dist } from './path-ops-dist';
import { lerp } from './path-ops-lerp';
import { reverseSubpaths } from './reverse-subpaths';

function mergeEnds(a: Subpath, b: Subpath, average: boolean): Subpath {
  const aEnd = a.anchors[a.anchors.length - 1];
  const bStart = b.anchors[0];
  if (!aEnd || !bStart) return { closed: false, anchors: [...a.anchors, ...b.anchors] };
  const anchors = [...a.anchors];
  if (average || dist(aEnd.point, bStart.point) < 0.01) {
    const mid = average ? lerp(aEnd.point, bStart.point, 0.5) : aEnd.point;
    anchors[anchors.length - 1] = {
      ...aEnd,
      point: mid,
      outHandle: bStart.outHandle,
      smooth: aEnd.smooth || bStart.smooth,
    };
    anchors.push(...b.anchors.slice(1));
  } else {
    anchors.push(...b.anchors);
  }
  return { closed: false, anchors };
}

/**
 * Join open subpaths end-to-end (nearest endpoints first), optionally
 * averaging the joined endpoints to their midpoint first (Ctrl+J /
 * Ctrl+Alt+Shift+J semantics). Returns one path node.
 */
export function joinNodes(nodes: VectorNode[], average = false): VectorNode | null {
  const open: Subpath[] = [];
  const closed: Subpath[] = [];
  for (const node of nodes) {
    for (const sp of nodeSubpaths(node)) (sp.closed ? closed : open).push(structuredClone(sp));
  }
  const firstOpen = open.shift();
  if (!firstOpen) return null;
  let current = firstOpen;
  while (open.length > 0) {
    const currentFirst = current.anchors[0];
    const currentLast = current.anchors[current.anchors.length - 1];
    if (!currentFirst || !currentLast) break;
    const ends = [
      { point: currentFirst.point, atStart: true },
      { point: currentLast.point, atStart: false },
    ];
    let best: { index: number; reverse: boolean; atStart: boolean; d: number } | null = null;
    open.forEach((sp, index) => {
      const spFirst = sp.anchors[0];
      const spLast = sp.anchors[sp.anchors.length - 1];
      if (!spFirst || !spLast) return;
      const candidates = [
        { point: spFirst.point, reverse: false },
        { point: spLast.point, reverse: true },
      ];
      for (const end of ends) {
        for (const cand of candidates) {
          const d = dist(end.point, cand.point);
          if (!best || d < best.d) best = { index, reverse: cand.reverse, atStart: end.atStart, d };
        }
      }
    });
    const chosen = best as unknown as { index: number; reverse: boolean; atStart: boolean };
    let next = open.splice(chosen.index, 1)[0];
    if (!next) break;
    if (chosen.reverse) next = reverseSubpaths([next])[0] ?? next;
    if (chosen.atStart) {
      next = reverseSubpaths([next])[0] ?? next;
      current = mergeEnds(next, current, average);
    } else {
      current = mergeEnds(current, next, average);
    }
  }
  const first = nodes[0];
  if (!first) return null;
  const currentFirst = current.anchors[0];
  const currentLast = current.anchors[current.anchors.length - 1];
  const gap = currentFirst && currentLast ? dist(currentFirst.point, currentLast.point) : 0;
  return {
    kind: 'path',
    id: first.id,
    name: 'Joined path',
    subpaths: [...closed, { ...current, closed: gap < 0.01 && current.anchors.length > 2 }],
    appearance: first.appearance,
    visible: true,
    locked: false,
  };
}
