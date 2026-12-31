import { chartTypeInfo } from '@dockflow/lib/slide/slide-illustrations/chart-type-info';
import type { ChartTypeId } from '@dockflow/lib/slide/slide-illustrations/part-01';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@dockflow/lib/slide/slide-model';

export function makeGalleryChartShape(type: ChartTypeId, deck: SlideDeck): SlideShape {
  return makeSlideShape({
    kind: 'chart',
    name: `${chartTypeInfo(type).title} chart`,
    text: chartTypeInfo(type).title,
    x: deck.widthIn / 2 - 3,
    y: deck.heightIn / 2 - 1.9,
    w: 6,
    h: 3.8,
    fill: 'transparent',
    lineColor: 'transparent',
    chart: {
      chartType: type,
      categories: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [
        { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5], color: '#2563eb' },
        { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8], color: '#16a34a' },
      ],
    },
  });
}
