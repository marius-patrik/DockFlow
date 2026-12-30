import { evaluateSheetCells } from '@dockflow/lib/evaluate-sheet-cells';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function TableView({ shape, accent }: { shape: SlideShape; accent: string }) {
  const table = shape.table;
  if (!table) return null;
  const displayRows = table.embeddedSheet ? evaluateSheetCells(table.rows) : table.rows;
  return (
    <table
      className="h-full w-full border-collapse"
      style={{ fontFamily: shape.fontFamily, tableLayout: 'fixed' }}
    >
      {table.colWidthsIn.length > 0 && (
        <colgroup>
          {withContentKeys(table.colWidthsIn, (w) => String(w)).map(({ key, item: w }) => (
            <col key={key} style={{ width: `${(w / shape.w) * 100}%` }} />
          ))}
        </colgroup>
      )}
      <tbody>
        {withContentKeys(displayRows, (row) => row.join('|')).map(
          ({ key: rowKey, item: row }, r) => (
            <tr
              key={rowKey || `empty-${table.headerRow}`}
              style={
                table.rowHeightsIn[r]
                  ? { height: `${(table.rowHeightsIn[r] / shape.h) * 100}%` }
                  : undefined
              }
            >
              {withContentKeys(row, (cell) => cell).map(({ key, item: cell }) => {
                const header = table.headerRow && r === 0;
                const Tag = header ? 'th' : 'td';
                return (
                  <Tag
                    key={key}
                    className="border border-border px-2 py-1 text-start align-middle"
                    style={{
                      background: header
                        ? accent
                        : table.bandedRows && r % 2 === 0
                          ? '#eef2ff'
                          : '#ffffff',
                      color: header ? '#ffffff' : shape.color,
                      fontWeight: header ? 700 : 400,
                      fontSize: '0.85em',
                    }}
                  >
                    {cell}
                  </Tag>
                );
              })}
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
