import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function makeTableShape(rows = 3, cols = 3): SlideShape {
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: 1.7,
    y: 2,
    w: 10,
    h: 0.6 + rows * 0.55,
    table: {
      headerRow: true,
      bandedRows: true,
      colWidthsIn: [],
      rowHeightsIn: [],
      embeddedSheet: false,
      sheetName: 'Sheet1',
      rows: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (r === 0 ? `Header ${c + 1}` : '')),
      ),
    },
  });
}
