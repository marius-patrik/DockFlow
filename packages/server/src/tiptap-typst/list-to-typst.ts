import type { TiptapNode } from '@dockflow/lib/document-types';
import { normalizeListFormat } from '@dockflow/plugin-document/functions/normalize-list-format';
import { typstListSetRule } from '@dockflow/plugin-document/functions/typst-list-set-rule';
import { blockToTypst } from './block-to-typst';
import { inlinesToTypst } from './inlines-to-typst';

export function listToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  const ordered = node.type === 'orderedList';
  const task = node.type === 'taskList';
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  for (const item of node.content ?? []) {
    const marker = ordered ? '+' : '-';
    const checked = item.attrs?.checked === true;
    const prefix = task ? `${indent}${marker} [${checked ? 'x' : ' '}] ` : `${indent}${marker} `;
    const blocks = item.content ?? [];
    let first = true;
    for (const block of blocks) {
      if (
        block.type === 'bulletList' ||
        block.type === 'orderedList' ||
        block.type === 'taskList'
      ) {
        lines.push(listToTypst(block, unsupported, depth + 1));
      } else if (block.type === 'paragraph') {
        const text = inlinesToTypst(block, unsupported);
        lines.push(first ? `${prefix}${text}` : `${indent}  ${text}`);
        first = false;
      } else {
        const text = blockToTypst(block, unsupported, depth + 1);
        lines.push(first ? `${prefix}${text}` : `${indent}  ${text}`);
        first = false;
      }
    }
    if (first) lines.push(prefix.trimEnd());
  }
  const body = lines.join('\n');
  // Styled top-level lists scope a #set rule in a block so the marker /
  // numbering format / start value survives; nested lists inherit it
  // (legal multilevel numbering needs the nested `+` items inside).
  if (depth === 0 && !task) {
    const rule = typstListSetRule(normalizeListFormat(node.attrs), ordered);
    if (rule) return `#block[\n${rule}\n${body}\n]`;
  }
  return body;
}
