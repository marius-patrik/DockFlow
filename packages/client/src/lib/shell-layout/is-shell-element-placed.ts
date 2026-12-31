import { SHELL_REGIONS, type ShellLayoutConfig } from './shell-element-catalogue';

export function isShellElementPlaced(config: ShellLayoutConfig, elementId: string): boolean {
  return SHELL_REGIONS.some(({ id }) =>
    config.regions[id].some((instance) => instance.elementId === elementId),
  );
}
