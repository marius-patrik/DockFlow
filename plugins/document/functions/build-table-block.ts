import { autoFitColumnWidthPx } from './auto-fit-column-width-px';
import type { BuildTableOptions, TableBlock } from './insert-tables';
import { normalizeInsertTableSpec } from './normalize-insert-table-spec';

/** Table block from a text matrix; ragged rows pad with empty cells. */
export function buildTableBlock(cellText: string[][], options: BuildTableOptions = {}): TableBlock {
  const rows = cellText.length > 0 ? cellText : [['']];
  const columns = Math.max(1, ...rows.map((row) => row.length));
  const spec = normalizeInsertTableSpec({
    columns,
    rows: rows.length,
    autoFit: options.autoFit,
    fixedColumnWidthCm: options.fixedColumnWidthCm,
  });
  const colwidth = autoFitColumnWidthPx(spec);
  return {
    type: 'table',
    content: rows.map((row, rowIndex) => ({
      type: 'tableRow' as const,
      content: Array.from({ length: columns }, (_, colIndex) => {
        const text = row[colIndex] ?? '';
        return {
          type:
            rowIndex === 0 && options.headerRow ? ('tableHeader' as const) : ('tableCell' as const),
          ...(colwidth === null ? {} : { attrs: { colwidth: [colwidth] } }),
          content: [
            {
              type: 'paragraph' as const,
              ...(text ? { content: [{ type: 'text' as const, text }] } : {}),
            },
          ],
        };
      }),
    })),
  };
}
