import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { blockToTypst } from './block-to-typst';
import { inlinesToTypst } from './inlines-to-typst';

export function tableToTypst(node: TiptapNode, unsupported: Set<string>): string {
  const rows = node.content ?? [];
  const columns = Math.max(1, ...rows.map((row) => (row.content ?? []).length));
  const cells: string[] = [];
  for (const row of rows) {
    for (const cell of row.content ?? []) {
      const body = (cell.content ?? [])
        .map((block) =>
          block.type === 'paragraph'
            ? inlinesToTypst(block, unsupported)
            : blockToTypst(block, unsupported, 0),
        )
        .join(' ');
      cells.push(cell.type === 'tableHeader' ? `[*${body}*]` : `[${body}]`);
    }
  }
  return `#table(columns: ${columns}, ${cells.join(', ')})`;
}
