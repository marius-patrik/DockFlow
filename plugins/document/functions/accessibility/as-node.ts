import type { DocNode } from './accessibility-model';

export function asNode(doc: unknown): DocNode {
  return doc && typeof doc === 'object' ? (doc as DocNode) : {};
}
