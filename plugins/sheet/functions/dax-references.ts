/** Column references in a DAX expression: `Table[Column]` and
 * `'Table Name'[Column]`. Bare `[Name]` is a measure reference and is
 * returned separately so callers can check it against measures. */
export function daxReferences(expression: string): {
  columns: Array<{ table: string; column: string }>;
  measures: string[];
} {
  const columns: Array<{ table: string; column: string }> = [];
  const measures: string[] = [];
  const pattern = /(?:'([^']+)'|([A-Za-z_][\w.]*))?\s*\[([^\]]+)\]/g;
  for (const match of expression.matchAll(pattern)) {
    const table = match[1] ?? match[2];
    const name = (match[3] ?? '').trim();
    if (!name) continue;
    if (table) columns.push({ table: table.trim(), column: name });
    else measures.push(name);
  }
  return { columns, measures };
}
