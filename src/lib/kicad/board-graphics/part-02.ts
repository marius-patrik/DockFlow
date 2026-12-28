/** Part 2 of 2 — split from ../board-graphics.ts; entry re-exports all parts. */
import type { Board, BoardGraphic } from '../board';
import type { Point } from './part-01';
import { KINDS, normalizeGraphic, arcPoints, dimensionGeometry } from './part-01';

/** Origin marker geometry (cross + circle) for board/drill origins. */
export function originMarkers(board: Board) {
  const origins = board.origins ?? { board: [0, 0] as Point, drill: [0, 0] as Point };
  const marker = (centre: Point) => ({
    centre,
    lines: [
      [
        [centre[0] - 3, centre[1]],
        [centre[0] + 3, centre[1]],
      ],
      [
        [centre[0], centre[1] - 3],
        [centre[0], centre[1] + 3],
      ],
    ] as Array<[Point, Point]>,
    radius: 2,
  });
  return { board: marker(origins.board), drill: marker(origins.drill) };
}

/**
 * Expand a graphic into plot primitives (line/rect/circle/text/polygon)
 * for Gerber/plot output and canvas rendering. Images are guides and
 * expand to nothing; dimensions/barcodes/tables/textboxes decompose.
 */
export function expandGraphicForPlot(graphic: BoardGraphic): BoardGraphic[] {
  const base = { layer: graphic.layer, width: graphic.width };
  switch (graphic.kind) {
    case 'image':
      return [];
    case 'arc': {
      const points = arcPoints(graphic, 48);
      return points
        .slice(1)
        .map((point, i) =>
          normalizeGraphic({ ...base, kind: 'line', start: points[i], end: point }),
        );
    }
    case 'textbox':
      return [
        normalizeGraphic({ ...base, kind: 'rect', start: graphic.start, end: graphic.end }),
        normalizeGraphic({
          ...base,
          kind: 'text',
          text: graphic.text ?? '',
          start: [graphic.start[0] + 1, graphic.start[1] + (graphic.fontSize ?? 1) + 1],
          end: graphic.end,
          fontSize: graphic.fontSize,
          bold: graphic.bold,
          italic: graphic.italic,
          justify: graphic.justify,
          mirrored: graphic.mirrored,
        }),
      ];
    case 'dimension': {
      const geometry = dimensionGeometry(graphic);
      const arrowLines = geometry.arrows.flatMap((arrow) =>
        [-0.45, 0.45].map((spread) =>
          normalizeGraphic({
            ...base,
            kind: 'line',
            start: arrow.tip,
            end: [
              arrow.tip[0] -
                Math.cos(arrow.angle + spread) * (graphic.dimension?.arrowLength ?? 1.5),
              arrow.tip[1] -
                Math.sin(arrow.angle + spread) * (graphic.dimension?.arrowLength ?? 1.5),
            ],
          }),
        ),
      );
      return [
        ...geometry.lines.map(([start, end]) =>
          normalizeGraphic({ ...base, kind: 'line', start, end }),
        ),
        ...arrowLines,
        normalizeGraphic({
          ...base,
          kind: 'text',
          text: geometry.text,
          start: geometry.textAt,
          end: geometry.textAt,
          angle: geometry.textAngle,
          fontSize: graphic.fontSize,
        }),
      ];
    }
    case 'barcode': {
      const rows = graphic.barcode?.modules ?? [];
      if (rows.length === 0) return [];
      const moduleW = (graphic.end[0] - graphic.start[0]) / Math.max(1, rows[0]?.length ?? 1);
      const moduleH = (graphic.end[1] - graphic.start[1]) / rows.length;
      const rects: BoardGraphic[] = [];
      rows.forEach((row, y) => {
        let runStart = -1;
        for (let x = 0; x <= row.length; x += 1) {
          if (row[x] === '1' && runStart < 0) runStart = x;
          if (row[x] !== '1' && runStart >= 0) {
            const x1 = graphic.start[0] + runStart * moduleW;
            const y1 = graphic.start[1] + y * moduleH;
            rects.push(
              normalizeGraphic({
                ...base,
                kind: 'polygon',
                filled: true,
                width: 0,
                polygon: [
                  [x1, y1],
                  [graphic.start[0] + x * moduleW, y1],
                  [graphic.start[0] + x * moduleW, y1 + moduleH],
                  [x1, y1 + moduleH],
                ],
                start: [x1, y1],
                end: [graphic.start[0] + x * moduleW, y1 + moduleH],
              }),
            );
            runStart = -1;
          }
        }
      });
      if (graphic.barcode?.showText)
        rects.push(
          normalizeGraphic({
            ...base,
            kind: 'text',
            text: graphic.barcode.content,
            start: [(graphic.start[0] + graphic.end[0]) / 2, graphic.end[1] + 2],
            end: graphic.end,
            fontSize: graphic.fontSize,
          }),
        );
      return rects;
    }
    case 'table': {
      const table = graphic.table;
      if (!table) return [];
      const totalWidth = table.columnWidths.reduce((sum, w) => sum + w, 0);
      const totalHeight = table.rowHeight * table.rows.length;
      const items: BoardGraphic[] = [
        normalizeGraphic({
          ...base,
          kind: 'rect',
          start: graphic.start,
          end: [graphic.start[0] + totalWidth, graphic.start[1] + totalHeight],
        }),
      ];
      let x = graphic.start[0];
      for (const width of table.columnWidths.slice(0, -1)) {
        x += width;
        items.push(
          normalizeGraphic({
            ...base,
            kind: 'line',
            start: [x, graphic.start[1]],
            end: [x, graphic.start[1] + totalHeight],
          }),
        );
      }
      table.rows.forEach((row, rowIndex) => {
        const y = graphic.start[1] + rowIndex * table.rowHeight;
        if (rowIndex > 0)
          items.push(
            normalizeGraphic({
              ...base,
              kind: 'line',
              start: [graphic.start[0], y],
              end: [graphic.start[0] + totalWidth, y],
            }),
          );
        let cellX = graphic.start[0];
        row.forEach((cell, columnIndex) => {
          items.push(
            normalizeGraphic({
              ...base,
              kind: 'text',
              text: cell,
              start: [cellX + 1, y + table.rowHeight - 1.5],
              end: [cellX, y],
              fontSize: graphic.fontSize,
              bold: rowIndex === 0,
            }),
          );
          cellX += table.columnWidths[columnIndex] ?? 20;
        });
      });
      return items;
    }
    default:
      return [graphic];
  }
}

export const GRAPHIC_KINDS = KINDS;
export const GRAPHIC_LAYERS = [
  'F.SilkS',
  'B.SilkS',
  'F.Fab',
  'B.Fab',
  'F.CrtYd',
  'B.CrtYd',
  'Edge.Cuts',
  'Dwgs.User',
  'Cmts.User',
  'Eco1.User',
  'Eco2.User',
  'Margin',
  'F.Cu',
  'B.Cu',
  'F.Mask',
  'B.Mask',
  'F.Paste',
  'B.Paste',
];
