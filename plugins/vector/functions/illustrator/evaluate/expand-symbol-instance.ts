import { newId, type VectorDocument, type VectorNode } from '../model';
import { evaluateSymbol } from './evaluate-symbol';

/** Expand one symbol instance to plain nodes (break link / expand). */
export function expandSymbolInstance(
  doc: VectorDocument,
  instance: Extract<VectorNode, { kind: 'symbol' }>,
): VectorNode[] {
  return evaluateSymbol(doc, instance, { opacity: 1 }).map((evaluated) => ({
    ...evaluated.node,
    id: newId(evaluated.node.kind),
  }));
}
