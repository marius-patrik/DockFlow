import { describe, expect, test } from 'bun:test';
import {
  angleDegrees,
  clampHistoryOptions,
  countGroupSummary,
  distancePx,
  measurementLogCsv,
  polygonAreaPx,
  polygonPerimeterPx,
  stackModeValue,
  stackMoments,
  toLogical,
  unitsPerPixel,
} from '@dockflow/plugin-image/functions/image-analysis';

describe('image analysis geometry', () => {
  test('distance, angle, area, perimeter', () => {
    expect(distancePx({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(angleDegrees({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90);
    expect(angleDegrees({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBe(0);
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(polygonAreaPx(square)).toBe(100);
    expect(polygonPerimeterPx(square)).toBe(40);
    expect(polygonPerimeterPx(square, false)).toBe(30);
  });

  test('scale calibration converts length and area', () => {
    const scale = { pixels: 100, logicalLength: 2, unit: 'cm' };
    expect(unitsPerPixel(scale)).toBeCloseTo(0.02);
    expect(toLogical(50, 'distance', scale)).toEqual({ logical: 1, unit: 'cm' });
    expect(toLogical(10000, 'area', scale)).toEqual({ logical: 4, unit: 'cm^2' });
    expect(toLogical(90, 'angle', scale)).toEqual({ logical: 90, unit: 'deg' });
    expect(toLogical(72, 'distance', null, 72)).toEqual({ logical: 1, unit: 'in' });
  });
});

describe('stack moments', () => {
  test('full Photoshop stack mode set', () => {
    const m = stackMoments([0, 100, 200, 255]);
    expect(m.mean).toBeCloseTo(138.75);
    expect(m.minimum).toBe(0);
    expect(m.maximum).toBe(255);
    expect(m.range).toBe(255);
    expect(m.sum).toBe(555);
    expect(m.variance).toBeGreaterThan(0);
    expect(m.stddev).toBeCloseTo(Math.sqrt(m.variance));
    expect(m.entropy).toBeCloseTo(2); // 4 equiprobable values = 2 bits
    const flat = stackMoments([128, 128, 128]);
    expect(flat.variance).toBe(0);
    expect(flat.skewness).toBe(0);
    expect(flat.kurtosis).toBe(0);
    expect(flat.entropy).toBe(0);
    expect(stackModeValue(flat, 'skewness')).toBe(128);
    expect(stackModeValue(m, 'entropy')).toBeCloseTo(128);
  });
});

describe('history options + log export', () => {
  test('clamps states and defaults', () => {
    expect(clampHistoryOptions({}).states).toBe(30);
    expect(clampHistoryOptions({ states: 5000 }).states).toBe(200);
    expect(clampHistoryOptions({ states: 0 }).states).toBe(1);
    expect(clampHistoryOptions({ nonLinear: true }).nonLinear).toBe(true);
  });

  test('csv escapes and count summary', () => {
    const csv = measurementLogCsv([
      {
        id: '1',
        kind: 'distance',
        label: 'a "quoted" label',
        pixels: 50,
        logical: 1,
        unit: 'cm',
        recordedAt: '2026-12-27T00:00:00.000Z',
      },
    ]);
    expect(csv).toContain('"a ""quoted"" label"');
    expect(
      countGroupSummary([
        { id: 'g', name: 'cells', color: { r: 255, g: 0, b: 0 }, marks: [{ x: 1, y: 2 }] },
      ]),
    ).toEqual([{ name: 'cells', count: 1 }]);
  });
});
