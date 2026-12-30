import { alignBounds } from './align-bounds';
import type { AlignBounds, Entry } from './align-system';
import type { VectorDocument } from './model';

export const entries = (doc: VectorDocument, nodeIds: string[], bounds: AlignBounds): Entry[] => {
  const wanted = new Set(nodeIds);
  return doc.nodes
    .filter((node) => wanted.has(node.id))
    .map((node) => ({ node, rect: alignBounds(node, bounds) }));
};
