import { describe, expect, test } from 'bun:test';
import { drawingSheetToSvg } from '../../../packages/client/src/lib/cad/drawing-sheet-to-svg';
import { drawingToDxf } from '../../../packages/client/src/lib/cad/drawing-to-dxf';
import { drawingToPdf } from '../../../packages/client/src/lib/cad/drawing-to-pdf';
import {
  createDefaultDrawing,
  drawingModelHash,
  drawingSheetSize,
  fitDeviations,
  generalToleranceMm,
  generateDrawing,
  renumberBalloons,
  scaleLabel,
  validateDrawing,
  verifyPrintScale,
} from '../../../packages/client/src/lib/cad/drawings';
import {
  type CadDesign,
  type CadRecomputeResult,
  defaultCadDesign,
} from '../../../packages/client/src/lib/cad-types';

/** Box mesh 50×30×10 with a through hole feature in the design. */
function boxResult(): CadRecomputeResult {
  const min: [number, number, number] = [-25, -15, 0];
  const max: [number, number, number] = [25, 15, 10];
  const corners: Array<[number, number, number]> = [
    [min[0], min[1], min[2]],
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
    [min[0], max[1], min[2]],
    [min[0], min[1], max[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], max[2]],
    [min[0], max[1], max[2]],
  ];
  const faces: [number, number, number, number][] = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [a, b, c, d] of faces) {
    const base = positions.length / 3;
    for (const corner of [a, b, c, d]) positions.push(...corners[corner]!);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return {
    mesh: { positions, indices },
    mass: {
      volume: 15000,
      area: 4600,
      centroid: [0, 0, 5],
      inertia: [1, 1, 1],
      bbox: { min, max },
    },
    featureStates: [],
    referenceGeometry: [],
  };
}

function designWithHole(): CadDesign {
  const design = defaultCadDesign();
  design.features.push({
    id: 'hole-1',
    kind: 'hole',
    name: 'Hole1',
    position: [10, 5],
    diameter: 6,
    depth: 10,
    throughAll: true,
    holeType: 'counterbore',
    counterboreDiameter: 10,
    counterboreDepth: 3,
  });
  design.bodyMaterialId = 'aluminium-6061';
  return design;
}

