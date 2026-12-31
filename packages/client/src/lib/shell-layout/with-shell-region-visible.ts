import type { ShellLayoutConfig, ShellRegionId } from './shell-element-catalogue';

/** Config with one region shown/hidden (pure; caller persists). Elements
 * stay placed in a hidden region and reappear when it is shown again. */
export function withShellRegionVisible(
  config: ShellLayoutConfig,
  region: ShellRegionId,
  visible: boolean,
): ShellLayoutConfig {
  const hidden = config.hiddenRegions ?? [];
  const next = visible
    ? hidden.filter((entry) => entry !== region)
    : hidden.includes(region)
      ? hidden
      : [...hidden, region];
  return { ...config, hiddenRegions: next.length ? next : undefined };
}
