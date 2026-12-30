import { describe, expect, test } from 'bun:test';
import {
  drawingBendRows,
  drawingBomRows,
  drawingHoleRows,
  fitDeviations,
  generalToleranceMm,
  holeCallout,
  holeFeatures,
  renumberBalloons,
  toleranceText,
} from '../../../packages/client/src/lib/cad/drawing-tables';
import { createDefaultDrawing } from '../../../packages/client/src/lib/cad/drawings';
import {
  type CadDesign,
  type CadDrawingDimension,
  type CadHoleFeature,
  type CadMassProperties,
  type CadRecomputeResult,
  defaultCadDesign,
} from '../../../packages/client/src/lib/cad-types';

function hole(overrides: Partial<CadHoleFeature> = {}): CadHoleFeature {
  return {
    id: 'hole-1',
    kind: 'hole',
    name: 'Hole1',
    position: [10, 5],
    diameter: 6,
    depth: 10,
    holeType: 'simple',
    ...overrides,
  };
}

function mass(volume: number): CadMassProperties {
  return {
    volume,
    area: 0,
    centroid: [0, 0, 0],
    inertia: [0, 0, 0],
    bbox: { min: [0, 0, 0], max: [0, 0, 0] },
  };
}

function result(
  volume = 15000,
  instances: Array<{ instanceId: string; volume: number }> = [],
): CadRecomputeResult {
  return {
    mesh: { positions: [], indices: [] },
    mass: mass(volume),
    featureStates: [],
    referenceGeometry: [],
    assembly: {
      instances: instances.map((instance) => ({
        instanceId: instance.instanceId,
        name: instance.instanceId,
        definitionId: 'def',
        phantom: false,
        matrix: [],
        mass: mass(instance.volume),
      })),
      interference: [],
      clearances: [],
    },
  };
}

const transform = {
  translation: [0, 0, 0] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
};

/** Two aluminium bolts, one steel nut, plus suppressed/phantom noise. */
function bomDesign(): CadDesign {
  const design = defaultCadDesign();
  design.componentDefinitions = [
    { id: 'bolt', name: 'Zebra bolt' },
    { id: 'nut', name: 'Alpha nut' },
  ];
  design.components = [
    { id: 'bolt-1', name: 'Bolt:1', definitionId: 'bolt', transform },
    { id: 'bolt-2', name: 'Bolt:2', definitionId: 'bolt', transform },
    { id: 'nut-1', name: 'Nut:1', definitionId: 'nut', transform },
    { id: 'gone', name: 'Gone', definitionId: 'bolt', transform, suppressed: true },
    { id: 'ghost', name: 'Ghost', definitionId: 'nut', transform, phantom: true },
  ];
  design.componentMaterialIds = {
    'bolt-1': 'aluminium-6061',
    'bolt-2': 'aluminium-6061',
    'nut-1': 'steel-mild',
  };
  return design;
}

function bomResult(): CadRecomputeResult {
  return result(0, [
    { instanceId: 'bolt-1', volume: 1000 },
    { instanceId: 'bolt-2', volume: 1000 },
    { instanceId: 'nut-1', volume: 2000 },
  ]);
}

