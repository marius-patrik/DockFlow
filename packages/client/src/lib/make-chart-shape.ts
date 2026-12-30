import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function makeChartShape(): SlideShape {
  return makeSlideShape({
    kind: 'chart',
    name: 'Chart',
    x: 2.2,
    y: 1.8,
    w: 8.9,
    h: 4.8,
    chart: {
      chartType: 'bar',
      categories: ['Q1', 'Q2', 'Q3', 'Q4'],
      series: [{ name: 'Series 1', values: [4, 7, 5, 9], color: '#2563eb' }],
    },
  });
}
