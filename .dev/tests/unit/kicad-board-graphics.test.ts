import { describe, expect, test } from 'bun:test';
import {
  emptyBoard,
  parseBoard,
  serializeBoard,
} from '../../../packages/client/src/lib/kicad/board';
import {
  analyseOutline,
  arcPoints,
  barcodeModules,
  code39Modules,
  convertGraphicToOutline,
  createGraphic,
  dimensionGeometry,
  drillTable,
  ean13Modules,
  expandGraphicForPlot,
  normalizeGraphic,
  originMarkers,
  outlineFromFootprint,
  outlineFromGraphics,
  stackupTable,
} from '../../../packages/client/src/lib/kicad/board-graphics';

const rectOutline = () =>
  createGraphic({
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [50, 30],
    width: 0.1,
  });

describe('board graphics engine (slice 25)', () => {
  test('normalisation repairs junk and keeps payloads', () => {
    const graphic = normalizeGraphic({ kind: 'nope', layer: 4, start: ['x'], width: 99 });
    expect(graphic.kind).toBe('line');
    expect(graphic.layer).toBe('F.SilkS');
    expect(graphic.width).toBe(10);
    const text = createGraphic({
      kind: 'text',
      layer: 'B.SilkS',
      start: [1, 2],
      end: [1, 2],
      text: 'REV',
      fontSize: 2,
      bold: true,
      italic: true,
      justify: 'right',
      mirrored: true,
      angle: 90,
    });
    expect(text).toMatchObject({ bold: true, italic: true, justify: 'right', mirrored: true });
  });

  test('arc sampling passes through mid and outline area/perimeter', () => {
    const arc = createGraphic({
      kind: 'arc',
      layer: 'Edge.Cuts',
      start: [0, 0],
      mid: [10, -10],
      end: [20, 0],
      width: 0.1,
    });
    const points = arcPoints(arc, 16);
    expect(points[0]?.[0]).toBeCloseTo(0, 9);
    expect(points[0]?.[1]).toBeCloseTo(0, 9);
    expect(points[8]?.[1]).toBeCloseTo(-10, 5);
    const board = emptyBoard();
    board.graphics = [rectOutline()];
    const report = analyseOutline(board);
    expect(report.closed).toBe(true);
    expect(report.areaMm2).toBe(1500);
    expect(report.perimeterMm).toBe(160);
  });

  test('open outline reports open ends; chained lines close', () => {
    const board = emptyBoard();
    const line = (start: [number, number], end: [number, number]) =>
      createGraphic({ kind: 'line', layer: 'Edge.Cuts', start, end, width: 0.1 });
    board.graphics = [line([0, 0], [10, 0]), line([10, 0], [10, 10])];
    expect(analyseOutline(board).closed).toBe(false);
    expect(analyseOutline(board).openEnds.length).toBe(2);
    board.graphics.push(line([10, 10], [0, 10]), line([0, 10], [0, 0]));
    const report = analyseOutline(board);
    expect(report.closed).toBe(true);
    expect(report.areaMm2).toBe(100);
  });

  test('outline sources: graphics, footprint courtyard, conversion', () => {
    const board = emptyBoard();
    const fromGraphics = outlineFromGraphics(board, [rectOutline()]);
    expect(analyseOutline(fromGraphics).closed).toBe(true);
    board.footprints = [
      {
        uuid: 'fp1',
        libId: 'x',
        reference: 'U1',
        value: '',
        x: 25,
        y: 15,
        angle: 0,
        layer: 'F.Cu',
        pads: [],
        courtyardWidth: 20,
        courtyardHeight: 10,
      },
    ];
    const fromFootprint = outlineFromFootprint(board, 'fp1');
    expect(analyseOutline(fromFootprint).areaMm2).toBe(200);
    const silk = createGraphic({
      kind: 'circle',
      layer: 'F.SilkS',
      start: [0, 0],
      end: [5, 0],
      width: 0.1,
    });
    const converted = convertGraphicToOutline({ ...board, graphics: [silk] }, silk.uuid);
    expect(converted.graphics[0]?.layer).toBe('Edge.Cuts');
    expect(analyseOutline(converted).areaMm2).toBeCloseTo(Math.PI * 25, 2);
    expect(() => convertGraphicToOutline(board, 'missing')).toThrow();
  });

  test('dimensions: aligned/orthogonal/leader/radial/angular + units', () => {
    const dim = (kind: string, extra: object = {}) =>
      createGraphic({
        kind: 'dimension',
        layer: 'Dwgs.User',
        start: [0, 0],
        end: [30, 40],
        width: 0.15,
        text: 'note',
        dimension: {
          kind,
          height: 6,
          units: 'mm',
          precision: 2,
          textPosition: 'middle',
          arrowLength: 1.5,
          ...extra,
        },
      });
    expect(dimensionGeometry(dim('aligned')).text).toBe('50.00');
    expect(dimensionGeometry(dim('aligned')).arrows.length).toBe(2);
    expect(dimensionGeometry(dim('orthogonal')).text).toBe('30.00');
    expect(dimensionGeometry(dim('orthogonal', { axis: 'y' })).text).toBe('40.00');
    expect(dimensionGeometry(dim('leader')).text).toBe('note');
    expect(dimensionGeometry(dim('radial')).text).toBe('R50.00');
    const angular = dimensionGeometry(dim('angular', { third: [0, 40] }));
    expect(angular.value).toBeCloseTo(36.87, 1);
    expect(angular.text).toContain('°');
    const mil = createGraphic({
      kind: 'dimension',
      layer: 'Dwgs.User',
      start: [0, 0],
      end: [25.4, 0],
      width: 0.15,
      dimension: {
        kind: 'aligned',
        height: 5,
        units: 'mil',
        precision: 0,
        prefix: 'W=',
        suffix: ' mil',
        textPosition: 'end',
        arrowLength: 1,
      },
    });
    expect(dimensionGeometry(mil).text).toBe('W=1000 mil');
  });

  test('barcodes: code39 + ean13 module encoding', () => {
    const code39 = code39Modules('A1');
    expect(code39[0]?.startsWith('1')).toBe(true);
    expect(code39[0]?.length).toBeGreaterThan(40);
    const ean = ean13Modules('590123412345');
    expect(ean[0]?.length).toBe(95);
    expect(ean[0]?.startsWith('101')).toBe(true);
    expect(ean[0]?.endsWith('101')).toBe(true);
    expect(barcodeModules('qr', 'x')).toEqual([]);
    const graphic = createGraphic({
      kind: 'barcode',
      layer: 'F.SilkS',
      start: [0, 0],
      end: [30, 8],
      width: 0,
      barcode: { format: 'code39', content: 'REV-A', showText: true },
    });
    const expanded = expandGraphicForPlot(graphic);
    expect(expanded.some((g) => g.kind === 'polygon' && g.filled)).toBe(true);
    expect(expanded.some((g) => g.kind === 'text' && g.text === 'REV-A')).toBe(true);
  });

  test('tables, origins and plot expansion', () => {
    const board = emptyBoard();
    board.vias = [
      { uuid: 'v1', x: 1, y: 1, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: 0 },
      { uuid: 'v2', x: 2, y: 2, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: 0 },
    ];
    expect(drillTable(board)).toEqual([
      ['Hole (mm)', 'Count', 'Plated'],
      ['0.300', '2', 'PTH'],
    ]);
    expect(stackupTable([{ name: 'F.Cu', material: 'copper', thicknessMm: 0.035 }])[1]).toEqual([
      'F.Cu',
      'copper',
      '0.035',
    ]);
    board.origins = { board: [5, 5], drill: [1, 2] };
    expect(originMarkers(board).board.centre).toEqual([5, 5]);
    const table = createGraphic({
      kind: 'table',
      layer: 'Dwgs.User',
      start: [0, 0],
      end: [0, 0],
      width: 0.15,
      table: {
        rows: [
          ['A', 'B'],
          ['1', '2'],
        ],
        columnWidths: [20, 20],
        rowHeight: 5,
      },
    });
    const expanded = expandGraphicForPlot(table);
    expect(expanded.filter((g) => g.kind === 'text').length).toBe(4);
    const image = createGraphic({
      kind: 'image',
      layer: 'Dwgs.User',
      start: [0, 0],
      end: [10, 10],
      width: 0,
      image: { dataUrl: 'data:image/png;base64,x', opacity: 0.5 },
    });
    expect(expandGraphicForPlot(image)).toEqual([]);
  });

  test('file round-trip: arc/textbox/text effects/dimension/image/table/origins', () => {
    const board = emptyBoard();
    board.origins = { board: [5, 6], drill: [1, 2] };
    board.graphics = [
      createGraphic({
        kind: 'arc',
        layer: 'Edge.Cuts',
        start: [0, 0],
        mid: [10, -5],
        end: [20, 0],
        width: 0.1,
      }),
      createGraphic({
        kind: 'text',
        layer: 'B.SilkS',
        start: [3, 4],
        end: [3, 4],
        text: 'REV A',
        fontSize: 2,
        thickness: 0.25,
        bold: true,
        justify: 'right',
        mirrored: true,
        angle: 90,
      }),
      createGraphic({
        kind: 'textbox',
        layer: 'F.Fab',
        start: [0, 20],
        end: [30, 30],
        text: 'Notes',
        width: 0.15,
      }),
      createGraphic({
        kind: 'dimension',
        layer: 'Dwgs.User',
        start: [0, 0],
        end: [30, 0],
        width: 0.15,
        dimension: {
          kind: 'orthogonal',
          axis: 'y',
          height: 6,
          units: 'mil',
          precision: 1,
          prefix: 'H=',
          textPosition: 'start',
          arrowLength: 2,
        },
      }),
      createGraphic({
        kind: 'image',
        layer: 'Dwgs.User',
        start: [0, 40],
        end: [20, 60],
        width: 0,
        image: { dataUrl: 'data:image/png;base64,abc', opacity: 0.6 },
      }),
      createGraphic({
        kind: 'table',
        layer: 'Dwgs.User',
        start: [0, 70],
        end: [50, 80],
        width: 0.15,
        table: {
          rows: [
            ['Layer', 'Material'],
            ['F.Cu', 'copper'],
          ],
          columnWidths: [25, 25],
          rowHeight: 5,
        },
      }),
      createGraphic({
        kind: 'barcode',
        layer: 'F.SilkS',
        start: [60, 0],
        end: [90, 8],
        width: 0,
        barcode: { format: 'code39', content: 'REV-A', showText: true },
      }),
    ];
    const text = serializeBoard(board);
    expect(text).toContain('gr_arc');
    expect(text).toContain('gr_text_box');
    expect(text).toContain('(dimension');
    expect(text).toContain('aux_axis_origin');
    const parsed = parseBoard(text);
    expect(parsed.origins).toEqual({ board: [5, 6], drill: [1, 2] });
    const byKind = (kind: string) => parsed.graphics.find((g) => g.kind === kind);
    expect(byKind('arc')?.mid).toEqual([10, -5]);
    expect(byKind('text')).toMatchObject({
      text: 'REV A',
      bold: true,
      mirrored: true,
      justify: 'right',
      angle: 90,
    });
    expect(byKind('textbox')?.text).toBe('Notes');
    expect(byKind('dimension')?.dimension).toMatchObject({
      kind: 'orthogonal',
      axis: 'y',
      units: 'mil',
      prefix: 'H=',
    });
    expect(byKind('image')?.image?.dataUrl).toContain('base64,abc');
    expect(byKind('table')?.table?.rows).toEqual([
      ['Layer', 'Material'],
      ['F.Cu', 'copper'],
    ]);
    // Barcode manufactures as filled module polygons + caption.
    expect(parsed.graphics.filter((g) => g.kind === 'polygon' && g.filled).length).toBeGreaterThan(
      5,
    );
    expect(parsed.graphics.some((g) => g.text === 'REV-A')).toBe(true);
  });
});
