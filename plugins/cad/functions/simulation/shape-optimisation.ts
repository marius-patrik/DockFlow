import type { CadSimulationStudy } from '../../cad-types';
import { clamp } from './clamp';
import { elementStress } from './element-stress';
import { num } from './num';
import { selectNodes } from './select-nodes';
import type { Grid } from './simulation-types';

export function shapeOptimisation(
  grid: Grid,
  displacement: Float64Array,
  eMpa: number,
  nu: number,
  study: CadSimulationStudy,
) {
  const stresses = elementStress(grid, displacement, eMpa, nu);
  const energy = stresses.map((s) => {
    const strainEnergy = 0.5 * s.stress.reduce((sum, v, i) => sum + v * num(s.strain, i), 0);
    return Math.max(strainEnergy, 0);
  });
  const target = study.massTargetFraction ?? 0.7;
  const sorted = [...energy].sort((a, b) => b - a);
  const keepCount = Math.max(1, Math.round(sorted.length * target));
  const threshold = num(sorted, keepCount - 1) ?? 0;
  const maxEnergy = num(sorted, 0) || 1;
  const densities = energy.map((value) => {
    const preserve = (study.preserveSelectors ?? []).some((selector) => {
      const nodes = new Set(selectNodes(grid, selector));
      return (grid.elements[energy.indexOf(value)] ?? [])?.some((n) => nodes.has(n));
    });
    if (preserve) return 1;
    return value >= threshold ? clamp(0.3 + 0.7 * (value / maxEnergy), 0.3, 1) : 0.05;
  });
  const massFraction = densities.reduce((s, v) => s + v, 0) / Math.max(densities.length, 1);
  return {
    densities,
    massFraction,
    massSavingPercent: (1 - massFraction) * 100,
    targetFraction: target,
  };
}
