import { describe, expect, test } from 'bun:test';
import { dressUpCatalogue } from '../../../packages/client/src/lib/cad/dress-up-catalogue';
import { normaliseStations } from '../../../packages/client/src/lib/cad/normalise-stations';
import { radiusAtStation } from '../../../packages/client/src/lib/cad/radius-at-station';
import { radiusFromChord } from '../../../packages/client/src/lib/cad/radius-from-chord';
import { resolveChamfer } from '../../../packages/client/src/lib/cad/resolve-chamfer';
import { resolveFillet } from '../../../packages/client/src/lib/cad/resolve-fillet';

describe('cad dress-up engine (slice 29)', () => {
  test('catalogue lists modes, face sets and caps', () => {
    const catalogue = dressUpCatalogue();
    expect(catalogue.filletModes).toContain('full-round');
    expect(catalogue.chamferModes).toContain('distance-angle');
    expect(catalogue.faceSets).toEqual(['top', 'bottom', 'side']);
    expect(catalogue.maxCornerSetback).toBe(0.45);
  });

  test('constant fillet keeps legacy behaviour, no law', () => {
    const r = resolveFillet({ radius: 2, edges: 'vertical' });
    expect(r.mode).toBe('constant');
    expect(r.law).toEqual([]);
    expect(r.radiusAtMiddle).toBe(2);
    expect(r.warnings).toEqual([]);
  });

  test('variable fillet builds a linear station law', () => {
    const r = resolveFillet({ radius: 1, edges: 'vertical', mode: 'variable', radiusEnd: 3 });
    expect(r.law).toEqual([
      { at: 0, radius: 1 },
      { at: 1, radius: 3 },
    ]);
    expect(r.radiusAtMiddle).toBe(2);
  });

  test('stations normalise: sorted, deduped, clamped, junk dropped', () => {
    const warnings: string[] = [];
    const law = normaliseStations(
      [
        { at: 1.4, radius: 2 },
        { at: 0, radius: 1 },
        { at: 0, radius: 1.5 },
        { at: Number.NaN, radius: 9 },
        { at: 0.5, radius: -3 },
      ],
      warnings,
    );
    expect(law).toEqual([
      { at: 0, radius: 1.5 },
      { at: 1, radius: 2 },
    ]);
    expect(warnings.length).toBe(2);
    expect(radiusAtStation(law, 0.5)).toBeCloseTo(1.75);
    expect(radiusAtStation(law, -1)).toBe(1.5);
    expect(radiusAtStation([], 0.5)).toBe(0);
  });

  test('chord length resolves radius by dihedral angle', () => {
    expect(radiusFromChord(2 * Math.SQRT2, 90)).toBeCloseTo(2);
    expect(radiusFromChord(4, 60)).toBeCloseTo(4 / (2 * Math.cos(Math.PI / 6)));
    const r = resolveFillet({
      radius: 9,
      edges: 'all',
      mode: 'chord',
      chordLength: 2 * Math.SQRT2,
    });
    expect(r.radius).toBeCloseTo(2);
    const missing = resolveFillet({ radius: 2, edges: 'all', mode: 'chord' });
    expect(missing.radius).toBe(2);
    expect(missing.warnings.length).toBe(1);
  });

  test('corner setback tapers the law at both ends', () => {
    const r = resolveFillet({
      radius: 4,
      edges: 'vertical',
      cornerSetback: 0.25,
      setbackRadius: 1,
    });
    expect(r.radiusAtStart).toBe(1);
    expect(r.radiusAtMiddle).toBe(4);
    expect(r.radiusAtEnd).toBe(1);
    expect(r.law.map((s) => s.at)).toEqual([0, 0.25, 0.75, 1]);
    const clamped = resolveFillet({ radius: 4, edges: 'all', cornerSetback: 0.9 });
    expect(clamped.warnings.some((w) => w.includes('clamped'))).toBe(true);
  });

  test('face and full-round default to the top face set with a warning', () => {
    const r = resolveFillet({ radius: 2, edges: 'all', mode: 'full-round' });
    expect(r.faceSet).toBe('top');
    expect(r.warnings.length).toBe(1);
    const side = resolveFillet({ radius: 2, edges: 'all', mode: 'face', faceSet: 'side' });
    expect(side.faceSet).toBe('side');
    expect(side.warnings).toEqual([]);
  });

  test('junk fillet input falls back, never throws', () => {
    const r = resolveFillet({
      radius: -2,
      edges: 'all',
      mode: 'bogus' as never,
      stations: [{ at: 0.5, radius: 3 }],
    });
    expect(r.mode).toBe('constant');
    expect(r.radius).toBe(3);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  test('chamfer modes resolve distances and angle', () => {
    expect(resolveChamfer({ distance: 2, edges: 'all' }).distance2).toBe(2);
    const legacy = resolveChamfer({ distance: 2, distance2: 4, edges: 'all' });
    expect(legacy.mode).toBe('two-distance');
    expect(legacy.angleDeg).toBeCloseTo(63.435, 2);
    const angled = resolveChamfer({
      distance: 2,
      edges: 'all',
      mode: 'distance-angle',
      angleDeg: 30,
    });
    expect(angled.distance2).toBeCloseTo(2 * Math.tan(Math.PI / 6));
    const flipped = resolveChamfer({
      distance: 2,
      distance2: 4,
      edges: 'all',
      mode: 'two-distance',
      flip: true,
    });
    expect([flipped.distance, flipped.distance2]).toEqual([4, 2]);
  });

  test('junk chamfer input clamps with warnings', () => {
    const r = resolveChamfer({
      distance: 0,
      edges: 'all',
      mode: 'distance-angle',
      angleDeg: 120,
      tangentChain: true,
    });
    expect(r.distance).toBe(1);
    expect(r.tangentChain).toBe(true);
    expect(r.warnings.length).toBe(2);
  });
});
