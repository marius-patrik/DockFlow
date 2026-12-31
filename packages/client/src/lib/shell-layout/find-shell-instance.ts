import {
  SHELL_REGIONS,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from './shell-element-catalogue';

export function findShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of SHELL_REGIONS) {
    const index = config.regions[region].findIndex((entry) => entry.instanceId === instanceId);
    if (index >= 0) return { region, index, instance: config.regions[region][index]! };
  }
  return null;
}
