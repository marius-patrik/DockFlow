import type { SimulationSetupsByProject } from './simulation-setups-by-project';
import type { SimulationSetup } from './spice';

/**
 * Replace one project's simulation setups, preserving every other
 * project's bucket verbatim. An empty list removes the bucket so
 * the synced record carries no dead project entries.
 */
export function withSimulationSetupsForProject(
  byProject: SimulationSetupsByProject,
  projectKey: string,
  setups: SimulationSetup[],
): SimulationSetupsByProject {
  const next: SimulationSetupsByProject = { ...byProject };
  if (setups.length === 0) delete next[projectKey];
  else next[projectKey] = setups;
  return next;
}
