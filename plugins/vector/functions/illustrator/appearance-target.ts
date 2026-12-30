import type { AppearanceTarget, AppearanceTargetKind } from './appearance-stack';
import { findVectorNode } from './find-vector-node';
import type { VectorDocument, VectorNode } from './model';

function ancestorGroup(doc: VectorDocument, nodeId: string): VectorNode | null {
  const walk = (nodes: VectorNode[], parent: VectorNode | null): VectorNode | null => {
    for (const node of nodes) {
      if (node.id === nodeId) return node.kind === 'group' ? node : parent;
      if (node.kind === 'group') {
        const found = walk(node.children, node);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(doc.nodes, null);
}

export function appearanceTarget(
  doc: VectorDocument,
  nodeId: string | null,
  kind: AppearanceTargetKind,
): AppearanceTarget | null {
  const node = nodeId ? findVectorNode(doc.nodes, nodeId) : null;
  if (kind === 'object') {
    return node
      ? { kind, id: node.id, label: `${node.name} (${node.kind})`, appearance: node.appearance }
      : null;
  }
  if (kind === 'group') {
    const group = node ? ancestorGroup(doc, node.id) : null;
    return group
      ? { kind, id: group.id, label: `${group.name} (group)`, appearance: group.appearance }
      : null;
  }
  const layer =
    doc.layers.find((entry) => entry.id === (node?.layerId ?? doc.activeLayerId)) ?? doc.layers[0];
  if (!layer) return null;
  return {
    kind,
    id: layer.id,
    label: `${layer.name} (layer)`,
    appearance: layer.appearance ?? { items: [], opacity: 1 },
  };
}
