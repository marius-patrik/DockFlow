import type { HeadingEntry } from './accessibility-model';
import { headingLevel } from './heading-level';
import { nodeText } from './node-text';
import { topBlocks } from './top-blocks';

/** Nested heading structure for screen-reader navigation. */
export function headingTree(doc: unknown): HeadingEntry[] {
  const roots: HeadingEntry[] = [];
  const stack: HeadingEntry[] = [];
  topBlocks(doc).forEach((block, blockIndex) => {
    const level = headingLevel(block);
    if (!level) return;
    const entry: HeadingEntry = { blockIndex, level, text: nodeText(block).trim(), children: [] };
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(entry);
    else roots.push(entry);
    stack.push(entry);
  });
  return roots;
}
