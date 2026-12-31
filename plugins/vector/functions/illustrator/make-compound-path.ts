import { nodeSubpaths, type VectorNode } from './model';

/** Make compound path (Ctrl+8): one path, even-odd fill, topmost appearance. */
export function makeCompoundPath(nodes: VectorNode[]): VectorNode | null {
  if (nodes.length < 2) return null;
  const top = nodes[nodes.length - 1];
  if (!top) return null;
  return {
    kind: 'path',
    id: top.id,
    name: 'Compound path',
    subpaths: nodes.flatMap((n) => structuredClone(nodeSubpaths(n))),
    fillRule: 'evenodd',
    appearance: top.appearance,
    visible: true,
    locked: false,
  };
}
