import type { VectorDocument } from './model';
import { flattenNodes } from './selection-flatten-nodes';

/** Top-level selectable node ids (the Selection tool's universe). */
export const selectableTopLevel = (doc: VectorDocument): string[] =>
  flattenNodes(doc)
    .filter((f) => f.ancestors.length === 0 && f.selectable)
    .map((f) => f.node.id);
