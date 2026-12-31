import type { SimulationSetup } from './spice';

/**
 * Merge incoming simulation setups into an existing list by name:
 * an incoming setup replaces the same-named existing one in place,
 * new names append, and existing setups the incoming list does not
 * mention survive. Importing a `.kicad_pro` therefore adopts the
 * file's setups without discarding setups saved only in the account
 * record.
 */
export function mergeSimulationSetups(
  existing: SimulationSetup[],
  incoming: SimulationSetup[],
): SimulationSetup[] {
  const merged = [...existing];
  for (const setup of incoming) {
    const index = merged.findIndex((entry) => entry.name === setup.name);
    if (index >= 0) merged[index] = setup;
    else merged.push(setup);
  }
  return merged;
}
