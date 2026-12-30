import { describe, expect, test } from 'bun:test';
import { bendAllowance } from '../../../packages/client/src/lib/cad/bend-allowance';
import { bendAllowanceTable } from '../../../packages/client/src/lib/cad/bend-allowance-table';
import { bendDeduction } from '../../../packages/client/src/lib/cad/bend-deduction';
import { nestFlatPattern } from '../../../packages/client/src/lib/cad/nest-flat-pattern';
import { DEFAULT_SHEET_METAL_RULE } from '../../../packages/client/src/lib/cad/sheet-metal';
import { sheetMetalFlatPattern } from '../../../packages/client/src/lib/cad/sheet-metal-flat-pattern';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';

const tray: CadDesign = {
  version: 1,
  units: 'mm',
  sheetMetalRule: { ...DEFAULT_SHEET_METAL_RULE },
  features: [
    {
      id: 's1',
      kind: 'sketch',
      name: 'Base',
      plane: 'XY',
      entities: [
        { type: 'line', x1: -50, y1: -30, x2: 50, y2: -30 },
        { type: 'line', x1: 50, y1: -30, x2: 50, y2: 30 },
        { type: 'line', x1: 50, y1: 30, x2: -50, y2: 30 },
        { type: 'line', x1: -50, y1: 30, x2: -50, y2: -30 },
      ],
    },
    { id: 'f1', kind: 'flange', name: 'Base flange', sketchId: 's1', operation: 'new' },
    {
      id: 'f2',
      kind: 'edgeFlange',
      name: 'North flange',
      edges: ['north'],
      height: 20,
      angle: 90,
    },
  ],
};

describe('sheet metal bend maths', () => {
  test('allowance is the neutral-axis arc length', () => {
    // r=2, t=2, K=0.44 -> neutral radius 2.88, quarter arc.
    expect(bendAllowance(90, 2, 2, 0.44)).toBeCloseTo((Math.PI / 2) * 2.88, 10);
    expect(bendAllowance(180, 2, 2, 0.44)).toBeCloseTo(Math.PI * 2.88, 10);
  });

  test('deduction is twice the setback minus allowance', () => {
    // setback at 90 = (r+t) tan45 = 4.
    expect(bendDeduction(90, 2, 2, 0.44)).toBeCloseTo(8 - (Math.PI / 2) * 2.88, 10);
  });

  test('allowance table covers standard angles', () => {
    const table = bendAllowanceTable(DEFAULT_SHEET_METAL_RULE);
    expect(table.map((row) => row.angle)).toEqual([30, 45, 60, 90, 120, 135, 150, 180]);
    expect(table[3]!.allowance).toBeCloseTo(bendAllowance(90, 2, 2, 0.44), 10);
  });
});

describe('flat pattern', () => {
  test('north flange expands the blank by developed length', () => {
    const pattern = sheetMetalFlatPattern(tray);
    const developed = bendAllowance(90, 2, 2, 0.44) + 18 - 4;
    expect(pattern.extents.width).toBeCloseTo(100, 9);
    expect(pattern.extents.height).toBeCloseTo(60 + developed, 9);
    expect(pattern.bends).toHaveLength(1);
    expect(pattern.bends[0]!.edge).toBe('north');
    // Bend tangent line sits radius+thickness inside the base edge.
    expect(pattern.bends[0]!.line[0]![1]).toBeCloseTo(26, 9);
    expect(pattern.area).toBeCloseTo(100 * (60 + developed), 6);
    expect(pattern.massGrams).toBeCloseTo((pattern.area * 2 * 7.85) / 1000, 6);
    expect(pattern.warnings).toEqual([]);
  });

  test('dxf carries outline and bend layers, csv lists the bend', () => {
    const pattern = sheetMetalFlatPattern(tray);
    expect(pattern.dxf).toContain('OUTLINE');
    expect(pattern.dxf).toContain('BEND_UP');
    expect(pattern.dxf.trimEnd().endsWith('EOF')).toBe(true);
    expect(pattern.bendTableCsv).toContain('north,90,2,2,');
  });

  test('short flange and tight radius warn', () => {
    const design: CadDesign = {
      ...tray,
      sheetMetalRule: { ...DEFAULT_SHEET_METAL_RULE, bendRadius: 1 },
      features: tray.features.map((f) => (f.kind === 'edgeFlange' ? { ...f, height: 5 } : f)),
    };
    const warnings = sheetMetalFlatPattern(design).warnings.join(' ');
    expect(warnings).toContain('below sheet thickness');
    expect(warnings).toContain('4× thickness minimum');
  });

  test('nesting picks the better orientation', () => {
    const pattern = sheetMetalFlatPattern(tray);
    const nesting = nestFlatPattern(pattern, 1000, 500, 5);
    expect(nesting.count).toBe(nesting.columns * nesting.rows);
    expect(nesting.positions).toHaveLength(nesting.count);
    expect(nesting.utilisationPercent).toBeGreaterThan(50);
    expect(nesting.utilisationPercent).toBeLessThanOrEqual(100);
  });
});
