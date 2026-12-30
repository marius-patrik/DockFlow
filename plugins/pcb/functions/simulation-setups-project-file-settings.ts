/** Account-scoped mirror key for the project-file setups toggle. */
export const KICAD_SIMULATION_SETUPS_PROJECT_FILE_MIRROR_KEY =
  'dockflow-kicad-sim-setups-project-file';

/**
 * Validate the synced "store simulation setups in the `.kicad_pro`
 * project file" toggle; null when unusable (callers default on, so
 * setups travel with the project file unless the account opts out).
 */
export function parseSimulationSetupsInProjectFile(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}
