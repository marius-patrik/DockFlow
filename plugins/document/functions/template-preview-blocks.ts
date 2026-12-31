import type { PreviewNode, TemplatePreviewBlock } from './templates';
import { previewNodeText } from './templates-preview-node-text';

/**
 * Flatten a template's Tiptap JSON into preview lines for the gallery
 * thumbnail: headings, paragraphs and list items in document order.
 */
export function templatePreviewBlocks(doc: unknown, limit = 14): TemplatePreviewBlock[] {
  const blocks: TemplatePreviewBlock[] = [];
  const walk = (node: PreviewNode) => {
    if (blocks.length >= limit) return;
    if (node.type === 'heading' || node.type === 'paragraph' || node.type === 'listItem') {
      blocks.push({
        kind: node.type,
        level: node.attrs?.level ?? 1,
        text: previewNodeText(node),
      });
      return;
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as PreviewNode);
  return blocks;
}
