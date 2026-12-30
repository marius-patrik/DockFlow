import { describe, expect, test } from 'bun:test';
import { filterOutcomes } from '../../../packages/client/src/lib/cad/filter-outcomes';
import { manufacturingFilter } from '../../../packages/client/src/lib/cad/manufacturing-filter';
import { normalizeGenerativeStudy } from '../../../packages/client/src/lib/cad/normalize-generative-study';
import { outcomeScatter } from '../../../packages/client/src/lib/cad/outcome-scatter';
import { outcomeToFeatures } from '../../../packages/client/src/lib/cad/outcome-to-features';
import { solveGenerative } from '../../../packages/client/src/lib/cad/solve-generative';
import {
  type CadGenerativeStudy,
  defaultCadDesign,
} from '../../../packages/client/src/lib/cad-types';

const v = [
  [0, 0, 0],
  [100, 0, 0],
  [100, 10, 0],
  [0, 10, 0],
  [0, 0, 10],
  [100, 0, 10],
  [100, 10, 10],
  [0, 10, 10],
];
const quads: [number, number, number, number][] = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
];
const indices: number[] = [];
for (const q of quads) indices.push(q[0], q[1], q[2], q[0], q[2], q[3]);
const mesh = { positions: v.flat(), indices };

const study = (overrides: Partial<CadGenerativeStudy> = {}): CadGenerativeStudy => ({
  id: 'gen-1',
  name: 'bracket',
  divisions: 8,
  iterations: 4,
  objective: 'minimise-mass',
  safetyFactorTarget: 2,
  massTargetFraction: 0.5,
  preserveSelectors: [{ kind: 'face', axis: 0, side: 'min' }],
  obstacleSelectors: [{ kind: 'sphere', centre: [50, 5, 5], radius: 9 }],
  loadCases: [
    {
      id: 'lc1',
      name: 'tip load',
      constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
      loads: [
        {
          id: 'l',
          kind: 'force',
          selector: { kind: 'face', axis: 0, side: 'max' },
          vector: [0, 0, -100],
        },
      ],
    },
  ],
  manufacturing: [
    { id: 'm1', method: 'additive', direction: [0, 0, 1], overhangAngleDeg: 45 },
    { id: 'm2', method: 'milling-3axis', toolAccessDirections: [[0, 0, 1]], minToolRadiusMm: 2 },
  ],
  materialCandidates: [
    { materialId: 'aluminium-6061', costPerKg: 12 },
    { materialId: 'steel-mild', costPerKg: 3 },
  ],
  ...overrides,
});

