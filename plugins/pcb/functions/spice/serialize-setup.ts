import type { SimulationSetup } from './simulation-types';

export function serializeSetup(setup: SimulationSetup): string {
  return JSON.stringify(setup, null, 2);
}
