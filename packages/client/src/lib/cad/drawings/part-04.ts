/** Part 4 of 5 — split from ../drawings.ts; entry re-exports all parts. */
import type {
  CadDesign,
  CadDrawing,
  CadDrawingAnnotation,
  CadDrawingDimension,
  CadDrawingSheet,
} from '../../cad-types';
import type { DrawingPrimitive, Vec2 } from './part-01';
import { DRAWING_GDT_SYMBOLS, drawingSheetSize } from './part-01';
import type { ViewTransform } from './part-02';
import { arrow, dimensionValue } from './part-03';

export function renderDimension(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const offset = dimension.offsetMm ?? 10;
  const sheetPoints = dimension.points.map((point) => transform.projectToSheet(point));
  const { text } = dimensionValue(dimension, transform, design);

  const linear = (a: Vec2, b: Vec2, label: string, vertical: boolean) => {
    const lineA: Vec2 = vertical ? [a[0] - offset, a[1]] : [a[0], a[1] - offset];
    const lineB: Vec2 = vertical ? [b[0] - offset, b[1]] : [b[0], b[1] - offset];
    primitives.push(
      { kind: 'line', layer: 'DIMENSION', a, b: lineA, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: b, b: lineB, widthMm: 0.18 },
      { kind: 'line', layer: 'DIMENSION', a: lineA, b: lineB, widthMm: 0.25 },
      arrow(lineA, [lineA[0] - lineB[0], lineA[1] - lineB[1]]),
      arrow(lineB, [lineB[0] - lineA[0], lineB[1] - lineA[1]]),
      {
        kind: 'text',
        layer: 'DIMENSION',
        at: [(lineA[0] + lineB[0]) / 2, (lineA[1] + lineB[1]) / 2 + 1.5],
        text: label,
        sizeMm: 3.2,
        anchor: 'middle',
      },
    );
  };

  switch (dimension.kind) {
    case 'linear-horizontal':
    case 'linear-aligned':
      linear(sheetPoints[0] ?? [0, 0], sheetPoints[1] ?? [0, 0], text, false);
      break;
    case 'linear-vertical':
      linear(sheetPoints[0] ?? [0, 0], sheetPoints[1] ?? [0, 0], text, true);
      break;
    case 'baseline':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[0]!, dimension.points[i]!],
          offsetMm: offset + (i - 1) * 7,
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'chain':
      for (let i = 1; i < sheetPoints.length; i++) {
        const subDimension = {
          ...dimension,
          points: [dimension.points[i - 1]!, dimension.points[i]!],
        };
        primitives.push(
          ...renderDimension({ ...subDimension, kind: 'linear-horizontal' }, transform, design),
        );
      }
      break;
    case 'ordinate': {
      const at = sheetPoints[1] ?? sheetPoints[0] ?? [0, 0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: at, b: [at[0], at[1] - offset], widthMm: 0.18 },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [at[0], at[1] - offset - 4],
          text,
          sizeMm: 3.2,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'diameter':
    case 'radius': {
      const centre = sheetPoints[0] ?? [0, 0];
      const edge = sheetPoints[1] ?? [centre[0] + 10, centre[1]];
      const labelAt: Vec2 = [edge[0] + offset, edge[1] + offset];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: centre, b: edge, widthMm: 0.18 },
        { kind: 'line', layer: 'DIMENSION', a: edge, b: labelAt, widthMm: 0.18 },
        arrow(edge, [edge[0] - centre[0], edge[1] - centre[1]]),
        { kind: 'text', layer: 'DIMENSION', at: labelAt, text, sizeMm: 3.2 },
      );
      break;
    }
    case 'angle':
    case 'arc-length': {
      const vertex = sheetPoints[dimension.kind === 'angle' ? 1 : 0] ?? sheetPoints[0] ?? [0, 0];
      primitives.push(
        { kind: 'line', layer: 'DIMENSION', a: vertex, b: sheetPoints[0] ?? [0, 0], widthMm: 0.18 },
        {
          kind: 'line',
          layer: 'DIMENSION',
          a: vertex,
          b: sheetPoints[sheetPoints.length - 1] ?? [0, 0],
          widthMm: 0.18,
        },
        {
          kind: 'text',
          layer: 'DIMENSION',
          at: [vertex[0] + offset, vertex[1] + offset],
          text,
          sizeMm: 3.2,
        },
      );
      break;
    }
  }
  return primitives;
}

export function substituteProperties(text: string, properties: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_match, key: string) => properties[key] ?? `{${key}}`);
}

