import type { VectorDocument, VectorNode } from './model';
import type { AttributesPatch } from './print-system';
import { findNode } from './print-system-find-node';

/** Apply an Attributes patch immutably (§21); unknown ids return the
 * document unchanged. */
export function setAttributes(
  doc: VectorDocument,
  nodeId: string,
  patch: AttributesPatch,
): VectorDocument {
  if (!findNode(doc.nodes, nodeId)) return doc;
  const apply = (node: VectorNode): VectorNode => {
    if (node.kind === 'group' && node.id !== nodeId)
      return { ...node, children: node.children.map(apply) };
    if (node.id !== nodeId) return node;
    const next = {
      ...node,
      appearance: {
        ...node.appearance,
        items: node.appearance.items.map((item) =>
          patch.overprint !== undefined &&
          (patch.overprintItemId === undefined || patch.overprintItemId === item.id)
            ? { ...item, overprint: patch.overprint }
            : item,
        ),
        ...(patch.knockout !== undefined ? { knockout: patch.knockout } : {}),
        ...(patch.knockoutGroup !== undefined ? { knockoutGroup: patch.knockoutGroup } : {}),
      },
    };
    if (patch.hyperlink !== undefined && 'hyperlink' in next)
      return { ...next, hyperlink: patch.hyperlink || undefined } as VectorNode;
    return next as VectorNode;
  };
  return { ...doc, nodes: doc.nodes.map(apply) };
}
