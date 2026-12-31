import { SMARTART_PALETTE } from '@dockflow/lib/slide/slide-illustrations/part-01';
import type { SlideShape } from '@dockflow/lib/slide/slide-model';

export function gridToChart(
  grid: string[][],
  previous: NonNullable<SlideShape['chart']>,
): NonNullable<SlideShape['chart']> {
  const header = grid[0] ?? [];
  const seriesCount = Math.max(1, header.length - 1);
  const body = grid.slice(1).filter((row) => row.some((cell) => cell.trim() !== ''));
  return {
    chartType: previous.chartType,
    categories: body.map((row, i) => row[0]?.trim() || `Item ${i + 1}`),
    series: Array.from({ length: seriesCount }, (_, si) => ({
      name: header[si + 1]?.trim() || `Series ${si + 1}`,
      values: body.map((row) => {
        const parsed = Number(String(row[si + 1] ?? '').replace(',', '.'));
        return Number.isFinite(parsed) ? parsed : 0;
      }),
      color:
        previous.series[si]?.color ?? SMARTART_PALETTE[si % SMARTART_PALETTE.length] ?? '#2563eb',
    })),
  };
}
