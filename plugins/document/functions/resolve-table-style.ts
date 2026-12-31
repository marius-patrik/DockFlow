import { type ResolvedCellStyle, TABLE_STYLES, type TableProperties } from './tables';

/** Per-cell shading/bold for a style + options over a rows×cols grid. */
export function resolveTableStyle(
  properties: TableProperties,
  rows: number,
  cols: number,
): ResolvedCellStyle[][] {
  const style = TABLE_STYLES.find((entry) => entry.id === properties.styleId) ?? TABLE_STYLES[0]!;
  const options = properties.styleOptions;
  return Array.from({ length: Math.max(0, rows) }, (_, row) =>
    Array.from({ length: Math.max(0, cols) }, (_, col) => {
      const isHeader = options.headerRow && row === 0;
      const isTotal = options.totalRow && row === rows - 1 && rows > 1;
      const isFirst = options.firstColumn && col === 0;
      const isLast = options.lastColumn && col === cols - 1 && cols > 1;
      let shading: string | null = null;
      if (options.bandedRows && row % 2 === 1) shading = style.bandedShading;
      if (options.bandedColumns && col % 2 === 1) shading = style.bandedShading ?? shading;
      if (isFirst || isLast) shading = style.firstColumnShading ?? shading;
      if (isTotal) shading = style.totalShading ?? shading;
      if (isHeader) shading = style.headerShading ?? shading;
      return {
        shading,
        bold: (isHeader && style.headerBold) || (isTotal && style.totalBold) || isFirst || isLast,
      };
    }),
  );
}
