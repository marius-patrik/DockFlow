import type { TableSeparator } from './insert-tables';

function splitCommaLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === ',') {
      cells.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

/** Convert Text to Table: one row per non-blank line, padded rectangle. */
export function textToTableRows(
  text: string,
  separator: TableSeparator,
  other?: string | undefined,
): string[][] {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '');
  if (lines.length === 0) return [['']];
  const rows = lines.map((line) => {
    if (separator === 'paragraphs') return [line.trim()];
    if (separator === 'tabs') return line.split('\t').map((cell) => cell.trim());
    if (separator === 'commas') return splitCommaLine(line);
    const mark = other && other.length > 0 ? (other[0] ?? ';') : ';';
    return line.split(mark).map((cell) => cell.trim());
  });
  const columns = Math.max(1, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array(columns - row.length).fill('')]);
}
