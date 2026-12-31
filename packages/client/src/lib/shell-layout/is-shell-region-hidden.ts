import type { ShellLayoutConfig, ShellRegionId } from './shell-element-catalogue';

export function isShellRegionHidden(config: ShellLayoutConfig, region: ShellRegionId): boolean {
  return config.hiddenRegions?.includes(region) ?? false;
}
