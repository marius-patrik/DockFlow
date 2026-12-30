import { describe, expect, test } from 'bun:test';
import {
  boxOverlapVolume,
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  CAD_HARNESSES,
  compareFeatureMatrix,
  compareMassProperties,
  compareStepRoundTrip,
  runPureVerification,
  verificationCatalogue,
  verificationReport,
} from '../../../packages/client/src/lib/cad/verification';
import type { CadMassProperties } from '../../../packages/client/src/lib/cad-types';

const massOf = (fixture: (typeof CAD_FIXTURES)[number]): CadMassProperties => ({
  volume: fixture.reference.volume,
  area: fixture.reference.area,
  centroid: fixture.reference.centroid,
  inertia: [1, 1, 1],
  bbox: { min: [0, 0, 0], max: [60, 40, 40] },
});

describe('cad verification (§20)', () => {
  test('fixture corpus covers bracket, housing, gear blank, sheet tray', () => {
    expect(CAD_FIXTURES.map((fixture) => fixture.id)).toEqual([
      'bracket',
      'housing',
      'gear-blank',
      'sheet-tray',
    ]);
    for (const fixture of CAD_FIXTURES) {
      expect(fixture.reference.volume).toBeGreaterThan(0);
      expect(fixture.reference.area).toBeGreaterThan(0);
      expect(fixture.design.features.length).toBeGreaterThan(0);
    }
    // Analytic spot values, hand-computed.
    expect(CAD_FIXTURES[0]!.reference.volume).toBe(26640);
    expect(CAD_FIXTURES[1]!.reference.volume).toBe(44148);
    expect(CAD_FIXTURES[2]!.reference.volume).toBeCloseTo(Math.PI * 875 * 12, 6);
  });

  test('mass harness passes at reference and fails on wrong mass', () => {
    for (const fixture of CAD_FIXTURES) {
      const checks = compareMassProperties(fixture, massOf(fixture));
      expect(checks).toHaveLength(5);
      expect(checks.every((check) => check.pass)).toBe(true);
    }
    const wrong = compareMassProperties(CAD_FIXTURES[0]!, {
      ...massOf(CAD_FIXTURES[0]!),
      volume: CAD_FIXTURES[0]!.reference.volume * 1.1,
      centroid: [5, 0, 0],
    });
    expect(wrong.find((check) => check.id.endsWith('.volume'))?.pass).toBe(false);
    expect(wrong.find((check) => check.id.endsWith('.centroid-x'))?.pass).toBe(false);
    expect(wrong.find((check) => check.id.endsWith('.area'))?.pass).toBe(true);
  });

  test('STEP round-trip comparison: identical passes, drift fails', () => {
    const before = massOf(CAD_FIXTURES[0]!);
    expect(compareStepRoundTrip(before, before).every((check) => check.pass)).toBe(true);
    const drifted = compareStepRoundTrip(before, { ...before, volume: before.volume * 0.99 });
    expect(drifted.find((check) => check.id === 'step.volume')?.pass).toBe(false);
  });

  test('feature matrix: canonical kinds with analytic volumes', () => {
    const kinds = CAD_FEATURE_MATRIX.map((entry) => entry.kind);
    for (const kind of [
      'extrude-rect',
      'revolve',
      'primitive-sphere',
      'hole-counterbore',
      'shell',
      'fillet',
      'chamfer',
      'mirror',
      'pattern-rectangular',
      'pipe',
      'loft',
      'sweep',
    ]) {
      expect(kinds).toContain(kind);
    }
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const entry of CAD_FEATURE_MATRIX) {
      const check = compareFeatureMatrix(entry, {
        volume: entry.expectedVolume,
        area: 0,
        centroid: [0, 0, 0],
        inertia: [0, 0, 0],
        bbox: { min: [0, 0, 0], max: [1, 1, 1] },
      });
      expect(check.pass).toBe(true);
      expect(check.tolerance).toContain('%');
    }
  });

  test('pure harnesses all pass with named checks and tolerances', () => {
    const checks = runPureVerification();
    expect(checks.map((check) => check.id)).toEqual([
      'assembly.joint-limits',
      'assembly.motion-link',
      'assembly.interference-volume',
      'sheet-metal.bend-allowance',
      'sheet-metal.bend-deduction',
      'sheet-metal.flat-width',
      'sheet-metal.flat-height',
      'sheet-metal.flat-mass',
      'simulation.reaction-balance',
      'simulation.cantilever-deflection',
      'simulation.cantilever-stress',
      'cam.toolpath-bounds',
      'cam.stock-removal',
      'cam.no-gouge',
      'drawing.dimension-value',
      'drawing.view-geometry',
      'drawing.hole-callout',
      'sketch-solver.fully-constrained',
      'sketch-solver.driving-dimension',
    ]);
    for (const check of checks) {
      expect(check.pass).toBe(true);
      expect(check.id).toContain('.');
      expect(check.tolerance.length).toBeGreaterThan(0);
      expect(check.detail.length).toBeGreaterThan(0);
    }
    const harnesses = new Set(checks.map((check) => check.harness));
    for (const harness of [
      'assembly',
      'sheet-metal',
      'simulation',
      'cam',
      'drawing',
      'sketch-solver',
    ]) {
      expect(harnesses.has(harness as never)).toBe(true);
    }
    // Filter narrows to one harness.
    const camOnly = runPureVerification(['cam']);
    expect(camOnly.every((check) => check.harness === 'cam')).toBe(true);
    expect(camOnly).toHaveLength(3);
  });

  test('analytic expectations: cantilever, bend, interference', () => {
    const checks = runPureVerification();
    const byId = new Map(checks.map((check) => [check.id, check]));
    expect(byId.get('simulation.cantilever-deflection')?.expected).toBeCloseTo(0.2, 6);
    expect(byId.get('simulation.cantilever-stress')?.expected).toBeCloseTo(60, 6);
    expect(byId.get('sheet-metal.bend-allowance')?.expected).toBeCloseTo((Math.PI / 2) * 2.88, 6);
    expect(byId.get('assembly.interference-volume')?.expected).toBe(800);
    expect(
      boxOverlapVolume(
        { min: [0, 0, 0], max: [10, 10, 10] },
        { min: [20, 0, 0], max: [30, 10, 10] },
      ),
    ).toBe(0);
  });

  test('report summary and catalogue completeness', () => {
    const checks = runPureVerification();
    const report = verificationReport(checks, false);
    expect(report.summary.total).toBe(checks.length);
    expect(report.summary.passed + report.summary.failed).toBe(checks.length);
    expect(report.summary.kernelAvailable).toBe(false);
    const catalogue = verificationCatalogue();
    expect(catalogue.harnesses).toHaveLength(CAD_HARNESSES.length);
    expect(catalogue.fixtures).toHaveLength(4);
    expect(catalogue.featureMatrix).toHaveLength(CAD_FEATURE_MATRIX.length);
    // Every §20 harness is in the catalogue, kernel ones flagged.
    expect(CAD_HARNESSES.filter((harness) => harness.needsKernel).map((h) => h.id)).toEqual([
      'fixtures',
      'mass',
      'step',
      'feature-matrix',
    ]);
  });
});
