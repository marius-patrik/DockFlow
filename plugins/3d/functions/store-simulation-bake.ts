import type { SimulationBake, SimulationBakeCache } from './simulation-repeat-zones';

export function storeSimulationBake(bake: SimulationBake): SimulationBakeCache {
  return { bake };
}
