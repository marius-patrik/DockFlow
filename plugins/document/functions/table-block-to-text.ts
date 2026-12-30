import type { AnyNode, TableSeparator } from './insert-tables';

function nodeText(node: AnyNode): string {
  if (node.type === 'text') return node.text ?? '';
  const parts = (node.content ?? []).map(nodeText);
  return node.type === 'paragraph' || node.type === 'heading' ? parts.join('') : parts.join(' ');
}

function csvCell(text: string): string {
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Convert Table to Text with the chosen separator. */
export function tableBlockToText(
  block: AnyNode,
  separator: TableSeparator,
  other?: string | undefined,
): string {
  const rows = (block.content ?? []).filter((row) => row.type === 'tableRow');
  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) =>
      (cell.content ?? []).map(nodeText).join(' ').replace(/\s+/g, ' ').trim(),
    ),
  );
  if (separator === 'paragraphs') return matrix.flat().join('\n');
  if (separator === 'tabs') return matrix.map((row) => row.join('\t')).join('\n');
  if (separator === 'commas') return matrix.map((row) => row.map(csvCell).join(',')).join('\n');
  const mark = other && other.length > 0 ? (other[0] ?? ';') : ';';
  return matrix.map((row) => row.join(mark)).join('\n');
}
