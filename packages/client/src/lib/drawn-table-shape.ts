import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** Draw Table: outer rect (inches) + divider fractions (0..1) inside it. */
export function drawnTableShape(
  rect: { x: number; y: number; w: number; h: number },
  colDividers: number[],
  rowDividers: number[],
): SlideShape {
  const cols = [...new Set(colDividers.filter((d) => d > 0.02 && d < 0.98))].sort((a, b) => a - b);
  const rows = [...new Set(rowDividers.filter((d) => d > 0.02 && d < 0.98))].sort((a, b) => a - b);
  const spans = (dividers: number[], total: number) => {
    const edges = [0, ...dividers, 1];
    return edges.slice(1).map((edge, i) => Math.max(0.05, (edge - (edges[i] ?? 0)) * total));
  };
  const colWidthsIn = spans(cols, rect.w);
  const rowHeightsIn = spans(rows, rect.h);
  return makeSlideShape({
    kind: 'table',
    name: 'Drawn table',
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    fontSize: SLIDE_FONT_SIZE.body,
    table: {
      headerRow: false,
      bandedRows: false,
      colWidthsIn,
      rowHeightsIn,
      embeddedSheet: false,
      sheetName: 'Sheet1',
      rows: rowHeightsIn.map(() => colWidthsIn.map(() => '')),
    },
  });
}
