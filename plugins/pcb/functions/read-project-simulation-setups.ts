import type { KicadProject } from './project';
import { parseSimulationSetups } from './simulation-setups';
import type { SimulationSetup } from './spice';

/**
 * Read the named simulation setups stored in the `.kicad_pro`
 * document (`schematic.simulation_setups`, beside the `spice_*`
 * project keys). Junk-tolerant like the rest of the project-settings
 * view: entries that fail setup validation are dropped, valid ones
 * keep their stored shape, and a repeated name keeps the last entry
 * so the list is always name-unique like the Simulation panel's.
 */
export function readProjectSimulationSetups(project: KicadProject): SimulationSetup[] {
  const schematic = project.raw.schematic;
  if (!schematic || typeof schematic !== 'object' || Array.isArray(schematic)) return [];
  const stored = (schematic as Record<string, unknown>).simulation_setups;
  if (!Array.isArray(stored)) return [];
  const byName = new Map<string, SimulationSetup>();
  for (const entry of stored) {
    const parsed = parseSimulationSetups([entry]);
    const setup = parsed?.[0];
    if (setup) byName.set(setup.name, setup);
  }
  return [...byName.values()];
}
