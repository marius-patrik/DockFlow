import type { CadSimulationStudy } from '../../cad-types';
import { findMaterial } from '../find-material';
import { PHYSICAL_MATERIAL_LIBRARY } from '../materials';
import { solveSimulation } from '../simulation';
import { boxMesh } from './box-mesh';
import { designOf } from './design-of';
import { numericCheck } from './numeric-check';
import { round } from './round';
import type { CadVerificationCheck } from './verification-fixtures';

export function simulationHarness(): CadVerificationCheck[] {
  const steel = findMaterial(designOf([]), 'steel-mild') ?? PHYSICAL_MATERIAL_LIBRARY[0];
  const study: CadSimulationStudy = {
    id: 'cantilever',
    name: 'Cantilever',
    type: 'static',
    divisions: 14,
    constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
    loads: [
      {
        id: 'l',
        kind: 'force',
        selector: { kind: 'face', axis: 0, side: 'max' },
        vector: [0, 0, -100],
      },
    ],
  };
  const result = solveSimulation({ mesh: boxMesh([100, 10, 10]), material: steel, study });
  // Analytic: I = bh³/12 = 833.3 mm⁴, E = 200 GPa.
  const inertia = (10 * 10 ** 3) / 12;
  const analyticDeflection = (100 * 100 ** 3) / (3 * 200_000 * inertia);
  const analyticStress = (100 * 100 * 5) / inertia;
  const deflection = result.maxDisplacementMm ?? 0;
  const stress = result.maxVonMisesMpa ?? 0;
  return [
    numericCheck({
      id: 'simulation.reaction-balance',
      harness: 'simulation',
      label: 'Cantilever reaction balances 100 N tip load',
      expected: 100,
      actual: result.reactionsN?.[2] ?? 0,
      relTol: 0.001,
      detail: 'static equilibrium, exact',
    }),
    {
      id: 'simulation.cantilever-deflection',
      harness: 'simulation',
      label: 'Cantilever tip deflection vs PL³/3EI',
      pass: deflection >= analyticDeflection * 0.5 && deflection <= analyticDeflection * 1.05,
      expected: round(analyticDeflection),
      actual: round(deflection),
      tolerance: 'analytic −50%…+5% (voxel hex-8 locking stiffens)',
      detail: `PL³/3EI with I=${round(inertia)} mm⁴, E=200 GPa, divisions=14`,
    },
    {
      id: 'simulation.cantilever-stress',
      harness: 'simulation',
      label: 'Cantilever root stress vs Mc/I',
      pass: stress >= analyticStress * 0.4 && stress <= analyticStress * 1.25,
      expected: round(analyticStress),
      actual: round(stress),
      tolerance: 'analytic −60%…+25% (voxel stress recovery)',
      detail: 'Mc/I at the fixed face, c=5 mm',
    },
  ];
}
