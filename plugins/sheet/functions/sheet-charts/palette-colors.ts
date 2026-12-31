import type { SheetChart, SheetWorkbook } from '../sheet-model';
import { shade } from './shade';

export function paletteColors(workbook: SheetWorkbook, chart: SheetChart, count: number): string[] {
  const accents = [
    workbook.theme.colors.accent1,
    workbook.theme.colors.accent2,
    workbook.theme.colors.accent3,
    workbook.theme.colors.accent4,
    workbook.theme.colors.accent5,
    workbook.theme.colors.accent6,
  ];
  return Array.from({ length: count }, (_, i) =>
    chart.palette === 'monochromatic'
      ? shade(accents[0] as string, [0, 0.35, -0.25, 0.6, -0.45, 0.8][i % 6] as number)
      : (accents[i % accents.length] as string),
  );
}
