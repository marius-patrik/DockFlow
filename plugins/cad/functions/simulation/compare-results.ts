import type { CadSimulationResult } from '../../cad-types';

/** Compare two study results (headline deltas). */
export function compareResults(a: CadSimulationResult, b: CadSimulationResult) {
  const delta = (x?: number | undefined, y?: number) =>
    x !== undefined && y !== undefined ? y - x : null;
  return {
    maxVonMisesMpa: {
      a: a.maxVonMisesMpa ?? null,
      b: b.maxVonMisesMpa ?? null,
      delta: delta(a.maxVonMisesMpa, b.maxVonMisesMpa),
    },
    maxDisplacementMm: {
      a: a.maxDisplacementMm ?? null,
      b: b.maxDisplacementMm ?? null,
      delta: delta(a.maxDisplacementMm, b.maxDisplacementMm),
    },
    minSafetyFactor: {
      a: a.minSafetyFactor ?? null,
      b: b.minSafetyFactor ?? null,
      delta: delta(a.minSafetyFactor, b.minSafetyFactor),
    },
    maxTemperatureC: {
      a: a.maxTemperatureC ?? null,
      b: b.maxTemperatureC ?? null,
      delta: delta(a.maxTemperatureC, b.maxTemperatureC),
    },
  };
}
