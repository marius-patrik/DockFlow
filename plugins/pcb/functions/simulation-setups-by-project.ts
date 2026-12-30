import { parseSimulationSetups } from './simulation-setups';
import type { SimulationSetup } from './spice';

/**
 * Simulation setups scoped per project: keyed by the root
 * schematic uuid (the project document identity, preserved across
 * edits and save/load), inside the per-account synced record.
 */
export type SimulationSetupsByProject = Record<string, SimulationSetup[]>;

/**
 * Bucket holding setups saved before per-project scoping existed
 * (the account-global list shape). The empty key can never collide
 * with a schematic uuid; the first project opened adopts the
 * bucket (see adopt-unscoped-simulation-setups).
 */
export const UNSCOPED_SIMULATION_SETUPS_KEY = '';

/**
 * Validate an unknown synced/mirrored per-project setup map; null
 * when unusable. The pre-scoping account-global list shape parses
 * into the unscoped bucket so existing setups migrate instead of
 * being dropped.
 */
export function parseSimulationSetupsByProject(value: unknown): SimulationSetupsByProject | null {
  if (Array.isArray(value)) {
    const setups = parseSimulationSetups(value);
    return setups === null ? null : { [UNSCOPED_SIMULATION_SETUPS_KEY]: setups };
  }
  if (!value || typeof value !== 'object') return null;
  const byProject: SimulationSetupsByProject = {};
  for (const [projectKey, setups] of Object.entries(value)) {
    const parsed = parseSimulationSetups(setups);
    if (parsed === null) return null;
    byProject[projectKey] = parsed;
  }
  return byProject;
}
