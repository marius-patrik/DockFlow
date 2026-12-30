import type { DocNode } from './accessibility-model';
import { topBlocks } from './top-blocks';

export function nodeAtPath(doc: unknown, path: number[]): DocNode | null {
  let node: DocNode | undefined = { type: 'doc', content: topBlocks(doc) };
  for (const index of path) {
    node = node?.content?.[index];
    if (!node) return null;
  }
  return node;
}
