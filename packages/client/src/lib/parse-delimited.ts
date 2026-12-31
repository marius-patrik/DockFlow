/**
 * Parse CSV/TSV text into rows of cells (RFC 4180 quoting: double
 * quotes, embedded delimiters/newlines, "" escapes). Capped so a huge
 * file cannot flood the preview.
 */
export function parseDelimited(
  text: string,
  delimiter: ',' | '\t',
  maxRows = 200,
  maxColumns = 32,
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const pushCell = () => {
    if (row.length < maxColumns) row.push(cell);
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
  };
  for (let index = 0; index < text.length && rows.length < maxRows; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      pushCell();
    } else if (char === '\n') {
      pushRow();
    } else if (char !== '\r') {
      cell += char;
    }
  }
  if (rows.length < maxRows && (cell !== '' || row.length > 0)) pushRow();
  return rows;
}
