import { resolveShellBars, type ShellLayoutConfig } from './shell-element-catalogue';

export function isShellElementPlaced(config: ShellLayoutConfig, elementId: string): boolean {
  return resolveShellBars(config).some(({ id }) =>
    (config.regions[id] ?? []).some((instance) => instance.elementId === elementId),
  );
}
