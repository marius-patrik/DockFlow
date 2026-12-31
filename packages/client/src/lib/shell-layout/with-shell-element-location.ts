import { createShellInstance } from './create-shell-instance';
import { findShellElementInstance } from './find-shell-element-instance';
import { removeShellInstance } from './remove-shell-instance';
import type { ShellLayoutConfig, ShellRegionId } from './shell-element-catalogue';
import { withShellRegionVisible } from './with-shell-region-visible';

/**
 * Config with one singleton element moved to `region` (appended there,
 * instance style/props preserved, region unhidden so the move is
 * visible), or removed everywhere when `region` is null. Pure; caller
 * persists. Backs the location settings (general.omnibarLocation,
 * general.settingsButtonLocation, general.languageMenuLocation,
 * general.secondaryPanelToggleLocation,
 * general.secondarySidebarToggleLocation) so they keep applying
 * after the shell layout has been customised, instead of only
 * seeding the default layout.
 */
export function withShellElementLocation(
  config: ShellLayoutConfig,
  elementId: string,
  region: ShellRegionId | null,
): ShellLayoutConfig {
  const existing = findShellElementInstance(config, elementId)?.instance;
  if (region === null) {
    return existing ? removeShellInstance(config, existing.instanceId) : config;
  }
  if (existing && (config.regions[region] ?? []).some((entry) => entry.elementId === elementId)) {
    return withShellRegionVisible(config, region, true);
  }
  const without = existing ? removeShellInstance(config, existing.instanceId) : config;
  const instance =
    existing ?? createShellInstance(elementId, region, { instanceId: `${elementId}@${region}` });
  const moved: ShellLayoutConfig = {
    ...without,
    regions: { ...without.regions, [region]: [...(without.regions[region] ?? []), instance] },
  };
  return withShellRegionVisible(moved, region, true);
}
