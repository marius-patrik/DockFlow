import type { CadDrawing, CadDrawingSheet } from '../../cad-types';
import { drawingSheetSize } from './drawing-sheet-size';
import type { DrawingPrimitive } from './drawing-types';
import { renderTable } from './render-table';
import { substituteProperties } from './substitute-properties';

export function renderSheetChrome(
  sheet: CadDrawingSheet,
  drawing: CadDrawing,
  properties: Record<string, string>,
): DrawingPrimitive[] {
  const { widthMm, heightMm } = drawingSheetSize(sheet);
  const primitives: DrawingPrimitive[] = [];
  const margin = sheet.preset.startsWith('A') && drawing.standard === 'ISO' ? 10 : 12.7;
  if (sheet.border !== false) {
    primitives.push({
      kind: 'polyline',
      layer: 'BORDER',
      points: [
        [margin, margin],
        [widthMm - margin, margin],
        [widthMm - margin, heightMm - margin],
        [margin, heightMm - margin],
      ],
      closed: true,
      widthMm: 0.7,
    });
    if (sheet.zones) {
      const columns = Math.max(2, Math.round(widthMm / 100));
      const rows = Math.max(2, Math.round(heightMm / 100));
      for (let i = 0; i < columns; i++) {
        const x = margin + ((widthMm - 2 * margin) * (i + 0.5)) / columns;
        primitives.push(
          {
            kind: 'text',
            layer: 'BORDER',
            at: [x, heightMm - margin / 2 - 1.5],
            text: String(i + 1),
            sizeMm: 3,
            anchor: 'middle',
          },
          {
            kind: 'text',
            layer: 'BORDER',
            at: [x, margin / 2 - 1.5],
            text: String(i + 1),
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
      for (let i = 0; i < rows; i++) {
        const y = margin + ((heightMm - 2 * margin) * (i + 0.5)) / rows;
        const letter = String.fromCharCode(65 + rows - 1 - i);
        primitives.push(
          {
            kind: 'text',
            layer: 'BORDER',
            at: [margin / 2, y - 1.5],
            text: letter,
            sizeMm: 3,
            anchor: 'middle',
          },
          {
            kind: 'text',
            layer: 'BORDER',
            at: [widthMm - margin / 2, y - 1.5],
            text: letter,
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
    }
  }
  if (sheet.printCalibration) {
    const y = margin + 4;
    primitives.push(
      { kind: 'line', layer: 'BORDER', a: [margin + 2, y], b: [margin + 102, y], widthMm: 0.4 },
      {
        kind: 'line',
        layer: 'BORDER',
        a: [margin + 2, y - 2],
        b: [margin + 2, y + 2],
        widthMm: 0.4,
      },
      {
        kind: 'line',
        layer: 'BORDER',
        a: [margin + 102, y - 2],
        b: [margin + 102, y + 2],
        widthMm: 0.4,
      },
      {
        kind: 'text',
        layer: 'BORDER',
        at: [margin + 52, y + 2],
        text: '100 mm print calibration',
        sizeMm: 2.5,
        anchor: 'middle',
      },
    );
  }
  const titleBlock = sheet.titleBlock;
  if (titleBlock) {
    const fields = { ...titleBlock.fields, ...(titleBlock.customFields ?? {}) };
    const entries = Object.entries(fields);
    const blockWidth = 170;
    const rowHeight = 7;
    const blockHeight = Math.max(28, entries.length * rowHeight + 7);
    const x = widthMm - margin - blockWidth;
    const y = margin;
    primitives.push({
      kind: 'polyline',
      layer: 'TITLE',
      points: [
        [x, y],
        [x + blockWidth, y],
        [x + blockWidth, y + blockHeight],
        [x, y + blockHeight],
      ],
      closed: true,
      widthMm: 0.6,
    });
    entries.forEach(([key, value], index) => {
      const rowY = y + blockHeight - (index + 1) * rowHeight;
      primitives.push(
        { kind: 'line', layer: 'TITLE', a: [x, rowY], b: [x + blockWidth, rowY], widthMm: 0.2 },
        {
          kind: 'text',
          layer: 'TITLE',
          at: [x + 2, rowY + 2],
          text: key.toUpperCase(),
          sizeMm: 2.4,
        },
        {
          kind: 'text',
          layer: 'TITLE',
          at: [x + 45, rowY + 2],
          text: substituteProperties(value, properties),
          sizeMm: 3,
        },
      );
    });
    primitives.push({
      kind: 'text',
      layer: 'TITLE',
      at: [x + 2, y + 2],
      text: `GENERAL TOLERANCE ISO 2768-${(drawing.generalTolerance ?? 'medium')[0]?.toUpperCase()} · ${drawing.standard} · ${sheet.preset}`,
      sizeMm: 2.4,
    });
  }
  if (sheet.revisionTable && drawing.revisions?.length) {
    primitives.push(
      ...renderTable(
        [widthMm - margin - 170, heightMm - margin],
        'REVISIONS',
        ['REV', 'DATE', 'DESCRIPTION', 'BY'],
        drawing.revisions.map((revision) => [
          revision.rev,
          revision.date,
          revision.description,
          revision.author ?? '',
        ]),
        [14, 26, 100, 30],
      ),
    );
  }
  return primitives;
}
