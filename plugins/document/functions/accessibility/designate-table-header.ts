import type { DocNode } from './accessibility-model';
import { asNode } from './as-node';
import { nodeAtPath } from './node-at-path';

/** Designate the first row of a table as its repeating header row. */
export function designateTableHeader(doc: unknown, tablePath: number[]): unknown {
  const clone = JSON.parse(JSON.stringify(asNode(doc))) as DocNode;
  const root: DocNode = clone.type === 'doc' ? clone : { type: 'doc', content: [clone] };
  const table = nodeAtPath(root, tablePath);
  if (table?.type !== 'table') return doc;
  table.attrs = { ...(table.attrs ?? {}), repeatHeaderRow: true };
  const firstRow = (table.content ?? []).find((row) => row.type === 'tableRow');
  if (firstRow) {
    firstRow.content = (firstRow.content ?? []).map((cell) =>
      cell.type === 'tableCell' ? { ...cell, type: 'tableHeader' } : cell,
    );
  }
  return root;
}