describe('cad drawings', () => {
  test('sheet presets, orientation and scale labels', () => {
    expect(drawingSheetSize({ id: 's', name: 'S', preset: 'A3' })).toEqual({
      widthMm: 420,
      heightMm: 297,
    });
    expect(drawingSheetSize({ id: 's', name: 'S', preset: 'A4', orientation: 'portrait' })).toEqual(
      { widthMm: 210, heightMm: 297 },
    );
    expect(
      drawingSheetSize({
        id: 's',
        name: 'S',
        preset: 'custom',
        customWidthMm: 500,
        customHeightMm: 300,
      }),
    ).toEqual({ widthMm: 500, heightMm: 300 });
    expect(scaleLabel(1)).toBe('1:1');
    expect(scaleLabel(0.5)).toBe('1:2');
    expect(scaleLabel(2)).toBe('2:1');
  });

  test('default drawing generates views, title block, tables, hole rows', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing('Bracket');
    const generated = generateDrawing({
      design,
      drawing,
      result: boxResult(),
      designName: 'Bracket',
    });
    expect(generated.sheets).toHaveLength(1);
    expect(generated.viewStats).toHaveLength(3);
    expect(generated.viewStats[0]!.visibleEdges).toBeGreaterThan(0);
    const layers = new Set(generated.sheets[0]!.primitives.map((p) => p.layer));
    for (const layer of ['VISIBLE', 'BORDER', 'TITLE', 'TABLE', 'CENTRE']) {
      expect(layers.has(layer)).toBe(true);
    }
    const texts = generated.sheets[0]!.primitives.filter((p) => p.kind === 'text').map((p) =>
      p.kind === 'text' ? p.text : '',
    );
    expect(texts.some((t) => t.includes('Bracket'))).toBe(true);
    expect(texts.some((t) => t.includes('100 mm print calibration'))).toBe(true);
    expect(generated.holes).toHaveLength(1);
    expect(generated.holes[0]!.callout).toContain('⌀6.00');
    expect(generated.holes[0]!.callout).toContain('THRU');
    expect(generated.bom[0]!.material).toContain('Aluminium');
    expect(generated.bom[0]!.massGrams).toBeGreaterThan(0);
    expect(generated.outOfDate).toBe(false);
  });

  test('out-of-date detection by model hash', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing();
    drawing.generatedHash = drawingModelHash(design);
    const fresh = generateDrawing({ design, drawing, result: boxResult() });
    expect(fresh.outOfDate).toBe(false);
    const changed = designWithHole();
    const extrude = changed.features.find((f) => f.kind === 'extrude');
    if (extrude?.kind === 'extrude') extrude.depth = 12;
    const stale = generateDrawing({ design: changed, drawing, result: boxResult() });
    expect(stale.outOfDate).toBe(true);
    expect(stale.modelHash).not.toBe(fresh.modelHash);
  });

  test('section view hatches and labels; detail and break clip', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing();
    drawing.views = [
      {
        id: 'section-a',
        name: 'Section A',
        sheetId: 'sheet-1',
        kind: 'section',
        orientation: 'front',
        position: [130, 170],
        scale: 2,
        style: 'hidden-lines',
        section: { offsetMm: 0, mode: 'full', label: 'A', hatchAngleDeg: 45, hatchScaleMm: 3 },
      },
      {
        id: 'detail-b',
        name: 'Detail B',
        sheetId: 'sheet-1',
        kind: 'detail',
        orientation: 'top',
        position: [300, 170],
        scale: 4,
        style: 'no-hidden-lines',
        detail: { shape: 'circle', centre: [10, 5, 10], radiusMm: 12, label: 'B' },
      },
      {
        id: 'break-c',
        name: 'Break',
        sheetId: 'sheet-1',
        kind: 'break',
        orientation: 'front',
        position: [130, 70],
        scale: 1,
        style: 'hidden-lines',
        break: { axis: 'horizontal', fromMm: -5, toMm: 15, gapMm: 4, style: 'zigzag' },
      },
    ];
    const generated = generateDrawing({ design, drawing, result: boxResult() });
    const layers = new Set(generated.sheets[0]!.primitives.map((p) => p.layer));
    expect(layers.has('HATCH')).toBe(true);
    expect(layers.has('SECTION')).toBe(true);
    const texts = generated.sheets[0]!.primitives.filter((p) => p.kind === 'text').map((p) =>
      p.kind === 'text' ? p.text : '',
    );
    expect(texts.some((t) => t.includes('SECTION A-A'))).toBe(true);
    expect(texts.some((t) => t.includes('DETAIL B'))).toBe(true);
    expect(generated.viewStats).toHaveLength(3);
  });

  test('dimensions: driven value, tolerance, fit, override flag', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing();
    drawing.dimensions = [
      {
        id: 'dim-width',
        viewId: 'view-front',
        kind: 'linear-horizontal',
        points: [
          [-25, 0, 0],
          [25, 0, 0],
        ],
        tolerance: { mode: 'symmetric', plusMm: 0.1 },
      },
      {
        id: 'dim-hole',
        viewId: 'view-top',
        kind: 'diameter',
        points: [
          [10, 5, 10],
          [13, 5, 10],
        ],
        holeFeatureId: 'hole-1',
        tolerance: { mode: 'fit', fitClass: 'H7/g6' },
      },
      {
        id: 'dim-override',
        viewId: 'view-front',
        kind: 'linear-vertical',
        points: [
          [0, 0, 0],
          [0, 0, 10],
        ],
        overrideValue: '10.00 REF',
      },
    ];
    const generated = generateDrawing({ design, drawing, result: boxResult() });
    const texts = generated.sheets[0]!.primitives.filter((p) => p.kind === 'text').map((p) =>
      p.kind === 'text' ? p.text : '',
    );
    expect(texts.some((t) => t.includes('50.00 ±0.10'))).toBe(true);
    expect(texts.some((t) => t.includes('H7/g6'))).toBe(true);
    expect(texts.some((t) => t.includes('override'))).toBe(true);
    const fit = fitDeviations(6, 'H7/g6');
    expect(fit?.hole[0]).toBe(0);
    expect(fit?.hole[1]).toBeGreaterThan(0);
    expect(fit?.shaft[1]).toBeLessThan(0);
    expect(generalToleranceMm(50, 'medium')).toBe(0.3);
    expect(generalToleranceMm(50, 'fine')).toBe(0.15);
  });

  test('annotations: gdt, datum, surface, weld, balloon, cloud, note properties', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing();
    drawing.annotations = [
      {
        id: 'a1',
        kind: 'gdt',
        viewId: 'view-front',
        position: [80, 230],
        anchor: [0, 0, 10],
        symbol: 'flatness',
        toleranceMm: 0.05,
        datums: ['A'],
      },
      {
        id: 'a2',
        kind: 'datum',
        viewId: 'view-front',
        position: [60, 140],
        anchor: [-25, 0, 0],
        datumLetter: 'A',
      },
      {
        id: 'a3',
        kind: 'surface-texture',
        viewId: 'view-front',
        position: [180, 230],
        anchor: [10, 0, 10],
        raMicrometers: 1.6,
        lay: 'M',
      },
      {
        id: 'a4',
        kind: 'weld',
        viewId: 'view-front',
        position: [200, 140],
        anchor: [25, 0, 0],
        weldType: 'fillet',
        weldSizeMm: 5,
        weldLengthMm: 30,
        tailNote: 'GTAW',
      },
      {
        id: 'a5',
        kind: 'balloon',
        viewId: 'view-front',
        position: [220, 200],
        anchor: [0, 0, 5],
        bomItem: 1,
      },
      { id: 'a6', kind: 'note', position: [30, 260], text: 'Material: {material}\nMass: {mass}' },
      {
        id: 'a7',
        kind: 'revision-cloud',
        position: [0, 0],
        cloudPoints: [
          [70, 220],
          [150, 220],
          [150, 245],
          [70, 245],
        ],
        deltaTag: '1',
      },
    ];
    const generated = generateDrawing({
      design,
      drawing,
      result: boxResult(),
      designName: 'Bracket',
    });
    const texts = generated.sheets[0]!.primitives.filter((p) => p.kind === 'text').map((p) =>
      p.kind === 'text' ? p.text : '',
    );
    expect(texts.some((t) => t.includes('0.05'))).toBe(true);
    expect(texts.some((t) => t.includes('Ra 1.6'))).toBe(true);
    expect(texts.some((t) => t.includes('GTAW'))).toBe(true);
    expect(texts.some((t) => t.startsWith('Material:'))).toBe(true);
    expect(generated.sheets[0]!.primitives.some((p) => p.layer === 'REVISION')).toBe(true);
    const renumbered = renumberBalloons(drawing, generated.bom);
    expect(renumbered.annotations.find((a) => a.id === 'a5')?.bomItem).toBe(1);
  });

  test('exports: svg layers, dxf entities, pdf pages', () => {
    const design = designWithHole();
    const drawing = createDefaultDrawing();
    drawing.sheets.push({ id: 'sheet-2', name: 'Sheet2', preset: 'A4', border: true, zones: true });
    const generated = generateDrawing({ design, drawing, result: boxResult() });
    const svg = drawingSheetToSvg(generated.sheets[0]!);
    expect(svg).toContain('<svg');
    expect(svg).toContain('layer-VISIBLE');
    expect(svg).toContain('420mm');
    const dxf = drawingToDxf(generated);
    expect(dxf).toContain('SECTION');
    expect(dxf).toContain('LAYER');
    expect(dxf).toContain('LINE');
    expect(dxf).toContain('TEXT');
    expect(dxf.trimEnd().endsWith('EOF')).toBe(true);
    const pdf = new TextDecoder().decode(drawingToPdf(generated));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('/Count 2');
    expect(pdf).toContain('%%EOF');
  });

  test('print scale verification and validation', () => {
    expect(verifyPrintScale({ expectedMm: 100, measuredMm: 100.2 }).pass).toBe(true);
    const off = verifyPrintScale({ expectedMm: 100, measuredMm: 97 });
    expect(off.pass).toBe(false);
    expect(off.correctionFactor).toBeCloseTo(100 / 97, 5);
    const drawing = createDefaultDrawing();
    drawing.views[0]!.sheetId = 'missing';
    expect(validateDrawing(drawing).some((p) => p.includes('unknown sheet'))).toBe(true);
  });
});
