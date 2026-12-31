import type { A11yTreeNode, DocShape } from './accessibility';
import { nodeDecorative } from './accessibility-node-decorative';
import { nodeRole } from './accessibility-node-role';
import { accessibleName } from './accessible-name';
import type { VectorNode } from './model';

function treeNode(node: VectorNode): A11yTreeNode {
  const children = node.kind === 'group' ? node.children.map(treeNode) : [];
  return {
    id: node.id,
    role: nodeRole(node),
    name: accessibleName(node),
    kind: node.kind,
    hidden: !node.visible || nodeDecorative(node),
    locked: node.locked,
    decorative: nodeDecorative(node),
    children,
  };
}

/** Accessibility tree mirroring layers-panel order (first layer = topmost). */
export function accessibilityTree(doc: DocShape): A11yTreeNode {
  const layers = doc.layers ?? [];
  const nodes = doc.nodes ?? [];
  const layerChildren: A11yTreeNode[] = layers.map((layer) => ({
    id: layer.id,
    role: 'layer' as const,
    name: layer.name,
    kind: 'layer',
    hidden: !layer.visible,
    locked: layer.locked,
    decorative: false,
    // Panel order within a layer is reverse paint order.
    children: nodes
      .filter((n) => ('layerId' in n ? n.layerId : undefined) === layer.id)
      .slice()
      .reverse()
      .map(treeNode),
  }));
  const unlayered = nodes
    .filter((n) => !('layerId' in n && n.layerId && layers.some((l) => l.id === n.layerId)))
    .slice()
    .reverse()
    .map(treeNode);
  const artboards: A11yTreeNode[] = (doc.artboards ?? []).map((board) => ({
    id: board.id,
    role: 'artboard' as const,
    name: board.altText?.trim() || board.name,
    kind: 'artboard',
    hidden: false,
    locked: false,
    decorative: false,
    children: [],
  }));
  return {
    id: 'document',
    role: 'document',
    name: doc.name?.trim() || 'Untitled',
    kind: 'document',
    hidden: false,
    locked: false,
    decorative: false,
    children: [...artboards, ...layerChildren, ...unlayered],
  };
}
