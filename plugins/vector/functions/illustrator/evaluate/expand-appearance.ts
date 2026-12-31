import { newId, type VectorDocument, type VectorNode } from '../model';
import { evaluateNodes } from './evaluate-nodes';
import { expandSymbolInstance } from './expand-symbol-instance';
import { withContext } from './with-context';

/**
 * Expand Appearance for selected nodes: brushes, width profiles and
 * symbol instances become plain paths/groups; masks stay live.
 */
export function expandAppearance(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      if (!idSet.has(node.id)) return [{ ...node, children: node.children.flatMap(expandNode) }];
      return [
        {
          ...node,
          children: node.children.flatMap((child) => expandNode({ ...child, id: child.id })),
        },
      ];
    }
    if (!idSet.has(node.id)) return [node];
    if (node.kind === 'symbol') {
      return [
        {
          kind: 'group',
          id: newId('group'),
          name: node.name,
          children: expandSymbolInstance(doc, node),
          appearance: { items: [], opacity: 1 },
          visible: node.visible,
          locked: node.locked,
        },
      ];
    }
    const evaluated = withContext(doc, node, { opacity: 1 });
    return evaluated.map((e) => ({ ...e.node, id: newId(e.node.kind) }));
  };
  // Group children expand when the group itself is selected.
  const expandAll = (nodes: VectorNode[], force: boolean): VectorNode[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'group') {
        const selected = force || idSet.has(node.id);
        if (
          selected &&
          (node.compoundShape ||
            node.envelope ||
            node.blend ||
            node.repeat ||
            (node.appearance.effects ?? []).length > 0)
        ) {
          // Envelope/blend/repeat/group effects bake to plain artwork.
          return [
            {
              kind: 'group' as const,
              id: newId('group'),
              name: node.name,
              children: evaluateNodes(doc, [node], { opacity: 1 }).map((entry) => ({
                ...entry.node,
                id: newId(entry.node.kind),
                appearance: { ...entry.node.appearance, effects: undefined },
              })),
              appearance: { items: [], opacity: 1 },
              visible: node.visible,
              locked: node.locked,
            },
          ];
        }
        return [
          {
            ...node,
            children: expandAll(node.children, selected),
          },
        ];
      }
      return force || idSet.has(node.id) ? expandNode({ ...node }) : [node];
    });
  return { ...doc, nodes: expandAll(doc.nodes, false) };
}
