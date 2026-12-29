import { describe, expect, test } from 'bun:test';
import { PHYSICAL_MATERIAL_LIBRARY } from '../../../packages/client/src/lib/cad/materials';
import {
  fatigueLifeCycles,
  pointInMesh,
  principalStresses,
  probeResult,
  solveSimulation,
} from '../../../packages/client/src/lib/cad/simulation';
import type { CadSimulationStudy } from '../../../packages/client/src/lib/cad-types';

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
const steel = PHYSICAL_MATERIAL_LIBRARY.find((m) => m.id === 'steel-mild') as NonNullable<
  ReturnType<typeof PHYSICAL_MATERIAL_LIBRARY.find>
>;

const cantilever = (divisions: number): CadSimulationStudy => ({
  id: 's',
  name: 'cantilever',
  type: 'static',
  divisions,
  constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
  loads: [
    {
      id: 'l',
      kind: 'force',
      selector: { kind: 'face', axis: 0, side: 'max' },
      vector: [0, 0, -100],
    },
  ],
});

describe('cad simulation (§11)', () => {
  test('point in mesh', () => {
    expect(pointInMesh([50, 5, 5], mesh.positions, indices)).toBe(true);
    expect(pointInMesh([150, 5, 5], mesh.positions, indices)).toBe(false);
  });

  test('cantilever: reactions balance, deflection converges toward analytic', () => {
    const coarse = solveSimulation({ mesh, material: steel, study: cantilever(6) });
    const fine = solveSimulation({ mesh, material: steel, study: cantilever(14) });
    // Analytic tip PL³/3EI = 0.2 mm; hex-8 locking stiffens coarse meshes.
    expect(coarse.reactionsN?.[2]).toBeCloseTo(100, 3);
    expect(fine.maxDisplacementMm as number).toBeGreaterThan(coarse.maxDisplacementMm as number);
    expect(fine.maxDisplacementMm as number).toBeLessThan(0.21);
    expect(fine.maxDisplacementMm as number).toBeGreaterThan(0.1);
    // Analytic root stress Mc/I = 60 MPa.
    expect(fine.maxVonMisesMpa as number).toBeGreaterThan(25);
    expect(fine.maxVonMisesMpa as number).toBeLessThan(75);
    expect(fine.minSafetyFactor as number).toBeGreaterThan(1);
    const probe = probeResult(fine, [100, 5, 5]);
    expect(probe.displacementMm as number).toBeGreaterThan(0.1);
  });

  test('thermal bar: linear profile between fixed faces', () => {
    const result = solveSimulation({
      mesh,
      material: steel,
      study: {
        id: 't',
        name: 'thermal',
        type: 'thermal',
        divisions: 8,
        ambientC: 20,
        loads: [
          {
            id: 'a',
            kind: 'temperature',
            selector: { kind: 'face', axis: 0, side: 'min' },
            magnitude: 20,
          },
          {
            id: 'b',
            kind: 'temperature',
            selector: { kind: 'face', axis: 0, side: 'max' },
            magnitude: 120,
          },
        ],
      },
    });
    expect(result.minTemperatureC).toBeCloseTo(20, 4);
    expect(result.maxTemperatureC).toBeCloseTo(120, 4);
    const mid = probeResult(result, [50, 5, 5]);
    expect(mid.temperatureC as number).toBeGreaterThan(60);
    expect(mid.temperatureC as number).toBeLessThan(80);
  });

  test('modal: first cantilever frequency in analytic band', () => {
    const result = solveSimulation({
      mesh,
      material: steel,
      study: { ...cantilever(10), type: 'modal', loads: [] },
    });
    // Analytic f1 ≈ 815 Hz for 100×10×10 steel.
    expect(result.modalFrequenciesHz?.[0]).toBeGreaterThan(600);
    expect(result.modalFrequenciesHz?.[0]).toBeLessThan(1400);
  }, 30_000);

  test('principal stresses + fatigue endurance', () => {
    expect(principalStresses([100, 0, 0, 0, 0, 0])[0]).toBeCloseTo(100, 6);
    expect(principalStresses([0, 0, 0, 50, 0, 0])[0]).toBeCloseTo(50, 6);
    expect(fatigueLifeCycles(100, 400)).toBe(Infinity);
    expect(Number.isFinite(fatigueLifeCycles(300, 400))).toBe(true);
  });

  test('buckling + fatigue + shape optimisation run', () => {
    const axial: CadSimulationStudy = {
      id: 'b',
      name: 'column',
      type: 'buckling',
      divisions: 8,
      constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
      loads: [
        {
          id: 'l',
          kind: 'force',
          selector: { kind: 'face', axis: 0, side: 'max' },
          vector: [-1000, 0, 0],
        },
      ],
    };
    const buckling = solveSimulation({ mesh, material: steel, study: axial });
    expect(buckling.bucklingLoadFactor).not.toBeNull();
    expect(buckling.bucklingLoadFactor as number).toBeGreaterThan(0);
    const fatigue = solveSimulation({
      mesh,
      material: steel,
      study: { ...cantilever(6), type: 'fatigue', cycles: 1e6 },
    });
    expect(fatigue.fatigue?.enduranceLimitMpa).toBeCloseTo(steel.ultimateStrength / 2, 6);
    const optimisation = solveSimulation({
      mesh,
      material: steel,
      study: { ...cantilever(6), type: 'shape-optimisation', massTargetFraction: 0.7 },
    });
    expect(optimisation.optimisation?.massSavingPercent).toBeGreaterThan(0);
  });
});
