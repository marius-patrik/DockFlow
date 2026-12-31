import {
  defaultAppearance,
  newId,
  type SymbolNode,
  type VectorDocument,
  type VectorNode,
} from './model';

const cloneNodeWithNewIds = (node: VectorNode): VectorNode => {
  const copy = structuredClone(node);
  const reid = (n: VectorNode) => {
    n.id = newId(n.kind);
    if (n.kind === 'group') {
      n.children.forEach(reid);
      n.opacityMask?.nodes.forEach(reid);
    }
  };
  reid(copy);
  return copy;
};

/**
 * Break link to symbol: instance expands to a group of the definition's
 * artwork transformed into the instance box (see evaluate for mapping).
 */
export function breakSymbolLink(
  doc: VectorDocument,
  ids: string[],
  expand: (doc: VectorDocument, instance: SymbolNode) => VectorNode[],
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      return [{ ...node, children: node.children.flatMap(mapNode) }];
    }
    if (node.kind === 'symbol' && ids.includes(node.id)) {
      return [
        {
          kind: 'group',
          id: newId('group'),
          name: node.name,
          children: expand(doc, node).map(cloneNodeWithNewIds),
          appearance: node.appearance.items.length ? node.appearance : defaultAppearance(),
          visible: node.visible,
          locked: node.locked,
        },
      ];
    }
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(mapNode) };
}
