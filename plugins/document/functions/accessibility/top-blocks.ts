import type { DocNode } from './accessibility-model';
import { asNode } from './as-node';

export function topBlocks(doc: unknown): DocNode[] {
  const root = asNode(doc);
  return root.type === 'doc' ? (root.content ?? []) : [root];
}
