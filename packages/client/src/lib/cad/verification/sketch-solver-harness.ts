import { defaultCadDesign } from '../../cad-types';
import { solveSketch } from '../solve-sketch';
import { booleanCheck } from './boolean-check';
import { numericCheck } from './numeric-check';
import type { CadVerificationCheck } from './verification-fixtures';

export function sketchSolverHarness(): CadVerificationCheck[] {
  const design = defaultCadDesign();
  const sketch = design.features[0]!;
  if (sketch.kind !== 'sketch') throw new Error('default design sketch missing');
  const widened = (sketch.constraints ?? []).map((constraint) =>
    constraint.id === 'c9' && 'value' in constraint ? { ...constraint, value: 80 } : constraint,
  );
  const solved = solveSketch(sketch.entities, widened);
  const bottom = solved.entities[0]!;
  const width = bottom.type === 'line' ? bottom.x2 - bottom.x1 : Number.NaN;
  return [
    booleanCheck({
      id: 'sketch-solver.fully-constrained',
      harness: 'sketch-solver',
      label: 'Rectangle constraint set fully constrains',
      pass: solved.solved && solved.status === 'fully-constrained' && solved.dof === 0,
      expected: 'solved, fully-constrained, DOF 0',
      actual: `${solved.status}, DOF ${solved.dof}, residual ${solved.residualNorm.toExponential(2)}`,
      detail: 'default rectangle constraint set (cad-solver-smoke)',
    }),
    numericCheck({
      id: 'sketch-solver.driving-dimension',
      harness: 'sketch-solver',
      label: 'Driving width dimension solves to 80 mm',
      expected: 80,
      actual: width,
      relTol: 1e-6,
      detail: 'width dimension 50→80 drives the bottom edge endpoints',
    }),
  ];
}
