import type { VectorDocument, VectorNode } from './model';
import { flattenNodes } from './selection-flatten-nodes';

export const findNode = (doc: VectorDocument, id: string): VectorNode | null =>
  flattenNodes(doc).find((f) => f.node.id === id)?.node ?? null;
