import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import { applyGraphicStyleToNodes } from './apply-graphic-style-to-nodes';
import { cloneAppearance } from './clone-appearance';
import { findVectorNode } from './find-vector-node';
import type { VectorDocument } from './model';

/** Redefine a style from a node; linked nodes re-apply the new look. */
export function redefineGraphicStyle(
  doc: VectorDocument,
  styleId: string,
  nodeId: string,
): VectorDocument {
  const node = findVectorNode(doc.nodes, nodeId);
  if (!node || !doc.graphicStyles.some((style) => style.id === styleId)) return doc;
  const appearance = cloneAppearance(node.appearance);
  appearance.graphicStyleId = undefined;
  const next: VectorDocument = {
    ...doc,
    graphicStyles: doc.graphicStyles.map((style) =>
      style.id === styleId ? { ...style, appearance } : style,
    ),
  };
  const linked: string[] = [];
  mapVectorNodes(next.nodes, (entry) => {
    if (entry.appearance.graphicStyleId === styleId && entry.id !== nodeId) linked.push(entry.id);
    return entry;
  });
  return applyGraphicStyleToNodes(next, styleId, linked, 'replace');
}
