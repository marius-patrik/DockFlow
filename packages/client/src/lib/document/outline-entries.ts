import type { DocNode, OutlineEntry } from './view';

function nodeText(node: DocNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(nodeText).join('');
}

/** Outline entries from document JSON (headings + outline-level attrs). */
export function outlineEntries(doc: unknown): OutlineEntry[] {
  const root = (doc && typeof doc === 'object' ? doc : {}) as DocNode;
  const blocks = root.type === 'doc' ? (root.content ?? []) : [root];
  return blocks.map((block, index) => {
    const text = nodeText(block);
    let level = 0;
    if (block.type === 'heading') {
      level = Math.min(9, Math.max(1, Number(block.attrs?.level) || 1));
    } else if (typeof block.attrs?.outlineLevel === 'number') {
      level = Math.min(9, Math.max(0, block.attrs.outlineLevel));
    }
    return { index, level, text, firstLine: text.split('\n')[0]?.slice(0, 120) ?? '' };
  });
}
