import {
  resolveShellBars,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from './shell-element-catalogue';

export function findShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of resolveShellBars(config)) {
    const list = config.regions[region] ?? [];
    const index = list.findIndex((entry) => entry.instanceId === instanceId);
    if (index >= 0) return { region, index, instance: list[index]! };
  }
  return null;
}
