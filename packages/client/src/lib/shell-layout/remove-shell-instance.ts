import { SHELL_REGIONS, type ShellLayoutConfig } from './shell-element-catalogue';

/** Config with one element instance removed (pure; caller persists). */
export function removeShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): ShellLayoutConfig {
  const regions = { ...config.regions };
  for (const { id } of SHELL_REGIONS) {
    regions[id] = regions[id].filter((entry) => entry.instanceId !== instanceId);
  }
  return { ...config, regions };
}
