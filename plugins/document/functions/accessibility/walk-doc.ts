import type { DocNode, WalkEntry } from './accessibility-model';
import { topBlocks } from './top-blocks';

export function walkDoc(doc: unknown): WalkEntry[] {
  const entries: WalkEntry[] = [];
  const visit = (node: DocNode, path: number[], blockIndex: number) => {
    entries.push({ node, path, blockIndex });
    (node.content ?? []).forEach((child, index) => {
      visit(child, [...path, index], blockIndex);
    });
  };
  topBlocks(doc).forEach((block, index) => {
    visit(block, [index], index);
  });
  return entries;
}
