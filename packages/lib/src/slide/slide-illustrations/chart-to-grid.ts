import type { SlideShape } from '@dockflow/lib/slide/slide-model';

/** Chart data as an editable grid (embedded-sheet surface):
 * header row = series names, first column = categories. */
export function chartToGrid(chart: NonNullable<SlideShape['chart']>): string[][] {
  const rows: string[][] = [['', ...chart.series.map((s) => s.name)]];
  const count = Math.max(chart.categories.length, ...chart.series.map((s) => s.values.length), 0);
  for (let i = 0; i < count; i++) {
    rows.push([
      chart.categories[i] ?? `Item ${i + 1}`,
      ...chart.series.map((s) => String(s.values[i] ?? 0)),
    ]);
  }
  return rows;
}
