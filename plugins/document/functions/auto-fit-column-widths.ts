import type { TableCellModel } from './tables';

/** AutoFit-to-contents widths (cm) proportional to longest cell text. */
export function autoFitColumnWidths(grid: TableCellModel[][], totalCm = 16): number[] {
  const cols = grid[0]?.length ?? 1;
  const weights = Array.from({ length: cols }, (_, col) =>
    Math.max(4, ...grid.map((row) => (row[col]?.text.length ?? 0) + 2)),
  );
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return weights.map((weight) => Math.round((weight / sum) * totalCm * 100) / 100);
}
