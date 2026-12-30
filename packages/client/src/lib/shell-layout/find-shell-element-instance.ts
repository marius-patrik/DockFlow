import {
  SHELL_REGIONS,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from './shell-element-catalogue';

/** First placed instance of an element, wherever it lives. */
export function findShellElementInstance(
  config: ShellLayoutConfig,
  elementId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of SHELL_REGIONS) {
    const index = config.regions[region].findIndex((entry) => entry.elementId === elementId);
    if (index >= 0) return { region, index, instance: config.regions[region][index]! };
  }
  return null;
}
