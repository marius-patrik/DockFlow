import type { VectorDocument } from './model';
import type { AnchorRef } from './selection';
import { mapNodes } from './selection-map-nodes';

/**
 * Delete anchors: removing anchors from a closed subpath keeps it closed;
 * an open subpath splits at each removed anchor; fragments under two
 * anchors (three for closed) are dropped.
 */
export function deleteAnchors(doc: VectorDocument, refs: AnchorRef[]): VectorDocument {
  const byNode = new Map<string, Set<string>>();
  for (const ref of refs) {
    const set = byNode.get(ref.nodeId) ?? new Set<string>();
    set.add(`${ref.subpath}:${ref.anchor}`);
    byNode.set(ref.nodeId, set);
  }
  return mapNodes(doc, (node) => {
    const drop = byNode.get(node.id);
    if (!drop || node.kind !== 'path') return node;
    const subpaths = node.subpaths.flatMap((sp, s) => {
      const kept = sp.anchors.filter((_, i) => !drop.has(`${s}:${i}`));
      if (kept.length === sp.anchors.length) return [sp];
      if (sp.closed) return kept.length >= 3 ? [{ closed: true, anchors: kept }] : [];
      const fragments: (typeof sp)[] = [];
      let run: typeof sp.anchors = [];
      sp.anchors.forEach((a, i) => {
        if (drop.has(`${s}:${i}`)) {
          if (run.length >= 2) fragments.push({ closed: false, anchors: run });
          run = [];
        } else run.push(a);
      });
      if (run.length >= 2) fragments.push({ closed: false, anchors: run });
      return fragments;
    });
    return { ...node, subpaths };
  });
}
