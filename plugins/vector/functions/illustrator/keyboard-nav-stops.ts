import type { DocShape, NavStop } from './accessibility';
import { accessibleName } from './accessible-name';
import type { VectorNode } from './model';

/** Tab stops: visible, unlocked, non-template nodes in panel order. */
export function keyboardNavStops(doc: DocShape): NavStop[] {
  const layers = doc.layers ?? [];
  const layerById = new Map(layers.map((l) => [l.id, l]));
  const ordered: { node: VectorNode; depth: number }[] = [];
  const pushNode = (node: VectorNode, depth: number) => {
    if (!node.visible) return;
    const layer = 'layerId' in node && node.layerId ? layerById.get(node.layerId) : undefined;
    if (layer && (!layer.visible || layer.template)) return;
    ordered.push({ node, depth });
    if (node.kind === 'group') for (const child of node.children) pushNode(child, depth + 1);
  };
  for (const layer of layers) {
    const inLayer = (doc.nodes ?? []).filter(
      (n) => ('layerId' in n ? n.layerId : undefined) === layer.id,
    );
    for (const node of inLayer.slice().reverse()) pushNode(node, 0);
  }
  const unlayered = (doc.nodes ?? []).filter(
    (n) => !('layerId' in n && n.layerId && layerById.has(n.layerId)),
  );
  for (const node of unlayered.slice().reverse()) pushNode(node, 0);
  const total = ordered.length;
  return ordered.map(({ node, depth }, i) => ({
    id: node.id,
    name: accessibleName(node),
    kind: node.kind,
    layerId: 'layerId' in node ? (node.layerId ?? null) : null,
    depth,
    position: i + 1,
    total,
  }));
}
