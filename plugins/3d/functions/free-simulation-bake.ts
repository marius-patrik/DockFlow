import { emptySimulationBakeCache } from './empty-simulation-bake-cache';
import type { SimulationBakeCache } from './simulation-repeat-zones';

export function freeSimulationBake(cache: SimulationBakeCache): {
  cache: SimulationBakeCache;
  freed: boolean;
} {
  return { cache: emptySimulationBakeCache, freed: cache.bake !== undefined };
}
