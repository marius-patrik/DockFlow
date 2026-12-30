import { categoryColour } from '../category-colour';
import type { DocumentChart } from '../chart';
import { seriesColour } from '../series-colour';
import { visibleCategories } from '../visible-categories';
import { visibleSeries } from '../visible-series';

export function legendEntries(chart: DocumentChart): { label: string; colour: string }[] {
  if (['pie', 'doughnut', 'funnel', 'treemap', 'sunburst', 'map'].includes(chart.typeId)) {
    return visibleCategories(chart).map((catIndex) => ({
      label: chart.categories[catIndex] ?? '',
      colour: categoryColour(chart, catIndex),
    }));
  }
  return visibleSeries(chart).map((series) => ({
    label: series.name,
    colour: seriesColour(chart, chart.series.indexOf(series)),
  }));
}
