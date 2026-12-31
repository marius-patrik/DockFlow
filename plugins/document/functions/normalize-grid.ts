import { emptyCell } from './empty-cell';
import type { TableCellModel } from './tables';
import { clamp } from './tables-clamp';

export function normalizeGrid(input: unknown): TableCellModel[][] {
  if (!Array.isArray(input)) return [[emptyCell()]];
  const rows = input.slice(0, 200).map((row) =>
    (Array.isArray(row) ? row.slice(0, 63) : []).map((cell) => {
      if (typeof cell === 'string') return emptyCell(cell.slice(0, 10_000));
      const record = (cell ?? {}) as Partial<TableCellModel>;
      return {
        text: typeof record.text === 'string' ? record.text.slice(0, 10_000) : '',
        colspan: Math.round(clamp(record.colspan, 1, 63, 1)),
        rowspan: Math.round(clamp(record.rowspan, 1, 200, 1)),
        shading: typeof record.shading === 'string' ? record.shading.slice(0, 32) : null,
        verticalAlign:
          record.verticalAlign === 'center' || record.verticalAlign === 'bottom'
            ? record.verticalAlign
            : 'top',
        textDirection:
          record.textDirection === 'rotate90' || record.textDirection === 'rotate270'
            ? record.textDirection
            : 'horizontal',
      } satisfies TableCellModel;
    }),
  );
  const width = Math.max(1, ...rows.map((row) => row.length));
  for (const row of rows) while (row.length < width) row.push(emptyCell());
  return rows.length > 0 ? rows : [[emptyCell()]];
}
