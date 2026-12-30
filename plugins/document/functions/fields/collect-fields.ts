import type { CollectedField, DocNode } from './field-update-types';
import { normalizeField } from './normalize-field';

export function collectFields(doc: unknown): CollectedField[] {
  const found: CollectedField[] = [];
  const root = (doc ?? {}) as DocNode;
  const walk = (node: DocNode, blockIndex: number) => {
    if (node.type === 'field') {
      found.push({ field: normalizeField(node.attrs), blockIndex, index: found.length });
    }
    for (const child of node.content ?? []) walk(child, blockIndex);
  };
  (root.content ?? []).forEach((block, index) => {
    walk(block, index);
  });
  return found;
}
