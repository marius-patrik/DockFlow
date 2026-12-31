import { resolveShellBars, type ShellLayoutConfig } from './shell-element-catalogue';

/** Config with one element instance removed (pure; caller persists). */
export function removeShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): ShellLayoutConfig {
  const regions = { ...config.regions };
  for (const { id } of resolveShellBars(config)) {
    regions[id] = (regions[id] ?? []).filter((entry) => entry.instanceId !== instanceId);
  }
  return { ...config, regions };
}