export function renderAnnotation(
  annotation: CadDrawingAnnotation,
  transform: ViewTransform | null,
  properties: Record<string, string>,
): DrawingPrimitive[] {
  const primitives: DrawingPrimitive[] = [];
  const at = annotation.position;
  const anchor =
    annotation.anchor && transform ? transform.projectToSheet(annotation.anchor) : null;
  const leader = (to: Vec2) => {
    if (!anchor) return;
    primitives.push(
      { kind: 'line', layer: 'ANNOTATION', a: anchor, b: to, widthMm: 0.25 },
      arrow(anchor, [anchor[0] - to[0], anchor[1] - to[1]], 'ANNOTATION'),
    );
  };
  switch (annotation.kind) {
    case 'gdt': {
      const symbol = DRAWING_GDT_SYMBOLS[annotation.symbol ?? ''] ?? annotation.symbol ?? '⌖';
      const cells = [
        symbol,
        `${annotation.modifiers?.includes('diameter') ? '⌀' : ''}${(annotation.toleranceMm ?? 0).toFixed(2)}${annotation.modifiers
          ?.filter((m) => m !== 'diameter')
          .map((m) => ` (${m})`)
          .join('')}`,
        ...(annotation.datums ?? []),
      ];
      let x = at[0];
      leader([at[0], at[1] + 3.5]);
      for (const cell of cells) {
        const width = Math.max(8, cell.length * 2.2 + 3);
        primitives.push(
          {
            kind: 'polyline',
            layer: 'ANNOTATION',
            points: [
              [x, at[1]],
              [x + width, at[1]],
              [x + width, at[1] + 7],
              [x, at[1] + 7],
            ],
            closed: true,
            widthMm: 0.35,
          },
          {
            kind: 'text',
            layer: 'ANNOTATION',
            at: [x + width / 2, at[1] + 2.2],
            text: cell,
            sizeMm: 3.2,
            anchor: 'middle',
          },
        );
        x += width;
      }
      break;
    }
    case 'datum': {
      leader([at[0] + 4, at[1]]);
      primitives.push(
        {
          kind: 'polygon',
          layer: 'ANNOTATION',
          points: [
            [at[0], at[1]],
            [at[0] + 4, at[1] - 2],
            [at[0] + 4, at[1] + 2],
          ],
          fill: 'black',
        },
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] + 4, at[1] - 3.5],
            [at[0] + 11, at[1] - 3.5],
            [at[0] + 11, at[1] + 3.5],
            [at[0] + 4, at[1] + 3.5],
          ],
          closed: true,
          widthMm: 0.35,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 7.5, at[1] - 1.2],
          text: annotation.datumLetter ?? 'A',
          sizeMm: 3.5,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'surface-texture': {
      leader(at);
      primitives.push(
        {
          kind: 'polyline',
          layer: 'ANNOTATION',
          points: [
            [at[0] - 4, at[1] + 6],
            [at[0], at[1]],
            [at[0] + 7, at[1] + 9],
          ],
          widthMm: 0.35,
        },
        {
          kind: 'line',
          layer: 'ANNOTATION',
          a: [at[0] - 4, at[1] + 6],
          b: [at[0] + 10, at[1] + 6],
          widthMm: 0.25,
        },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 1, at[1] + 7],
          text: `Ra ${(annotation.raMicrometers ?? 3.2).toFixed(1)}${annotation.lay ? ` ${annotation.lay}` : ''}${annotation.cutoffMm ? ` λc ${annotation.cutoffMm}` : ''}`,
          sizeMm: 3,
        },
      );
      break;
    }
    case 'weld': {
      const symbols: Record<string, string> = {
        fillet: '△',
        groove: '∨',
        spot: '○',
        plug: '⊓',
        seam: '⌒',
      };
      leader(at);
      primitives.push(
        { kind: 'line', layer: 'ANNOTATION', a: at, b: [at[0] + 34, at[1]], widthMm: 0.35 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 2, at[1] + 2],
          text: `${symbols[annotation.weldType ?? 'fillet']} ${annotation.weldSizeMm ?? ''}${annotation.weldLengthMm ? `×${annotation.weldLengthMm}` : ''} ${annotation.text ?? ''}`.trim(),
          sizeMm: 3.2,
        },
      );
      if (annotation.tailNote)
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0] + 36, at[1] - 1],
          text: annotation.tailNote,
          sizeMm: 3,
        });
      break;
    }
    case 'balloon': {
      leader(at);
      primitives.push(
        { kind: 'circle', layer: 'ANNOTATION', centre: at, radiusMm: 5 },
        {
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - 1.4],
          text: String(annotation.bomItem ?? '?'),
          sizeMm: 4,
          anchor: 'middle',
        },
      );
      break;
    }
    case 'leader': {
      leader(at);
      primitives.push({
        kind: 'text',
        layer: 'ANNOTATION',
        at: [at[0] + 2, at[1] - 1],
        text: substituteProperties(annotation.text ?? '', properties),
        sizeMm: 3.2,
      });
      break;
    }
    case 'note': {
      const lines = substituteProperties(annotation.text ?? '', properties).split('\n');
      lines.forEach((line, index) => {
        primitives.push({
          kind: 'text',
          layer: 'ANNOTATION',
          at: [at[0], at[1] - index * 4.5],
          text: line,
          sizeMm: 3.2,
        });
      });
      break;
    }
    case 'revision-cloud': {
      const points = annotation.cloudPoints ?? [];
      if (points.length >= 2) {
        const cloud: Vec2[] = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i]!;
          const b = points[(i + 1) % points.length]!;
          const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const bumps = Math.max(1, Math.round(length / 8));
          for (let bump = 0; bump < bumps; bump++) {
            const t0 = bump / bumps;
            const t1 = (bump + 0.5) / bumps;
            const mid: Vec2 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
            const normal: Vec2 = [-(b[1] - a[1]) / (length || 1), (b[0] - a[0]) / (length || 1)];
            cloud.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
            cloud.push([mid[0] + normal[0] * 2, mid[1] + normal[1] * 2]);
          }
        }
        primitives.push({
          kind: 'polyline',
          layer: 'REVISION',
          points: cloud,
          closed: true,
          widthMm: 0.4,
        });
        const tagAt = points[0]!;
        primitives.push(
          {
            kind: 'polyline',
            layer: 'REVISION',
            points: [
              [tagAt[0], tagAt[1] + 10],
              [tagAt[0] - 4, tagAt[1] + 3],
              [tagAt[0] + 4, tagAt[1] + 3],
            ],
            closed: true,
            widthMm: 0.4,
          },
          {
            kind: 'text',
            layer: 'REVISION',
            at: [tagAt[0], tagAt[1] + 4.5],
            text: annotation.deltaTag ?? '1',
            sizeMm: 3,
            anchor: 'middle',
          },
        );
      }
      break;
    }
  }
  return primitives;
}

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
