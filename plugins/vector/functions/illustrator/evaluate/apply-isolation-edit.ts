import type { VectorDocument, VectorNode } from '../model';
import type { IsolationKind } from './isolation-kind';

/**
 * Apply an isolation-mode edit back to the document it came from:
 * symbol definitions update every instance; group contents/mask/clip
 * parts slot back into their group.
 */
export function applyIsolationEdit(
  base: VectorDocument,
  kind: IsolationKind,
  id: string,
  edited: VectorNode[],
): VectorDocument {
  if (kind === 'symbol') {
    return {
      ...base,
      symbols: base.symbols.map((symbol) =>
        symbol.id === id ? { ...symbol, nodes: edited } : symbol,
      ),
    };
  }
  const mapGroup = (node: VectorNode): VectorNode => {
    if (node.kind !== 'group') return node;
    const mapped = { ...node, children: node.children.map(mapGroup) };
    if (node.id !== id) return mapped;
    if (kind === 'group-mask' && node.opacityMask) {
      return { ...mapped, opacityMask: { ...node.opacityMask, nodes: edited } };
    }
    if (kind === 'group-clip') {
      return { ...mapped, children: [...node.children.slice(0, -1), ...edited] };
    }
    const clipChild = node.children[node.children.length - 1];
    return {
      ...mapped,
      children: node.clip && clipChild ? [...edited, clipChild] : edited,
    };
  };
  return { ...base, nodes: base.nodes.map(mapGroup) };
}
