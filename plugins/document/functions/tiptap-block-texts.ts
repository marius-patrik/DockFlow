import { BLOCK_NODE_TYPES, type PreviewNode } from './templates';
import { previewNodeText } from './templates-preview-node-text';

/** Block texts of a Tiptap JSON document, one entry per block. */
export function tiptapBlockTexts(doc: unknown): string[] {
  const blocks: string[] = [];
  const walk = (node: PreviewNode) => {
    if (node.type && BLOCK_NODE_TYPES.has(node.type)) {
      // A list item wraps a paragraph; count the item once, not both.
      const hasBlockChild = (node.content ?? []).some(
        (child) => child.type && BLOCK_NODE_TYPES.has(child.type),
      );
      if (!hasBlockChild) {
        blocks.push(previewNodeText(node));
        return;
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as PreviewNode);
  return blocks;
}
