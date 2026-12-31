import { nodeSubpaths, type VectorNode } from '../model';

export const asPath = (node: VectorNode): Extract<VectorNode, { kind: 'path' }> | null =>
  node.kind === 'path'
    ? node
    : node.kind === 'shape'
      ? {
          kind: 'path',
          id: node.id,
          name: node.name,
          subpaths: nodeSubpaths(node),
          appearance: node.appearance,
          visible: node.visible,
          locked: node.locked,
          layerId: node.layerId,
        }
      : null;
