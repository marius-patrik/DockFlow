import type { DiscoveryResult } from './scripting';

/** Merge scopes: project packages shadow account ones by identifier. */
export function mergePluginScopes(
  project: DiscoveryResult,
  account: DiscoveryResult,
): DiscoveryResult {
  const seen = new Set(project.plugins.map((plugin) => plugin.identifier));
  return {
    plugins: [
      ...project.plugins,
      ...account.plugins.filter((plugin) => !seen.has(plugin.identifier)),
    ],
    problems: [...project.problems, ...account.problems],
  };
}