describe('cad generative (§12)', () => {
  test('normalize clamps divisions/iterations/targets', () => {
    const normalized = normalizeGenerativeStudy(
      study({ divisions: 99, iterations: 0, massTargetFraction: 5 }),
    );
    expect(normalized.divisions).toBe(12);
    expect(normalized.iterations).toBe(1);
    expect(normalized.massTargetFraction).toBe(1);
  });

  test('one outcome per material × method, ranked, with metrics + thumbnail', () => {
    const outcomes = solveGenerative({ mesh, design: defaultCadDesign(), study: study() });
    expect(outcomes.length).toBe(4);
    expect(new Set(outcomes.map((o) => `${o.materialId}:${o.method}`)).size).toBe(4);
    // Minimise-mass ranking: lightest first (aluminium before steel).
    expect(outcomes[0]!.massGrams).toBeLessThanOrEqual(outcomes[3]!.massGrams);
    for (const outcome of outcomes) {
      expect(outcome.massFraction).toBeGreaterThan(0.2);
      expect(outcome.massFraction).toBeLessThan(0.85);
      expect(outcome.massGrams).toBeGreaterThan(0);
      expect(outcome.stiffnessNPerMm).toBeGreaterThan(0);
      expect(outcome.maxVonMisesMpa).toBeGreaterThan(0);
      expect(outcome.minSafetyFactor).toBeGreaterThan(0);
      expect(outcome.estimatedCost).toBeGreaterThan(0);
      expect(outcome.manufacturability).toBeGreaterThanOrEqual(0);
      expect(outcome.manufacturability).toBeLessThanOrEqual(1);
      expect(outcome.thumbnailSvg).toContain('<svg');
      expect(outcome.densities.length).toBe(outcome.elementCentres.length / 3);
    }
    // Steel outcome costs less per kg but weighs more than aluminium twin.
    const alu = outcomes.find((o) => o.materialId === 'aluminium-6061' && o.method === 'additive');
    const steel = outcomes.find((o) => o.materialId === 'steel-mild' && o.method === 'additive');
    expect(steel?.massGrams).toBeGreaterThan(alu?.massGrams ?? 0);
  });

  test('preserve stays solid, obstacle stays void', () => {
    const outcome = solveGenerative({
      mesh,
      design: defaultCadDesign(),
      study: study({
        manufacturing: [{ id: 'm', method: 'unrestricted' }],
        materialCandidates: [{ materialId: 'aluminium-6061', costPerKg: 12 }],
      }),
    })[0]!;
    let preserved = 0;
    let obstacles = 0;
    for (let e = 0; e < outcome.densities.length; e++) {
      const [x, y, z] = outcome.elementCentres.slice(e * 3, e * 3 + 3);
      if (x! < outcome.elementSizeMm[0]) {
        expect(outcome.densities[e]).toBe(1);
        preserved++;
      }
      if (Math.hypot(x! - 50, y! - 5, z! - 5) <= 9 && x! >= outcome.elementSizeMm[0]) {
        expect(outcome.densities[e]).toBeLessThan(0.01);
        obstacles++;
      }
    }
    expect(preserved).toBeGreaterThan(0);
    expect(obstacles).toBeGreaterThan(0);
  });

  test('manufacturing filters penalise unsupported / undercut material', () => {
    // 1×1×3 column, solid top over void middle.
    const centres = [0, 0, 0, 0, 0, 10, 0, 0, 20];
    const densities = [1, 0.001, 1];
    const ones = [1, 1, 1];
    const additive = manufacturingFilter(
      { id: 'a', method: 'additive', direction: [0, 0, 1], overhangAngleDeg: 45 },
      densities,
      ones,
      centres,
      [10, 10, 10],
    );
    expect(additive[2]).toBeLessThan(0.5);
    expect(additive[0]).toBe(1);
    const casting = manufacturingFilter(
      { id: 'c', method: 'casting', direction: [0, 0, 1] },
      densities,
      ones,
      centres,
      [10, 10, 10],
    );
    expect(casting[2]).toBeLessThan(0.5);
    const unrestricted = manufacturingFilter(
      { id: 'u', method: 'unrestricted' },
      densities,
      ones,
      centres,
      [10, 10, 10],
    );
    expect(unrestricted).toEqual([1, 1, 1]);
  });

  test('filter, scatter and outcome-to-features', () => {
    const outcomes = solveGenerative({ mesh, design: defaultCadDesign(), study: study() });
    const additiveOnly = filterOutcomes(outcomes, { method: 'additive' });
    expect(additiveOnly.length).toBe(2);
    expect(filterOutcomes(outcomes, { maxMassGrams: 0 }).length).toBe(0);
    const scatter = outcomeScatter(outcomes);
    expect(scatter.length).toBe(4);
    expect(scatter[0]!.massGrams).toBeGreaterThan(0);
    const features = outcomeToFeatures(outcomes[0]!);
    expect(features.length).toBeGreaterThan(0);
    expect(features[0]!.operation).toBe('new');
    expect(features.slice(1).every((f) => f.operation === 'join')).toBe(true);
    expect(features.every((f) => f.shape === 'box' && f.size.every((s) => s > 0))).toBe(true);
    // Kept volume from boxes approximates thresholded voxel volume.
    const boxVolume = features.reduce((sum, f) => sum + f.size[0] * f.size[1] * f.size[2], 0);
    expect(boxVolume).toBeGreaterThan(0);
    expect(boxVolume).toBeLessThan(100 * 10 * 10);
  });
});
