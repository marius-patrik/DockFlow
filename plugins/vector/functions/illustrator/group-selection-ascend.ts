import type { VectorDocument } from './model';
import { flattenNodes } from './selection-flatten-nodes';

/**
 * Group Selection tool: first click selects the innermost group holding
 * the hit node; repeated clicks ascend one nesting level each time.
 */
export function groupSelectionAscend(
  doc: VectorDocument,
  hitNodeId: string,
  currentSelectedId: string | null,
): string | null {
  const flat = flattenNodes(doc).find((f) => f.node.id === hitNodeId);
  if (!flat) return null;
  const chain = [...flat.ancestors, hitNodeId];
  if (!currentSelectedId || !chain.includes(currentSelectedId)) {
    return flat.ancestors[flat.ancestors.length - 1] ?? hitNodeId;
  }
  const index = chain.indexOf(currentSelectedId);
  return (index > 0 ? chain[index - 1] : chain[0]) ?? hitNodeId;
}
