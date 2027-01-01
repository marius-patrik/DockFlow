import {
  resolveShellBars,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellRegionId,
} from './shell-element-catalogue';

/** First placed instance of an element, wherever it lives. */
export function findShellElementInstance(
  config: ShellLayoutConfig,
  elementId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of resolveShellBars(config)) {
    const list = config.regions[region] ?? [];
    const index = list.findIndex((entry) => entry.elementId === elementId);
    if (index >= 0) return { region, index, instance: list[index]! };
  }
  return null;
}
