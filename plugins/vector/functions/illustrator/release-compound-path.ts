import { newId, type VectorNode } from './model';

/** Release compound path into one path node per subpath. */
export function releaseCompoundPath(node: VectorNode): VectorNode[] {
  if (node.kind !== 'path') return [node];
  return node.subpaths.map((sp, i) => ({
    kind: 'path' as const,
    id: i === 0 ? node.id : newId(),
    name: `${node.name} ${i + 1}`,
    subpaths: [sp],
    appearance: structuredClone(node.appearance),
    visible: node.visible,
    locked: node.locked,
  }));
}
