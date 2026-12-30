import type { DrawingPrimitive, Vec2 } from './drawing-types';

export function renderTable(
  position: Vec2,
  title: string,
  headers: string[],
  rows: string[][],
  columnWidths: number[],
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const rowHeight = 6;
  const width = columnWidths.reduce((sum, w) => sum + w, 0);
  const height = rowHeight * (rows.length + 2);
  const top = position[1];
  primitives.push(
    {
      kind: 'polyline',
      layer: 'TABLE',
      points: [
        [position[0], top - height],
        [position[0] + width, top - height],
        [position[0] + width, top],
        [position[0], top],
      ],
      closed: true,
      widthMm: 0.4,
    },
    { kind: 'text', layer: 'TABLE', at: [position[0] + 2, top - 4.2], text: title, sizeMm: 3.5 },
  );
  const allRows = [headers, ...rows];
  allRows.forEach((row, rowIndex) => {
    const y = top - rowHeight * (rowIndex + 2);
    primitives.push({
      kind: 'line',
      layer: 'TABLE',
      a: [position[0], y + rowHeight],
      b: [position[0] + width, y + rowHeight],
      widthMm: 0.2,
    });
    let x = position[0];
    row.forEach((cell, columnIndex) => {
      primitives.push({
        kind: 'text',
        layer: 'TABLE',
        at: [x + 1.5, y + 1.8],
        text: cell,
        sizeMm: 2.8,
      });
      x += columnWidths[columnIndex] ?? 0;
      if (columnIndex < row.length - 1)
        primitives.push({
          kind: 'line',
          layer: 'TABLE',
          a: [x, top - rowHeight],
          b: [x, top - height],
          widthMm: 0.2,
        });
    });
  });
  return primitives;
}
