import type { SheetChart, SheetWorksheet } from '../sheet-model';
import type { ChartInfo } from './part-01';
import { ref } from './ref';

export function chartInfo(sheet: SheetWorksheet, chart: SheetChart): ChartInfo {
  return {
    id: chart.id,
    name: chart.name,
    sheetName: sheet.name,
    type: chart.type,
    title: chart.title,
    seriesCount: chart.series.length,
    dataRange: chart.dataRange ? ref(chart.dataRange) : undefined,
  };
}
