import {
  type SimulationSetupsByProject,
  UNSCOPED_SIMULATION_SETUPS_KEY,
} from './simulation-setups-by-project';

/**
 * Adopt pre-scoping account-global setups into one project: the
 * first project opened after per-project scoping lands claims the
 * unscoped bucket, mirroring the account-mirror legacy adoption.
 * Setups already saved under the project win name collisions, and
 * the unscoped bucket is removed so no other project sees them.
 */
export function adoptUnscopedSimulationSetups(
  byProject: SimulationSetupsByProject,
  projectKey: string,
): SimulationSetupsByProject {
  const unscoped = byProject[UNSCOPED_SIMULATION_SETUPS_KEY];
  if (!unscoped || !projectKey || projectKey === UNSCOPED_SIMULATION_SETUPS_KEY) {
    return byProject;
  }
  const own = byProject[projectKey] ?? [];
  const ownNames = new Set(own.map((setup) => setup.name));
  const next: SimulationSetupsByProject = { ...byProject };
  delete next[UNSCOPED_SIMULATION_SETUPS_KEY];
  next[projectKey] = [...unscoped.filter((setup) => !ownNames.has(setup.name)), ...own];
  return next;
}
