import type { CadSimulationResult } from '../../cad-types';
import { num } from './num';

/** Probe the solved field at the node nearest a point. */
export function probeResult(result: CadSimulationResult, point: [number, number, number]) {
  let best = -1;
  let bestDistance = Infinity;
  for (let n = 0; n < result.nodePositions.length / 3; n++) {
    const d = Math.hypot(
      num(result.nodePositions, n * 3) - point[0],
      num(result.nodePositions, n * 3 + 1) - point[1],
      num(result.nodePositions, n * 3 + 2) - point[2],
    );
    if (d < bestDistance) {
      bestDistance = d;
      best = n;
    }
  }
  // Element containing/nearest the point for stress values.
  let bestElement = -1;
  let bestElementDistance = Infinity;
  for (let e = 0; e < result.elementCentres.length / 3; e++) {
    const d = Math.hypot(
      num(result.elementCentres, e * 3) - point[0],
      num(result.elementCentres, e * 3 + 1) - point[1],
      num(result.elementCentres, e * 3 + 2) - point[2],
    );
    if (d < bestElementDistance) {
      bestElementDistance = d;
      bestElement = e;
    }
  }
  return {
    node: best,
    position: [
      num(result.nodePositions, best * 3),
      num(result.nodePositions, best * 3 + 1),
      num(result.nodePositions, best * 3 + 2),
    ] as [number, number, number],
    displacementMm: result.displacementMagnitude?.[best] ?? null,
    temperatureC: result.temperatures?.[best] ?? null,
    vonMisesMpa: bestElement >= 0 ? (result.vonMisesMpa?.[bestElement] ?? null) : null,
    safetyFactor: bestElement >= 0 ? (result.safetyFactor?.[bestElement] ?? null) : null,
  };
}