describe('cad drawing tables', () => {
  test('hole callouts cover every hole type and optional-field defaults', () => {
    expect(holeCallout(hole())).toBe('⌀6.00 ↧10.00');
    expect(holeCallout(hole({ throughAll: true }))).toBe('⌀6.00 THRU');
    expect(
      holeCallout(hole({ holeType: 'counterbore', counterboreDiameter: 10, counterboreDepth: 3 })),
    ).toBe('⌀6.00 ↧10.00 ⌴⌀10.00 ↧3.00');
    // Missing counterbore depth defaults to 0, missing countersink angle to 82°.
    expect(holeCallout(hole({ holeType: 'counterbore', counterboreDiameter: 10 }))).toContain(
      '⌴⌀10.00 ↧0.00',
    );
    expect(holeCallout(hole({ holeType: 'countersink', countersinkDiameter: 12 }))).toBe(
      '⌀6.00 ↧10.00 ⌵⌀12.00 × 82°',
    );
    expect(
      holeCallout(
        hole({ holeType: 'countersink', countersinkDiameter: 12, countersinkAngle: 90.4 }),
      ),
    ).toContain('× 90°');
    expect(holeCallout(hole({ holeType: 'spotface', counterboreDiameter: 14 }))).toBe(
      '⌀6.00 ↧10.00 spotface ⌀14.00',
    );
    // A typed hole without its diameter adds no suffix.
    expect(holeCallout(hole({ holeType: 'counterbore' }))).toBe('⌀6.00 ↧10.00');
    expect(holeCallout(hole({ holeType: 'countersink' }))).toBe('⌀6.00 ↧10.00');
    expect(holeCallout(hole({ holeType: 'spotface' }))).toBe('⌀6.00 ↧10.00');
  });

  test('hole rows skip suppressed holes and renumber tags', () => {
    const design = defaultCadDesign();
    design.features.push(
      hole({ id: 'a', position: [1, 2], throughAll: true }),
      hole({ id: 'b', suppressed: true }),
      hole({
        id: 'c',
        position: [-3, 4],
        diameter: 4.5,
        depth: 7,
        holeType: 'countersink',
        countersinkDiameter: 9,
      }),
    );
    expect(holeFeatures(design).map((feature) => feature.id)).toEqual(['a', 'c']);
    const rows = drawingHoleRows(design);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      tag: 'H1',
      featureId: 'a',
      xMm: 1,
      yMm: 2,
      diameterMm: 6,
      depthMm: 'through',
      type: 'simple',
    });
    expect(rows[1]).toMatchObject({ tag: 'H2', featureId: 'c', xMm: -3, depthMm: 7 });
    expect(rows[1]!.callout).toContain('⌵⌀9.00');
    expect(drawingHoleRows(defaultCadDesign())).toEqual([]);
  });

  test('bend rows are empty (not a throw) without sheet metal', () => {
    expect(drawingBendRows(defaultCadDesign())).toEqual([]);
  });

  test('BOM with no components falls back to a single body row', () => {
    const design = defaultCadDesign();
    design.bodyMaterialId = 'aluminium-6061';
    design.configurations = [{ id: 'cfg-1', name: 'Default', partNumber: 'PN-42' }];
    design.activeConfigurationId = 'cfg-1';
    const drawing = createDefaultDrawing('Bracket');
    drawing.properties = { partNumber: 'PN-drawing', title: 'Bracket title' };
    const rows = drawingBomRows(design, result(), drawing);
    expect(rows).toEqual([
      {
        item: 1,
        level: 0,
        instanceId: null,
        definitionId: 'body',
        partNumber: 'PN-42',
        description: 'Bracket title',
        material: 'Aluminium 6061-T6',
        quantity: 1,
        massGrams: 40.5,
      },
    ]);
    // No configuration and no material: drawing part number, em-dash material, null mass.
    const bare = drawingBomRows(defaultCadDesign(), result(), drawing);
    expect(bare[0]).toMatchObject({ partNumber: 'PN-drawing', material: '—', massGrams: null });
    const unnamed = drawingBomRows(defaultCadDesign(), result(), createDefaultDrawing('Solo'));
    expect(unnamed[0]).toMatchObject({ partNumber: '—', description: 'Solo' });
  });

  test('parts-only BOM groups by definition, sums mass, drops suppressed/phantom', () => {
    const rows = drawingBomRows(bomDesign(), bomResult(), createDefaultDrawing());
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      item: 1,
      level: 0,
      instanceId: 'bolt-1',
      definitionId: 'bolt',
      partNumber: 'bolt',
      description: 'Zebra bolt',
      material: 'Aluminium 6061-T6',
      quantity: 2,
    });
    expect(rows[0]!.massGrams).toBeCloseTo(5.4, 10);
    expect(rows[1]).toMatchObject({
      item: 2,
      definitionId: 'nut',
      quantity: 1,
      material: 'Steel, mild (A36)',
    });
    expect(rows[1]!.massGrams).toBeCloseTo(15.7, 10);
  });

  test('BOM sort and groupBy reorder rows and renumber items from 1', () => {
    const sorted = (sort: 'name' | 'quantity' | 'mass', groupBy?: 'material' | 'definition') => {
      const drawing = createDefaultDrawing();
      drawing.tables = {
        bom: { enabled: true, mode: 'parts-only', sort, groupBy, position: [0, 0] },
      };
      return drawingBomRows(bomDesign(), bomResult(), drawing);
    };
    expect(sorted('name').map((row) => [row.item, row.definitionId])).toEqual([
      [1, 'nut'],
      [2, 'bolt'],
    ]);
    expect(sorted('quantity')[0]!.definitionId).toBe('bolt');
    expect(sorted('mass')[0]!.definitionId).toBe('nut');
    // groupBy wins over the earlier sort: aluminium before steel, bolt before nut.
    expect(sorted('name', 'material').map((row) => row.definitionId)).toEqual(['bolt', 'nut']);
    expect(sorted('name', 'definition').map((row) => row.definitionId)).toEqual(['bolt', 'nut']);
  });

  test('BOM mass is null without a result instance, then accumulates from null', () => {
    const design = bomDesign();
    const partial = result(0, [{ instanceId: 'bolt-2', volume: 1000 }]);
    const rows = drawingBomRows(design, partial, createDefaultDrawing());
    expect(rows[0]!.massGrams).toBeCloseTo(2.7, 10);
    expect(rows[1]!.massGrams).toBeNull();
  });

  test('structured BOM reports hierarchy levels and survives a parent cycle', () => {
    const design = defaultCadDesign();
    design.componentDefinitions = [{ id: 'assy', name: 'Assembly' }];
    design.components = [
      { id: 'root', name: 'Root', definitionId: 'assy', transform },
      { id: 'child', name: 'Child', definitionId: 'assy', parentId: 'root', transform },
      {
        id: 'grandchild',
        name: 'Grandchild',
        definitionId: 'missing-def',
        parentId: 'child',
        transform,
      },
      { id: 'cycle-a', name: 'CycleA', definitionId: 'assy', parentId: 'cycle-b', transform },
      { id: 'cycle-b', name: 'CycleB', definitionId: 'assy', parentId: 'cycle-a', transform },
    ];
    const drawing = createDefaultDrawing();
    drawing.tables = {
      bom: { enabled: true, mode: 'structured', sort: 'item', position: [0, 0] },
    };
    const rows = drawingBomRows(design, result(0), drawing);
    expect(rows.map((row) => [row.instanceId, row.level, row.quantity])).toEqual([
      ['root', 0, 1],
      ['child', 1, 1],
      ['grandchild', 2, 1],
      ['cycle-a', 2, 1],
      ['cycle-b', 2, 1],
    ]);
    // Unknown definition falls back to the instance name; no material anywhere.
    expect(rows[2]).toMatchObject({ description: 'Grandchild', material: '—', massGrams: null });
  });

  test('balloon renumbering matches instances, keeps fallbacks, does not mutate', () => {
    const drawing = createDefaultDrawing();
    drawing.annotations = [
      { id: 'b1', kind: 'balloon', position: [0, 0], instanceId: 'nut-1', bomItem: 9 },
      { id: 'b2', kind: 'balloon', position: [0, 0], instanceId: 'unknown', bomItem: 7 },
      { id: 'b3', kind: 'balloon', position: [0, 0] },
      { id: 'n1', kind: 'note', position: [0, 0], text: 'keep' },
    ];
    const bom = drawingBomRows(bomDesign(), bomResult(), createDefaultDrawing());
    const renumbered = renumberBalloons(drawing, bom);
    expect(renumbered.annotations.map((annotation) => annotation.bomItem)).toEqual([
      2,
      7,
      undefined,
      undefined,
    ]);
    expect(renumbered.annotations[3]).toBe(drawing.annotations[3]);
    expect(drawing.annotations[0]!.bomItem).toBe(9);
  });

  test('ISO fit deviations: classes, grades, ranges and junk input', () => {
    const h7g6 = fitDeviations(6, 'H7/g6')!;
    expect(h7g6.hole).toEqual([0, 12]);
    expect(h7g6.shaft[1]).toBe(-4);
    expect(h7g6.shaft[0]).toBeCloseTo(-11.56, 10);
    // Range boundary: 3 mm is still the first band, just above it the next.
    expect(fitDeviations(3, 'H7/g6')!.hole).toEqual([0, 10]);
    expect(fitDeviations(3.01, 'H7/g6')!.hole).toEqual([0, 12]);
    // G hole is offset by |g deviation|; h shaft tops out at zero.
    const g7h6 = fitDeviations(6, 'G7/h6')!;
    expect(g7h6.hole).toEqual([4, 16]);
    expect(g7h6.shaft[0]).toBeCloseTo(-7.56, 10);
    expect(g7h6.shaft[1]).toBe(0);
    // k shaft sits half the g deviation above zero; grade 8 scales IT7 by 1.6.
    const h8k6 = fitDeviations(6, 'H8/k6')!;
    expect(h8k6.hole[1]).toBeCloseTo(19.2, 10);
    expect(h8k6.shaft[1]).toBe(2);
    // Unknown letters fall back to H/g behaviour; unknown grades to 1 / 0.63.
    expect(fitDeviations(6, 'X9/z9')!.hole).toEqual([0, 30]);
    expect(fitDeviations(6, 'H4/g4')!.hole).toEqual([0, 12]);
    // Beyond the table the last band is reused; surrounding space is trimmed.
    expect(fitDeviations(900, ' H7/g6 ')!.hole).toEqual([0, 63]);
    for (const junk of ['', 'H7', 'h7/g6', 'H7/G6', 'H7-g6', 'HH7/g6', 'H7/g6x']) {
      expect(fitDeviations(6, junk)).toBeNull();
    }
  });

  test('ISO 2768 general tolerances at band boundaries', () => {
    expect(generalToleranceMm(3, 'fine')).toBe(0.05);
    expect(generalToleranceMm(3.01, 'fine')).toBe(0.05);
    expect(generalToleranceMm(30, 'fine')).toBe(0.1);
    expect(generalToleranceMm(30.01, 'fine')).toBe(0.15);
    expect(generalToleranceMm(50, 'medium')).toBe(0.3);
    expect(generalToleranceMm(50, undefined)).toBe(0.3);
    expect(generalToleranceMm(120, 'coarse')).toBe(0.8);
    expect(generalToleranceMm(400, 'very-coarse')).toBe(2.5);
    expect(generalToleranceMm(5000, 'very-coarse')).toBe(6);
    expect(generalToleranceMm(0, 'medium')).toBe(0.1);
  });

  test('tolerance text renders every mode and its defaults', () => {
    const dim = (tolerance?: CadDrawingDimension['tolerance']): CadDrawingDimension => ({
      id: 'd1',
      viewId: 'view-front',
      kind: 'linear-horizontal',
      points: [
        [0, 0, 0],
        [6, 0, 0],
      ],
      tolerance,
    });
    expect(toleranceText(dim(), 6)).toBe('');
    expect(toleranceText(dim({ mode: 'none', plusMm: 0.1 }), 6)).toBe('');
    expect(toleranceText(dim({ mode: 'symmetric', plusMm: 0.1 }), 6)).toBe(' ±0.10');
    expect(toleranceText(dim({ mode: 'symmetric' }), 6)).toBe(' ±0.00');
    expect(toleranceText(dim({ mode: 'deviation', plusMm: 0.2, minusMm: 0.05 }), 6)).toBe(
      ' +0.20/−0.05',
    );
    expect(toleranceText(dim({ mode: 'deviation' }), 6)).toBe(' +0.00/−0.00');
    expect(toleranceText(dim({ mode: 'limits', lowerMm: 5.9, upperMm: 6.1 }), 6)).toBe(
      ' [5.90–6.10]',
    );
    expect(toleranceText(dim({ mode: 'limits' }), 6)).toBe(' [6.00–6.00]');
    expect(toleranceText(dim({ mode: 'fit', fitClass: 'H7/g6' }), 6)).toBe(' H7/g6 (0.000/0.012)');
    expect(toleranceText(dim({ mode: 'fit', fitClass: 'bogus' }), 6)).toBe(' bogus');
    expect(toleranceText(dim({ mode: 'fit' }), 6)).toBe('');
  });
});
