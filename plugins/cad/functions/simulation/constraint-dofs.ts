import type { CadSimulationStudy } from '../../cad-types';
import { num } from './num';
import { selectNodes } from './select-nodes';
import type { Grid } from './simulation-types';

export function constraintDofs(grid: Grid, study: CadSimulationStudy): Map<number, number> {
  const fixed = new Map<number, number>();
  for (const constraint of study.constraints ?? []) {
    const nodes = selectNodes(grid, constraint.selector);
    for (const n of nodes) {
      if (constraint.kind === 'fixed' || constraint.kind === 'pinned') {
        for (let a = 0; a < 3; a++) fixed.set(n * 3 + a, 0);
      } else if (constraint.kind === 'frictionless') {
        const axis = constraint.selector.axis ?? 2;
        fixed.set(n * 3 + axis, 0);
      } else if (constraint.kind === 'prescribed') {
        const value = constraint.displacement ?? [0, 0, 0];
        for (let a = 0; a < 3; a++) fixed.set(n * 3 + a, num(value, a));
      }
    }
  }
  // Contacts/connectors as penalty springs are added by the caller;
  // a study with no constraints at all is grounded on the min-X face
  // so the system is never singular, and reported as a warning.
  return fixed;
}
