import { expandPathVariables } from './expand-path-variables';
import { normalizePaths } from './normalize-paths';

/** Expand `${KIPRJMOD}`/environment variables in search paths. */
export function resolveSearchPaths(
  paths: string[],
  vars: Record<string, string>,
  projectDir = '',
): Array<{ path: string; resolved: string }> {
  return normalizePaths(paths).map((path) => ({
    path,
    resolved: expandPathVariables(path, vars, projectDir),
  }));
}
