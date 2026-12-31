import { newId, nodeSubpaths, type TextNode, type VectorNode } from './model';

/** Create Outlines: live text → compound path node, appearance preserved. */
export function createOutlines(node: TextNode): VectorNode {
  return {
    kind: 'path',
    id: newId(),
    name: `${node.name} outlines`,
    subpaths: nodeSubpaths(node),
    fillRule: 'evenodd',
    appearance: structuredClone(node.appearance),
    visible: node.visible,
    locked: node.locked,
  };
}
