/** Parse pasted/imported graph data (TSV/CSV/semicolon, header row). */
export function parseGraphData(text: string): {
  data: number[][];
  categories: string[];
  seriesNames: string[];
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { data: [], categories: [], seriesNames: [] };
  const firstLine = lines[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
  const rows = lines.map((l) => l.split(delimiter).map((c) => c.trim()));
  const numeric = (v: string) => v !== '' && !Number.isNaN(Number(v.replace(',', '.')));
  const headerCells = (rows[0] ?? []).slice(1);
  const hasHeader = headerCells.some((c) => !numeric(c));
  const seriesNames = hasHeader ? headerCells : headerCells.map((_, i) => `Series ${i + 1}`);
  const body = hasHeader ? rows.slice(1) : rows;
  const categories = body.map((r, i) => r[0] || `Category ${i + 1}`);
  const data = body.map((r) =>
    seriesNames.map((_, i) => {
      const value = Number((r[i + 1] ?? '0').replace(',', '.'));
      return Number.isFinite(value) ? value : 0;
    }),
  );
  return { data, categories, seriesNames };
}
